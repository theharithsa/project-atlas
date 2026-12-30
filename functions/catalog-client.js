import { workloadToken } from './sync-public.js';
import { permittedPage, validTag, projectPage, readBounded } from './catalog-access.js';

// The feed has only a Google workload identity. It never reads the GitHub secret.
export function createCatalogClient({
  env = process.env,
  token = workloadToken,
  send = fetch,
  clock = Date.now,
} = {}) {
  let pausedUntil = 0;
  return async (input) => {
    if (
      !permittedPage(input, env) ||
      clock() < pausedUntil ||
      !/^[a-z][a-z0-9-]{4,29}$/.test(env.GCLOUD_PROJECT || '')
    )
      return null;
    const audience = 'https://us-east1-' + env.GCLOUD_PROJECT + '.cloudfunctions.net/atlasReleaseReader';
    try {
      const response = await send(audience, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(24000),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (await token(audience)) },
        body: JSON.stringify(input),
      });
      if (!response.ok) {
        await response.body?.cancel();
        if (response.status !== 404) pausedUntil = clock() + 60000;
        return null;
      }
      const result = JSON.parse(await readBounded(response, 4_200_000));
      if (result.unchanged === true && input.etag) return new Response(null, { status: 304 });
      const headers = {};
      if (validTag(result.etag)) headers.etag = result.etag;
      if (result.more === true) headers.link = '<>; rel="next"';
      return Response.json(projectPage(input, result.rows), { headers });
    } catch {
      pausedUntil = clock() + 60000;
      return null;
    }
  };
}
export const catalogPage = createCatalogClient();
