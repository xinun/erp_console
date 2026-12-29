'use client';

import Link from 'next/link';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type {
  SearchResult,
  SearchResponse,
  SearchFilters,
  SearchSource,
  GoogleFileType,
  GoogleSearchArea,
  MattermostThreadMessage,
  MattermostConversationType,
  DateRange,
} from '@/lib/types';
import { useGoogleAuth } from '@/hooks/useGoogleAuth';
import { useAiAccess } from '@/hooks/useAiAccess';
import { AiError, generateKeywords, summarizeResults, type AiAnswer } from '@/lib/ai-search-client';
import { useAtlassianAuth, type AtlassianConnection, type AtlassianProduct } from '@/hooks/useAtlassianAuth';
import { useMattermostAuth } from '@/hooks/useMattermostAuth';

// ─── Types ────────────────────────────────────────────────────────────────────

type DrawerType = 'atlassian' | 'google' | 'mattermost' | null;
type ThemePreference = 'light' | 'dark' | 'system';

const MEET_RECORDER_DOWNLOAD_URL = 'https://github.com/xinun/simple_recording_tool/releases/download/v0.2.1/MeetRecorder.exe';
const AI_DASHBOARD_DOWNLOAD_URL = 'https://github.com/xinun/AI-token-monitoring/releases/download/v0.3.6/AI-Token-0.3.6-windows-x64-setup.exe';


interface MattermostConversationOption {
  id: string;
  label: string;
  team: string;
  type: MattermostConversationType;
  count: number;
}

// ─── Utils ────────────────────────────────────────────────────────────────────

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

function formatFileSize(size?: number): string {
  if (!size || size < 1) return '';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

// ─── Icons ────────────────────────────────────────────────────────────────────

function IconSearch({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className}>
      <circle cx="6.5" cy="6.5" r="4" stroke="currentColor" strokeWidth="1.5" />
      <path d="M11 11L14.5 14.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function ConsoleMark() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3 5h7M3 12h7M3 19h7M10 5l6 7-6 7M16 12h5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconExternalLink() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
      <path d="M2 10L10 2M10 2H5.5M10 2V6.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconClose() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function IconSpinner() {
  return (
    <svg width="15" height="15" viewBox="0 0 15 15" fill="none" className="animate-spin">
      <circle cx="7.5" cy="7.5" r="5.5" stroke="currentColor" opacity="0.2" strokeWidth="2" />
      <path d="M7.5 2a5.5 5.5 0 0 1 5.5 5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function IconChevronRight() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
      <path d="M4.5 2.5L8 6l-3.5 3.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconPlus() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 3.25v9.5M3.25 8h9.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function IconChevronDown({ open = false }: { open?: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
      className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
    >
      <path d="M3.5 5.25 7 8.75l3.5-3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconCheck() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="m2.5 6 2.2 2.2 4.8-4.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconMinusCircle() {
  return (
    <svg width="15" height="15" viewBox="0 0 15 15" fill="none" aria-hidden="true">
      <circle cx="7.5" cy="7.5" r="5.75" stroke="currentColor" strokeWidth="1.25" />
      <path d="M4.75 7.5h5.5" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
    </svg>
  );
}

function IconListLayout() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" strokeLinecap="round" />
    </svg>
  );
}

function IconGridLayout() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" />
    </svg>
  );
}

function IconArrowUp() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="m6 15 6-6 6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconTheme() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.66 6.34l1.41-1.41" strokeLinecap="round" />
    </svg>
  );
}

function IconDownload() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M12 3v12m0 0 4-4m-4 4-4-4M5 20h14" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconService({ type }: { type: NonNullable<DrawerType> }) {
  const iconClass = 'h-4 w-4';
  if (type === 'google') {
    return (
      <svg className={iconClass} viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M2.7 11.2 6.3 4.9h3.45l3.55 6.3-1.7 2.8H4.35L2.7 11.2Z" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" />
        <path d="m6.3 4.9 3.65 6.3M2.7 11.2h7.25" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
      </svg>
    );
  }
  if (type === 'mattermost') {
    return (
      <svg className={iconClass} viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M3 4.25h10v6.5H7.2L4.25 13v-2.25H3v-6.5Z" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" />
        <path d="M5.25 7.5h5.5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg className={iconClass} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M2.75 4.25A1.25 1.25 0 0 1 4 3h3l1 1.25h4A1.25 1.25 0 0 1 13.25 5.5v6.25A1.25 1.25 0 0 1 12 13H4a1.25 1.25 0 0 1-1.25-1.25v-7.5Z" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" />
    </svg>
  );
}

// ─── Source Badge ─────────────────────────────────────────────────────────────

function SourceBadge({ source, fileType }: { source: SearchSource; fileType?: string }) {
  const styles: Record<SearchSource, { label: string }> = {
    jira: { label: 'Jira' },
    jsm: { label: '고객 문의' },
    confluence: { label: 'Confluence' },
    drive: { label: fileType ?? 'Drive' },
    mattermost: { label: 'Mattermost' },
  };
  const s = styles[source];
  return (
    <span
      className="source-label inline-flex items-center gap-1.5 text-xs font-medium"
    >
      <span className={`source-dot source-dot-${source}`} />{s.label}
    </span>
  );
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  const terms = query.trim().split(/\s+/).filter((term) => term.length > 1);
  if (terms.length === 0) return text;
  const pattern = terms
    .sort((a, b) => b.length - a.length)
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
  const parts = text.split(new RegExp(`(${pattern})`, 'gi'));
  const normalizedTerms = new Set(terms.map((term) => term.toLocaleLowerCase()));

  return parts.map((part, index) =>
    normalizedTerms.has(part.toLocaleLowerCase()) ? (
      <mark key={`${part}-${index}`} className="rounded-sm bg-amber-100 px-0.5 text-inherit">
        {part}
      </mark>
    ) : part
  );
}

function ResultScrollTools({
  scrollContainer,
  results,
}: {
  scrollContainer: React.RefObject<HTMLElement | null>;
  results: SearchResult[];
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const [progress, setProgress] = useState(0);
  const [showTopButton, setShowTopButton] = useState(false);

  useEffect(() => {
    const element = scrollContainer.current;
    if (!element) return;
    const update = () => {
      const maxScroll = Math.max(0, element.scrollHeight - element.clientHeight);
      setProgress(maxScroll > 0 ? element.scrollTop / maxScroll : 0);
      setShowTopButton(element.scrollTop > 320);
    };
    update();
    element.addEventListener('scroll', update, { passive: true });
    const resizeObserver = new ResizeObserver(update);
    resizeObserver.observe(element);
    return () => {
      element.removeEventListener('scroll', update);
      resizeObserver.disconnect();
    };
  }, [scrollContainer, results.length]);

  const scrubTo = (clientY: number) => {
    const element = scrollContainer.current;
    const track = trackRef.current;
    if (!element || !track) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
    element.scrollTo({ top: ratio * Math.max(0, element.scrollHeight - element.clientHeight) });
  };

  const serviceLabels: Record<SearchSource, string> = {
    jira: 'Jira',
    confluence: 'Confluence',
    jsm: '고객 문의',
    drive: 'Google Drive',
    mattermost: 'Mattermost',
  };
  const serviceCounts = results.reduce<Partial<Record<SearchSource, number>>>((counts, result) => {
    counts[result.source] = (counts[result.source] ?? 0) + 1;
    return counts;
  }, {});
  const visibleServices = (Object.keys(serviceCounts) as SearchSource[]).filter((source) => serviceCounts[source]);

  const scrollToService = (source: SearchSource) => {
    const element = scrollContainer.current;
    const target = element?.querySelector<HTMLElement>(`[data-result-source="${source}"]`);
    if (!element || !target) return;
    const top = target.getBoundingClientRect().top - element.getBoundingClientRect().top + element.scrollTop - 88;
    element.scrollTo({ top, behavior: 'smooth' });
  };

  return (
    <>
      {results.length > 5 && (
        <div className="result-scroll-tools group fixed right-4 top-1/2 z-20 hidden -translate-y-1/2 items-center xl:flex">
          <span aria-hidden="true" className="absolute right-full top-0 h-full w-5" />
          <div className="pointer-events-none absolute right-full mr-3 w-44 translate-x-2 rounded-xl border border-black/10 bg-white/90 p-2 opacity-0 shadow-xl transition-[opacity,transform] duration-200 group-hover:pointer-events-auto group-hover:translate-x-0 group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:translate-x-0 group-focus-within:opacity-100">
            <div className="mb-1 flex items-center justify-between px-2 py-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-black/40">결과 이동</span>
              <span className="text-[10px] tabular-nums text-black/40">{results.length}</span>
            </div>
            {visibleServices.map((source) => (
              <button
                key={source}
                type="button"
                onClick={() => scrollToService(source)}
                className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left text-xs text-black/65 transition-colors hover:bg-black hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black"
              >
                <span className="font-medium">{serviceLabels[source]}</span>
                <span className="tabular-nums opacity-60">{serviceCounts[source]}</span>
              </button>
            ))}
          </div>
          <div className="scroll-track-shell rounded-full p-3 transition-colors" title="클릭하거나 드래그해 결과 위치 이동">
            <div
              ref={trackRef}
              role="slider"
              tabIndex={0}
              aria-label="검색 결과 위치"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress * 100)}
              onPointerDown={(event) => {
                draggingRef.current = true;
                event.currentTarget.setPointerCapture(event.pointerId);
                scrubTo(event.clientY);
              }}
              onPointerMove={(event) => {
                if (draggingRef.current) scrubTo(event.clientY);
              }}
              onPointerUp={(event) => {
                draggingRef.current = false;
                event.currentTarget.releasePointerCapture(event.pointerId);
              }}
              onPointerCancel={() => { draggingRef.current = false; }}
              onKeyDown={(event) => {
                const element = scrollContainer.current;
                if (!element) return;
                const step = element.clientHeight * 0.75;
                if (event.key === 'ArrowUp') element.scrollBy({ top: -step, behavior: 'smooth' });
                if (event.key === 'ArrowDown') element.scrollBy({ top: step, behavior: 'smooth' });
                if (event.key === 'Home') element.scrollTo({ top: 0, behavior: 'smooth' });
                if (event.key === 'End') element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
              }}
              className="relative h-56 w-1.5 touch-none cursor-ns-resize rounded-full bg-black/10 outline-none transition-colors hover:bg-black/15 focus-visible:ring-2 focus-visible:ring-black/60"
            >
              <span className="pointer-events-none absolute inset-x-0 top-0 rounded-full bg-black/25" style={{ height: `${progress * 100}%` }} />
              <span
                className="pointer-events-none absolute left-1/2 h-5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/80 bg-black shadow-md"
                style={{ top: `${progress * 100}%` }}
              />
            </div>
          </div>
        </div>
      )}
      {showTopButton && (
        <button
          type="button"
          onClick={() => scrollContainer.current?.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-6 right-6 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-lg transition-[opacity,transform] hover:-translate-y-0.5 hover:bg-slate-900 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500"
          aria-label="맨 위로 이동"
          title="맨 위로"
        >
          <IconArrowUp />
        </button>
      )}
    </>
  );
}

