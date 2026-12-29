import 'server-only';

const fields = {
  종류: 'title',
  분류: 'select',
  링크: 'url',
  텍스트: 'rich_text',
} as const;

const uuidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export interface InfoItem {
  id: string;
  title: string;
  category: string;
  url: string | null;
  note: string;
}

export function getInfoConfig() {
  const cloudId = process.env.INFO_CONFLUENCE_CLOUD_ID?.trim();
  const pageId = process.env.INFO_CONFLUENCE_PAGE_ID?.trim();
  const dataSourceId = process.env.INFO_NOTION_DATA_SOURCE_ID?.trim();
  const notionToken = process.env.INFO_NOTION_TOKEN?.trim();

  if (!cloudId || !uuidPattern.test(cloudId) || !pageId || !/^[1-9]\d{0,19}$/.test(pageId) ||
      !dataSourceId || !uuidPattern.test(dataSourceId) || !notionToken || /\s/.test(notionToken)) return null;

  return { cloudId, pageId, dataSourceId, notionToken };
}

type InfoConfig = NonNullable<ReturnType<typeof getInfoConfig>>;

export async function checkInfoAccess(
  config: InfoConfig, token: string, signal: AbortSignal,
): Promise<'allowed' | 'expired' | 'denied'> {
  const params = new URLSearchParams({ cql: `type = page AND id = ${config.pageId}`, limit: '1' });
  const response = await fetch(`https://api.atlassian.com/ex/confluence/${config.cloudId}/rest/api/search?${params}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    cache: 'no-store', redirect: 'error', signal,
  });
  if (response.status === 401) return 'expired';
  if (response.status === 403 || response.status === 404) return 'denied';
  if (!response.ok) throw new Error('Confluence access check failed');

  const { results } = await response.json();
  if (!Array.isArray(results)) throw new Error('Unexpected Confluence response');
  return results.some((result) => result?.content?.type === 'page' && result.content.id === config.pageId)
    ? 'allowed' : 'denied';
}

function plainText(parts: unknown, maxLength: number) {
  if (!Array.isArray(parts)) return '';
  return parts.map((part) => typeof part?.plain_text === 'string' ? part.plain_text : '').join('').trim().slice(0, maxLength);
}

function safeLink(value: unknown) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export async function readSharedInfo(config: InfoConfig, signal: AbortSignal): Promise<InfoItem[]> {
  const source = `https://api.notion.com/v1/data_sources/${config.dataSourceId}`;
  const headers = {
    Authorization: `Bearer ${config.notionToken}`,
    'Notion-Version': '2026-12-01',
    'Content-Type': 'application/json',
  };
  const options = { headers, cache: 'no-store', redirect: 'error', signal } as const;
  const schemaResponse = await fetch(source, options);
  if (!schemaResponse.ok) throw new Error('Notion schema request failed');
  const schema = await schemaResponse.json();
  const names = Object.keys(fields);
  if (schema?.object !== 'data_source' || !schema.properties || Object.keys(schema.properties).length !== names.length ||
      !Object.entries(fields).every(([name, type]) => schema.properties[name]?.type === type)) {
    throw new Error('Unexpected INFO shared data source schema');
  }

  const query = new URL(`${source}/query`);
  for (const name of names) query.searchParams.append('filter_properties', name);
  const rows: InfoItem[] = [];
  let cursor: string | undefined;
  for (let batch = 0; batch < 10; batch++) {
    const response = await fetch(query, {
      ...options, method: 'POST',
      body: JSON.stringify({ result_type: 'page', page_size: 100, start_cursor: cursor,
        sorts: [{ property: '분류', direction: 'ascending' }, { property: '종류', direction: 'ascending' }] }),
    });
    if (!response.ok) throw new Error('Notion query failed');
    const data = await response.json();
    if (!Array.isArray(data?.results) || typeof data.has_more !== 'boolean') throw new Error('Unexpected Notion query response');

    for (const page of data.results) {
      if (page?.object !== 'page' || typeof page.id !== 'string' || page.in_trash || page.archived) continue;
      const props = page.properties;
      const title = plainText(props?.종류?.title, 240);
      if (!title) continue;
      const category = props.분류?.select?.name;
      rows.push({
        id: page.id, title, category: typeof category === 'string' ? category.slice(0, 80) : '',
        url: safeLink(props.링크?.url), note: plainText(props.텍스트?.rich_text, 2000),
      });
    }
    if (!data.has_more) return rows;
    if (typeof data.next_cursor !== 'string' || !data.next_cursor || data.next_cursor === cursor) {
      throw new Error('Invalid Notion pagination cursor');
    }
    cursor = data.next_cursor;
  }
  throw new Error('INFO result exceeds page limit');
}
