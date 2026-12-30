import {deliveryRoute, createDelivery, deliveryMembership} from './delivery.js';
import {historyRoute, historyPayload} from './history.js';
import {developerFromPath, publicDeveloperActivity} from './activity.js';
import { onRequest } from 'firebase-functions/v2/https';
import { currentPortfolio } from './feed.js';
import {ownerFromPath, publicOwnerFeed, missingOwner} from './owner-feed.js';

import {recoverPublicJobs} from './sync-public.js';
export {atlasReleaseReader} from './catalog-reader.js';
export {atlasGitHubDetails, atlasGitHubSync} from './sync.js';

const publicDelivery = createDelivery(deliveryMembership(currentPortfolio), undefined, Date.now, recoverPublicJobs);

export const atlasPublicFeed = onRequest(
  {
    region: 'us-east1',
    timeoutSeconds: 100,
    memory: '512MiB',
    maxInstances: 2,
    minInstances: 0,
    invoker: 'public',
    serviceAccount: 'atlas-feed@' + (process.env.GCLOUD_PROJECT || 'local-preview') + '.iam.gserviceaccount.com',
  },
  async (req, res) => {
    res.set('X-Content-Type-Options', 'nosniff');
    const delivery = deliveryRoute(req.path);
    const history = historyRoute(req.path);
    const owner = ownerFromPath(req.path);
    const developer = developerFromPath(req.path);
    if (
      (!delivery && !owner && !developer && !history && !['/', '/api/v1/portfolio'].includes(req.path)) ||
      Object.keys(req.query).length
    )
      return res.status(404).end();
    if (!['GET', 'HEAD'].includes(req.method))
      return res.set('Allow', 'GET, HEAD').status(405).end();
    try {
      if (delivery) {
        const result = await publicDelivery(delivery);
        return res.set('Cache-Control','no-store').json(result);
      }
      if (history) {
        const result = await historyPayload(history, publicOwnerFeed);
        const summary = result.lifetime || result.activity;
        const records = summary ? [summary] : Object.values(result.repositories);
        const ttl = Math.min(60, ...records.map(item => item.retryAfterSeconds));
        return res.set('Cache-Control', 'public, max-age=0, s-maxage=' + ttl + ', must-revalidate').json(result);
      }
      if (developer) {
        const activity = await publicDeveloperActivity(developer);
        const ttl = activity.status === 'complete' ? 3600 : 300;
        const age = Math.ceil((Date.now() - Date.parse(activity.checkedAt)) / 1000);
        return res.set('Cache-Control', 'public, max-age=0, s-maxage=' + Math.max(0, Math.min(60, ttl - age)) + ', must-revalidate')
          .json({login:developer, activity});
      }
      const data = owner ? await publicOwnerFeed(owner) : await currentPortfolio();
      // Share the remaining cache lifetime across Hosting edges and across visitors.
      const ttl = data.unavailable.length ? 20 : 60;
      const remaining = Math.max(
        0,
        ttl - Math.ceil((Date.now() - Date.parse(data.capturedAt)) / 1000),
      );
      return res
        .set(
          'Cache-Control',
          'public, max-age=0, s-maxage=' + remaining + ', must-revalidate',
        )
        .json(data);
    } catch (error) {
      if (delivery && error.retryAfter) return res.status(503).set('Cache-Control','no-store')
        .set('Retry-After',String(error.retryAfter)).json({error:'delivery_capacity'});
      if (history && missingOwner(error)) return res.status(404).set('Cache-Control','no-store').json({error:'public_history_unavailable'});
      if ((delivery || owner) && missingOwner(error))
        return res.status(404).set('Cache-Control', 'no-store').json({error: 'public_owner_unavailable'});
      return res
        .status(503)
        .set('Cache-Control', 'no-store')
        .set('Retry-After', '30')
        .json({ error: 'github_unavailable' });
    }
  },
);
