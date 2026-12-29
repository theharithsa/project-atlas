const api = 'https://api.github.com';
export const directoryRefreshSeconds = 600;

function nextCursor(link) {
  const next = link?.split(',').find((part) => /;\s*rel="next"/.test(part));
  if (!next) return null;
  const location = /^ *<([^>]+)>/.exec(next)?.[1];
  const url = new URL(location);
  const cursor = url.searchParams.get('after');
  if (url.origin !== api || !cursor) throw new Error('Invalid project directory cursor');
  return cursor;
}

// Cache membership only. Every feed refresh still verifies each board while signed out.
export function createProjectDirectory(readPage, clock = Date.now) {
  const cache = new Map();
  async function discover({account, kind}, loadPage = readPage) {
    const endpoint = new URL(api + '/' + kind + '/' + account + '/projectsV2');
    const key = endpoint.href;
    const cached = cache.get(key);
    if (cached && clock() < cached.expires) return cached.boards;
    endpoint.searchParams.set('q', 'is:open');
    endpoint.searchParams.set('per_page', '100');
    const found = new Map(), seenCursors = new Set();
    for (let page = 0; page < 100; page++) {
      const response = await loadPage(endpoint.href);
      const rows = await response.json();
      if (!Array.isArray(rows)) throw new Error('Invalid project directory');
      for (const row of rows) {
        if (row?.public !== true || row.state !== 'open' || row.closed_at || row.deleted_at ||
            row.owner?.login?.toLowerCase() !== account.toLowerCase() ||
            !Number.isSafeInteger(row.number) || row.number < 1) continue;
        const login = row.owner.login;
        found.set(row.number, {
          account: login, number: row.number,
          url: 'https://github.com/' + kind + '/' + login + '/projects/' + row.number,
        });
      }
      const cursor = nextCursor(response.headers.get('link'));
      if (!cursor) {
        const boards = [...found.values()];
        const checked = clock();
        cache.set(key, {boards, expires: checked + directoryRefreshSeconds * 1000, recentUntil: checked + 3600000});
        return boards;
      }
      if (seenCursors.has(cursor)) throw new Error('Repeated project directory cursor');
      seenCursors.add(cursor);
      // GitHub can return numeric owner aliases. Rebuild the route from the configured owner.
      endpoint.searchParams.set('after', cursor);
    }
    throw new Error('Project directory exceeds page limit');
  }
  // These are discovery candidates only. Callers must verify each signed-out
  // board again, including its current owner, visibility and open state.
  discover.recent = ({account, kind}) => {
    const hit = cache.get(api + '/' + kind + '/' + account + '/projectsV2');
    if (!hit || clock() >= hit.recentUntil) return null;
    return hit.boards;
  };
  return discover;
}
