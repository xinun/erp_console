import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const env = {
  INFO_ALLOWED_EMAIL_DOMAIN: 'company.example',
  INFO_NOTION_DATA_SOURCE_ID: '22222222-2222-4222-8222-222222222222',
  INFO_NOTION_TOKEN: 'notion-test-token',
};

const sharedFields = {
  종류: { type: 'title' }, 분류: { type: 'select' }, 링크: { type: 'url' }, 텍스트: { type: 'rich_text' },
};

function compile(path) {
  return ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
}

const server = compile('src/lib/info-server.ts');
const route = compile('src/app/api/info/route.ts');

function mockPage(id, title, url) {
  return { object: 'page', id, properties: {
    종류: { title: [{ plain_text: title }] }, 분류: { select: { name: '매뉴얼' } },
    링크: { url }, 텍스트: { rich_text: [{ plain_text: '직원용 안내' }] },
    패스워드: { rich_text: [{ plain_text: 'unapproved-test-field' }] },
  } };
}

function fixture({ config = env, accessStatus = 200, profile = { email: 'staff@company.example' },
  fields = sharedFields } = {}) {
  const requests = [];
  const serverExports = {};
  const routeExports = {};
  const fetch = async (input, options) => {
    const url = new URL(input);
    requests.push({ url, options });
    if (url.hostname === 'api.atlassian.com') {
      return Response.json(profile, { status: accessStatus });
    }
    if (url.pathname.endsWith('/query')) {
      const body = JSON.parse(options.body);
      return Response.json(body.start_cursor ? {
        results: [mockPage('two', '참고', 'javascript:void(0)')], has_more: false,
      } : {
        results: [mockPage('one', '가이드', 'https://example.com/guide')], has_more: true, next_cursor: 'cursor',
      });
    }
    return Response.json({ object: 'data_source', properties: fields });
  };
  const context = { Response, URL, URLSearchParams, AbortSignal, fetch, process: { env: config } };
  vm.runInNewContext(server, { ...context, exports: serverExports, require: () => ({}) });
  vm.runInNewContext(route, { ...context, exports: routeExports, require: () => serverExports });
  function request(token, email) {
    return routeExports.GET(new Request('https://erp.example/api/info', {
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(email ? { 'x-user-email': email } : {}) },
    }));
  }
  return { requests, request };
}

test('missing settings and missing authorization cannot trigger upstream calls', async () => {
  const disabled = fixture({ config: {} });
  assert.equal((await disabled.request('test-token')).status, 503);
  assert.equal(disabled.requests.length, 0);
  const enabled = fixture();
  const response = await enabled.request();
  assert.equal(response.status, 401);
  assert.match(response.headers.get('cache-control'), /no-store/);
  assert.equal(enabled.requests.length, 0);
});

test('expired and failed Atlassian requests never reach Notion', async () => {
  for (const [options, expected] of [
    [{ accessStatus: 401 }, 401], [{ accessStatus: 403 }, 403], [{ accessStatus: 429 }, 502],
  ]) {
    const { request, requests } = fixture(options);
    assert.equal((await request('test-token')).status, expected);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url.hostname, 'api.atlassian.com');
  }
});

test('missing and non-matching emails are denied even with a client-supplied company email', async () => {
  for (const profile of [null, {}, { email: 'staff@gmail.com' }, { email: 'staff@othercompany.example' },
    { email: 'staff@sub.company.example' }, { email: 'staff@company.example.outside.test' },
    { email: 'staff@outside.test@company.example' }]) {
    const { request, requests } = fixture({ profile });
    assert.equal((await request('test-token', 'claimed@company.example')).status, 403);
    assert.equal(requests.length, 1);
  }
});

test('an invalid configured domain disables the API', async () => {
  const { request, requests } = fixture({ config: { ...env, INFO_ALLOWED_EMAIL_DOMAIN: '*.company.example' } });
  assert.equal((await request('test-token')).status, 503);
  assert.equal(requests.length, 0);
});

test('a source with any unapproved column is rejected before querying rows', async () => {
  const { request, requests } = fixture({ fields: { ...sharedFields, 패스워드: { type: 'rich_text' } } });
  assert.equal((await request('test-token')).status, 502);
  assert.equal(requests.length, 2);
  assert.equal(requests[1].url.pathname, `/v1/data_sources/${env.INFO_NOTION_DATA_SOURCE_ID}`);
});

test('an authorized request reads all configured pages and returns only permitted fields', async () => {
  const { request, requests } = fixture({ profile: { email: 'staff@COMPANY.Example' } });
  const response = await request('test-token');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(requests.length, 4);
  const [access, schema, firstQuery, secondQuery] = requests;
  assert.equal(access.url.href, 'https://api.atlassian.com/me');
  assert.equal(access.options.headers.Authorization, 'Bearer test-token');
  assert.equal(schema.options.headers.Authorization, 'Bearer notion-test-token');
  assert.deepEqual(firstQuery.url.searchParams.getAll('filter_properties'), Object.keys(sharedFields));
  assert.equal(JSON.parse(secondQuery.options.body).start_cursor, 'cursor');
  assert.ok(requests.every(({ options }) => options.cache === 'no-store' && options.redirect === 'error'));
  assert.deepEqual(await response.json(), { items: [
    { id: 'one', title: '가이드', category: '매뉴얼', url: 'https://example.com/guide', note: '직원용 안내' },
    { id: 'two', title: '참고', category: '매뉴얼', url: null, note: '직원용 안내' },
  ] });
});
