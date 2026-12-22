import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { createService } from '../services/internal-ai-search/server.mjs';
import { createModel } from '../services/internal-ai-search/model.mjs';

const config = {
  ERP_ORIGIN: 'https://erp.example', GOOGLE_CLIENT_ID: 'client',
  AI_ALLOWED_EMAILS: 'allowed@example.com', AI_PROVIDER: 'codex',
};
const question = '로그인 오류의 원인은?';
const post = { question, provider: 'codex' };

async function fixture(t) {
  const calls = [];
  const identity = { id: 'one', email: 'Allowed@example.com', verified_email: true, hd: 'example.com' };
  const info = { aud: 'client', expires_in: 60, sub: 'one' };
  const google = async (url, options) => {
    assert.equal(options.headers.Authorization, 'Bearer sample');
    assert.equal(options.redirect, 'error');
    if (url === 'https://oauth2.googleapis.com/tokeninfo') {
      assert.equal(options.method, 'POST');
      return Response.json(info);
    }
    assert.equal(url, 'https://www.googleapis.com/oauth2/v2/userinfo');
    return Response.json(identity);
  };
  const worker = { output: '{"keywords":"로그인 오류"}' };
  const server = createService(config, async (instructions, input) => {
    calls.push(JSON.parse(input));
    return worker.output;
  }, google);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.close(); server.closeAllConnections(); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const call = (path, body, headers = {}, method = body ? 'POST' : 'GET') => fetch(base + path, {
    method, headers: { Origin: config.ERP_ORIGIN, Authorization: 'Bearer sample', 'Content-Type': 'application/json', ...headers },
    body: body && JSON.stringify(body),
  });
  return { calls, identity, info, call, worker, base };
}

test('empty lists, wildcard emails, multiple Codex users and unsafe origins fail closed', () => {
  for (const AI_ALLOWED_EMAILS of ['', '*', '*@example.com', 'one@example.com,two@example.com']) {
    assert.throws(() => createService({ ...config, AI_ALLOWED_EMAILS }));
  }
  assert.throws(() => createService({ ...config, ERP_ORIGIN: 'http://erp.example' }));
  assert.throws(() => createService({ ...config, GOOGLE_CLIENT_ID: '' }));
});

test('CORS preflight is restricted, health is public, private operations require authentication', async t => {
  const { call, calls } = await fixture(t);
  const preflight = await call('/v1/keywords', null, { Authorization: '', 'Access-Control-Request-Private-Network': 'true' }, 'OPTIONS');
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), config.ERP_ORIGIN);
  assert.equal(preflight.headers.get('Access-Control-Allow-Private-Network'), 'true');
  assert.equal((await call('/healthz', null, { Authorization: '' })).status, 200);
  assert.equal((await call('/v1/capabilities', null, { Origin: 'https://other.example' })).status, 403);
  assert.equal((await call('/v1/capabilities', null, { Authorization: '' })).status, 401);
  assert.equal((await call('/v1/keywords', post, { Authorization: '' })).status, 401);
  assert.equal((await call('/v1/summary', post, { Authorization: '' })).status, 401);
  assert.equal(calls.length, 0);
});

test('audience, expiry, verified Google identity and allowlist are checked on every request', async t => {
  const { call, identity, info, calls } = await fixture(t);
  assert.deepEqual(await (await call('/v1/capabilities')).json(), { provider: 'codex' });
  info.aud = 'foreign';
  assert.equal((await call('/v1/keywords', post)).status, 401);
  info.aud = 'client';
  info.expires_in = 0;
  assert.equal((await call('/v1/keywords', post)).status, 401);
  info.expires_in = 60;
  for (const changes of [{ verified_email: false }, { id: 'other' }, { hd: '' }, { email: 'other@example.com' }]) {
    const original = { ...identity };
    Object.assign(identity, changes);
    for (const path of ['/v1/keywords', '/v1/summary']) {
      assert.equal((await call(path, { ...post, email: config.AI_ALLOWED_EMAILS })).status, 403);
    }
    Object.assign(identity, original);
  }
  assert.equal(calls.length, 0);
});

