import {catalogPage} from './catalog-client.js';
import { createHash } from 'node:crypto';

const ttl = 180000;
const maxPages = 100;
const maxBytes = 4_000_000;
const stages = ['development', 'internal-testing', 'closed-testing', 'open-beta', 'production', 'unknown'];
const platforms = ['android', 'ios', 'web', 'backend', 'other'];
const marker = /<!--\s*atlas-release:v1\s+([\s\S]*?)\s*-->/g;
function requireSource(ok) {
  if (!ok) throw new Error('Invalid public release page');
}
function field(value, length = 180) {
  return typeof value === 'string' ? value.slice(0, length) : '';
}

export function releaseMetadata(body, title) {
  const matches = [...body.matchAll(marker)];
  let declared = {};
  if (matches.length === 1 && matches[0][1].length <= 2048) {
    try {
      const value = JSON.parse(matches[0][1]);
      if (value && typeof value === 'object' && !Array.isArray(value)) declared = value;
    } catch {
      // Unknown or malformed metadata cannot certify a rollout.
    }
  }
  const labels = [...body.matchAll(/^Release stage:\s*([a-z -]+)[ \t]*$/gim)];
  const label = labels.length === 1 ? labels[0][1].trim().toLowerCase().replaceAll(' ', '-') : null;
  // Only explicit, affirmative availability statements qualify. A submission,
  // intended audience or pending review alone says nothing about distribution.
  const confirmed = [
    ...body.matchAll(
      /^Google Play confirmed availability for (internal testers|closed testers|open beta testers)\.(?: |$)/gm,
    ),
  ];
  const listing =
    confirmed.length === 1
      ? {
          'internal testers': 'internal-testing',
          'closed testers': 'closed-testing',
          'open beta testers': 'open-beta',
        }[confirmed[0][1]]
      : null;
  const stage = matches.length ? declared.stage : labels.length ? label : listing;
  const build = declared.build ?? /\bbuild\s+#?([0-9]+)\b/i.exec(title)?.[1];
  return {
    stage: stages.includes(stage) ? stage : 'unknown',
    evidence:
      stages.includes(stage) && stage !== 'unknown'
        ? matches.length
          ? 'metadata'
          : label
            ? 'label'
            : 'availability'
        : null,
    build:
      /^[0-9]{1,16}$/.test(String(build)) && ['string', 'number'].includes(typeof build)
        ? String(build)
        : null,
    platform: platforms.includes(declared.platform) ? declared.platform : null,
    milestone: Number.isSafeInteger(declared.milestone) && declared.milestone > 0 ? declared.milestone : null,
  };
}

