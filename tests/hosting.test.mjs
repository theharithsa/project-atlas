import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { mime } from '../scripts/site-files.mjs';
import { stageHosting } from '../scripts/stage-hosting.mjs';

test('only inventoried site files reach Hosting, including on a repeated build', async t => {
  const root = await mkdtemp(join(tmpdir(), 'atlas-hosting-'));
  t.after(() => rm(root, {recursive:true, force:true}));
  const target = join(root, 'dist', 'hosting');
  for (const path of [...mime.keys(), 'scratch.css', 'generated/extra.js', 'snapshot.json']) {
    const file = join(root, 'site', path);
    await mkdir(dirname(file), {recursive:true});
    await writeFile(file, path);
  }
  await stageHosting(root);
  await writeFile(join(target, 'stale.js'), 'old');
  await stageHosting(root);
  const entries = await readdir(target, {recursive:true, withFileTypes:true});
  const files = entries.filter(e => e.isFile()).map(e =>
    join(e.parentPath, e.name).slice(target.length + 1).split(sep).join('/'));
  assert.deepEqual(files.sort(), [...mime.keys()].sort());
  for (const file of files) assert.equal(await readFile(join(target,file),'utf8'),file);
  await unlink(join(root, 'site', 'app.js'));
  await assert.rejects(stageHosting(root), {code:'ENOENT'});
});

test('staged HTML references only existing public resources and help sections', async () => {
  const root = new URL('../dist/hosting/', import.meta.url);
  const help = await readFile(new URL('help.html',root),'utf8');
  for (const name of ['index.html','help.html','404.html']) {
    const html = await readFile(new URL(name,root),'utf8');
    for (const [,href] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (/^(https:|#)/.test(href)) continue;
      if (name === '404.html') assert.ok(href.startsWith('/'),href);
      const {pathname, hash} = new URL(href,'https://atlas.test/');
      assert.ok(mime.has(pathname.slice(1) || 'index.html'), href);
      if (pathname === '/help.html' && hash) assert.ok(help.includes('id="' + hash.slice(1) + '"'),href);
    }
  }
});

test('Hosting contains the two local variable fonts and their complete notices', async () => {
  const root = new URL('../dist/hosting/generated/', import.meta.url);
  const notices = await readFile(new URL('licenses.txt', root), 'utf8');
  for (const font of ['jetbrains-mono', 'space-grotesk']) {
    const file = await readFile(new URL(font + '.woff2', root));
    assert.equal(file.toString('ascii', 0, 4), 'wOF2', font);
    assert.equal(file.readUInt32BE(8), file.length, font);
    const license = new URL('../node_modules/@fontsource-variable/' + font + '/LICENSE', import.meta.url);
    assert.ok(notices.includes(font + '\n\n' + await readFile(license, 'utf8')), font);
  }
});
