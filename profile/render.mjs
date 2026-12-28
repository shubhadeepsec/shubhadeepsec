import {readFile, writeFile, mkdir, rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as icons from 'simple-icons';

const here = new URL('.', import.meta.url);
const cfg = JSON.parse(await readFile(new URL('config.json', here)));
const fontFile = await readFile(new URL('../node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff', here));

const THEMES = {
  light:{card:'#FFF6EE', border:'#F2D9C4', text:'#1F1008', sub:'#7F6254', sq:['#F6E6DA','#FDBA74','#FB923C','#EA580C','#9A3412']},
  dark:{card:'#100F14', border:'#2E2019', text:'#FFF6EE', sub:'#B09584', sq:['#24170F','#7C2D12','#9A3412','#EA580C','#FDBA74']}
};
const LOGO_SHADES = ['#7C2D12','#9A3412','#C2410C','#EA580C','#F97316','#FB923C','#FDBA74'];

// ---------- data ----------
function sample() {
  let s = 7; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const days = Array.from({length:371}, (_, i) => ({
    date:new Date(Date.UTC(2025, 11, 23) + i * 864e5).toISOString().slice(0,10),
    count: i > 200 && i < 213 ? 3 + (i % 5) : rnd() < .5 ? 0 : Math.ceil(rnd() * 8)}));
  return {sample:true, days, commits:240, prs:18, issues:7, stars:5, repos:6, followers:12,
    total:days.reduce((a,d) => a + d.count, 0),
    languages:[{name:'Python',color:'#3572A5',size:62},{name:'JavaScript',color:'#f1e05a',size:18},{name:'CSS',color:'#663399',size:12},{name:'Shell',color:'#89e051',size:8}]};
}
let data;
try { data = JSON.parse(await readFile(new URL('data/github.json', here))); }
catch (e) { if (e.code !== 'ENOENT') throw e; data = sample(); }

// ---------- helpers ----------
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const n = v => +v.toFixed(2);
const sq = (x, y, s, fill, extra = '') => `<rect x="${n(x)}" y="${n(y)}" width="${n(s)}" height="${n(s)}" rx="${n(s*.2)}" fill="${fill}" ${extra}/>`;
const anim = (d, cls = 'pop') => `class="${cls}" style="animation-delay:${n(d)}s"`;

const CSS = `
.pop,.drop,.flip,.fade{transform-box:fill-box;transform-origin:center;animation:12s ease-out infinite both}
.pop{animation-name:pop}.drop{animation-name:drop}.flip{animation-name:flip}.fade{animation-name:fade}
@keyframes pop{0%{opacity:0;transform:scale(.2)}5%,88%{opacity:1;transform:scale(1)}93%,100%{opacity:0;transform:scale(.2)}}
@keyframes drop{0%{opacity:0;transform:translateY(-60px)}6%,88%{opacity:1;transform:translateY(0)}93%,100%{opacity:0;transform:translateY(0)}}
@keyframes flip{0%{opacity:0;transform:scaleX(0)}6%,88%{opacity:1;transform:scaleX(1)}93%,100%{opacity:0;transform:scaleX(0)}}
@keyframes fade{0%{opacity:0}6%,88%{opacity:1}93%,100%{opacity:0}}
.draw{transform-box:view-box;transform-origin:52px 92px;animation:draw 12s linear infinite both}
@keyframes draw{0%{transform:scaleY(0)}20%,88%{transform:scaleY(1)}93%,100%{transform:scaleY(0)}}
.sweep{opacity:0;animation:sweep 12s linear infinite}
@keyframes sweep{0%,25%{opacity:.35;transform:translateX(0)}45%{opacity:.35;transform:translateX(860px)}46%,100%{opacity:0;transform:translateX(860px)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;

/** draw(t, T) returns SVG body; T(x,y,str,opts) writes text and records its letters. */
async function card(w, h, label, t, draw, isSample = false) {
  const used = new Set();
  const T = (x, y, str, {size = 18, fill = t.text, anchor = 'start', extra = ''} = {}) => {
    for (const ch of String(str)) used.add(ch);
    return `<text x="${n(x)}" y="${n(y)}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" ${extra}>${esc(str)}</text>`;
  };
  let body = draw(t, T);
  if (isSample) body += T(w - 20, 26, 'Sample data', {size:13, fill:t.sub, anchor:'end'});
  const font = (await subsetFont(fontFile, [...used].join('') || ' ', {targetFormat:'woff2'})).toString('base64');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">
<style>@font-face{font-family:J;src:url(data:font/woff2;base64,${font}) format("woff2")}text{font-family:J,monospace}${CSS}</style>
<rect x="1" y="1" width="${w-2}" height="${h-2}" rx="18" fill="${t.card}" stroke="${t.border}" stroke-width="2"/>
${body}</svg>`;
}

