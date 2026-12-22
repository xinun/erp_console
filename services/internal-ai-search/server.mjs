import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { createModel } from './model.mjs';
import { authorize, prepare, parseOutput, RequestError } from './search.mjs';

async function readBody(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw new RequestError(415);
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 24576) throw new RequestError(413);
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    throw new RequestError(400);
  }
}

export function createService(env, model = createModel(env), googleFetch = fetch) {
  const origin = new URL(env.ERP_ORIGIN);
  const allowed = new Set((env.AI_ALLOWED_EMAILS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
  if (!env.GOOGLE_CLIENT_ID || !allowed.size || [...allowed].some(e => !/^[^@\s*]+@[^@\s*]+$/.test(e)) ||
      (env.AI_PROVIDER === 'codex' && allowed.size !== 1)) throw new Error('Invalid Google access configuration');
  if (origin.origin !== env.ERP_ORIGIN ||
      (origin.protocol !== 'https:' && !(origin.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(origin.hostname)))) {
    throw new Error('Set ERP_ORIGIN to the exact HTTPS origin');
  }
  const usage = new Map();
  let active = false;
  return createServer({ requestTimeout: 15000, headersTimeout: 10000 }, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Vary', 'Origin');
    function send(status, body) {
      if (res.destroyed) return;
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(body));
    }

    if (req.headers.origin && req.headers.origin !== origin.origin) return send(403, {});
    if (req.headers.origin === origin.origin) {
      res.setHeader('Access-Control-Allow-Origin', origin.origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      if (req.headers['access-control-request-private-network'] === 'true') {
        res.setHeader('Access-Control-Allow-Private-Network', 'true');
      }
    }
    const path = req.url;
    const readOnly = path === '/healthz' || path === '/v1/capabilities';
    if (!readOnly && path !== '/v1/keywords' && path !== '/v1/summary') return send(404, {});
    if (req.method === 'OPTIONS') return send(204);
    if (req.method !== (readOnly ? 'GET' : 'POST')) return send(405, {});
    if (path === '/healthz') return send(200, { ok: true });

    const disconnect = new AbortController();
    res.on('close', () => disconnect.abort());
    const signal = AbortSignal.any([disconnect.signal, AbortSignal.timeout(100000)]);
    try {
      const authSignal = AbortSignal.any([signal, AbortSignal.timeout(8000)]);
      const email = await authorize(req.headers.authorization || '', env.GOOGLE_CLIENT_ID, allowed, authSignal, googleFetch);
      if (readOnly) return send(200, { provider: env.AI_PROVIDER });

      const body = await readBody(req);
      if (body?.provider !== env.AI_PROVIDER) return send(409, {});
      const job = prepare(path, body);
      const now = Date.now();
      const recent = (usage.get(email) || []).filter(at => now - at < 60000);
      if (active || recent.length >= 12) return send(429, {});
      usage.set(email, [...recent, now]);
      signal.throwIfAborted();
      active = true;
      try {
        const result = await model(job.instructions, job.input, signal);
        send(200, parseOutput(result, job.count));
      } finally {
        active = false;
      }
    } catch (error) {
      send(error instanceof RequestError ? error.status : signal.aborted ? 504 : 502, {});
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createService(process.env).listen(Number(process.env.PORT || 8787), '127.0.0.1');
}
