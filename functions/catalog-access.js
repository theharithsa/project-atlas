import { scopeFrom } from './sync-github.js';

// A closed request vocabulary. No caller-provided URL, headers or query string.
export function permittedPage(input, env) {
  try {
    if (
      env.ATLAS_PUBLIC_RELEASE_RECOVERY !== 'true' ||
      !input ||
      typeof input !== 'object' ||
      Object.keys(input).some((k) => !['repo', 'kind', 'page', 'state', 'etag'].includes(k))
    )
      return false;
    const { repo, kind, page, state, etag } = input;
    if (
      typeof repo !== 'string' ||
      !/^[-a-z0-9]{1,39}\/[\w.-]{1,100}$/i.test(repo) ||
      /\/\.+$/.test(repo) ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 100
    )
      return false;
    const { account, orgs } = scopeFrom(env);
    if (![account, ...orgs].includes(repo.split('/')[0].toLowerCase())) return false;
    if (kind === 'milestones') return ['open', 'closed'].includes(state) && etag === undefined;
    return kind === 'releases' && state === undefined && (etag == null || validTag(etag));
  } catch {
    return false;
  }
}
export const validTag = (value) => typeof value === 'string' && /^(?:W\/)?"[a-z0-9_-]{1,128}"$/i.test(value);

export async function readBounded(response, max = 4_000_000) {
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > max) throw Error('catalog_size');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

// Applied in both processes. No user, asset, reaction or permission objects cross the boundary.
export function projectPage(input, rows) {
  if (!Array.isArray(rows) || rows.length > 100) throw Error('catalog_shape');
  const fields =
    input.kind === 'releases'
      ? ['id', 'name', 'tag_name', 'html_url', 'published_at', 'body', 'draft', 'prerelease']
      : ['number', 'title', 'html_url', 'state', 'open_issues', 'closed_issues', 'closed_at', 'due_on'];
  return rows
    .filter((row) => {
      if (input.kind === 'releases' && row?.draft === true) return false;
      const prefix = 'https://github.com/' + input.repo + '/';
      if (
        typeof row?.html_url !== 'string' ||
        !row.html_url.startsWith(prefix) ||
        (input.kind === 'releases'
          ? row.draft !== false || !row.published_at || !row.html_url.startsWith(prefix + 'releases/tag/')
          : row.state !== input.state || row.html_url !== prefix + 'milestone/' + row.number)
      )
        throw Error('catalog_source');
      if (
        fields.some((key) => row[key] != null && !['string', 'number', 'boolean'].includes(typeof row[key]))
      )
        throw Error('catalog_field');
      return true;
    })
    .map((row) => Object.fromEntries(fields.map((key) => [key, row[key]])));
}
