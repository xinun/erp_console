import type { SearchResult } from './types';

export type AiProvider = 'codex' | 'ollama' | 'openai';
export type AiAnswer = { summary: string; references: SearchResult[] };
export class AiError extends Error {
  constructor(public status: number) {
    const messages: Record<number, string> = {
      400: '질문이나 발췌문이 너무 깁니다. 질문을 줄여 주세요.',
      401: 'Google 연결이 만료되었습니다. Google 계정을 다시 연결해 주세요.',
      403: '이 계정에는 AI 검색 권한이 없습니다.',
      409: 'AI 제공자가 변경되었습니다. 전송 대상을 확인하고 다시 검색해 주세요.',
      429: 'AI 서버가 사용 중이거나 요청 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.',
      0: 'AI 서버에 연결할 수 없습니다. 사내망 또는 VPN과 브라우저의 로컬 네트워크 권한을 확인해 주세요.',
    };
    super(messages[status] ?? 'AI 응답을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.');
  }
}

export const aiConfigured = Boolean(process.env.NEXT_PUBLIC_AI_SEARCH_URL);

async function request(path: string, token: string, signal: AbortSignal, body?: object) {
  try {
    const base = new URL(process.env.NEXT_PUBLIC_AI_SEARCH_URL!);
    if (base.protocol !== 'https:' && !(base.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(base.hostname))) {
      throw new AiError(0);
    }
    const response = await fetch(new URL(path, base.origin), {
      method: body ? 'POST' : 'GET',
      credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
      headers: { Authorization: 'Bearer ' + token, ...(body && { 'Content-Type': 'application/json' }) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.any([signal, AbortSignal.timeout(body ? 105000 : 11000)]),
    });
    if (!response.ok) throw new AiError(response.status);
    return await response.json();
  } catch (error) {
    if (error instanceof AiError) throw error;
    throw new AiError(0);
  }
}

export async function checkAiAccess(token: string, signal: AbortSignal): Promise<AiProvider> {
  const { provider } = await request('/v1/capabilities', token, signal);
  if (!['codex', 'ollama', 'openai'].includes(provider)) throw new AiError(502);
  return provider;
}

export async function generateKeywords(question: string, provider: AiProvider, token: string, signal: AbortSignal): Promise<string> {
  if (question.length > 400) throw new AiError(400);
  const { keywords } = await request('/v1/keywords', token, signal, { question, provider });
  if (typeof keywords !== 'string' || !keywords.trim() || keywords.length > 100) throw new AiError(502);
  return keywords;
}

export async function summarizeResults(
  question: string, results: SearchResult[], provider: AiProvider, token: string, signal: AbortSignal
): Promise<AiAnswer> {
  const candidates = [...results].sort((a, b) => (b.relevanceScore ?? 0) - (a.relevanceScore ?? 0)).slice(0, 8);
  // Keep URLs, service credentials, full documents and comments out of the model request.
  const items = candidates.map(result => ({
    source: result.source,
    title: (result.title.trim() || result.source).slice(0, 100),
    excerpt: result.snippet.trim().slice(0, 360),
  }));
  const { summary, references } = await request('/v1/summary', token, signal, { question, items, provider });
  if (typeof summary !== 'string' || !Array.isArray(references) ||
      references.some(n => !Number.isInteger(n) || n < 1 || n > candidates.length)) throw new AiError(502);
  return { summary, references: references.map(n => candidates[n - 1]) };
}
