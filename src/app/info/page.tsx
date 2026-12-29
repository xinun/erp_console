import type { Metadata } from 'next';
import Link from 'next/link';
import { getInfoConfig } from '@/lib/info-server';
import { InfoDirectory } from './info-directory';

export const metadata: Metadata = { title: 'INFO | ERP Console' };
export const dynamic = 'force-dynamic';

export default function InfoPage() {
  const config = getInfoConfig();

  return (
    <div className="search-workspace min-h-full">
      <header className="workspace-header">
        <div className="workspace-header-inner">
          <div className="workspace-brand">INFO</div>
          <Link href="/search" className="utility-button">통합검색</Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
        <h1 className="mb-6 text-2xl font-semibold">업무 자료</h1>
        {config ? <InfoDirectory cloudId={config.cloudId} /> : (
          <p className="rounded-lg border border-gray-200 bg-white px-4 py-6 text-slate-600">INFO 조회가 아직 설정되지 않았습니다.</p>
        )}
      </main>
    </div>
  );
}