export function mapRelease(row, repo) {
  if (row?.draft === true) return null;
  requireSource(
    row?.draft === false && typeof row.prerelease === 'boolean' && Number.isSafeInteger(row.id) && row.id > 0,
  );
  const prefix = 'https://github.com/' + repo + '/releases/tag/';
  const tagName = row.tag_name;
  const url = row.html_url;
  requireSource(
    typeof tagName === 'string' &&
      tagName.length > 0 &&
      tagName.length < 500 &&
      typeof url === 'string' &&
      url.startsWith(prefix) &&
      new URL(url).href === url &&
      decodeURIComponent(url.slice(prefix.length)) === tagName &&
      !/[?#]/.test(url),
  );
  requireSource(typeof row.published_at === 'string' && Number.isFinite(Date.parse(row.published_at)));
  const body = field(row.body, 125000);
  const title = field(row.name, 300) || tagName;
  const notes = body.replace(marker, '').trim();
  return {
    repo,
    id: String(row.id),
    url,
    tagName,
    title,
    classification: row.prerelease ? 'prerelease' : 'stable',
    publishedAt: new Date(row.published_at).toISOString(),
    ...releaseMetadata(body, title),
    notes: notes.slice(0, 16000),
    truncated: notes.length > 16000 || row.body?.length > body.length,
  };
}

async function bounded(response) {
  let size = 0;
  const chunks = [];
  for await (const chunk of response.body) {
    size += chunk.length;
    requireSource(size <= maxBytes);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

// An unchanged, signed-out index avoids spending scarce anonymous REST quota
// every three minutes. It is only a change detector, never a source of stages.
export function indexStamp(html, repo) {
  const data = /<script\b[^>]*data-target="react-app.embeddedData"[^>]*>([\s\S]*?)<\/script>/.exec(html);
  const route = JSON.parse(data?.[1] || '{}').payload?.releasesIndexRoute;
  if (!Array.isArray(route?.toc) || route.repository?.ownerLogin + '/' + route.repository?.name !== repo)
    return null;
  const sections = html.split(/<section\b[^>]*data-release-anchor="[^"]+"[^>]*>/).slice(1);
  if (sections.length !== route.toc.length) return null;
  const signs = sections.map((section) => [
    section.includes('>Pre-release</span>'),
    section.match(/released this\s*<relative-time[^>]*datetime="([^"]+)/)?.[1],
    section.match(/data-test-selector="body-content"[^>]*>([\s\S]*?)<\/div>/)?.[1],
  ]);
  return createHash('sha256')
    .update(JSON.stringify([route.toc, signs]))
    .digest('hex');
}

export function createReleasePages(send = fetch, clock = Date.now, readCatalog = catalogPage) {
  const pages = new Map(),
    pending = new Map();
  let pauseUntil = 0,
    bytes = 0;
  function drop(key) {
    bytes -= pages.get(key)?.bytes || 0;
    pages.delete(key);
  }
  async function request(url, accept, etag) {
    return send(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
      headers: {
        Accept: accept,
        'User-Agent': 'Project-Atlas-Public-Dashboard',
        ...(etag ? { 'If-None-Match': etag } : {}),
      },
    });
  }
  async function stamp(repo) {
    try {
      const r = await request('https://github.com/' + repo + '/releases', 'text/html');
      if (!r.ok) {
        await r.body?.cancel();
        if ([401, 403, 404, 410, 451].includes(r.status))
          throw Object.assign(new Error('Unavailable'), { status: r.status });
        return null;
      }
      return indexStamp(await bounded(r), repo);
    } catch (error) {
      if (error.status) throw error;
      return null;
    }
  }
  function capacity() {
    if (pauseUntil > clock())
      throw Object.assign(new Error('Release capacity'), {
        retryAfter: Math.ceil((pauseUntil - clock()) / 1000),
      });
  }
  async function read(repo, page, hit) {
    const signature = page === 1 ? await stamp(repo) : null;
    if (signature && hit?.signature === signature && clock() - hit.restAt < 3600000)
      return { ...hit, at: clock() };
    let res = await readCatalog({repo,kind:'releases',page,etag:hit?.etag});
    if (!res) {
      capacity();
      const url = 'https://api.github.com/repos/' + repo + '/releases?per_page=100&page=' + page;
      res = await request(url, 'application/vnd.github+json', hit?.etag);
    }
    const remaining = res.headers.get('x-ratelimit-remaining');
    const retry = res.headers.get('retry-after');
    if (res.status === 429 || retry || (remaining !== null && Number(remaining) <= 8)) {
      const until = Number(res.headers.get('x-ratelimit-reset')) * 1000;
      const after = /^\d+$/.test(retry) ? clock() + Number(retry) * 1000 : Date.parse(retry);
      pauseUntil = Math.max(pauseUntil, clock() + 60000, until || 0, after || 0);
    }
    if (res.status === 304 && hit?.etag) return { ...hit, signature, at: clock(), restAt: clock() };
    if (!res.ok) {
      await res.body?.cancel();
      capacity();
      throw Object.assign(new Error('Public releases unavailable'), { status: res.status });
    }
    const body = JSON.parse(await bounded(res));
    requireSource(Array.isArray(body) && body.length <= 100);
    const releases = body
      .map((row) => mapRelease(row, repo))
      .filter(Boolean)
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || Number(b.id) - Number(a.id));
    requireSource(new Set(releases.map((r) => r.id)).size === releases.length);
    const more = /rel="next"/.test(res.headers.get('link') || '');
    const data = {
      repo,
      page,
      releases,
      next: more && page < maxPages ? page + 1 : null,
      partial: more && page === maxPages,
    };
    return { data, signature, at: clock(), restAt: clock(), etag: res.headers.get('etag') };
  }
  return async (repo, page = 1) => {
    requireSource(
      /^[\w-]+\/[\w.-]+$/.test(repo) &&
        !/\/\.+$/.test(repo) &&
        Number.isInteger(page) &&
        page >= 1 &&
        page <= maxPages,
    );
    const key = repo + ':' + page;
    const hit = pages.get(key);
    if (hit && clock() - hit.at < ttl) return hit.data;
    if (pending.has(key)) return pending.get(key);
    requireSource(pending.size < 10);
    const task = read(repo, page, hit)
      .then((entry) => {
        if (page === 1 && hit && hit.data !== entry.data) {
          for (const k of pages.keys()) if (k.startsWith(repo + ':')) drop(k);
        }
        drop(key);
        entry.bytes = Buffer.byteLength(JSON.stringify(entry.data));
        while (pages.size && (pages.size >= 64 || bytes + entry.bytes > 20_000_000))
          drop(pages.keys().next().value);
        pages.set(key, entry);
        bytes += entry.bytes;
        return entry.data;
      })
      .catch((error) => {
        if ([401, 403, 404, 410, 451].includes(error.status))
          for (const k of pages.keys()) if (k.startsWith(repo + ':')) drop(k);
        throw error;
      })
      .finally(() => pending.delete(key));
    pending.set(key, task);
    return task;
  };
}

export const publicReleasePage = createReleasePages();
