/** Static file server for the built site in dist/, with gzip and a CSP that allows the inline head scripts by hash. */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SECURITY_HEADERS, sendText } from './http.mjs';

const gzipAsync = promisify(gzip);
const DIST_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');

const MIME = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'application/javascript; charset=utf-8'],
  ['.mjs', 'application/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.map', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.ico', 'image/x-icon'],
  ['.woff2', 'font/woff2'],
  ['.woff', 'font/woff'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.xml', 'application/xml; charset=utf-8'],
]);

const gzipCache = new Map();

async function safeStat(filePath) {
  try {
    return await stat(filePath);
  } catch {
    return null;
  }
}

let scriptHashCache = { stamp: '', hashes: [] };

/** SHA-256 hashes of the inline scripts in the built index.html, for the page's Content-Security-Policy. */
async function inlineScriptHashes() {
  const indexPath = path.join(DIST_DIR, 'index.html');
  const info = await safeStat(indexPath);
  if (!info || !info.isFile()) return [];
  const stamp = `${info.mtimeMs}:${info.size}`;
  if (scriptHashCache.stamp === stamp) return scriptHashCache.hashes;
  const html = await readFile(indexPath, 'utf8');
  const hashes = [];
  const pattern = /<script(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = pattern.exec(html))) {
    if (match[1].trim()) hashes.push(createHash('sha256').update(match[1], 'utf8').digest('base64'));
  }
  scriptHashCache = { stamp, hashes };
  return hashes;
}

function pageCsp(hashes) {
  return [
    "default-src 'self'",
    `script-src 'self'${hashes.map((hash) => ` 'sha256-${hash}'`).join('')}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self'",
    "media-src 'self' blob:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');
}

export async function serveStatic(req, res, url) {
  const method = req.method || 'GET';
  if (method !== 'GET' && method !== 'HEAD') return sendText(res, 405, 'Method not allowed');

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return sendText(res, 400, 'Bad request');
  }
  if (pathname.includes('\0')) return sendText(res, 400, 'Bad request');

  let filePath = path.normalize(path.join(DIST_DIR, pathname));
  if (filePath !== DIST_DIR && !filePath.startsWith(DIST_DIR + path.sep)) return sendText(res, 403, 'Forbidden');

  let info = await safeStat(filePath);
  let spaFallback = false;
  if (!info || !info.isFile()) {
    if (path.extname(pathname) !== '') return sendText(res, 404, 'Not found');
    filePath = path.join(DIST_DIR, 'index.html');
    info = await safeStat(filePath);
    spaFallback = true;
    if (!info || !info.isFile()) return sendText(res, 503, 'The site is not built yet. Run "npm run build" first.');
  }

  const extension = path.extname(filePath).toLowerCase();
  const type = MIME.get(extension) || 'application/octet-stream';
  const headers = {
    ...SECURITY_HEADERS,
    'Content-Type': type,
    'Cache-Control': spaFallback || extension === '.html' ? 'no-cache' : pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=86400',
  };
  if (extension === '.html') headers['Content-Security-Policy'] = pageCsp(await inlineScriptHashes());

  const compressible = /^(text\/|application\/javascript|application\/json|image\/svg\+xml)/.test(type);
  if (compressible && /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))) {
    const cacheKey = `${filePath}:${info.mtimeMs}:${info.size}`;
    let compressed = gzipCache.get(cacheKey);
    if (!compressed) {
      compressed = await gzipAsync(await readFile(filePath));
      gzipCache.set(cacheKey, compressed);
      if (gzipCache.size > 64) gzipCache.delete(gzipCache.keys().next().value);
    }
    res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding', 'Content-Length': compressed.length });
    res.end(method === 'HEAD' ? undefined : compressed);
    return;
  }

  res.writeHead(200, { ...headers, ...(compressible ? { Vary: 'Accept-Encoding' } : {}), 'Content-Length': info.size });
  if (method === 'HEAD') {
    res.end();
    return;
  }
  createReadStream(filePath)
    .on('error', () => res.destroy())
    .pipe(res);
}