test('input and model outputs are bounded, provider changes and invented references are rejected', async t => {
  const { call, worker, calls } = await fixture(t);
  assert.equal((await call('/v1/keywords', { ...post, provider: 'ollama' })).status, 409);
  assert.equal((await call('/v1/keywords', { ...post, question: 'x'.repeat(401) })).status, 400);
  assert.equal((await call('/v1/summary', { ...post, items: Array(9).fill({}) })).status, 400);
  assert.equal(calls.length, 0);
  worker.output = '{"keywords":"from:other"}';
  assert.equal((await call('/v1/keywords', post)).status, 502);
  worker.output = '{"summary":"fabrication","references":[2]}';
  const data = { ...post, items: [{ title: 'title', source: 'drive', excerpt: '', token: 'private' }] };
  assert.equal((await call('/v1/summary', data)).status, 502);
  worker.output = '{"summary":"OK","references":[1,1],"url":"https://other.example"}';
  assert.deepEqual(await (await call('/v1/summary', data)).json(), { summary: 'OK', references: [1] });
  assert.deepEqual(calls.at(-1).items, [{ number: 1, source: 'drive', title: 'title', excerpt: '' }]);
});

test('rate limit and concurrent work limit apply before inference', async t => {
  const { call, worker, calls } = await fixture(t);
  let release;
  worker.output = new Promise(resolve => { release = resolve; });
  const first = call('/v1/keywords', post);
  for (let i = 0; !calls.length && i < 200; i++) await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal(calls.length, 1);
  assert.equal((await call('/v1/keywords', post)).status, 429);
  release('{"keywords":"로그인"}');
  assert.equal((await first).status, 200);
  for (let i = 0; i < 11; i++) assert.equal((await call('/v1/keywords', post)).status, 200);
  assert.equal((await call('/v1/keywords', post)).status, 429);
});

test('browser module → real local HTTP service → stub model keeps only top eight excerpts and maps sources', async t => {
  const { base, calls, worker } = await fixture(t);
  const client = {};
  vm.runInNewContext(ts.transpileModule(readFileSync('src/lib/ai-search-client.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports: client, process: { env: { NEXT_PUBLIC_AI_SEARCH_URL: base } }, URL, fetch, AbortSignal });
  const signal = AbortSignal.timeout(3000);
  const provider = await client.checkAiAccess('sample', signal);
  assert.equal(await client.generateKeywords(question, provider, 'sample', signal), '로그인 오류');
  worker.output = '{"summary":"결과","references":[2,1]}';
  const results = Array.from({ length: 10 }, (_, i) => ({
    source: 'jira', title: 'issue ' + i, snippet: 'x'.repeat(600), relevanceScore: i,
    author: 'private', content: 'private', url: 'private', comments: ['private'],
  }));
  const answer = await client.summarizeResults(question, results, provider, 'sample', signal);
  assert.equal(answer.references[0], results[8]);
  assert.equal(answer.references[1], results[9]);
  assert.equal(calls[1].items.length, 8);
  assert.equal(calls[1].items[0].excerpt.length, 360);
  assert.doesNotMatch(JSON.stringify(calls), /private|sample|example.com/);
});

test('Ollama and Responses adapters use explicit model settings and return plain model text', async () => {
  for (const provider of ['ollama', 'openai']) {
    const model = createModel({
      AI_PROVIDER: provider, AI_MODEL: 'model', OLLAMA_URL: 'http://127.0.0.1:11434/api/chat',
      OPENAI_API_KEY: 'openai-key', OLLAMA_API_KEY: 'ollama-key',
    }, async (url, options) => {
      assert.equal(options.headers.Authorization, 'Bearer ' + provider + '-key');
      assert.equal(options.redirect, 'error');
      assert.equal(JSON.parse(options.body).model, 'model');
      return Response.json(provider === 'ollama' ? { message: { content: 'answer' } } :
        { output: [{ type: 'message', content: [{ type: 'output_text', text: 'answer' }] }] });
    });
    assert.equal(await model('instructions', 'prompt', AbortSignal.timeout(1000)), 'answer');
  }
});
