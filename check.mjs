// Validates every card and writes preview.html (light and dark, at README width).
import {readFile, writeFile, readdir} from 'node:fs/promises';
import sharp from 'sharp';
const files = (await readdir('profile/cards')).filter(f => f.endsWith('.svg'));
const uri = {};
for (const f of files) {
  const svg = await readFile(`profile/cards/${f}`);
  await sharp(svg).png().toBuffer(); // throws on broken XML
  uri[`profile/cards/${f}`] = 'data:image/svg+xml;base64,' + svg.toString('base64');
}
const readme = await readFile('README.md', 'utf8');
const panel = mode => readme.replace(/<picture><source[^>]*><img src="([^"]+)-light\.svg"([^>]*)><\/picture>/g,
  (_, base, rest) => `<img src="${uri[`${base}-${mode}.svg`]}"${rest}>`);
await writeFile('preview.html', `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Profile preview</title>
<style>body{margin:0;font-family:sans-serif}section{padding:24px}.d{background:#0d1117;color:#fff}.l{background:#fff}div{max-width:846px;margin:auto}p{line-height:0;margin:0 0 12px}img{max-width:100%}p img{vertical-align:top}</style>
<section class="d"><div><h3>Dark</h3>${panel('dark')}</div></section><section class="l"><div><h3>Light</h3>${panel('light')}</div></section>`);
console.log(`${files.length} SVGs valid; preview.html written`);
