import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';

const dist = new URL('./dist/heron-enter/', import.meta.url);
await mkdir(dist, { recursive: true });
await build({
  entryPoints: [new URL('./main.mjs', import.meta.url).pathname],
  outfile: new URL('./main.js', dist).pathname,
  bundle: true,
  platform: 'browser',
  format: 'cjs',
  external: ['obsidian'],
});
await copyFile(new URL('./manifest.json', import.meta.url), new URL('./manifest.json', dist));
