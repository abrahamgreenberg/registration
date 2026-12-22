// Assembles the public demo site into .output/demo-site/ from a finished `pnpm build`:
// the extension's own files, a browser-API shim, the mock registration site and
// the page around them. Pure static files; nothing here is a second app.
//
//   pnpm build && node demo/site/build.mjs
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';

const EXT = resolve('.output/chrome-mv3');
const OUT = resolve('.output/demo-site');
if (!existsSync(EXT)) {
  console.error('No build found. Run: pnpm build');
  process.exit(1);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync(EXT, OUT, { recursive: true });
rmSync(join(OUT, 'manifest.json'));

// The shim has to run before the extension's own scripts do.
const SHIM = '<script src="/shim.js"></script>';
for (const page of ['options.html', 'sidepanel.html', 'offscreen.html']) {
  const file = join(OUT, page);
  const html = readFileSync(file, 'utf8');
  if (!html.includes('<head>')) throw new Error(`${page} has no <head>`);
  writeFileSync(file, html.replace('<head>', `<head>\n    ${SHIM}`));
}

// The demo's own look for the panel's project links.
const panel = join(OUT, 'sidepanel.html');
writeFileSync(
  panel,
  readFileSync(panel, 'utf8').replace(
    '</head>',
    '<link rel="stylesheet" href="/sidepanel-demo.css">\n</head>',
  ),
);

const site = resolve('demo/site');
for (const f of [
  'index.html',
  'site.css',
  'site.js',
  'shim.js',
  'seed.json',
  'registration-demo.css',
  'registration-demo.js',
  'tutorial.js',
  'sidepanel-demo.css',
]) {
  copyFileSync(join(site, f), join(OUT, f));
}

// The mock registration site, with the shortcuts wired in like everywhere
// else, no Submit step and a tighter layout.
const reg = readFileSync(
  resolve('demo/mock-registration/registration.html'),
  'utf8',
);
writeFileSync(
  join(OUT, 'registration.html'),
  reg
    .replace(
      '<head>',
      `<head>\n${SHIM}\n<link rel="stylesheet" href="/fonts.css">`,
    )
    .replace(
      '</head>',
      '<link rel="stylesheet" href="/registration-demo.css">\n</head>',
    )
    .replace(
      '</body>',
      '<script src="registration-demo.js"></script>\n</body>',
    ),
);
copyFileSync(
  resolve('demo/mock-registration/registration.js'),
  join(OUT, 'registration.js'),
);

// The fonts the pages use, so no third party is contacted.
const fonts = resolve('node_modules/@fontsource-variable');
copyFileSync(
  join(fonts, 'inter/files/inter-latin-wght-normal.woff2'),
  join(OUT, 'inter.woff2'),
);
writeFileSync(
  join(OUT, 'fonts.css'),
  "@font-face{font-family:Inter;font-weight:100 900;src:url(/inter.woff2) format('woff2')}\n",
);
console.log(`Wrote ${OUT}`);
