#!/usr/bin/env node
/**
 * LumaLoop website server entry.
 *
 * Serves the built site in dist/ and the optional account API.
 * Storage, HTTP helpers, the API, and static files live in server/ modules.
 */
import { createServer } from 'node:http';
import { forwardedAddress } from './server/address.mjs';
import { handleApi } from './server/api.mjs';
import { sendJson, sendText } from './server/http.mjs';
import { serveStatic } from './server/static.mjs';
import { createStore } from './server/storage.mjs';

const PORT = Number(process.env.PORT) || 3000;

const store = await createStore();
const pendingSignIns = new Map();

const server = createServer((req, res) => {
  (async () => {
    let url;
    try {
      url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    } catch {
      return sendText(res, 400, 'Bad request');
    }
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url, store, pendingSignIns);
      return;
    }
    const moved = forwardedAddress(req, url);
    if (moved) {
      // Temporary for now: browsers remember a permanent redirect.
      res.writeHead(302, { Location: moved, 'Cache-Control': 'no-store' });
      res.end();
      return;
    }
    await serveStatic(req, res, url);
  })().catch((error) => {
    console.error('Request failed:', error);
    if (!res.headersSent) sendJson(res, 500, { error: 'Something went wrong.' });
    else res.destroy();
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`LumaLoop site listening on port ${PORT}.`);
});

function shutdown() {
  server.close(() => {
    Promise.resolve(store.close?.())
      .catch(() => {})
      .finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