// ─── Result Card ──────────────────────────────────────────────────────────────

function ResultCard({
  result,
  query,
  onPreview,
  selected,
}: {
  result: SearchResult;
  query: string;
  onPreview: (result: SearchResult) => void;
  selected: boolean;
}) {
  const [threadExpanded, setThreadExpanded] = useState(false);
  const meta: string[] = [];
  if (result.source === 'jira' || result.source === 'jsm') {
    if (result.key) meta.push(result.key);
    if (result.issueType) meta.push(result.issueType);
    if (result.status) meta.push(result.status);
    if (result.project) meta.push(result.project);
  } else if (result.source === 'confluence') {
    if (result.space) meta.push(result.space);
  } else if (result.source === 'mattermost') {
    if (result.channelName) meta.push(result.channelName);
    if (result.team) meta.push(result.team);
  }
  if (result.author && result.source !== 'mattermost') meta.push(result.author);
  if (result.date) meta.push(formatDate(result.date));

  const openPreview = () => onPreview(result);
  const visibleThreadMessages = threadExpanded ? result.threadMessages : result.threadMessages?.slice(0, 1);

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={openPreview}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openPreview();
        }
      }}
      className={`result-row group h-full cursor-pointer border-b border-[var(--border)] py-5 px-2 transition-colors ${selected ? 'is-selected' : ''}`}
      aria-label={`${result.title} 미리보기`}
      data-result-source={result.source}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="block w-full text-left">
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <SourceBadge source={result.source} fileType={result.fileType} />
              {result.resultKind === 'attachment' && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">첨부파일</span>
              )}
              {result.source === 'drive' && result.matchType && (
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  result.matchType === 'title' ? 'bg-slate-100 text-slate-700' : 'bg-emerald-50 text-emerald-700'
                }`}>
                  {result.matchType === 'title' ? '제목 일치' : '본문·메타데이터 일치'}
                </span>
              )}
              {result.threadId && (
                <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-600">
                  스레드 · 검색 일치 {result.threadMatchCount ?? 1}개
                </span>
              )}
              {result.relatedMatch && (
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                  연관 결과 · 유사도 {Math.round((result.similarityScore ?? 0) * 100)}%
                </span>
              )}
            </div>
            <span className="mb-2 block text-base font-semibold leading-snug text-gray-900 transition-colors hover:text-slate-600">
              <HighlightedText text={result.title} query={query} />
            </span>
            {result.source === 'mattermost' && visibleThreadMessages ? (
              <span className="mt-2 block space-y-2 border-l-2 border-rose-100 pl-3">
                {visibleThreadMessages.map((message) => (
                  <span key={message.id} className="block">
                    <span className="mb-0.5 flex items-center gap-2 text-[11px]">
                      <span className="font-semibold text-slate-600">{message.author}</span>
                      <span className="text-slate-400">{formatDate(message.date)}</span>
                    </span>
                    <span className="line-clamp-2 text-sm leading-relaxed text-slate-500">
                      <HighlightedText text={message.message} query={query} />
                    </span>
                  </span>
                ))}
                {result.threadMessages && result.threadMessages.length > 1 && (
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      setThreadExpanded((current) => !current);
                    }}
                    className="block text-[11px] font-semibold text-rose-600 hover:text-rose-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                    aria-expanded={threadExpanded}
                  >
                    {threadExpanded ? '일치 메시지 접기' : `일치 메시지 ${result.threadMessages.length - 1}개 더 보기`}
                  </button>
                )}
              </span>
            ) : result.snippet && (
              <span className="line-clamp-2 text-sm leading-relaxed text-gray-500">
                <HighlightedText text={result.snippet} query={query} />
              </span>
            )}
            {meta.length > 0 && (
              <span className="mt-2 flex flex-wrap items-center">
                {meta.map((m, i) => (
                  <span key={i} className="whitespace-nowrap text-xs text-gray-400">
                    {i > 0 && <span className="mx-1.5">·</span>}
                    {m}
                  </span>
                ))}
              </span>
            )}
            {result.resultKind === 'attachment' && result.fileSize ? (
              <span className="mt-2 block text-[11px] text-slate-400">{formatFileSize(result.fileSize)}</span>
            ) : null}
          </div>
        </div>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            openPreview();
          }}
          className="preview-action mt-0.5 flex flex-shrink-0 items-center gap-1 text-xs"
        >
          미리보기 <IconChevronRight />
        </button>
      </div>
    </article>
  );
}

function ResultPreview({
  result,
  query,
  mattermostToken,
  onClose,
}: {
  result: SearchResult;
  query: string;
  mattermostToken?: string | null;
  onClose: () => void;
}) {
  const isJira = result.source === 'jira' || result.source === 'jsm';
  const isMattermost = result.source === 'mattermost';
  const [threadMessages, setThreadMessages] = useState<MattermostThreadMessage[]>(result.threadMessages ?? []);
  const [threadLoading, setThreadLoading] = useState(Boolean(isMattermost && result.threadId && mattermostToken));
  const [threadError, setThreadError] = useState('');
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    panel?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab' || !panel) return;
      const elements = Array.from(panel.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex="0"]')).filter(element => element.getClientRects().length > 0);
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (!first) { event.preventDefault(); return; }
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => { document.removeEventListener('keydown', handleKey); previousFocus?.focus(); };
  }, [onClose]);

  useEffect(() => {
    if (!isMattermost || !result.threadId || !mattermostToken) return;
    const controller = new AbortController();
    fetch(`/api/mattermost/thread?${new URLSearchParams({ postId: result.threadId })}`, {
      headers: { 'x-mattermost-token': mattermostToken },
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? '스레드를 불러오지 못했습니다.');
        setThreadMessages(data.messages as MattermostThreadMessage[]);
        setThreadError('');
      })
      .catch((error) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setThreadError(error instanceof Error ? error.message : '스레드를 불러오지 못했습니다.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setThreadLoading(false);
      });
    return () => controller.abort();
  }, [isMattermost, mattermostToken, result.threadId]);

  return (
    <div className="preview-overlay fixed inset-0 z-[70] flex items-center justify-center p-3 lg:justify-end lg:p-0">
      <button
        type="button"
        aria-label="미리보기 닫기"
        onClick={onClose}
        className="absolute inset-0 bg-slate-950/20"
      />
      <section
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="result-preview-title"
        className="preview-panel relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-xl lg:h-full lg:max-h-full lg:max-w-[780px] lg:rounded-none"
      >
        <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0 flex-1">
            <SourceBadge source={result.source} fileType={result.fileType} />
            <a href={result.url} target="_blank" rel="noopener noreferrer" className="group/title mt-2 flex w-fit items-center gap-2">
              <h2 id="result-preview-title" className="text-base font-semibold leading-snug text-slate-900 group-hover/title:text-blue-600">
                <HighlightedText text={result.title} query={query} />
              </h2>
              <span className="text-slate-300 opacity-0 transition-opacity group-hover/title:opacity-100"><IconExternalLink /></span>
            </a>
            <p className="mt-1 text-xs text-slate-400">
              {[result.key, result.channelName, result.project, result.space, result.team, result.author, result.date ? formatDate(result.date) : '']
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="닫기"
          >
            <IconClose />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {isJira ? (
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
              <div className="min-w-0 space-y-7">
                <section>
                  <h3 className="mb-3 text-sm font-semibold text-slate-900">설명</h3>
                  <a
                    href={result.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-xl border border-transparent bg-slate-50 px-4 py-4 transition-colors hover:border-blue-200 hover:bg-blue-50/40"
                  >
                    {(result.content || result.snippet) ? (
                      <p className="whitespace-pre-wrap text-sm leading-7 text-slate-700">
                        <HighlightedText text={result.content || result.snippet} query={query} />
                      </p>
                    ) : (
                      <p className="text-sm text-slate-400">등록된 설명이 없습니다.</p>
                    )}
                    <span className="mt-3 flex items-center gap-1 text-xs font-medium text-blue-600">Jira에서 전체 내용 보기 <IconExternalLink /></span>
                  </a>
                </section>

                <section>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold text-slate-900">활동 · 댓글</h3>
                    <span className="text-xs text-slate-400">{result.commentsTotal ?? 0}개</span>
                  </div>
                  {result.comments && result.comments.length > 0 ? (
                    <div className="space-y-4">
                      {result.comments.map((comment) => (
                        <article key={comment.id} className="flex gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-700">{comment.author.slice(0, 1)}</span>
                          <div className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3">
                            <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="text-xs font-semibold text-slate-800">{comment.author}</span>
                              <span className="text-[11px] text-slate-400">{formatDate(comment.created)}</span>
                            </div>
                            <p className="whitespace-pre-wrap text-sm leading-6 text-slate-600">
                              <HighlightedText text={comment.body} query={query} />
                            </p>
                          </div>
                        </article>
                      ))}
                      {(result.commentsTotal ?? 0) > result.comments.length && (
                        <a href={result.url} target="_blank" rel="noopener noreferrer" className="block text-center text-xs font-medium text-blue-600 hover:underline">
                          나머지 댓글은 Jira에서 보기
                        </a>
                      )}
                    </div>
                  ) : (
                    <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-400">표시할 댓글이 없습니다.</p>
                  )}
                </section>
              </div>

              <aside className="h-fit rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <h3 className="mb-4 text-sm font-semibold text-slate-900">세부 정보</h3>
                <dl className="space-y-3 text-xs">
                  {[
                    ['상태', result.status],
                    ['유형', result.issueType],
                    ['프로젝트', result.project],
                    ['담당자', result.author],
                    ['보고자', result.reporter],
                    ['우선순위', result.priority],
                    ['업데이트', result.date ? formatDate(result.date) : ''],
                  ].filter(([, value]) => value).map(([label, value]) => (
                    <div key={label} className="grid grid-cols-[64px_minmax(0,1fr)] gap-2">
                      <dt className="text-slate-400">{label}</dt>
                      <dd className="break-words font-medium text-slate-700">{value}</dd>
                    </div>
                  ))}
                </dl>
                {result.labels && result.labels.length > 0 && (
                  <div className="mt-4 border-t border-slate-200 pt-4">
                    <p className="mb-2 text-xs text-slate-400">레이블</p>
                    <div className="flex flex-wrap gap-1.5">
                      {result.labels.map((label) => <span key={label} className="rounded bg-slate-200 px-2 py-1 text-[11px] text-slate-600">{label}</span>)}
                    </div>
                  </div>
                )}
              </aside>
            </div>
          ) : isMattermost && result.threadId ? (
            <section>
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">전체 스레드</h3>
                  <p className="mt-0.5 text-xs text-slate-400">검색어와 일치한 메시지는 강조해서 표시됩니다.</p>
                </div>
                <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-600">{threadMessages.length}개 메시지</span>
              </div>
              {threadLoading && threadMessages.length === 0 ? (
                <div className="space-y-3">
                  {[0, 1, 2].map((item) => <div key={item} className="h-20 rounded-xl bg-slate-100" />)}
                </div>
              ) : (
                <div className="relative space-y-3 before:absolute before:bottom-5 before:left-4 before:top-5 before:w-px before:bg-slate-200">
                  {threadMessages.map((message, index) => (
                    <article key={message.id} className="relative flex gap-3">
                      <span className={`z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${index === 0 ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>
                        {message.author.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3">
                        <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-xs font-semibold text-slate-800">{message.author}</span>
                          <span className="text-[11px] text-slate-400">{formatDate(message.date)}</span>
                          {index === 0 && <span className="text-[10px] font-medium text-rose-500">스레드 시작</span>}
                        </div>
                        <p className="whitespace-pre-wrap text-sm leading-6 text-slate-600">
                          <HighlightedText text={message.message} query={query} />
                        </p>
                      </div>
                    </article>
                  ))}
                </div>
              )}
              {threadError && (
                <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">{threadError} 검색에 일치한 메시지만 표시합니다.</p>
              )}
            </section>
          ) : (result.content || result.snippet) ? (
            <p className="whitespace-pre-wrap text-sm leading-7 text-slate-600">
              <HighlightedText text={result.content || result.snippet} query={query} />
            </p>
          ) : (
            <p className="py-8 text-center text-sm text-slate-400">미리 볼 수 있는 본문이 없습니다.</p>
          )}
        </div>
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            닫기
          </button>
          <a
            href={result.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            원문 열기 <IconExternalLink />
          </a>
        </div>
      </section>
    </div>
  );
}

