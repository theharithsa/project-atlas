import {e, icon, url, tabs} from './ui.js';

const sections = [
  ['overview', 'Overview', 'grid'], ['sprints', 'Work', 'sprint'],
  ['sdlc','SDLC','flow'], ['builds','Builds','hammer'], ['roadmap', 'Releases', 'road'], ['insights', 'Insights', 'insights'], ['activity', 'Activity', 'code'],
];
const workPages = [['sprints', 'Sprints'], ['backlog', 'Backlog'], ['history', 'Closed issues']];

export function primaryNavigation(route) {
  const active = workPages.some(([key]) => key === route?.page) ? 'sprints' : route?.page;
  const product = route?.product || 'all';
  return `<nav class="primary-nav" aria-label="Workspace">${sections.map(([key, label, glyph]) => {
    const current = key === active;
    const filters = {};
    if (['insights','builds'].includes(key) && ['insights','builds'].includes(route?.page)) {
      for (const name of ['window','from','to']) filters[name]=route.q.get(name);
    }
    if (['sdlc','builds'].includes(key) && ['sdlc','builds'].includes(route?.page)) filters.repo=route.q.get('repo');
    const href = key === route?.page ? url(key, product, Object.fromEntries(route.q)) : url(key, product,filters);
    return `<a href="${e(href)}"${current ? ' aria-current="location"' : ''}>${icon(glyph,17)}<span>${label}</span></a>`;
  }).join('')}</nav>`;
}

export function sectionNavigation(route) {
  if (workPages.some(([key]) => key === route.page)) {
    return tabs('Work views', workPages.map(([key, label]) => [key, label, url(key, route.product)]), route.page);
  }
  if (route.page === 'insights') {
    const range = {window:route.q.get('window'),from:route.q.get('from'),to:route.q.get('to')};
    return tabs('Insight views',[
      ['work','Repository work',url('insights',route.product,range)],
      ['builds','Builds by project',url('insights',route.product,{view:'builds',...range})],
    ],route.q.get('view')==='builds'?'builds':'work');
  }
  if (route.page === 'roadmap') {
    const common = {repo:route.q.get('repo'),platform:route.q.get('platform')};
    const publications = { ...common, match:route.q.get('match'), class:route.q.get('class'),stage:route.q.get('stage'),
      from:route.q.get('from'), to:route.q.get('to') };
    const view = route.q.get('view');
    if (!['published','history'].includes(view)) {
      delete publications.from;
      delete publications.to;
    }
    return tabs('Release views', [
      ['planned', 'Upcoming', url('roadmap', route.product,common)],
      ['published', 'Published', url('roadmap', route.product, {...publications,view:'published'})],
      ['history', 'Release history', url('roadmap', route.product, {...publications,view:'history'})],
    ], ['published','history'].includes(view) ? view : 'planned');
  }
  return '';
}

export function changeProduct(route, product) {
  const filters = new URLSearchParams(route.q);
  for (const key of ['product', 'board', 'sprint', 'show', 'find', 'page', 'repo', 'group', 'items', 'batch','stage','workflow','branch']) filters.delete(key);
  return url(route.page, product, Object.fromEntries(filters));
}

// A sprint ID belongs to its board. The separate board key lets an all-product
// workspace inspect a sprint without silently narrowing its product selector.
export function sprintHref(product, board, sprint, filters = {}) {
  return url('sprints', product, {sprint, ...filters, board:product === 'all' ? board : null});
}
