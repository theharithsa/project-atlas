import { copyFile, lstat, mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mime } from './site-files.mjs';

export async function stageHosting(root) {
  const dist = join(root, 'dist');
  const target = join(dist, 'hosting');
  await mkdir(dist, {recursive:true});
  if (!(await lstat(dist)).isDirectory()) throw new Error('Expected a local dist directory');
  await rm(target, {recursive:true, force:true});
  for (const name of mime.keys()) {
    for (const dir of ['site', dirname(join('site', name))]) {
      if (!(await lstat(join(root, dir))).isDirectory()) throw new Error('Unexpected directory: ' + dir);
    }
    const source = join(root, 'site', name);
    if (!(await lstat(source)).isFile()) throw new Error('Expected a regular file: ' + name);
    const destination = join(target, name);
    await mkdir(dirname(destination), {recursive:true});
    await copyFile(source, destination);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await stageHosting(fileURLToPath(new URL('../', import.meta.url)));
  console.log('Staged %d public files for Atlas Hosting.', mime.size);
}
