'use client';

import { useEffect, useState } from 'react';
import { aiConfigured, AiError, checkAiAccess, type AiProvider } from '@/lib/ai-search-client';
import type { GoogleAuthState } from './useGoogleAuth';

export function useAiAccess({ connected, email, getToken }: GoogleAuthState) {
  const [version, setVersion] = useState(0);
  const [access, setAccess] = useState<{
    account: string; provider?: AiProvider; error?: string; version: number;
  }>();
  const enabled = aiConfigured && connected;
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const token = getToken();
    if (!token) return;
    checkAiAccess(token, controller.signal).then(provider => {
      if (!controller.signal.aborted) setAccess({ account: email, provider, version });
    }).catch(error => {
      if (!controller.signal.aborted) setAccess({
        account: email, version,
        error: error instanceof AiError && error.status !== 403 ? error.message : undefined,
      });
    });
    return () => controller.abort();
  }, [enabled, email, getToken, version]);

  const current = enabled && access?.account === email && access.version === version ? access : undefined;
  return { ...current, retry: () => setVersion(v => v + 1) };
}
