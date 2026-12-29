import {deliveryRoute, createDelivery, deliveryMembership} from '../functions/delivery.js';
import { mime } from './site-files.mjs';
import {historyRoute, historyPayload} from '../functions/history.js';
import {developerFromPath, publicDeveloperActivity} from '../functions/activity.js';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import {ownerFromPath, publicOwnerFeed, missingOwner} from '../functions/owner-feed.js';
import { createFeed } from '../functions/feed.js';
import { collectPortfolio } from '../functions/github.js';
import { createOwnerSettings } from '../functions/owner-settings.js';

const settingsFile = new URL('../config/owners.json', import.meta.url);
const localSettings = createOwnerSettings(async () =>
  JSON.parse(await readFile(settingsFile, 'utf8')));
const currentPortfolio = createFeed(() => collectPortfolio(localSettings));

const publicDelivery = createDelivery(deliveryMembership(currentPortfolio));

const site = new URL('../site/', import.meta.url);
const server = createServer(async (req, res) => {
  const pathname = req.url.split('?')[0];
  const path = pathname === '/' ? 'index.html' : pathname.slice(1);
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  const delivery = deliveryRoute(req.url);
  const history = historyRoute(req.url);
  const owner = ownerFromPath(req.url);
  const developer = developerFromPath(req.url);
  try {
    if (delivery || history || developer || owner || req.url === '/api/v1/portfolio') {
      const data = delivery ? await publicDelivery(delivery) : history ? await historyPayload(history, publicOwnerFeed) : developer ? {login:developer, activity:await publicDeveloperActivity(developer)} : owner ? await publicOwnerFeed(owner) : await currentPortfolio();
      res
        .writeHead(200, { 'Content-Type': 'application/json' })
        .end(req.method === 'HEAD' ? undefined : JSON.stringify(data));
    } else if (mime.has(path)) {
      const content = await readFile(new URL(path, site));
      res
        .writeHead(200, { 'Content-Type': mime.get(path) })
        .end(req.method === 'HEAD' ? undefined : content);
    } else if (path.startsWith('api/')) {
      res.writeHead(404).end();
    } else {
      const content = await readFile(new URL('404.html', site));
      res.writeHead(404, {'Content-Type': mime.get('404.html')})
        .end(req.method === 'HEAD' ? undefined : content);
    }
  } catch (error) {
    if (delivery && error.retryAfter) {
      res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store','Retry-After':String(error.retryAfter)})
        .end('{"error":"delivery_capacity"}');
      return;
    }
    if (history && missingOwner(error)) {
      res.writeHead(404, {'Content-Type':'application/json','Cache-Control':'no-store'}).end('{"error":"public_history_unavailable"}');
      return;
    }
    if ((delivery || owner) && missingOwner(error)) {
      res.writeHead(404, {'Content-Type':'application/json', 'Cache-Control':'no-store'}).end('{"error":"public_owner_unavailable"}');
      return;
    }
    res
      .writeHead(503, {
        'Content-Type': 'application/json',
        'Retry-After': '30',
      })
      .end('{"error":"source_unavailable"}');
  }
});
server.listen(Number(process.argv[2] || 4179), '127.0.0.1', () =>
  console.log(
    'Project Atlas on http://127.0.0.1:' + server.address().port + '/',
  ),
);
