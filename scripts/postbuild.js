// Ajusta dist/index.html para PWA / iPhone (equivalente ao fix-html do Matias Foot).
const fs = require('fs');
const path = require('path');

const dist = path.join(__dirname, '..', 'dist');
const file = path.join(dist, 'index.html');
let html = fs.readFileSync(file, 'utf8');
const ICON_V = 2;

html = html.replace(/<html[^>]*>/, '<html lang="pt-PT">');
html = html.replace(/<meta name="viewport"[^>]*>/, '');
html = html.replace('href="/favicon.ico"', `href="/favicon.ico?v=${ICON_V}"`);

const head = [
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, shrink-to-fit=no" />',
  '<meta name="robots" content="noindex, nofollow" />',
  '<meta name="theme-color" content="#F4F6F9" media="(prefers-color-scheme: light)" />',
  '<meta name="theme-color" content="#0B1220" media="(prefers-color-scheme: dark)" />',
  '<meta name="apple-mobile-web-app-capable" content="yes" />',
  '<meta name="mobile-web-app-capable" content="yes" />',
  '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
  '<meta name="apple-mobile-web-app-title" content="Sports" />',
  // ?v=N força o Safari/iPhone a buscar os ícones novos; incrementar quando mudarem.
  `<link rel="manifest" href="/manifest.webmanifest?v=${ICON_V}" />`,
  `<link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png?v=${ICON_V}" />`,
  `<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png?v=${ICON_V}" />`,
  '<style>html,body{overscroll-behavior:none;-webkit-tap-highlight-color:transparent}</style>',
].join('\n    ');

if (!html.includes('rel="manifest"')) html = html.replace('</head>', `    ${head}\n  </head>`);

const sw = `<script>if('serviceWorker' in navigator&&location.hostname!=='localhost'){addEventListener('load',function(){navigator.serviceWorker.register('/sw.js').catch(function(){})})}</script>`;
if (!html.includes('/sw.js')) html = html.replace('</body>', `${sw}\n</body>`);

fs.writeFileSync(file, html);

for (const f of ['manifest.webmanifest', 'sw.js', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'favicon-32.png']) {
  if (!fs.existsSync(path.join(dist, f))) {
    console.error(`postbuild: falta dist/${f}`);
    process.exit(1);
  }
}
console.log('postbuild: index.html ajustado para PWA');
