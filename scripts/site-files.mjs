// Preview and Firebase publish exactly these paths. Never glob local site files.
export const mime = new Map([
  ...['index.html', 'help.html', '404.html'].map(f => [f, 'text/html; charset=utf-8']),
  ...['styles.css','console.css','workspace.css','insights.css','delivery.css','releases.css','generated/astryx.css'].map(f => [f,'text/css; charset=utf-8']),
  ...['app', 'appearance', 'terrain', 'ui', 'work', 'workspace', 'overview', 'insights', 'insight-model', 'delivery', 'releases', 'release-model', 'builds', 'build-model', 'sdlc', 'model', 'portfolio', 'sharing', 'activity', 'activity-range', 'atlas-motion', 'generated/controls'].map((f) => [
    f + '.js',
    'text/javascript; charset=utf-8',
  ]),
  ['assets/atlas-mark.svg', 'image/svg+xml'],
  ['generated/icons.svg', 'image/svg+xml'],
  ['generated/space-grotesk.woff2', 'font/woff2'],
  ['generated/jetbrains-mono.woff2', 'font/woff2'],
  ['generated/licenses.txt', 'text/plain; charset=utf-8'],
]);
