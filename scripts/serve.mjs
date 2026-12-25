import http from 'node:http';
import { createReadStream } from 'node:fs';
import { promises as fs } from 'node:fs';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.ico': 'image/x-icon',
};

function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
  });
  res.end(body);
}

function contentType(file) {
  return MIME[extname(file).toLowerCase()] ?? 'application/octet-stream';
}

async function resolveFile(root, pathname) {
  const decoded = decodeURIComponent(pathname);
  const target = resolve(root, `.${decoded}`);
  const rootWithSep = root.endsWith(sep) ? root : `${root}${sep}`;
  if (target !== root && !target.startsWith(rootWithSep)) return null;
  return target;
}

export function startServer({ port = 0, host = '127.0.0.1', root = ROOT } = {}) {
  return new Promise((resolveServer, reject) => {
    const server = http.createServer(async (request, response) => {
      try {
        const url = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`);
        if (url.pathname === '/') {
          response.writeHead(302, { location: '/reference/' });
          response.end();
          return;
        }
        let requestPath = url.pathname;
        if (requestPath.endsWith('/')) requestPath += 'index.html';
        const file = await resolveFile(root, requestPath);
        if (!file) {
          response.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
          response.end('Forbidden');
          return;
        }
        const stat = await fs.stat(file).catch(() => null);
        if (!stat || !stat.isFile()) {
          response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
          response.end('Not found');
          return;
        }

        const type = contentType(file);
        const rangeHeader = request.headers.range;
        let start = 0;
        let end = stat.size - 1;
        let status = 200;
        if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader)) {
          const [rawStart, rawEnd] = rangeHeader.replace('bytes=', '').split('-');
          if (rawStart === '' && rawEnd !== '') {
            start = Math.max(0, stat.size - Number(rawEnd));
          } else {
            start = Number(rawStart);
            if (rawEnd !== '') end = Math.min(Number(rawEnd), stat.size - 1);
          }
          if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= stat.size) {
            response.writeHead(416, { 'content-range': `bytes */${stat.size}` });
            response.end();
            return;
          }
          status = 206;
        }

        const headers = {
          'content-type': type,
          'content-length': end - start + 1,
          'accept-ranges': 'bytes',
          'cache-control': 'no-store',
        };
        if (status === 206) headers['content-range'] = `bytes ${start}-${end}/${stat.size}`;
        response.writeHead(status, headers);
        if (request.method === 'HEAD') {
          response.end();
          return;
        }
        createReadStream(file, { start, end }).pipe(response);
      } catch (error) {
        response.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
        response.end(`Server error: ${error.message}`);
      }
    });

    server.once('error', reject);
    server.listen(port, host, () => {
      const address = server.address();
      const actualPort = typeof address === 'object' && address ? address.port : port;
      resolveServer({
        port: actualPort,
        host,
        root,
        url: `http://${host}:${actualPort}`,
        server,
        close: () => new Promise((resolveClose) => server.close(resolveClose)),
      });
    });
  });
}

const direct = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (direct) {
  const port = Number(process.env.PORT || process.argv[2] || 4173);
  startServer({ port }).then(({ url }) => {
    console.log(`\n  SLEEPLESS EXCHANGE / reference player\n  ${url}/reference/\n\n  Ctrl+C to stop.\n`);
  }).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