// ─── Atlassian Drawer Content ─────────────────────────────────────────────────

interface AtlassianDrawerProps {
  kind: 'workspace' | 'jsm';
  atlassianAuth: ReturnType<typeof useAtlassianAuth>;
}

function AtlassianDrawerContent({ kind, atlassianAuth }: AtlassianDrawerProps) {
  const isJsm = kind === 'jsm';
  const [label, setLabel] = useState(isJsm ? '고객사 문의' : 'Atlassian 연결');
  const [siteUrl, setSiteUrl] = useState(
    isJsm ? process.env.NEXT_PUBLIC_ATLASSIAN_JIRA_SITE_URL ?? '' : ''
  );
  const [projectKey, setProjectKey] = useState(isJsm ? 'LYUX' : '');
  const [jqlFilter, setJqlFilter] = useState(isJsm ? 'project = LYUX' : '');
  const [error, setError] = useState('');
  const connections = atlassianAuth.connections.filter((connection) => connection.kind === kind);

  const handleConnect = () => {
    setError(atlassianAuth.connect({ label, kind, siteUrl, projectKey, jqlFilter, products: ['jira'] }) ?? '');
  };

  const presets: Array<{
    product: AtlassianProduct;
    label: string;
    siteUrl: string;
    accountHint: string;
  }> = [
    {
      product: 'jira',
      label: '회사 Jira',
      siteUrl: process.env.NEXT_PUBLIC_ATLASSIAN_JIRA_SITE_URL ?? '',
      accountHint: '회사 Atlassian 계정으로 로그인하세요.',
    },
    {
      product: 'confluence',
      label: 'Confluence',
      siteUrl: process.env.NEXT_PUBLIC_ATLASSIAN_CONFLUENCE_SITE_URL ?? '',
      accountHint: 'Confluence를 사용하는 Atlassian 계정으로 로그인하세요.',
    },
  ];

  const connectPreset = (preset: typeof presets[number]) => {
    setError(atlassianAuth.connect({
      label: preset.label,
      kind: 'workspace',
      siteUrl: preset.siteUrl,
      products: [preset.product],
    }) ?? '');
  };

  return (
    <div className="space-y-5">
      {connections.map((connection) => (
        <div key={connection.id} className="flex items-center gap-3 rounded-lg border border-blue-200 bg-blue-50 p-3">
          <div className="flex h-8 w-8 items-center justify-center rounded bg-blue-100 text-xs font-semibold text-blue-700">
            {connection.resource.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-gray-800">{connection.label}</p>
            <p className="truncate text-xs text-gray-500">{connection.resource.url}{connection.projectKey ? ` · ${connection.projectKey}` : ''}</p>
            {connection.user && (
              <p className="truncate text-xs text-blue-700">{connection.user.name}{connection.user.email ? ` · ${connection.user.email}` : ''}</p>
            )}
          </div>
          <button onClick={() => atlassianAuth.disconnect(connection.id)} className="text-xs text-gray-500 hover:text-red-600">삭제</button>
        </div>
      ))}
      {!isJsm && <div className="space-y-3 border-t border-gray-100 pt-4">
        <div className="rounded-lg bg-blue-50 px-3 py-2.5 text-xs leading-5 text-blue-800">
          OAuth는 각 Jira 사이트가 아니라 Atlassian 중앙 계정 세션을 사용합니다. 1단계 화면에서 프로필 메뉴를 열어 로그아웃한 뒤 사용할 계정으로 로그인하고, ERP Console로 돌아와 2단계를 진행하세요.
        </div>
        {presets.map((preset) => {
          const connected = connections.some((connection) => connection.products?.includes(preset.product));
          return (
            <div key={preset.product} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800">{preset.label}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{preset.siteUrl || '사이트 URL 환경변수 설정 필요'}</p>
                  <p className="mt-2 text-xs text-slate-600">{preset.accountHint}</p>
                  <p className="mt-1 text-[11px] leading-4 text-amber-700">2단계에서 잘못된 계정이 보이면 창을 닫으세요. OAuth 창 안에서 로그아웃하면 연결 요청이 중단됩니다.</p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-medium ${connected ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                  {connected ? '연결됨' : '미연결'}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <a
                  href="https://id.atlassian.com/manage-profile"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  1. 중앙 계정 전환
                </a>
                <button
                  type="button"
                  onClick={() => connectPreset(preset)}
                  disabled={atlassianAuth.loading || !preset.siteUrl}
                  className="h-9 rounded-lg bg-blue-600 text-xs font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  2. {connected ? '다시 연결' : '권한 연결'}
                </button>
              </div>
            </div>
          );
        })}
        {atlassianAuth.loading && (
          <button type="button" onClick={atlassianAuth.cancelConnect} className="w-full text-xs font-medium text-slate-500 hover:text-red-600">
            중단된 연결 취소
          </button>
        )}
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>}
      {isJsm && <div className="space-y-3 border-t border-gray-100 pt-4">
        <div>
          <label className="mb-1 block text-xs text-gray-500">연결 이름</label>
          <input value={label} onChange={(event) => setLabel(event.target.value)} className="h-9 w-full rounded-md border border-gray-300 px-3 text-sm" />
        </div>
        <div>
          <label className="mb-1 block text-xs text-gray-500">Atlassian 사이트 주소</label>
          <input type="url" value={siteUrl} onChange={(event) => setSiteUrl(event.target.value)} className="h-9 w-full rounded-md border border-gray-300 px-3 text-sm" />
        </div>
        {isJsm && <div>
          <label className="mb-1 block text-xs text-gray-500">JSM 프로젝트 키</label>
          <input value={projectKey} onChange={(event) => setProjectKey(event.target.value)} className="h-9 w-full rounded-md border border-gray-300 px-3 text-sm uppercase" />
        </div>}
        {isJsm && <div>
          <label className="mb-1 block text-xs text-gray-500">문의 검색 범위(JQL)</label>
          <textarea
            value={jqlFilter}
            onChange={(event) => setJqlFilter(event.target.value)}
            rows={3}
            className="w-full rounded-md border border-gray-300 px-3 py-2 font-mono text-xs"
            placeholder="project = LYUX"
          />
          <p className="mt-1 text-[11px] text-gray-400">큐 34의 실제 JQL을 알고 있다면 여기에 입력하세요.</p>
        </div>}
        {error && <p className="text-xs text-red-600">{error}</p>}
        <button
          onClick={handleConnect}
          disabled={atlassianAuth.loading}
          className="h-10 w-full rounded-md bg-blue-600 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {atlassianAuth.loading ? '연결 중...' : isJsm ? '고객 문의 계정 연결' : '계정 연결'}
        </button>
      </div>}
    </div>
  );
}

// ─── Google Drawer Content ────────────────────────────────────────────────────

interface GoogleDrawerProps {
  connected: boolean;
  email: string;
  loading: boolean;
  hasClientId: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
}

function GoogleDrawerContent({ connected, email, loading, hasClientId, onConnect, onDisconnect }: GoogleDrawerProps) {
  if (!hasClientId) {
    return (
      <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
        <p className="text-sm font-medium text-amber-800 mb-2">관리자 설정이 필요합니다</p>
        <p className="text-xs text-amber-700 leading-relaxed">
          Google Cloud Console에서 OAuth 앱을 등록하고,{' '}
          <code className="bg-amber-100 px-1 rounded">NEXT_PUBLIC_GOOGLE_CLIENT_ID</code> 환경변수를 설정해주세요.
        </p>
      </div>
    );
  }

  if (connected) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3 p-3 bg-green-50 border border-green-200 rounded-lg">
          <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center flex-shrink-0">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M3 8l4 4 6-6" stroke="#16a34a" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-medium text-gray-800">{email}</p>
            <p className="text-xs text-gray-500">Google 계정 연결됨</p>
          </div>
        </div>
        <p className="text-xs text-gray-500">
          Drive, Docs, Sheets, Slides 파일을 검색할 수 있습니다.
        </p>
        <button
          onClick={onDisconnect}
          className="w-full h-9 text-sm font-medium text-gray-600 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
        >
          연결 해제
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-gray-500 leading-relaxed">
        회사 Google 계정으로 로그인하면 Drive, Docs, Sheets, Slides 파일을 통합 검색할 수 있습니다.
      </p>
      <button
        onClick={onConnect}
        disabled={loading}
        className="w-full h-10 flex items-center justify-center gap-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <svg width="16" height="16" viewBox="0 0 24 24">
          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
        </svg>
        {loading ? '연결 중...' : 'Google 계정으로 연결'}
      </button>
    </div>
  );
}

// ─── Mattermost Drawer Content ────────────────────────────────────────────────

interface MattermostDrawerProps {
  connected: boolean;
  loading: boolean;
  connection: { baseUrl: string; clientId: string } | null;
  onConnect: (serverUrl: string, clientId: string) => Promise<string | null>;
  onDisconnect: () => void;
}

function MattermostDrawerContent({
  connected,
  loading,
  connection,
  onConnect,
  onDisconnect,
}: MattermostDrawerProps) {
  const [serverUrl, setServerUrl] = useState(connection?.baseUrl ?? process.env.NEXT_PUBLIC_MATTERMOST_URL ?? '');
  const [clientId, setClientId] = useState(connection?.clientId ?? process.env.NEXT_PUBLIC_MATTERMOST_CLIENT_ID ?? '');
  const [connectError, setConnectError] = useState('');

  const handleConnect = async () => {
    setConnectError((await onConnect(serverUrl, clientId)) ?? '');
  };

  if (connected) {
    return (
      <div className="space-y-3">
        <div className="p-3 bg-green-50 border border-green-200 rounded-md">
          <p className="text-sm font-medium text-gray-800">Mattermost 연결됨</p>
          <p className="text-xs text-gray-500 mt-0.5">{connection?.baseUrl}</p>
        </div>
        <button
          onClick={onDisconnect}
          className="w-full h-9 text-sm font-medium text-gray-600 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
        >
          연결 해제
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-blue-100 bg-blue-50 p-3 text-xs leading-relaxed text-blue-700">
        회사의 Mattermost 관리자가 발급한 OAuth Client ID와 서버 주소를 입력하세요.
      </div>
      <div className="space-y-3">
        <div>
          <label className="block text-xs text-gray-500 mb-1">서버 주소</label>
          <input
            type="url"
            value={serverUrl}
            onChange={(e) => setServerUrl(e.target.value)}
            placeholder="https://mattermost.company.com"
            className="w-full h-9 px-3 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">OAuth Client ID</label>
          <input
            type="text"
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleConnect()}
            placeholder="Mattermost에서 발급받은 Client ID"
            className="w-full h-9 px-3 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>
        {connectError && (
          <p className="text-xs text-red-600">{connectError}</p>
        )}
        <button
          onClick={handleConnect}
          disabled={loading}
          className="w-full h-9 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50"
        >
          {loading ? '연결 중...' : 'Mattermost 계정으로 연결'}
        </button>
        <p className="text-xs text-gray-400 leading-relaxed">
          비밀번호는 ERP Console에 입력하거나 전송하지 않습니다.
        </p>
      </div>
    </div>
  );
}

// ─── Drawer (slide-over panel) ────────────────────────────────────────────────

interface DrawerProps {
  open: boolean;
  type: DrawerType;
  atlassianAuth: ReturnType<typeof useAtlassianAuth>;
  google: ReturnType<typeof useGoogleAuth>;
  mattermost: ReturnType<typeof useMattermostAuth>;
  onClose: () => void;
}

const DRAWER_TITLES: Record<NonNullable<DrawerType>, string> = {
  atlassian: 'Jira / Confluence 연결',
  google: 'Google Workspace 연결',
  mattermost: 'Mattermost 연결',
};

const DRAWER_DESCS: Record<NonNullable<DrawerType>, string> = {
  atlassian: 'Jira 이슈, Confluence 페이지를 검색합니다.',
  google: 'Drive, Docs, Sheets, Slides 파일을 검색합니다.',
  mattermost: '사내 메신저 채팅 대화를 검색합니다.',
};

function Drawer({ open, type, atlassianAuth, google, mattermost, onClose }: DrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    panel?.focus();
    const trapFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !panel) return;
      const controls = Array.from(panel.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])'))
        .filter((element) => element.getClientRects().length > 0);
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (!first) { event.preventDefault(); return; }
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === panel)) {
        event.preventDefault(); first.focus();
      }
    };
    document.addEventListener('keydown', trapFocus);
    return () => { document.removeEventListener('keydown', trapFocus); previousFocus?.focus(); };
  }, [open]);
  return (
    <>
      {/* Backdrop */}
      {open && (
        <div
          className="fixed inset-0 z-40"
          style={{ background: 'rgba(0,0,0,0.25)' }}
          onClick={onClose}
        />
      )}
      {/* Panel — inline style로 transform 처리 (Tailwind v4의 translate vs transform 충돌 방지) */}
      <div
        className="connection-drawer fixed top-0 right-0 h-full bg-white border-l border-gray-200 shadow-xl z-50 flex flex-col"
        ref={panelRef}
        tabIndex={-1}
        role={open ? "dialog" : undefined}
        aria-modal={open ? true : undefined}
        aria-labelledby={open ? "connection-drawer-title" : undefined}
        inert={!open}
        style={{
          width: 'min(400px, 100vw)',
          transform: open ? 'translateX(0)' : 'translateX(100%)',
          transition: 'transform 0.28s ease-in-out',
        }}
      >
        {type && (
          <>
            <div className="flex items-start justify-between p-5 border-b border-gray-100">
              <div>
                <h2 id="connection-drawer-title" className="text-sm font-semibold text-gray-900">{DRAWER_TITLES[type]}</h2>
                <p className="text-xs text-gray-500 mt-0.5">{DRAWER_DESCS[type]}</p>
              </div>
              <button
                onClick={onClose}
                className="connection-drawer-close"
                aria-label="서비스 연결 닫기"
              >
                <IconClose />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              {type === 'atlassian' && (
                <AtlassianDrawerContent
                  kind="workspace"
                  atlassianAuth={atlassianAuth}
                />
              )}
              {type === 'google' && (
                <GoogleDrawerContent
                  connected={google.connected}
                  email={google.email}
                  loading={google.loading}
                  hasClientId={google.hasClientId}
                  onConnect={google.connect}
                  onDisconnect={google.disconnect}
                />
              )}
              {type === 'mattermost' && (
                <MattermostDrawerContent
                  connected={mattermost.connected}
                  loading={mattermost.loading}
                  connection={mattermost.connection}
                  onConnect={mattermost.connect}
                  onDisconnect={mattermost.disconnect}
                />
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}

// ─── Sidebar ──────────────────────────────────────────────────────────────────

interface ServiceGroup {
  groupLabel: string;
  drawerType: DrawerType;
  services: { name: string; desc: string }[];
  connected: boolean;
}

interface SidebarProps {
  atlassianConnected: boolean;
  workspaceConnections: AtlassianConnection[];
  googleConnected: boolean;
  mattermostConnected: boolean;
  onServiceClick: (drawer: DrawerType) => void;
}

function Sidebar({
  atlassianConnected,
  workspaceConnections,
  googleConnected,
  mattermostConnected,
  onServiceClick,
}: SidebarProps) {
  const [showAddMenu, setShowAddMenu] = useState(false);
  const groups: ServiceGroup[] = [
    {
      groupLabel: 'Jira & Confluence',
      drawerType: 'atlassian',
      services: workspaceConnections.map((connection) => ({
        name: connection.label,
        desc: connection.resource.url,
      })),
      connected: atlassianConnected,
    },
    {
      groupLabel: 'Google Workspace',
      drawerType: 'google',
      services: [
        { name: 'Drive', desc: '파일 저장소' },
        { name: 'Docs', desc: '문서' },
        { name: 'Sheets', desc: '스프레드시트' },
        { name: 'Slides', desc: '프레젠테이션' },
      ],
      connected: googleConnected,
    },
    {
      groupLabel: 'Messenger',
      drawerType: 'mattermost',
      services: [
        { name: 'Mattermost', desc: '사내 메신저' },
      ],
      connected: mattermostConnected,
    },
  ];
  const connectedGroups = groups.filter((group) => group.connected);
  const availableGroups = groups.filter((group) => !group.connected);

  return (
    <aside>
      <div className="connection-list">
        <p className="connection-list-heading">{connectedGroups.length}개 서비스 그룹 사용 중</p>
        {connectedGroups.map((group) => (
          <section key={group.groupLabel} className="connection-group">
            <div className="connection-group-header">
              <IconService type={group.drawerType as NonNullable<DrawerType>} />
              <span>{group.groupLabel}</span>
              <span className="connection-state">연결됨</span>
            </div>
            {group.services.map((service) => (
              <button key={service.name} type="button" className="connection-service" onClick={() => onServiceClick(group.drawerType)}>
                <span><strong>{service.name}</strong><small>{service.desc}</small></span>
                <IconChevronRight />
              </button>
            ))}
          </section>
        ))}
        {connectedGroups.length === 0 && (
          <div className="connection-empty">
            아직 연결된 서비스가 없습니다.
            <p>아래에서 검색 서비스를 추가하세요.</p>
          </div>
        )}
        <button type="button" className="connection-add" aria-expanded={showAddMenu} aria-controls="sidebar-add-service-menu" onClick={() => setShowAddMenu((current) => !current)}>
          <IconPlus /><span>연결 추가</span><IconChevronDown open={showAddMenu} />
        </button>
        {showAddMenu && (
          <div id="sidebar-add-service-menu" className="connection-add-menu">
            {availableGroups.length > 0 ? availableGroups.map((group) => (
              <button key={group.groupLabel} type="button" onClick={() => { setShowAddMenu(false); onServiceClick(group.drawerType); }}>
                <IconService type={group.drawerType as NonNullable<DrawerType>} />
                <span>{group.groupLabel}</span>
              </button>
            )) : <p className="p-3 text-xs text-[var(--text-secondary)]">모든 서비스를 연결했습니다.</p>}
          </div>
        )}
      </div>
    </aside>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function SearchPage() {
  const google = useGoogleAuth();
  const ai = useAiAccess(google);
  const [aiSelected, setAiSelected] = useState<typeof ai.provider>();
  const [aiProgress, setAiProgress] = useState('');
  const [aiAnswer, setAiAnswer] = useState<AiAnswer | null>(null);
  const [aiKeywords, setAiKeywords] = useState('');
  const useAi = !!ai.provider && aiSelected === ai.provider;
  const atlassianAuth = useAtlassianAuth();
  const mattermost = useMattermostAuth();

  const [activeDrawer, setActiveDrawer] = useState<DrawerType>(null);
  const [showConnections, setShowConnections] = useState(false);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [submittedConditions, setSubmittedConditions] = useState('');
  const [showProfile, setShowProfile] = useState(false);
  const [showThemeMenu, setShowThemeMenu] = useState(false);
  const [themePreference, setThemePreference] = useState<ThemePreference>('system');
  const [query, setQuery] = useState('');
  const [excludedKeywords, setExcludedKeywords] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [counts, setCounts] = useState({ jira: 0, confluence: 0, jsm: 0, drive: 0, mattermost: 0 });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [resultSource, setResultSource] = useState<'all' | SearchSource>('all');
  const [resultLayout, setResultLayout] = useState<'list' | 'grid'>('list');
  const [sortMode, setSortMode] = useState<'relevance' | 'newest' | 'oldest'>('relevance');
  const [selectedMattermostConversations, setSelectedMattermostConversations] = useState<string[]>([]);
  const [mattermostConversationQuery, setMattermostConversationQuery] = useState('');
  const [pendingSearches, setPendingSearches] = useState<Array<{ id: string; label: string }>>([]);
  const [showingRelatedResults, setShowingRelatedResults] = useState(false);
  const [relatedSearchAttempted, setRelatedSearchAttempted] = useState(false);
  const [previewResult, setPreviewResult] = useState<SearchResult | null>(null);
  const [previewMattermostToken, setPreviewMattermostToken] = useState<string | null>(null);
  const closePreview = useCallback(() => {
    setPreviewResult(null);
    setPreviewMattermostToken(null);
  }, []);
  const [filters, setFilters] = useState<SearchFilters>({
    sources: ['jira', 'confluence', 'drive', 'mattermost'],
    googleFileTypes: ['docs', 'sheets', 'slides', 'files'],
    googleSearchAreas: ['user', 'sharedDrives', 'domain'],
    dateRange: 'all',
  });
  const inputRef = useRef<HTMLInputElement>(null);
  const mainScrollRef = useRef<HTMLElement>(null);
  const searchSequenceRef = useRef(0);
  const searchAbortRef = useRef<AbortController | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const clear = window.setTimeout(() => {
      setAiSelected(undefined);
      if (!aiAbortRef.current) return;
      aiAbortRef.current.abort();
      aiAbortRef.current = null;
      setAiAnswer(null);
      setAiKeywords('');
      setAiProgress('');
      setResults([]);
      setHasSearched(false);
      setIsLoading(false);
      closePreview();
    }, 0);
    return () => window.clearTimeout(clear);
  }, [google.email, google.connected, closePreview]);

  useEffect(() => {
    const dismissPanels = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setShowConnections(false);
      setShowProfile(false);
      setShowThemeMenu(false);
      setActiveDrawer(null);
    };
    document.addEventListener('keydown', dismissPanels);
    return () => document.removeEventListener('keydown', dismissPanels);
  }, []);

  useEffect(() => {
    inputRef.current?.focus();
    return () => searchAbortRef.current?.abort();
  }, []);

  useEffect(() => {
    const stored = localStorage.getItem('erp-console-theme');
    if (stored === 'light' || stored === 'dark' || stored === 'system') setThemePreference(stored);
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const dark = themePreference === 'dark' || (themePreference === 'system' && media.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    };
    localStorage.setItem('erp-console-theme', themePreference);
    applyTheme();
    if (themePreference === 'system') media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [themePreference]);

  const toggleSource = (source: SearchSource) => {
    const next = filters.sources.includes(source)
      ? filters.sources.filter((item) => item !== source)
      : [...filters.sources, source];
    if (next.length === 0) return;
    setFilters({ ...filters, sources: next });
  };

  const toggleGoogleFileType = (fileType: GoogleFileType) => {
    const next = filters.googleFileTypes.includes(fileType)
      ? filters.googleFileTypes.filter((item) => item !== fileType)
      : [...filters.googleFileTypes, fileType];
    if (next.length === 0) return;
    setFilters({ ...filters, googleFileTypes: next });
  };

  const toggleGoogleSearchArea = (area: GoogleSearchArea) => {
    const next = filters.googleSearchAreas.includes(area)
      ? filters.googleSearchAreas.filter((item) => item !== area)
      : [...filters.googleSearchAreas, area];
    if (next.length === 0) return;
    setFilters({ ...filters, googleSearchAreas: next });
  };

  const handleSearch = useCallback(async (mode: 'normal' | 'related' = 'normal') => {
    const question = mode === 'related' ? submittedQuery : query.trim();
    if (!question) return;
    const aiSearch = mode === 'normal' && useAi ? ai.provider : undefined;

    const atlassianConnected = atlassianAuth.getConnections('workspace').length > 0;
    const mattermostConnected = mattermost.connected;
    const hasAnyConnection = atlassianConnected || google.connected || mattermostConnected;
    if (!hasAnyConnection) {
      setErrors({ global: '검색할 서비스가 없습니다. 연결 관리에서 서비스를 연결해주세요.' });
      setHasSearched(true);
      return;
    }

    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    aiAbortRef.current = aiSearch ? controller : null;
    setAiAnswer(null);
    setAiProgress('');
    setAiKeywords('');
    const searchSequence = ++searchSequenceRef.current;
    setIsLoading(true);
    setHasSearched(true);
    setSubmittedConditions(JSON.stringify({ filters, excludedKeywords }));
    if (mode === 'normal') setSubmittedQuery(question);
    setErrors({});
    setResults([]);
    setResultSource('all');
    setSelectedMattermostConversations([]);
    setMattermostConversationQuery('');
    setPreviewResult(null);
    setPreviewMattermostToken(null);
    setCounts({ jira: 0, confluence: 0, jsm: 0, drive: 0, mattermost: 0 });
    setPendingSearches([]);
    setShowingRelatedResults(false);
    setRelatedSearchAttempted(mode === 'related');

    try {
      const jiraSources = filters.sources.filter((s) => s === 'jira' || s === 'confluence');
      const driveSources = filters.sources.filter((s) => s === 'drive');
      const mmSources = filters.sources.filter((s) => s === 'mattermost');
      const activeSources = [
        ...(atlassianConnected ? jiraSources : []),
        ...(google.connected ? driveSources : []),
        ...(mattermostConnected ? mmSources : []),
      ];

      if (activeSources.length === 0) {
        setErrors({ global: '검색할 서비스를 선택해주세요.' });
        setIsLoading(false);
        return;
      }

      const googleToken = google.getToken();
      let q = question;
      if (aiSearch) {
        if (!googleToken) throw new AiError(401);
        setAiProgress('질문에서 검색어를 추출하고 있습니다.');
        q = await generateKeywords(question, aiSearch, googleToken, controller.signal);
        if (controller.signal.aborted) return;
        setAiKeywords(q);
        setAiProgress('');
      }
      const requestSearch = async (
        sources: SearchSource[],
        headers: Record<string, string>,
        mode: 'normal' | 'related' = 'normal'
      ): Promise<SearchResponse> => {
        const response = await fetch(`/api/search?${new URLSearchParams({
          q,
          sources: sources.join(','),
          mode,
          googleFileTypes: filters.googleFileTypes.join(','),
          googleSearchAreas: filters.googleSearchAreas.join(','),
          dateRange: filters.dateRange,
          exclude: excludedKeywords,
        })}`, { headers, signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? '검색 중 오류가 발생했습니다.');
        return data as SearchResponse;
      };

      const serverRequests: Array<{ id: string; label: string; sources: SearchSource[]; headers: Record<string, string> }> = [];
      if (jiraSources.length > 0) {
        for (const connection of atlassianAuth.getConnections('workspace')) {
          const legacyConnection = !connection.products?.length;
          for (const source of jiraSources) {
            const product = source === 'confluence' ? 'confluence' : 'jira';
            if (!legacyConnection && !connection.products?.includes(product)) continue;
            const label = `${connection.label} ${source === 'confluence' ? 'Confluence' : 'Jira'}`;
            serverRequests.push({ id: `${connection.id}-${source}`, label, sources: [source], headers: {
              'x-atlassian-oauth-token': connection.accessToken,
              'x-atlassian-cloud-id': connection.resource.id,
              'x-atlassian-site-url': connection.resource.url,
            } });
          }
        }
      }
      if (driveSources.length > 0 && googleToken) {
        serverRequests.push({ id: 'google-drive', label: 'Google Drive', sources: ['drive'], headers: { 'x-google-token': googleToken } });
      }

      const mattermostToken = mattermost.getToken();
      if (activeSources.includes('mattermost') && mattermostToken) {
        serverRequests.push({
          id: 'mattermost',
          label: 'Mattermost',
          sources: ['mattermost'],
          headers: { 'x-mattermost-token': mattermostToken },
        });
      }

      setPendingSearches(serverRequests.map(({ id, label }) => ({
        id,
        label: mode === 'related' ? `${label} 유사 검색` : label,
      })));
      const collected = new Map<string, SearchResult>();
      await Promise.allSettled(serverRequests.map(async (entry) => {
        try {
          const data = await requestSearch(entry.sources, entry.headers, mode);
          if (controller.signal.aborted) return;
          for (const result of data.results) collected.set(`${result.source}:${result.id}:${result.url}`, result);
          setResults([...collected.values()]);
          setCounts((current) => ({
            jira: current.jira + data.counts.jira,
            confluence: current.confluence + data.counts.confluence,
            jsm: current.jsm + data.counts.jsm,
            drive: current.drive + data.counts.drive,
            mattermost: current.mattermost + data.counts.mattermost,
          }));
          setErrors((current) => ({ ...current, ...data.errors }));
        } catch (error) {
          if (searchSequence !== searchSequenceRef.current || (error instanceof DOMException && error.name === 'AbortError')) return;
          setErrors((current) => ({
            ...current,
            [`connection-${entry.id}`]: `${entry.label}: ${error instanceof Error ? error.message : '검색 실패'}`,
          }));
        } finally {
          if (searchSequence === searchSequenceRef.current) {
            setPendingSearches((current) => current.filter(({ id }) => id !== entry.id));
          }
        }
      }));
      if (controller.signal.aborted || !collected.size) return;
      if (mode === 'related') setShowingRelatedResults(true);
      if (aiSearch && googleToken) {
        if (google.getToken() !== googleToken) throw new AiError(401);
        setAiProgress('검색 결과를 검토하고 근거를 정리하고 있습니다.');
        const answer = await summarizeResults(question, [...collected.values()], aiSearch, googleToken, controller.signal);
        if (!controller.signal.aborted) setAiAnswer(answer);
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof AiError && [401, 403, 409].includes(error.status)) {
        setAiSelected(undefined);
        ai.retry();
      }
      const message = error instanceof Error ? error.message : '서비스 연결에 실패했습니다.';
      setErrors(current => ({ ...current, global: message }));
    } finally {
      if (searchSequence === searchSequenceRef.current) {
        setIsLoading(false);
        setAiProgress('');
      }
    }
  }, [query, submittedQuery, excludedKeywords, filters, google, atlassianAuth, mattermost, useAi, ai]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing && !isLoading) void handleSearch('normal');
  };

  const handlePreview = (result: SearchResult) => {
    setPreviewResult(result);
    setPreviewMattermostToken(result.source === 'mattermost' ? mattermost.getToken() : null);
  };

  const totalCount = counts.jira + counts.confluence + counts.drive + counts.mattermost;
  const allResultSourceOptions: { value: 'all' | SearchSource; label: string; count: number }[] = [
    { value: 'all', label: '전체', count: totalCount },
    { value: 'jira', label: 'Jira', count: counts.jira },
    { value: 'confluence', label: 'Confluence', count: counts.confluence },
    { value: 'drive', label: 'Drive', count: counts.drive },
    { value: 'mattermost', label: 'Mattermost', count: counts.mattermost },
  ];
  const resultSourceOptions = allResultSourceOptions.filter(
    (option) => option.value === 'all' || option.count > 0
  );
  const mattermostConversationOptions = useMemo(() => {
    const options = new Map<string, MattermostConversationOption>();
    for (const result of results) {
      if (result.source !== 'mattermost' || !result.channelId) continue;
      const current = options.get(result.channelId);
      if (current) {
        current.count += 1;
        continue;
      }
      options.set(result.channelId, {
        id: result.channelId,
        label: result.channelName || '알 수 없는 대화',
        team: result.team || '',
        type: result.conversationType || 'channel',
        count: 1,
      });
    }
    const typeOrder: Record<MattermostConversationType, number> = { channel: 0, direct: 1, group: 2 };
    return [...options.values()].sort((a, b) =>
      typeOrder[a.type] - typeOrder[b.type] || a.label.localeCompare(b.label, 'ko')
    );
  }, [results]);
  const normalizedConversationQuery = mattermostConversationQuery.trim().toLocaleLowerCase();
  const filteredMattermostConversationOptions = mattermostConversationOptions.filter((option) =>
    !normalizedConversationQuery
    || option.label.toLocaleLowerCase().includes(normalizedConversationQuery)
    || option.team.toLocaleLowerCase().includes(normalizedConversationQuery)
  );
  const toggleMattermostConversation = (channelId: string) => {
    setSelectedMattermostConversations((current) => current.includes(channelId)
      ? current.filter((id) => id !== channelId)
      : [...current, channelId]);
  };
  const sourceResults = resultSource === 'all'
    ? results
    : results.filter((result) => result.source === resultSource);
  const conversationFilteredResults = resultSource === 'mattermost' && selectedMattermostConversations.length > 0
    ? sourceResults.filter((result) => result.channelId && selectedMattermostConversations.includes(result.channelId))
    : sourceResults;
  const visibleResults = [...conversationFilteredResults].sort((a, b) => {
    if (sortMode === 'newest') return new Date(b.date).getTime() - new Date(a.date).getTime();
    if (sortMode === 'oldest') return new Date(a.date).getTime() - new Date(b.date).getTime();
    if (aiAnswer) {
      const rank = (item: SearchResult) => {
        const position = aiAnswer.references.indexOf(item);
        return position < 0 ? Infinity : position;
      };
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
    }
    if (showingRelatedResults) return (b.similarityScore ?? 0) - (a.similarityScore ?? 0);
    return (b.relevanceScore ?? 0) - (a.relevanceScore ?? 0);
  });

  const atlassianConnected = atlassianAuth.getConnections('workspace').length > 0;
  const mattermostConnected = mattermost.connected;
  const hasAnyConnection = atlassianConnected || google.connected || mattermostConnected;
  const filterOptions: { value: SearchSource; label: string; available: boolean }[] = [
    { value: 'jira', label: 'Jira', available: atlassianConnected },
    { value: 'confluence', label: 'Confluence', available: atlassianConnected },
    { value: 'drive', label: 'Google Drive', available: google.connected },
    { value: 'mattermost', label: 'Mattermost', available: mattermostConnected },
  ];
  const googleFileTypeOptions: { value: GoogleFileType; label: string }[] = [
    { value: 'docs', label: 'Docs' },
    { value: 'sheets', label: 'Sheets' },
    { value: 'slides', label: 'Slides' },
    { value: 'files', label: '일반 파일' },
  ];
  const googleSearchAreaOptions: { value: GoogleSearchArea; label: string }[] = [
    { value: 'user', label: '내 파일·공유받은 파일' },
    { value: 'sharedDrives', label: '공유 드라이브' },
    { value: 'domain', label: '회사 전체 공개 문서' },
  ];
  const dateOptions: { value: DateRange; label: string }[] = [
    { value: 'all', label: '전체 기간' },
    { value: '1w', label: '최근 1주일' },
    { value: '1m', label: '최근 1개월' },
    { value: '3m', label: '최근 3개월' },
  ];

  return (
    <div className="search-workspace h-full flex flex-col">
      {/* Header */}
      <header className="workspace-header">
        <div className="workspace-header-inner">
        <div className="workspace-brand">
          <ConsoleMark />
          <span>검색 콘솔</span>
          <span className="workspace-context">업무 자료</span>
        </div>
        <div className="workspace-utilities">
          <button type="button" className={`utility-button connection-trigger ${showConnections ? 'is-active' : ''}`} aria-expanded={showConnections} aria-controls="connection-manager" onClick={() => setShowConnections(!showConnections)}>연결 관리<span className="connection-count">{filterOptions.filter(option => option.available).length}</span></button>
          <details className="relative tools-menu"><summary className="utility-button cursor-pointer">도구 <IconChevronDown /></summary><div className="tools-popover flex flex-col gap-1">
          <Link href="/info" className="menu-option">INFO 조회</Link>
          <a
            href={MEET_RECORDER_DOWNLOAD_URL}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500/30"
            aria-label="Windows용 Meet 음성 녹음기 다운로드"
            title="Windows용 Meet 음성 녹음기 다운로드"
          >
            <IconDownload />
            <span>녹음기 다운로드</span>
          </a>
          <a
            href={AI_DASHBOARD_DOWNLOAD_URL}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500/30"
            aria-label="Windows용 AI Token 대시보드 v0.3.6 설치 파일 다운로드"
            title="AI Token v0.3.6 · Windows x64 설치 파일 다운로드"
          >
            <IconDownload />
            <span>AI 토큰 조회 대시보드 다운로드</span>
          </a>
          </div></details>
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowThemeMenu((current) => !current);
                setShowProfile(false);
              }}
              className="icon-button"
              aria-label="테마 선택"
              aria-expanded={showThemeMenu}
            >
              <IconTheme />
            </button>
            {showThemeMenu && (
              <div className="workspace-popover absolute right-0 top-full z-30 mt-2 w-40 p-1.5">
                {([
                  ['light', '라이트'],
                  ['dark', '다크'],
                  ['system', '시스템 설정'],
                ] as Array<[ThemePreference, string]>).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      setThemePreference(value);
                      setShowThemeMenu(false);
                    }}
                    className={`menu-option ${themePreference === value ? 'is-active' : ''}`}
                  >
                    {label}
                    {themePreference === value ? <IconCheck /> : null}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowProfile((current) => !current);
              setShowThemeMenu(false);
            }}
            className="profile-button"
            aria-label="사용자 프로필"
            aria-expanded={showProfile}
          >
            {(google.email || 'U').slice(0, 1).toUpperCase()}
          </button>
          {showProfile && (
            <div className="workspace-popover absolute right-0 top-full z-30 mt-2 w-64 p-4">
              <p className="text-sm font-semibold text-gray-800">내 프로필</p>
              <p className="mt-0.5 truncate text-xs text-gray-500">{google.email || '이 브라우저의 사용자'}</p>
              <div className="my-3 border-t border-gray-100" />
              <p className="mb-2 text-xs font-medium text-gray-500">연결된 서비스</p>
              <div className="space-y-1 text-xs text-gray-600">
                <p>문서 Atlassian {atlassianAuth.getConnections('workspace').length}개</p>
                <p>Google Drive {google.connected ? '연결됨' : '미연결'}</p>
                <p>Mattermost {mattermost.connected ? '연결됨' : '미연결'}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  atlassianAuth.disconnect();
                  google.disconnect();
                  mattermost.disconnect();
                  setShowProfile(false);
                }}
                className="mt-3 w-full rounded-md border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
              >
                이 브라우저의 연결 정보 전체 삭제
              </button>
              <p className="mt-2 text-[11px] leading-relaxed text-gray-400">연결 정보는 현재 브라우저에만 저장됩니다.</p>
            </div>
          )}
          </div>
        </div>
        </div>
      </header>

      {/* Body */}
      <div className="flex flex-1 overflow-hidden">
        {showConnections && <div id="connection-manager" className="connection-manager"><div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)]"><span className="font-semibold">서비스 연결</span><button type="button" className="utility-button" onClick={() => setShowConnections(false)}>닫기</button></div><Sidebar
          atlassianConnected={atlassianConnected}
          workspaceConnections={atlassianAuth.getConnections('workspace')}
          googleConnected={google.connected}
          mattermostConnected={mattermostConnected}
          onServiceClick={(type) => { setShowConnections(false); setActiveDrawer(type); }}
        /></div>}

        {/* Main */}
        <main ref={mainScrollRef} className="theme-page-background relative flex-1 overflow-y-auto bg-[#F4F5F7]">
          <div className="search-content">
            <div className="workspace-title">
              <div>
                <h1>통합검색</h1>
                <p>문서와 이슈, 대화를 함께 검색합니다.</p>
              </div>
              <span className="workspace-scope">문서 · 이슈 · 대화</span>
            </div>
            {/* Search and filters */}
            <div className="search-controls">
              <label htmlFor="workspace-query" className="sr-only">통합 검색어</label>
              <div className={`search-entry ${!hasAnyConnection ? 'is-unconnected' : ''}`}>
                <div className="search-input-wrap">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-primary)]">
                    <IconSearch size={15} />
                  </span>
                  <input
                    ref={inputRef}
                    id="workspace-query"
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={handleKeyDown}
                    aria-label="통합 검색어"
                    aria-describedby={!hasAnyConnection ? 'connection-hint' : undefined}
                    disabled={!hasAnyConnection}
                    placeholder={useAi ? '찾고 싶은 내용을 질문하세요' : '문서, 이슈, 대화 검색'}
                    className="search-query"
                  />
                </div>
                <button
                  onClick={() => void handleSearch('normal')}
                  disabled={!hasAnyConnection || isLoading || !query.trim()}
                  className="search-submit"
                >
                  {isLoading && <IconSpinner />}
                  {isLoading ? '검색 중' : useAi ? 'AI 검색' : '검색'}
                </button>
              </div>
              {ai.provider && (
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <label className="source-filter">
                    <input type="checkbox" className="h-4 w-4 accent-[var(--text-primary)]"
                      checked={useAi} disabled={isLoading} onChange={e => setAiSelected(e.target.checked ? ai.provider : undefined)} />
                    AI 검색
                  </label>
                  {useAi && <span className="text-xs leading-5 text-[var(--text-secondary)]">
                    질문과 검색 결과 최대 8건의 제목·발췌문을 {ai.provider === 'ollama' ? 'Ollama' : 'OpenAI'}로 보냅니다.
                  </span>}
                  {isLoading && useAi && (
                    <button className="text-xs underline underline-offset-4" onClick={() => {
                      searchAbortRef.current?.abort();
                      setPendingSearches([]);
                      setAiProgress('');
                      setIsLoading(false);
                      setHasSearched(results.length > 0);
                    }}>중단</button>
                  )}
                </div>
              )}
              {ai.error && <p className="connection-hint" role="status">
                {ai.error} <button className="underline underline-offset-4" onClick={ai.retry}>다시 확인</button>
              </p>}

              {!hasAnyConnection && <p id="connection-hint" className="connection-hint">아래에서 서비스를 연결하면 검색할 수 있습니다.</p>}
              {hasAnyConnection && <>
              <button type="button" className="mobile-filter-toggle" aria-expanded={showMobileFilters} aria-controls="search-scope-filters" onClick={() => setShowMobileFilters((current) => !current)}>
                <span>검색 범위</span>
                <span>{filterOptions.filter((option) => option.available && filters.sources.includes(option.value)).length}개 서비스 · {dateOptions.find((option) => option.value === filters.dateRange)?.label}</span>
                <IconChevronDown open={showMobileFilters} />
              </button>
              <div id="search-scope-filters" className={`search-filter-bar ${showMobileFilters ? 'is-mobile-open' : ''}`}>
                <div className="search-filter-options">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">검색 대상</span>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    {filterOptions.map(({ value, label, available }) => (
                      <label
                        key={value}
                        className={`source-filter ${!available ? 'is-unavailable' : ''}`}
                        title={!available ? `${label} 연결이 필요합니다` : undefined}
                      >
                        <input
                          type="checkbox"
                          checked={available && filters.sources.includes(value)}
                          onChange={() => available && toggleSource(value)}
                          disabled={!available}
                          className="h-4 w-4 rounded border-[var(--border)] accent-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500"
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                  <label className="date-filter">
                    <span>기간</span>
                    <select
                      value={filters.dateRange}
                      onChange={(event) => setFilters({ ...filters, dateRange: event.target.value as DateRange })}
                      aria-label="검색 기간"
                      className="h-8 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] outline-none transition-colors hover:border-[var(--text-tertiary)] focus:border-slate-500 focus:ring-2 focus:ring-slate-500/20"
                    >
                      {dateOptions.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              <details className="advanced-filters"><summary><IconChevronDown /><span>상세 필터</span><span className="filter-summary">{excludedKeywords || filters.googleFileTypes.length !== 4 || filters.googleSearchAreas.length !== 3 ? '조건 설정됨' : '파일 유형 · 검색 위치 · 제외어'}</span></summary>
              {filters.sources.includes('drive') && google.connected && (
                <div className={`mt-3 grid gap-3 sm:grid-cols-2 ${google.connected ? '' : 'pointer-events-none opacity-40'}`}>
                  <fieldset className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
                    <legend className="px-1 text-xs font-semibold text-[var(--text-primary)]">Google 검색 위치</legend>
                    <div className="mt-1 space-y-2">
                      {googleSearchAreaOptions.map(({ value, label }) => (
                        <label key={value} className="flex cursor-pointer items-start gap-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                          <input
                            type="checkbox"
                            checked={filters.googleSearchAreas.includes(value)}
                            onChange={() => toggleGoogleSearchArea(value)}
                            disabled={!google.connected}
                            className="mt-px h-4 w-4 rounded border-[var(--border)] accent-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500"
                          />
                          <span>
                            {label}
                            {value === 'domain' && (
                              <span className="ml-2 inline-flex rounded border border-[var(--border)] px-1.5 py-0.5 align-middle text-[10px] font-medium leading-none text-[var(--text-tertiary)]">
                                Workspace 전용
                              </span>
                            )}
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <fieldset className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
                    <legend className="px-1 text-xs font-semibold text-[var(--text-primary)]">파일 유형</legend>
                    <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-2">
                      {googleFileTypeOptions.map(({ value, label }) => (
                        <label key={value} className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                          <input
                            type="checkbox"
                            checked={filters.googleFileTypes.includes(value)}
                            onChange={() => toggleGoogleFileType(value)}
                            disabled={!google.connected}
                            className="h-4 w-4 rounded border-[var(--border)] accent-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500"
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </div>
              )}

              <div className="mt-2 flex items-center gap-2 rounded-xl bg-slate-50 px-3">
                <span className="text-slate-400"><IconMinusCircle /></span>
                <input
                  type="text"
                  value={excludedKeywords}
                  onChange={(event) => setExcludedKeywords(event.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="제외 키워드 입력 (쉼표로 구분) 예) MCCS, MDRM"
                  aria-label="제외 키워드"
                  className="h-9 flex-1 bg-transparent text-xs text-slate-600 outline-none placeholder:text-slate-400"
                />
                {excludedKeywords && (
                  <button
                    type="button"
                    onClick={() => setExcludedKeywords('')}
                    className="text-[11px] font-medium text-slate-400 hover:text-slate-600"
                  >
                    지우기
                  </button>
                )}
              </div>
              </details>
              {hasSearched && submittedConditions !== JSON.stringify({ filters, excludedKeywords }) && <p className="mt-3 text-sm text-[var(--text-secondary)]" role="status">검색 조건이 변경되었습니다. 검색 버튼을 눌러 적용하세요.</p>}
              </>}
            </div>

            {/* Results */}
            {hasSearched && (
              <>
                {aiProgress && <p role="status" className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                  <IconSpinner /> {aiProgress}
                </p>}
                {aiKeywords && <section aria-label="AI 검색 결과" className="mb-3 border-l-2 border-[var(--control-border)] pl-4">
                  <p className="text-xs text-[var(--text-secondary)]">AI 검색어 · {aiKeywords}</p>
                  {aiAnswer && (
                    <div aria-live="polite">
                      <h2 className="mt-3 text-sm font-semibold">AI 요약</h2>
                      <p className="mt-1 whitespace-pre-wrap wrap-anywhere text-sm leading-6">
                        {aiAnswer.summary || '검색 결과에서 답변에 필요한 근거를 찾지 못했습니다.'}
                      </p>
                      {aiAnswer.references.length > 0 && (
                        <ol className="mt-2 space-y-1" aria-label="요약 근거">
                          {aiAnswer.references.map((item, index) => (
                            <li key={index}>
                              <button type="button" onClick={() => handlePreview(item)}
                                className="max-w-full truncate text-left text-xs leading-6 text-[var(--text-secondary)] underline underline-offset-4 hover:text-[var(--text-primary)]">
                                {index + 1}. {item.key || allResultSourceOptions.find(option => option.value === item.source)?.label || item.source} · {item.title}
                              </button>
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  )}
                </section>}
                <div className="results-toolbar sticky top-0 z-10">
                  <p className="text-sm wrap-anywhere text-gray-600">
                    <span className="font-semibold text-gray-900">&apos;{submittedQuery}&apos;</span>{' '}
                    <span className="whitespace-nowrap">검색 결과{' '}
                      <span className="font-semibold text-[var(--text-primary)]" aria-live="polite">{isLoading && totalCount === 0 ? '검색 중' : `${totalCount}건`}</span>
                    </span>
                  </p>
                  {showingRelatedResults && (
                    <p className="mt-1 text-xs text-amber-700">
                      정확히 일치하는 결과가 없어 유사한 단어가 포함된 연관 결과를 유사도순으로 표시합니다.
                    </p>
                  )}
                  {totalCount > 0 && (
                    <div className="results-heading-row mt-2 flex items-end justify-between gap-3">
                      <div className="flex min-w-0 gap-1 overflow-x-auto" role="tablist" aria-label="결과 서비스 필터">
                        {resultSourceOptions.map((option) => {
                          const active = resultSource === option.value;
                          return (
                            <button
                              key={option.value}
                              type="button"
                              role="tab"
                              onClick={() => setResultSource(option.value)}
                              aria-selected={active}
                              className={`result-tab ${active ? 'is-active' : ''}`}
                            >
                              {option.label}
                              <span className="result-tab-count">
                                {option.count}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="result-view-controls mb-1 flex flex-none items-center gap-2">
                        <label className="sr-only" htmlFor="result-sort">결과 정렬</label>
                        <select
                          id="result-sort"
                          value={sortMode}
                          onChange={(event) => setSortMode(event.target.value as typeof sortMode)}
                          className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-600 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-500/20"
                        >
                          <option value="relevance">관련도순</option>
                          <option value="newest">최신순</option>
                          <option value="oldest">오래된순</option>
                        </select>
                        <div className="hidden items-center rounded-lg border border-slate-200 bg-white p-0.5 lg:flex" aria-label="결과 보기 방식">
                        <button
                          type="button"
                          onClick={() => setResultLayout('list')}
                          aria-label="한 줄 보기"
                          aria-pressed={resultLayout === 'list'}
                          className={`rounded-md p-1.5 transition-colors ${resultLayout === 'list' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'}`}
                        >
                          <IconListLayout />
                        </button>
                        <button
                          type="button"
                          onClick={() => setResultLayout('grid')}
                          aria-label="두 열 보기"
                          aria-pressed={resultLayout === 'grid'}
                          className={`rounded-md p-1.5 transition-colors ${resultLayout === 'grid' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'}`}
                        >
                          <IconGridLayout />
                        </button>
                        </div>
                      </div>
                    </div>
                  )}
                  {resultSource === 'mattermost' && mattermostConversationOptions.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 py-2">
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">대화</span>
                      <details className="group relative">
                        <summary className="flex h-8 cursor-pointer list-none items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-medium text-slate-700 transition-colors hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500/20">
                          {selectedMattermostConversations.length > 0
                            ? `${selectedMattermostConversations.length}개 선택`
                            : '전체 대화'}
                          <span className="text-slate-400 transition-transform group-open:rotate-90"><IconChevronRight /></span>
                        </summary>
                        <div className="absolute left-0 top-10 z-30 w-80 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                          <div className="relative mb-2">
                            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"><IconSearch size={13} /></span>
                            <input
                              type="search"
                              value={mattermostConversationQuery}
                              onChange={(event) => setMattermostConversationQuery(event.target.value)}
                              placeholder="채널 또는 사람 검색"
                              aria-label="Mattermost 대화 검색"
                              className="h-8 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-700 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-500/20"
                            />
                          </div>
                          <div className="max-h-72 overflow-y-auto">
                            {(['channel', 'direct', 'group'] as MattermostConversationType[]).map((type) => {
                              const options = filteredMattermostConversationOptions.filter((option) => option.type === type);
                              if (options.length === 0) return null;
                              const heading = type === 'channel' ? '채널' : type === 'direct' ? '개인 메시지' : '그룹 메시지';
                              return (
                                <fieldset key={type} className="mb-2 last:mb-0">
                                  <legend className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{heading}</legend>
                                  {options.map((option) => (
                                    <label key={option.id} className="flex cursor-pointer items-start gap-2 rounded-lg px-2 py-2 hover:bg-slate-50">
                                      <input
                                        type="checkbox"
                                        checked={selectedMattermostConversations.includes(option.id)}
                                        onChange={() => toggleMattermostConversation(option.id)}
                                        className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-slate-900"
                                      />
                                      <span className="min-w-0 flex-1">
                                        <span className="block truncate text-xs font-medium text-slate-700">{option.label}</span>
                                        {option.team && <span className="block truncate text-[10px] text-slate-400">{option.team}</span>}
                                      </span>
                                      <span className="text-[10px] text-slate-400">{option.count}</span>
                                    </label>
                                  ))}
                                </fieldset>
                              );
                            })}
                            {filteredMattermostConversationOptions.length === 0 && (
                              <p className="px-2 py-6 text-center text-xs text-slate-400">일치하는 대화가 없습니다.</p>
                            )}
                          </div>
                        </div>
                      </details>
                      {selectedMattermostConversations.length > 0 && (
                        <>
                          <span className="text-[11px] text-slate-500">
                            Mattermost {counts.mattermost}건 중 {conversationFilteredResults.length}건
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedMattermostConversations([])}
                            className="text-[11px] font-medium text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline"
                          >
                            초기화
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  {pendingSearches.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pb-2" aria-live="polite">
                      {pendingSearches.map(({ id, label }) => (
                        <span key={id} className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-1 text-[10px] font-medium text-slate-700">
                          <IconSpinner /> {label} 검색 중
                        </span>
                      ))}
                    </div>
                  )}
                </div>

            {/* Loading skeleton */}
            {isLoading && results.length === 0 && (
              <div className="space-y-2">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="border-b border-[var(--border)] py-5 px-3">
                    <div className="h-5 w-14 bg-gray-100 rounded mb-2.5" />
                    <div className="h-4 bg-gray-100 rounded w-2/3 mb-2" />
                    <div className="h-3 bg-gray-100 rounded w-full mb-1" />
                    <div className="h-3 bg-gray-100 rounded w-4/5" />
                  </div>
                ))}
              </div>
            )}

                {Object.keys(errors).length > 0 && (
                  <div className="mb-3 p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-1">
                    {errors.global && <p className="text-xs text-amber-700">{errors.global}</p>}
                    {errors.jira && <p className="text-xs text-amber-700">Jira: {errors.jira}</p>}
                    {errors.confluence && <p className="text-xs text-amber-700">Confluence: {errors.confluence}</p>}
                    {errors.drive && <p className="text-xs text-amber-700">Google Drive: {errors.drive}</p>}
                    {errors.mattermost && <p className="text-xs text-amber-700">Mattermost: {errors.mattermost}</p>}
                    {Object.entries(errors)
                      .filter(([key]) => key.startsWith('connection-'))
                      .map(([key, message]) => <p key={key} className="text-xs text-amber-700">{message}</p>)}
                  </div>
                )}

                {visibleResults.length > 0 ? (
                  <div className={resultLayout === 'grid' ? 'grid gap-3 lg:grid-cols-2' : 'result-list'}>
                    {visibleResults.map((result) => (
                      <ResultCard
                        key={`${result.source}-${result.id}`}
                        result={result}
                        query={aiKeywords || submittedQuery}
                        onPreview={handlePreview}
                        selected={previewResult?.id === result.id && previewResult?.source === result.source}
                      />
                    ))}
                  </div>
                ) : (
                  !isLoading && Object.keys(errors).length === 0 && (
                    <div className="text-center py-16">
                      <p className="text-sm font-medium text-gray-500">검색 결과가 없습니다.</p>
                      <p className="text-xs text-gray-400 mt-1">다른 검색어로 다시 시도해보세요.</p>
                      {!aiKeywords && !relatedSearchAttempted && /[가-힣]/.test(submittedQuery) && (
                        <button
                          type="button"
                          onClick={() => void handleSearch('related')}
                          className="mt-4 inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500/30"
                        >
                          유사 검색어로 검색하기
                        </button>
                      )}
                      {relatedSearchAttempted && (
                        <p className="mt-3 text-xs text-gray-400">유사한 검색 결과도 찾지 못했습니다.</p>
                      )}
                    </div>
                  )
                )}
              </>
            )}

            {/* Initial state */}
            {!hasSearched && !isLoading && (
              <div className={`empty-state ${hasAnyConnection ? 'search-ready' : 'onboarding-layout'}`}>
                {hasAnyConnection ? (
                  <>
                    <div>
                      <h2>무엇을 찾고 계신가요?</h2>
                      <p>문서 제목이나 대화 속 단어로 검색을 시작하세요.</p>
                      <div className="query-examples" aria-label="검색어 예시">
                        {['릴리스 노트', '배포 가이드', '회의록'].map((example) => (
                          <button key={example} type="button" onClick={() => { setQuery(example); inputRef.current?.focus(); }}>
                            <IconSearch size={13} />{example}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="search-guidance">
                      <h3>검색 범위를 좁히려면</h3>
                      <p>검색 대상과 기간을 먼저 선택하세요. 상세 필터에서 파일 유형과 제외할 단어도 지정할 수 있습니다.</p>
                    </div>
                  </>
                ) : (
                  <>
                  <div className="onboarding-main">
                    <h2>검색할 서비스를 연결하세요</h2>
                    <p>사용 중인 계정으로 연결하고, 필요한 자료를 찾아보세요.</p>
                    <div className="onboarding-services">
                      {([
                        { type: 'atlassian', title: 'Jira · Confluence', description: '이슈와 위키 문서' },
                        { type: 'google', title: 'Google Drive', description: '문서와 공유 파일' },
                        { type: 'mattermost', title: 'Mattermost', description: '채널과 대화' },
                      ] as const).map(service => (
                        <button key={service.type} type="button" className="onboarding-service" onClick={() => setActiveDrawer(service.type)}>
                          <IconService type={service.type} />
                          <span>
                            <span className="block text-sm font-semibold">{service.title}</span>
                            <span className="mt-1 block text-xs text-[var(--text-secondary)]">{service.description}</span>
                          </span>
                          <span className="connect-affordance">연결 <IconChevronRight /></span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <aside className="onboarding-note">
                    <h3>내 계정으로 찾는 업무 자료</h3>
                    <p>연결한 계정에 접근 권한이 있는 문서, 이슈, 대화를 검색합니다.</p>
                    <div className="onboarding-note-divider" />
                    <h3>연결은 이 브라우저에</h3>
                    <p>연결 정보는 현재 브라우저에 저장됩니다. 다른 기기에서는 다시 연결해 주세요.</p>
                  </aside>
                  </>
                )}
              </div>
            )}
          </div>
          <ResultScrollTools scrollContainer={mainScrollRef} results={visibleResults} />
        </main>
      </div>

      {/* Connection Drawer */}
      <Drawer
        open={activeDrawer !== null}
        type={activeDrawer}
        atlassianAuth={atlassianAuth}
        google={google}
        mattermost={mattermost}
        onClose={() => setActiveDrawer(null)}
      />
      {previewResult && (
        <ResultPreview
          result={previewResult}
          query={aiKeywords || submittedQuery}
          mattermostToken={previewMattermostToken}
          onClose={closePreview}
        />
      )}
    </div>
  );
}
