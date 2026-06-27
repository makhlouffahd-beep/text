import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(), 
      tailwindcss(),
      {
        name: 'serve-local-videos',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const decodedUrl = decodeURIComponent(req.url || '');
            const cleanPath = decodedUrl.split('?')[0];
            
            if (cleanPath.endsWith('.mp4') || cleanPath.endsWith('.webm') || cleanPath.endsWith('.ogg')) {
              const filename = cleanPath.split('/').pop() || '';
              const possiblePaths = [
                path.join(process.cwd(), cleanPath),
                path.join(process.cwd(), 'public', cleanPath.replace(/^\/(public\/)?/, '')),
                path.join(process.cwd(), 'assets', cleanPath.replace(/^\/(assets\/)?/, '')),
                path.join(process.cwd(), 'src', 'assets', cleanPath.replace(/^\/(src\/assets\/|assets\/|src\/)?/, '')),
                path.join(process.cwd(), 'src', cleanPath.replace(/^\/(src\/)?/, '')),
                path.join(process.cwd(), 'public', filename),
                path.join(process.cwd(), 'assets', filename),
                path.join(process.cwd(), 'src', 'assets', filename),
                path.join(process.cwd(), 'src', filename),
                path.join(process.cwd(), filename),
              ];

              let foundPath = '';
              for (const p of possiblePaths) {
                try {
                  if (fs.existsSync(p) && fs.statSync(p).isFile()) {
                    foundPath = p;
                    break;
                  }
                } catch (e) {}
              }

              if (foundPath) {
                try {
                  const stat = fs.statSync(foundPath);
                  const fileSize = stat.size;
                  const range = req.headers.range;
                  const contentType = cleanPath.endsWith('.mp4') ? 'video/mp4' : cleanPath.endsWith('.webm') ? 'video/webm' : 'video/ogg';

                  if (range) {
                    const parts = range.replace(/bytes=/, "").split("-");
                    const start = parseInt(parts[0], 10);
                    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
                    const chunksize = (end - start) + 1;
                    const file = fs.createReadStream(foundPath, {start, end});
                    res.writeHead(206, {
                      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
                      'Accept-Ranges': 'bytes',
                      'Content-Length': chunksize,
                      'Content-Type': contentType,
                      'Cache-Control': 'no-cache'
                    });
                    file.pipe(res);
                  } else {
                    res.writeHead(200, {
                      'Content-Length': fileSize,
                      'Content-Type': contentType,
                      'Accept-Ranges': 'bytes',
                      'Cache-Control': 'no-cache'
                    });
                    fs.createReadStream(foundPath).pipe(res);
                  }
                  return;
                } catch (err) {
                  console.error("Error serving local video via Vite middleware:", err);
                }
              }
            }
            next();
          });
        }
      }
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
