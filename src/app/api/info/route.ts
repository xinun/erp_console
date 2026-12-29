import { checkInfoAccess, getInfoConfig, readSharedInfo } from '@/lib/info-server';

const headers = { 'Cache-Control': 'private, no-store', Vary: 'Authorization' };

function errorResponse(error: string, status: number) {
  return Response.json({ error }, { status, headers });
}

export async function GET(request: Request) {
  const config = getInfoConfig();
  if (!config) return errorResponse('not_configured', 503);

  const authorization = request.headers.get('authorization') ?? '';
  const token = authorization.match(/^Bearer ([A-Za-z0-9._~+/=-]{1,8192})$/i)?.[1];
  if (!token) return errorResponse('not_authenticated', 401);

  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(15_000)]);
  try {
    const access = await checkInfoAccess(config, token, signal);
    if (access === 'expired') return errorResponse('not_authenticated', 401);
    if (access === 'denied') return errorResponse('forbidden', 403);
  } catch {
    return errorResponse('confluence_unavailable', 502);
  }

  try {
    return Response.json({ items: await readSharedInfo(config, signal) }, { headers });
  } catch {
    return errorResponse('info_unavailable', 502);
  }
}
