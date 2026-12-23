import { build } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const outdir = 'dist/nte_viewer';
rmSync(outdir + '/modules', { recursive: true, force: true });
mkdirSync(outdir, { recursive: true });
await build({
  entryPoints: ['nte_viewer/viewer.js'],
  outdir,
  bundle: true,
  format: 'esm',
  splitting: true,
  minify: true,
  target: 'es2022',
  legalComments: 'eof',
  chunkNames: 'modules/[name]-[hash]',
});
for (const file of ['index.html', 'studio.css', 'mark.svg']) {
  copyFileSync('nte_viewer/' + file, outdir + '/' + file);
}
copyFileSync(
  'node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2',
  outdir + '/figtree.woff2',
);
const notices = [
  'three/LICENSE',
  '@fontsource-variable/figtree/LICENSE',
  'lucide/LICENSE',
  '@moeru/three-mmd/LICENSE.md',
  'fflate/LICENSE',
].map((file) => file + '\n' + readFileSync('node_modules/' + file, 'utf8'));
notices.push(
  'meshoptimizer decoder — Copyright (C) 2016-2026, by Arseny Kapoulkine\n' +
    notices[0].slice(notices[0].indexOf('Permission is hereby granted')),
);
notices.push(
  'babylon-mmd parser — MIT License — Copyright (c) 2024 noname\n' +
    notices[0].slice(notices[0].indexOf('Permission is hereby granted')),
);
writeFileSync(outdir + '/licenses.txt', notices.join('\n\n'));
