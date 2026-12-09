import { createReadStream } from 'node:fs';
import { readFile, access, stat } from 'node:fs/promises';
import http from 'node:http';
import { syncBuiltinESMExports } from 'node:module';
import { resolve, join, extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { configureRuntime } from './config.mjs';

if (!process.env.STARLIGHT_CONFIG_FILE || !process.env.STARLIGHT_DATA_DIR) throw new Error('Private configuration and data paths are required');
configureRuntime(JSON.parse(await readFile(process.env.STARLIGHT_CONFIG_FILE, 'utf8')));
await access(join(process.env.STARLIGHT_DATA_DIR, 'restore-complete.json'));
process.env.NODE_ENV = 'production';
process.env.HOST ??= '127.0.0.1';
const entry = resolve(process.env.STARLIGHT_STANDALONE_ENTRY || 'dist/standalone/server.js');
const clientMediaDir = resolve(entry, '..', 'dist', 'client', 'media');

// Add RFC 9110 HTTP 206 Partial Content Range support for /media/*.mp4|webm so iOS Safari, WeChat & Android browsers autoplay and loop seamlessly.
const origCreateServer = http.createServer.bind(http);
http.createServer = function patchedCreateServer(...args) {
  const listener = typeof args[args.length - 1] === 'function' ? args[args.length - 1] : null;
  if (!listener) return origCreateServer(...args);
  const wrapped = async (req, res) => {
    try {
      if ((req.method === 'GET' || req.method === 'HEAD') && req.url) {
        const pathname = decodeURIComponent(req.url.split('?')[0]);
        const ext = extname(pathname).toLowerCase();
        if (pathname.startsWith('/media/') && !pathname.includes('..') && (ext === '.mp4' || ext === '.webm')) {
          const filePath = resolve(clientMediaDir, '.' + pathname.slice('/media'.length));
          if (filePath.startsWith(clientMediaDir)) {
            const info = await stat(filePath).catch(() => null);
            if (info && info.isFile()) {
              const total = info.size;
              const contentType = ext === '.webm' ? 'video/webm' : 'video/mp4';
              const range = req.headers.range;
              if (typeof range === 'string' && range.startsWith('bytes=')) {
                const [startStr, endStr] = range.slice(6).split('-');
                let start = startStr ? Number.parseInt(startStr, 10) : 0;
                let end = endStr ? Number.parseInt(endStr, 10) : total - 1;
                if (startStr === '' && endStr) {
                  const suffix = Number.parseInt(endStr, 10);
                  start = Math.max(0, total - suffix);
                  end = total - 1;
                }
                if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= total || end < start) {
                  res.writeHead(416, { 'Content-Range': `bytes */${total}` });
                  res.end();
                  return;
                }
                end = Math.min(end, total - 1);
                res.writeHead(206, {
                  'Content-Type': contentType,
                  'Content-Range': `bytes ${start}-${end}/${total}`,
                  'Accept-Ranges': 'bytes',
                  'Content-Length': String(end - start + 1),
                  'Cache-Control': 'public, max-age=86400',
                });
                if (req.method === 'HEAD') {
                  res.end();
                  return;
                }
                createReadStream(filePath, { start, end }).pipe(res);
                return;
              }
              res.writeHead(200, {
                'Content-Type': contentType,
                'Accept-Ranges': 'bytes',
                'Content-Length': String(total),
                'Cache-Control': 'public, max-age=86400',
              });
              if (req.method === 'HEAD') {
                res.end();
                return;
              }
              createReadStream(filePath).pipe(res);
              return;
            }
          }
        }
      }
    } catch {
      // Fall through to default vinext handler on any unexpected error
    }
    return listener(req, res);
  };
  const nextArgs = [...args.slice(0, -1), wrapped];
  return origCreateServer(...nextArgs);
};
syncBuiltinESMExports();

await import(pathToFileURL(entry).href);
