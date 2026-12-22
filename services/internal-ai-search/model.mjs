import { execFile } from 'node:child_process';
import { tmpdir } from 'node:os';
import { mkdtemp, rmdir } from 'node:fs/promises';
import { join } from 'node:path';

// Private, single-user Linux worker. Neither prompts nor service credentials go on the command line.
async function codex(instructions, input, signal) {
  const cwd = await mkdtemp(join(tmpdir(), 'erp-ai-'));
  try {
    return await new Promise((resolve, reject) => {
      const child = execFile('codex', [
        'exec', '--ephemeral', '--skip-git-repo-check', '--ignore-user-config',
        '--sandbox', 'read-only', '-c', 'features.shell_tool=false',
        '-c', 'features.multi_agent=false', '-c', 'web_search="disabled"',
        '-c', 'approval_policy="never"', '-',
      ], {
        cwd, signal, timeout: 90000, maxBuffer: 256 * 1024,
        env: { HOME: process.env.HOME, PATH: process.env.PATH, LANG: 'C.UTF-8' },
      }, (err, output) => err ? reject(new Error('codex failed')) : resolve(output));
      child.stdin.on('error', reject);
      child.stdin.end(instructions + '\n' + input);
    });
  } finally {
    await rmdir(cwd).catch(() => {});
  }
}

export function createModel(env, fetcher = fetch) {
  if (env.AI_PROVIDER === 'codex') return codex;
  const local = env.AI_PROVIDER === 'ollama';
  if (!local && env.AI_PROVIDER !== 'openai') throw new Error('Set AI_PROVIDER');
  if (!env.AI_MODEL || (!local && !env.OPENAI_API_KEY)) throw new Error('Missing model configuration');
  const endpoint = local ? new URL(env.OLLAMA_URL) : new URL('https://api.openai.com/v1/responses');
  if (endpoint.protocol !== 'https:' && !(endpoint.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(endpoint.hostname))) {
    throw new Error('Use HTTPS or a loopback model endpoint');
  }
  const key = local ? env.OLLAMA_API_KEY : env.OPENAI_API_KEY;
  return async (instructions, input, signal) => {
    const body = local ? {
      model: env.AI_MODEL, stream: false, think: false, format: 'json',
      messages: [{ role: 'system', content: instructions }, { role: 'user', content: input }],
    } : {
      model: env.AI_MODEL, store: false, instructions, input,
      text: { format: { type: 'json_object' } }, max_output_tokens: 1500,
    };
    const response = await fetcher(endpoint, {
      method: 'POST', signal, redirect: 'error',
      headers: { 'Content-Type': 'application/json', ...(key && { Authorization: 'Bearer ' + key }) },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error('Model unavailable');
    const data = await response.json();
    return local ? data.message?.content : data.output?.find(item => item.type === 'message')
      ?.content?.find(item => item.type === 'output_text')?.text;
  };
}
