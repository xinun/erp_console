'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAtlassianAuth } from '@/hooks/useAtlassianAuth';
import type { InfoItem } from '@/lib/info-server';

const errorMessages: Record<string, string> = {
  not_authenticated: 'Confluence 연결이 만료되었습니다. 통합검색의 연결 관리에서 다시 연결해 주세요.',
  forbidden: '연결한 계정에서 허용된 회사 이메일을 확인할 수 없습니다.',
  not_configured: 'INFO 조회가 아직 설정되지 않았습니다.',
  atlassian_unavailable: 'Atlassian 계정을 확인할 수 없습니다.',
  info_unavailable: '업무 자료를 불러올 수 없습니다.',
};

type Result = { items: InfoItem[] } | { error: string };

function InfoTable({ items }: { items: InfoItem[] }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const categories = [...new Set(items.map((item) => item.category).filter(Boolean))];
  const searchText = query.trim().toLocaleLowerCase();
  const rows = items.filter((item) => (!category || item.category === category) &&
    [item.title, item.category, item.note, item.url].some((value) => value?.toLocaleLowerCase().includes(searchText)));

  return (
    <section className="overflow-hidden rounded-lg border border-gray-200 bg-white" aria-label="업무 자료 목록">
      <div className="flex flex-wrap items-end gap-3 border-b border-gray-200 p-4">
        <label className="min-w-40 flex-1 text-sm text-slate-700">
          자료 검색
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
            className="mt-1 block h-10 w-full rounded-md border border-gray-200 bg-white px-3" />
        </label>
        <label className="text-sm text-slate-700">
          분류
          <select value={category} onChange={(event) => setCategory(event.target.value)}
            className="mt-1 block h-10 max-w-48 rounded-md border border-gray-200 bg-white px-3">
            <option value="">전체</option>
            {categories.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
        <p className="pb-2 text-sm tabular-nums text-slate-600" aria-live="polite">{rows.length}건</p>
      </div>
      {rows.length ? (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="업무 자료 표">
          <table className="w-full min-w-lg text-left text-sm">
            <caption className="sr-only">업무 자료 검색 결과</caption>
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                {['종류', '분류', '링크', '텍스트'].map((name) => <th key={name} scope="col" className="px-4 py-3 font-medium">{name}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ id, title, category, url, note }) => (
                <tr key={id} className="border-t border-gray-200 align-top hover:bg-slate-50">
                  <th scope="row" className="w-1/4 px-4 py-3 font-medium wrap-anywhere">{title}</th>
                  <td className="px-4 py-3">
                    {category ? <span className="rounded bg-slate-100 px-2 py-1 text-xs">{category}</span> : '—'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    {url ? <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`${title} 링크 새 탭에서 열기`} className="underline underline-offset-4">열기 ↗</a> : '—'}
                  </td>
                  <td className="w-1/2 px-4 py-3 whitespace-pre-wrap wrap-anywhere text-slate-600">{note || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="p-6 text-sm text-slate-600">{items.length ? '검색 조건에 맞는 업무 자료가 없습니다.' : '등록된 업무 자료가 없습니다.'}</p>}
    </section>
  );
}

function AuthorizedDirectory({ token }: { token: string }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ token: string; attempt: number; value: Result } | null>(null);
  const current = result?.token === token && result.attempt === attempt ? result.value : null;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      let value: Result;
      try {
        const response = await fetch('/api/info', {
          headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: controller.signal,
        });
        const payload = await response.json();
        value = response.ok && Array.isArray(payload?.items)
          ? { items: payload.items } : { error: typeof payload?.error === 'string' ? payload.error : 'info_unavailable' };
      } catch {
        value = { error: 'info_unavailable' };
      }
      if (!controller.signal.aborted) setResult({ token, attempt, value });
    }
    void load();
    return () => controller.abort();
  }, [token, attempt]);

  if (!current) return <p role="status" className="text-slate-600">회사 이메일을 확인하고 있습니다.</p>;
  if ('items' in current) return <InfoTable items={current.items} />;
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4 sm:p-6">
      <p role="alert">{errorMessages[current.error] ?? errorMessages.info_unavailable}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href="/search" className="utility-button">통합검색으로 이동</Link>
        <button type="button" className="utility-button" onClick={() => setAttempt((value) => value + 1)}>다시 시도</button>
      </div>
    </div>
  );
}

export function InfoDirectory() {
  const { ready, getConnections } = useAtlassianAuth();
  const [selectedId, setSelectedId] = useState('');
  const connections = getConnections('workspace').filter((item) => !item.products || item.products.includes('confluence'));
  const connection = connections.find((item) => item.id === selectedId) ?? connections[0];

  if (!ready) return <p role="status" className="text-slate-600">Confluence 연결을 확인하고 있습니다.</p>;
  if (connection) return (
    <>
      {connections.length > 1 && (
        <label className="mb-4 flex flex-wrap items-center gap-2 text-sm text-slate-700">
          Confluence 연결
          <select value={connection.id} onChange={(event) => setSelectedId(event.target.value)}
            className="h-10 max-w-full rounded-md border border-gray-200 bg-white px-3">
            {connections.map((item) => (
              <option key={item.id} value={item.id}>{item.label} · {item.user?.email || item.resource.name}</option>
            ))}
          </select>
        </label>
      )}
      <AuthorizedDirectory key={connection.id} token={connection.accessToken} />
    </>
  );
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4 sm:p-6">
      <p>INFO를 보려면 회사 Confluence 계정을 연결해야 합니다.</p>
      <p className="mt-1 text-sm text-slate-600">통합검색의 연결 관리에서 Confluence를 연결한 뒤 다시 열어 주세요.</p>
      <Link href="/search" className="utility-button mt-3">통합검색으로 이동</Link>
    </div>
  );
}
