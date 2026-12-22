// build.mjs — turns index.html (the editable source) into a fast-loading dist/.
//
// The source page compiles its JSX in the browser with Babel on every visit,
// using React's development build. That is slow on phones. This script does the
// same compile once, at deploy time, with the same Babel version and options, and:
//   • writes every <script type="text/babel"> block, in order, to dist/app.<hash>.js
//   • swaps React / ReactDOM development builds for the production builds
//   • drops the in-browser Babel download (~3 MB)
//   • copies the other static files next to it
// index.html itself still works unbuilt (open it directly to develop).
//
//   • minifies it (terser)
// Run: npm run build   (Vercel runs this on every deploy; see vercel.json)
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { minify } from 'terser';

const require = createRequire(import.meta.url);
const Babel = require('@babel/standalone');

const SRC = 'index.html';
const OUT = 'dist';
const STATIC = ['sw.js', 'manifest.json', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'sg-foods.json'];

// React 18.3.1 production builds (same files as on npm; hashes checked against node_modules below)
const REACT = {
  dev: 'https://unpkg.com/react@18.3.1/umd/react.development.js',
  prod: 'https://unpkg.com/react@18.3.1/umd/react.production.min.js',
  file: 'react/umd/react.production.min.js',
};
const REACT_DOM = {
  dev: 'https://unpkg.com/react-dom@18.3.1/umd/react-dom.development.js',
  prod: 'https://unpkg.com/react-dom@18.3.1/umd/react-dom.production.min.js',
  file: 'react-dom/umd/react-dom.production.min.js',
};

const fail = (msg) => { console.error('build: ' + msg); process.exit(1); };
const sri = (buf) => 'sha384-' + createHash('sha384').update(buf).digest('base64');

let html = readFileSync(SRC, 'utf8');

// 1. Compile the text/babel blocks exactly as Babel standalone does in the browser
//    (see buildBabelOptions in @babel/standalone), minus the inline source maps.
const BLOCK = /<script type="text\/babel">([\s\S]*?)<\/script>\s*/g;
const parts = [];
let i = 0;
html = html.replace(BLOCK, (_, code) => {
  i += 1;
  try {
    const out = Babel.transform(code, {
      filename: `block${i}.jsx`,
      presets: ['react', 'env'],
      plugins: ['transform-class-properties', 'transform-object-rest-spread', 'transform-flow-strip-types'],
      sourceMaps: false,
      compact: false,
      comments: false,
    }).code;
    parts.push(`// ── block ${i}\n${out}\n;`);
  } catch (e) {
    fail(`JSX block ${i} did not compile:\n${e.message}`);
  }
  return i === 1 ? '<!--APP-->\n' : '';
});
if (!parts.length) fail('no <script type="text/babel"> blocks found');

// Minify. Top-level names are left alone: the blocks share them as globals.
const min = await minify(parts.join('\n'), {
  ecma: 5, toplevel: false, compress: { passes: 1 }, mangle: true, format: { comments: false },
});
if (!min.code) fail('minify produced nothing');
const js = min.code;
const hash = createHash('sha256').update(js).digest('hex').slice(0, 12);
const appFile = `app.${hash}.js`;

// 2. Swap the script tags: production React, no Babel, compiled app (deferred, so it runs
//    after the page is parsed, as the Babel scripts did).
const tag = (src, integrity) =>
  `<script src="${src}" integrity="${integrity}" crossorigin="anonymous"></script>`;
const swap = (lib) => {
  const buf = readFileSync('node_modules/' + lib.file);
  const re = new RegExp(`<script src="${lib.dev.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}"[^>]*></script>`);
  if (!re.test(html)) fail('could not find ' + lib.dev);
  html = html.replace(re, tag(lib.prod, sri(buf)));
};
swap(REACT);
swap(REACT_DOM);

const babelTag = /<script src="https:\/\/unpkg\.com\/@babel\/standalone@[^"]+"[^>]*><\/script>\n?/;
if (!babelTag.test(html)) fail('could not find the Babel script tag');
html = html.replace(babelTag, '');
html = html.replace('<!--APP-->\n', `<script src="/${appFile}" defer></script>\n\n`);
// Root-relative paths, so pages served at deeper paths (/g/handle, /f/code) still find their files.
for (const f of ['manifest.json', 'apple-touch-icon.png']) html = html.split(`href="${f}"`).join(`href="/${f}"`);
html = html.split("register('./sw.js')").join("register('/sw.js')");

// 3. Write dist/
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
writeFileSync(`${OUT}/index.html`, html);
writeFileSync(`${OUT}/${appFile}`, js);
// what an open app asks for, to know whether it's still the newest version
writeFileSync(`${OUT}/version.json`, JSON.stringify({ app: appFile }) + '\n');
for (const f of STATIC) {
  if (!existsSync(f)) fail('missing ' + f);
  copyFileSync(f, `${OUT}/${f}`);
}

const kb = (n) => (n / 1024).toFixed(0) + ' KB';
console.log(`build: ${parts.length} blocks → ${OUT}/${appFile} (${kb(js.length)}), index.html ${kb(html.length)}`);
