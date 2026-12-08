import { build } from 'esbuild';

await build({
  entryPoints: ['public/js/app.js'],
  bundle: true,
  minify: true,
  splitting: true,
  format: 'esm',
  outdir: 'public/build',
});