// ---------- icons ----------
const bySlug = Object.fromEntries(Object.values(icons).filter(i => i?.slug).map(i => [i.slug, i]));
const SLUG = {'Katana':'none','katana':'no-logo','Python':'python','JavaScript':'javascript','Bash':'gnubash','Kali Linux':'kalilinux','Pop!_OS':'popos','Burp Suite':'burpsuite','Git':'git','GitHub':'github','Vercel':'vercel','Firefox':'firefoxbrowser','Obsidian':'obsidian','TryHackMe':'tryhackme','HackerOne':'hackerone','OWASP':'owasp'};
function icon(name, x, y, size, color) {
  if (LINE[name]) return `<path transform="translate(${x} ${y}) scale(${size/24})" d="${LINE[name]}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
  const i = bySlug[SLUG[name] ?? name.toLowerCase().replace(/[^a-z0-9]/g,'')];
  if (i) return `<path transform="translate(${x} ${y}) scale(${size/24})" d="${i.path}" fill="${color}"/>`;
  return `<g transform="translate(${x} ${y}) scale(${size/24})" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="18" rx="3"/><path d="M6 9l4 3-4 3M13 15h5"/></g>`;
}

// Line icons for skills and tools that have no brand logo.
const LINE = {
  'Web App Testing':'M3 4h18v16H3zM3 9h18M6 6.5h.1M9 6.5h.1','OWASP Top 10':'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 12l2 2 4-4',
  'SQL Injection':'M4 6c0-4 16-4 16 0s-16 4-16 0v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0','IDOR':'M3 5h18v14H3zM8 11a2 2 0 100-.1M5.5 16c1-3 4-3 5 0M14 10h4M14 14h4',
  'Access Control':'M5 11h14v10H5zM8 11V7a4 4 0 018 0M12 15v2','API Security':'M8 4H6v6l-3 2 3 2v6h2M16 4h2v6l3 2-3 2v6h-2',
  'XSS':'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16','Recon':'M10 3a7 7 0 100 14 7 7 0 000-14M15 15l6 6M10 7v6M7 10h6',
  'Subdomain Enum':'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4','Prompt Injection':'M4 4h16v12H10l-6 5zM13 7l-4 4h4l-2 3',
  'Nmap':'M12 12l7-7M12 3a9 9 0 109 9M12 7a5 5 0 105 5'
};

// ---------- logo -> 40x40 squares ----------
async function logoGrid() {
  const src = sharp(new URL(cfg.photo, here).pathname).flatten({background:'#100F14'});
  const raw = await src.raw().toBuffer({resolveWithObject:true});
  const ch = raw.info.channels;
  for (let i = 0; i < raw.data.length; i += ch)              // keep only the orange logo (drops white corners)
    if (!(raw.data[i] > 70 && raw.data[i] - raw.data[i+2] > 40)) raw.data.set([16,15,20], i);
  const flat = await sharp(raw.data, {raw:raw.info}).png().toBuffer();
  const buf = await sharp(flat).trim({background:'#100F14', threshold:20}).toBuffer();
  const {data:px, info} = await sharp(buf).resize(40, 40, {fit:'contain', background:'#100F14'}).raw().toBuffer({resolveWithObject:true});
  const rgb = LOGO_SHADES.map(h => [1,3,5].map(i => parseInt(h.slice(i, i+2), 16)));
  const cells = [];
  for (let i = 0; i < 1600; i++) {
    const [r,g,b] = px.subarray(i*info.channels, i*info.channels+3);
    if (r < 70) { cells.push(null); continue; }           // plain background
    const dist = rgb.map(c => (c[0]-r)**2 + (c[1]-g)**2 + (c[2]-b)**2);
    cells.push(dist.indexOf(Math.min(...dist)));
  }
  return cells;
}
const logo = await logoGrid();

const FONT = Object.fromEntries(`A:01110,10001,10001,11111,10001,10001,10001 B:11110,10001,10001,11110,10001,10001,11110 C:01110,10001,10000,10000,10000,10001,01110 D:11110,10001,10001,10001,10001,10001,11110 E:11111,10000,10000,11110,10000,10000,11111 F:11111,10000,10000,11110,10000,10000,10000 G:01110,10001,10000,10111,10001,10001,01111 H:10001,10001,10001,11111,10001,10001,10001 I:11111,00100,00100,00100,00100,00100,11111 J:00111,00010,00010,00010,00010,10010,01100 K:10001,10010,10100,11000,10100,10010,10001 L:10000,10000,10000,10000,10000,10000,11111 M:10001,11011,10101,10101,10001,10001,10001 N:10001,11001,10101,10011,10001,10001,10001 O:01110,10001,10001,10001,10001,10001,01110 P:11110,10001,10001,11110,10000,10000,10000 Q:01110,10001,10001,10001,10101,10010,01101 R:11110,10001,10001,11110,10100,10010,10001 S:01111,10000,10000,01110,00001,00001,11110 T:11111,00100,00100,00100,00100,00100,00100 U:10001,10001,10001,10001,10001,10001,01110 V:10001,10001,10001,10001,10001,01010,00100 W:10001,10001,10001,10101,10101,10101,01010 X:10001,10001,01010,00100,01010,10001,10001 Y:10001,10001,01010,00100,00100,00100,00100 Z:11111,00001,00010,00100,01000,10000,11111 0:01110,10001,10011,10101,11001,10001,01110 1:00100,01100,00100,00100,00100,00100,01110 2:01110,10001,00001,00010,00100,01000,11111 3:11110,00001,00001,01110,00001,00001,11110 4:00010,00110,01010,10010,11111,00010,00010 5:11111,10000,11110,00001,00001,10001,01110 6:00110,01000,10000,11110,10001,10001,01110 7:11111,00001,00010,00100,01000,01000,01000 8:01110,10001,10001,01110,10001,10001,01110 9:01110,10001,10001,01111,00001,00010,01100`.split(' ').map(g => [g[0], g.slice(2).split(',')]));

// ---------- cards ----------
const header = t => card(1280, 420, `${cfg.name}. ${cfg.role}. ${cfg.location}`, t, (t, T) => {
  let out = '';
  logo.forEach((v, i) => {
    const x = 40 + (i%40)*8.5, y = 40 + Math.floor(i/40)*8.5;
    out += v === null ? sq(x, y, 7, t.sq[0], 'opacity=".55"') : sq(x, y, 7, LOGO_SHADES[v], anim((i%40 + Math.floor(i/40))*.035));
  });
  const name = cfg.name.toUpperCase().slice(0,8), cols = 49, step = 15.6;
  const off = Math.floor((cols - (name.length*6 - 1))/2), x0 = 455, y0 = 65;
  let seed = 3, lit = '';
  for (let c = 0; c < cols; c++) for (let r = 0; r < 11; r++) {
    seed = (seed*75) % 65537;
    const x = x0 + c*step, y = y0 + r*step;
    out += sq(x, y, 12.5, t.sq[seed%9 > 6 ? 1 : 0], seed%9 > 6 ? 'opacity=".35"' : 'opacity=".7"');
    const k = c - off, ch = FONT[name[Math.floor(k/6)]];
    if (k >= 0 && k%6 < 5 && ch?.[r-2]?.[k%6] === '1') lit += sq(x, y, 12.5, t.sq[3], anim(.8 + c*.045));
  }
  out += lit + `<clipPath id="g"><rect x="${x0}" y="${y0}" width="${cols*step}" height="${11*step}"/></clipPath><g clip-path="url(#g)"><rect class="sweep" x="${x0-90}" y="${y0}" width="70" height="${11*step}" fill="${t.sq[4]}"/></g>`;
  return out + T(x0, 292, cfg.role, {size:20}) + T(x0, 330, `⌂ ${cfg.location}`, {size:18, fill:t.sub});
});

const about = t => card(1280, 100 + cfg.about.length*56, 'About: ' + cfg.about.map(a => `${a.message} (${a.date})`).join('; '), t, (t, T) => {
  let out = T(40, 48, '$ git log --graph', {fill:t.sub});
  const last = 92 + (cfg.about.length-1)*56;
  out += `<path class="draw" d="M52 92V${last}" stroke="${t.sq[2]}" stroke-width="4" fill="none"/>`;
  cfg.about.forEach((a, i) => {
    const y = 92 + i*56, d = i*.7;
    out += sq(43, y-9, 18, t.sq[3], anim(d));
    out += `<g ${anim(d, 'fade')}>` + T(84, y+6, createHash('sha1').update(a.message).digest('hex').slice(0,7), {fill:t.sq[3]})
      + T(184, y+6, (i ? '' : '(HEAD -> main) ') + a.message) + T(1240, y+6, a.date, {fill:t.sub, anchor:'end'}) + '</g>';
  });
  return out;
});

const tiles = (title, items) => t => card(1280, 70 + Math.ceil(items.length/8)*148, `${title}: ${items.join(', ')}`, t, (t, T) =>
  T(40, 46, `$ ls ./${title.toLowerCase()}`, {fill:t.sub}) + items.map((s, i) => {
    const x = 40 + (i%8)*152, y = 70 + Math.floor(i/8)*148, words = s.split(' ');
    const label = s.length > 13 && words.length > 1 ? [words[0], words.slice(1).join(' ')] : [s];
    return `<g ${anim(i*.12, 'flip')}>${sq(x, y, 136, t.sq[0])}${icon(s, x+44, y+22, 48, t.sq[3])}${label.map((l, j) => T(x+68, y+(label.length > 1 ? 100 : 112) + j*18, l, {size:14, anchor:'middle'})).join('')}</g>`;
  }).join(''));

const stats = t => card(630, 420, `Stats: ${data.commits} commits, ${data.prs} pull requests, ${data.issues} issues, ${data.stars} stars, ${data.repos} repos`, t, (t, T) => {
  const items = [['commits',data.commits],['PRs',data.prs],['issues',data.issues],['stars',data.stars],['repos',data.repos]];
  const max = Math.log10(Math.max(1, ...items.map(i => i[1])) + 1);
  return T(30, 40, 'Stats', {size:20}) + items.map(([name, v], i) => {
    const x = 55 + i*112, blocks = v ? Math.max(1, Math.round(Math.log10(v+1)/max*10)) : 0;
    let out = '';
    for (let b = 0; b < blocks; b++) out += sq(x, 340 - b*26, 22, t.sq[1 + Math.min(3, Math.floor(b/3))], anim(i*.25 + b*.09, 'drop'))
      + sq(x+26, 340 - b*26, 22, t.sq[1 + Math.min(3, Math.floor(b/3))], anim(i*.25 + b*.09 + .04, 'drop'));
    return out + T(x+24, 354 - blocks*26, v, {size:22, anchor:'middle', extra:anim(i*.25+1, 'fade')})
      + T(x+24, 390, name, {size:15, fill:t.sub, anchor:'middle'});
  }).join('') + T(600, data.sample ? 50 : 40, 'commits, PRs, issues: 12 months', {size:12, fill:t.sub, anchor:'end'});
}, data.sample);

function shares() {
  let top = data.languages.slice(0,5).map(l => ({...l}));
  const rest = data.languages.slice(5).reduce((a,l) => a + l.size, 0);
  if (rest) top.push({name:'Other', color:'#8b8b8b', size:rest});
  const sum = top.reduce((a,l) => a + l.size, 0);
  if (!sum) return [];
  top.forEach(l => { l.exact = l.size/sum*100; l.n = Math.floor(l.exact); });
  let left = 100 - top.reduce((a,l) => a + l.n, 0);
  [...top].sort((a,b) => (b.exact%1) - (a.exact%1)).forEach(l => { if (left-- > 0) l.n++; });
  return top;
}
const languages = t => card(630, 420, 'Languages: ' + (shares().map(l => `${l.name} ${l.n}%`).join(', ') || 'none yet'), t, (t, T) => {
  const top = shares(); let i = 0, out = T(30, 40, 'Languages', {size:20});
  if (!top.length) return out + T(30, 90, 'No language data yet', {fill:t.sub});
  for (const l of top) for (let k = 0; k < l.n; k++, i++)
    out += sq(30 + (i%10)*33, 65 + Math.floor(i/10)*33, 29, l.color || t.sq[3], anim(i*.03));
  top.forEach((l, j) => out += sq(385, 76 + j*42, 16, l.color || t.sq[3]) + T(410, 90 + j*42, l.name, {size:16}) + T(605, 90 + j*42, `${l.n}%`, {size:16, fill:t.sub, anchor:'end'}));
  return out;
}, data.sample);

function streaks() {
  let longest = [], run = [];
  for (const d of data.days) { run = d.count ? [...run, d] : []; if (run.length > longest.length) longest = run; }
  let i = data.days.length - 1; if (i >= 0 && !data.days[i].count) i--;
  const current = []; while (i >= 0 && data.days[i].count) current.unshift(data.days[i--]);
  return {longest, current};
}
const plural = v => `${v} day${v === 1 ? '' : 's'}`;
const span = a => a.length ? `${a[0].date} → ${a.at(-1).date}` : 'none yet';
const streak = t => { const {longest, current} = streaks(); return card(1280, 250, `${data.total} contributions, current streak ${current.length} days, longest ${longest.length} days`, t, (t, T) => {
  const first = new Date(data.days[0].date).getUTCDay(), max = Math.max(1, ...data.days.map(d => d.count));
  const set = new Set(longest.map(d => d.date)), step = Math.min(.25, 4/Math.max(1, longest.length));
  let out = T(30, 40, 'Contributions, past year', {size:20}), lit = '', k = 0;
  data.days.forEach((d, i) => {
    const p = i + first, x = 30 + Math.floor(p/7)*16, y = 70 + (p%7)*20;
    out += sq(x, y, 13, t.sq[d.count ? Math.ceil(d.count/max*4) : 0], anim(Math.floor(p/7)*.03));
    if (set.has(d.date)) lit += sq(x, y, 13, t.sq[4], `stroke="${t.text}" stroke-width="1.5" ` + anim(2.2 + k++*step));
  });
  [['total', data.total, 'past 12 months'], ['current streak', plural(current.length), span(current)], ['longest streak', plural(longest.length), span(longest)]]
    .forEach(([a,b,c], i) => lit += T(915, 78 + i*62, a, {size:14, fill:t.sub}) + T(1250, 80 + i*62, b, {size:22, anchor:'end'}) + T(915, 100 + i*62, c, {size:13, fill:t.sub}));
  return out + lit;
}, data.sample); };

const heading = t => card(1280, 80, 'Projects', t, (t, T) =>
  [0,1,2,3].map(i => sq(36 + i*24, 32, 16, t.sq[i+1], anim(i*.15))).join('') + T(150, 48, '$ ls ./projects', {size:22}));

const LANG = {Python:'#3572A5', JavaScript:'#f1e05a', CSS:'#663399', HTML:'#e34c26', Shell:'#89e051', TypeScript:'#3178c6', Go:'#00ADD8'};
function wrap(s, len) { const lines = ['']; for (const w of s.split(' ')) { const l = lines.at(-1); if (l && (l+' '+w).length > len) lines.push(w); else lines[lines.length-1] = l ? l+' '+w : w; } return lines.slice(0,3); }
const project = p => t => card(630, 260, `${p.name}: ${p.description}`, t, (t, T) => {
  let out = [0,1,2,3,4].map(i => sq(520 + i*18, 30, 13, t.sq[i], anim(i*.12))).join('');
  out += T(30, 50, p.name, {size:26, fill:t.sq[3]});
  wrap(p.description, 50).forEach((l, i) => out += T(30, 96 + i*28, l, {size:18}));
  out += sq(30, 200, 16, LANG[p.language] || t.sq[3], anim(.6)) + T(56, 214, p.language, {size:15, fill:t.sub});
  let x = 170;
  p.tags.slice(0,3).forEach((tag, i) => { const w = tag.length*9 + 22; out += `<g ${anim(.8 + i*.2)}><rect x="${x}" y="194" width="${w}" height="28" rx="6" fill="${t.sq[0]}"/>${T(x+w/2, 213, tag, {size:14, anchor:'middle'})}</g>`; x += w + 10; });
  return out;
});

const link = l => t => card(300, 90, `${l.label}${l.note ? ' ' + l.note : ''}`, t, (t, T) =>
  `<g ${anim(.1)}>${sq(20, 21, 48, t.sq[0])}${icon(l.icon === 'web' ? 'web-line' : l.label, 30, 31, 28, t.sq[3])}</g>`
  + T(84, l.note ? 43 : 52, l.label, {size:21}) + (l.note ? T(84, 67, l.note, {size:15, fill:t.sq[3]}) : ''));

const footer = t => card(1280, 150, 'git push origin main: Everything up-to-date', t, (t, T) =>
  T(40, 45, '$ git push origin main') + Array.from({length:50}, (_, i) => sq(40 + i*24, 66, 18, t.sq[1 + Math.floor(i/13)], anim(.4 + i*.07))).join('')
  + T(40, 122, 'Everything up-to-date', {fill:t.sub, extra:anim(4.2, 'fade')}));

// ---------- write ----------
await rm(new URL('cards/', here), {recursive:true, force:true});
await mkdir(new URL('cards/', here), {recursive:true});
async function make(id, fn) {
  let alt;
  for (const [mode, t] of Object.entries(THEMES)) {
    const svg = await fn(t);
    alt = svg.match(/aria-label="([^"]*)"/)[1];
    await writeFile(new URL(`cards/${id}-${mode}.svg`, here), svg);
  }
  return (width, url) => {
    const pic = `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${id}-dark.svg"><img src="profile/cards/${id}-light.svg" width="${width}" alt="${alt}"></picture>`;
    return url ? `<a href="${esc(url)}">${pic}</a>` : pic;
  };
}
const rows = [];
for (const [id, fn] of [['header',header],['about',about],['skills',tiles('Skills', cfg.skills)],['tools',tiles('Tools', cfg.stack)]]) rows.push([(await make(id, fn))('100%')]);
rows.push([(await make('stats', stats))('49%'), (await make('languages', languages))('49%')]);
for (const [id, fn] of [['streak',streak], ...(cfg.projects.length ? [['projects',heading]] : [])]) rows.push([(await make(id, fn))('100%')]);
const projects = [];
for (const [i, p] of cfg.projects.entries()) projects.push((await make(`project-${i+1}`, project(p)))('49%', p.link));
for (let i = 0; i < projects.length; i += 2) rows.push(projects.slice(i, i+2));
const links = [];
for (const [i, l] of cfg.links.entries()) links.push((await make(`link-${i+1}`, link(l)))('23%', l.url));
rows.push(links, [(await make('footer', footer))('100%')]);
await writeFile(new URL('../README.md', here), rows.map(r => `<p align="center">\n${r.join('\n')}\n</p>`).join('\n') + '\n');
console.log(`Rendered ${data.sample ? 'with SAMPLE data' : 'with real data'}`);
