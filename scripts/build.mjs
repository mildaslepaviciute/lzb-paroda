// Sugeneruoja dist/ iš content/ + src/.
// Paleidimas: npm run build   (reikia Node 18+ ir `npm install`)
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, readdirSync, copyFileSync } from 'node:fs';
import { join, dirname, basename, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import YAML from 'yaml';
import { marked } from 'marked';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const P = (...a) => join(ROOT, ...a);
const DIST = P('dist');
const OUT_IMG = P('dist/assets/img');
const WIDTHS = [480, 800, 1200, 1600, 2400];
const MAX_W = 1720; // .wrap max plotis (px), naudojamas sizes atributuose

for (const d of ['dist/assets/img', 'dist/assets/css', 'dist/assets/js', 'dist/assets/fonts', '.cache']) mkdirSync(P(d), { recursive: true });

// ---------- Turinys ----------
const page = YAML.parse(readFileSync(P('content/puslapis.yml'), 'utf8'));
const objects = {};
for (const f of readdirSync(P('content/objektai')).filter(f => f.endsWith('.md')).sort()) {
  const raw = readFileSync(P('content/objektai', f), 'utf8');
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) throw new Error(`Objekto faile ${f} nėra "---" antraštės`);
  const data = YAML.parse(m[1]) || {};
  objects[basename(f, '.md')] = { ...data, id: basename(f, '.md'), body: m[2].trim() };
}
const obj = id => {
  if (!objects[id]) throw new Error(`Nerastas objektas content/objektai/${id}.md`);
  return objects[id];
};

// ---------- Pagalbinės ----------
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Paskutiniai du žodžiai nesiskiria (be „našlaičių“ antraštėse)
const tie = s => esc(s).replace(/ (\S+)$/, '&nbsp;$1');
const extLinks = html => html.replace(/<a href="(https?:\/\/[^"]+)"/g, '<a href="$1" target="_blank" rel="noopener"');
const md = s => extLinks(marked.parse(String(s ?? ''), { gfm: true, breaks: false }));
const mdInline = s => extLinks(marked.parseInline(String(s ?? '')));
const ext = (url, text, cls = 'link') =>
  `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}<span class="link__arrow" aria-hidden="true">→</span></a>`;
const firstParagraphs = (body, n) => body.split(/\n\s*\n/).filter(p => p.trim() && !/^[#\-*>]/.test(p.trim())).slice(0, n);

const icons = {
  close: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
  prev: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M15 4l-8 8 8 8" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
  next: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M9 4l8 8-8 8" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
  plus: '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M8 2v12M2 8h12" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
};

// ---------- Nuotraukos ----------
const cachePath = P('.cache/images.json');
const cache = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, 'utf8')) : {};
const slug = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const images = {};
const usedImageFiles = new Set();

async function processImage(file, dir = 'media/nuotraukos') {
  const src = P(dir, file);
  if (!existsSync(src)) throw new Error(`Nerasta nuotrauka: ${dir}/${file}`);
  const mtime = statSync(src).mtimeMs;
  const name = slug(basename(file, extname(file)));
  const c = cache[file];
  if (c && c.mtime === mtime && c.widths.every(w => existsSync(join(OUT_IMG, `${name}-${w}.webp`)))) {
    c.widths.forEach(w => usedImageFiles.add(`${name}-${w}.webp`));
    return c;
  }
  const meta = await sharp(src).metadata();
  const rotated = (meta.orientation || 1) >= 5;
  const w0 = rotated ? meta.height : meta.width;
  const h0 = rotated ? meta.width : meta.height;
  const widths = WIDTHS.filter(w => w < w0);
  widths.push(Math.min(w0, WIDTHS.at(-1)));
  for (const w of [...new Set(widths)]) {
    await sharp(src).rotate().resize({ width: w, withoutEnlargement: true })
      .webp({ quality: w <= 800 ? 76 : 72, effort: 5, smartSubsample: true })
      .toFile(join(OUT_IMG, `${name}-${w}.webp`));
    usedImageFiles.add(`${name}-${w}.webp`);
  }
  const { dominant } = await sharp(src).stats();
  const color = '#' + [dominant.r, dominant.g, dominant.b].map(v => v.toString(16).padStart(2, '0')).join('');
  const info = { mtime, name, w: w0, h: h0, widths: [...new Set(widths)], color };
  cache[file] = info;
  console.log('  nuotrauka:', file, `${w0}×${h0}`, info.widths.join('/'));
  return info;
}

// Surenkam visas naudojamas nuotraukas
const allPhotoFiles = new Set();
const addPhoto = p => p?.failas && allPhotoFiles.add(p.failas);
addPhoto(page.hero.nuotrauka);
page.galerija.nuotraukos.forEach(addPhoto);
page.akimirkos.nuotraukos.forEach(addPhoto);
addPhoto(page.vila.be_teksto);
page.paveldas.nuotraukos.forEach(addPhoto);
page.bendruomene.nuotraukos.forEach(addPhoto);
Object.values(objects).forEach(o => (o.nuotraukos || []).forEach(addPhoto));

console.log('Nuotraukos…');
for (const f of allPhotoFiles) images[f] = await processImage(f);

const srcset = im => im.widths.map(w => `assets/img/${im.name}-${w}.webp ${w}w`).join(', ');
const pickSrc = (im, target = 1200) => `assets/img/${im.name}-${im.widths.find(w => w >= target) || im.widths.at(-1)}.webp`;
// sizes: desk = dalis nuo .wrap pločio (0–1), mob = vw telefone
const sizes = (desk, mob = 100) => `(min-width: 1880px) ${Math.round(desk * MAX_W)}px, (min-width: 768px) ${Math.round(desk * 94)}vw, ${mob}vw`;

function img(photo, { sizes: sz = '100vw', eager = false, cls = '' } = {}) {
  const im = images[photo.failas];
  return `<img class="${cls}" src="${pickSrc(im)}" srcset="${srcset(im)}" sizes="${sz}" width="${im.w}" height="${im.h}" alt="${esc(photo.alt || photo.parasas || '')}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" style="--ph:${im.color}">`;
}
const ratio = f => `${images[f].w} / ${images[f].h}`;
const isPortrait = f => images[f].h > images[f].w;

// Mygtukas, atidarantis lightbox
function lbButton(photo, group, index, opts = {}) {
  return `<button type="button" class="media media--lb" data-lb="${group}" data-index="${index}" data-caption="${esc(photo.parasas || '')}" style="aspect-ratio:${ratio(photo.failas)}">${img(photo, opts)}</button>`;
}
// Mygtukas, atidarantis pop-up
function popButton(photo, objectId, opts = {}) {
  return `<button type="button" class="media media--pop" data-pop="o-${objectId}" aria-haspopup="dialog" style="aspect-ratio:${ratio(photo.failas)}">${img(photo, opts)}<span class="media__more">${icons.plus}<span>${esc(page.ui.placiau)}</span></span></button>`;
}
const caption = t => (t ? `<figcaption class="caption">${esc(t)}</figcaption>` : '');
const moreBtn = (objectId, label = page.ui.placiau) =>
  `<button type="button" class="btn" data-pop="o-${objectId}" aria-haspopup="dialog"><span>${esc(label)}</span><span class="btn__arrow" aria-hidden="true">→</span></button>`;

// ---------- Logotipai ----------
console.log('Logotipai…');
const logos = [];
for (const l of page.partneriai.logotipai) {
  const src = P('media/logotipai', l.failas);
  if (!existsSync(src)) throw new Error(`Nerastas logotipas: media/logotipai/${l.failas}`);
  const name = 'logo-' + slug(basename(l.failas, extname(l.failas)));
  const out = join(OUT_IMG, `${name}.webp`);
  const H = 160;
  if (!existsSync(out) || statSync(out).mtimeMs < Math.max(statSync(src).mtimeMs, statSync(fileURLToPath(import.meta.url)).mtimeMs)) {
    // Logotipai rodomi ant popieriaus spalvos fono. Dalis failų turi baltą foną paveiksle,
    // todėl permatomas vietas paverčiam baltomis ir „multiply“ režimu uždedam ant fono spalvos.
    const { data, info } = await sharp(src).flatten({ background: '#ffffff' }).trim({ threshold: 10 })
      .resize({ height: H, withoutEnlargement: true }).png().toBuffer({ resolveWithObject: true });
    await sharp({ create: { width: info.width, height: info.height, channels: 3, background: '#f7f4ed' } })
      .composite([{ input: data, blend: 'multiply' }]).webp({ quality: 92, effort: 6 }).toFile(out);
  }
  usedImageFiles.add(`${name}.webp`);
  const m = await sharp(out).metadata();
  logos.push({ ...l, src: `assets/img/${name}.webp`, w: m.width, h: m.height });
}

// Antraštės logotipas (permatomas fonas, todėl be „multiply“ kaip partnerių logotipams)
async function headerLogo(file, name) {
  const src = P('media/logotipai', file);
  if (!existsSync(src)) throw new Error(`Nerastas logotipas: media/logotipai/${file}`);
  const out = join(OUT_IMG, `${name}.webp`);
  if (!existsSync(out) || statSync(out).mtimeMs < Math.max(statSync(src).mtimeMs, statSync(fileURLToPath(import.meta.url)).mtimeMs)) {
    await sharp(src).trim({ threshold: 1 }).resize({ height: 168, withoutEnlargement: true })
      .webp({ lossless: true, effort: 6 }).toFile(out);
  }
  usedImageFiles.add(`${name}.webp`);
  const m = await sharp(out).metadata();
  return { src: `assets/img/${name}.webp`, w: m.width, h: m.height };
}
const navLogo = await headerLogo(page.nav.logotipas.failas, 'logo-header');
const navLogoDark = page.nav.logotipas.failas_tamsiam ? await headerLogo(page.nav.logotipas.failas_tamsiam, 'logo-header-tamsiam') : null;

// OG nuotrauka ir ikonėlės
const ogSrc = P('media/nuotraukos', page.meta.og_nuotrauka);
await sharp(ogSrc).rotate().resize(1200, 630, { fit: 'cover' }).jpeg({ quality: 82, mozjpeg: true }).toFile(P('dist/assets/og.jpg'));
const favSrc = P('media/logotipai', 'LZB.png');
await sharp(favSrc).trim({ threshold: 4 }).resize(64, 64, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(P('dist/assets/favicon.png'));
await sharp(favSrc).trim({ threshold: 4 }).resize(150, 150, { fit: 'contain', background: '#ffffff' }).extend({ top: 15, bottom: 15, left: 15, right: 15, background: '#ffffff' }).png().toFile(P('dist/assets/apple-touch-icon.png'));

// ---------- Sekcijos ----------
const { hero } = page;
const v1 = obj(hero.objektas);

const headerHtml = `
<a class="skip" href="#turinys">${esc(page.ui.i_turini)}</a>
<header class="site-header" data-header>
  <div class="wrap site-header__inner">
    <a class="logo" href="#top">
      <img class="logo__img" src="${navLogo.src}" width="${navLogo.w}" height="${navLogo.h}" alt="${esc(page.nav.logotipas.alt)}">${navLogoDark ? `
      <img class="logo__img logo__img--dark" src="${navLogoDark.src}" width="${navLogoDark.w}" height="${navLogoDark.h}" alt="" aria-hidden="true">` : ''}
    </a>
    <nav class="nav" aria-label="Pagrindinė navigacija">
      <ul class="nav__list">
        ${page.nav.punktai.map(n => `<li><a class="nav__link" href="${esc(n.href)}">${esc(n.tekstas)}</a></li>`).join('\n        ')}
      </ul>
    </nav>
    <button type="button" class="nav-toggle" aria-expanded="false" aria-controls="mobile-nav" data-nav-toggle>
      <span class="nav-toggle__label">${esc(page.ui.meniu)}</span><span class="nav-toggle__icon" aria-hidden="true"><i></i><i></i></span>
    </button>
  </div>
  <div class="mobile-nav" id="mobile-nav" data-mobile-nav>
    <ul class="mobile-nav__list">
      ${page.nav.punktai.map((n, i) => `<li><a class="mobile-nav__link" href="${esc(n.href)}"><span class="mono">0${i + 1}</span>${esc(n.tekstas)}</a></li>`).join('\n      ')}
    </ul>
  </div>
</header>`;

const heroHtml = `
<section class="hero wrap" id="top">
  <div class="grid hero__head">
    <h1 class="hero__title" data-reveal>${tie(hero.pavadinimas)}</h1>
    <div class="hero__aside" data-reveal style="--d:.15s">
      <p class="hero__intro">${esc(hero.ivadas)}</p>
      <p class="hero__meta mono">${hero.smulkiai.map(esc).join('<br>')}</p>
    </div>
  </div>
  <figure class="hero__media" data-reveal="media">
    ${lbButton(hero.nuotrauka, 'hero', 0, { sizes: sizes(1), eager: true })}
  </figure>
  <div class="grid hero__project">
    <p class="hero__text lead" data-reveal>${esc(hero.projekto_tekstas)}</p>
    <figure class="hero__villa" data-reveal="media">
      ${popButton(v1.nuotraukos[0], v1.id, { sizes: sizes(4 / 12, 88) })}
      ${caption(v1.nuotraukos[0].parasas)}
    </figure>
  </div>
</section>`;

const marqueeItems = page.judanti_eilute.split('·').map(s => s.trim()).filter(Boolean);
const marqueeGroup = `<span class="marquee__group">${marqueeItems.map(t => `<span>${esc(t)}</span><span class="marquee__dot">·</span>`).join('')}</span>`;
const marqueeHtml = `
<div class="marquee" aria-hidden="true" data-marquee>
  <div class="marquee__track">${marqueeGroup}${marqueeGroup}</div>
</div>`;

// Pagrindinė galerija
const g = page.galerija;
const el = obj(g.elektrine);
const gSizes = { 1: 7 / 12, 2: 4 / 12, 3: 4 / 12, 4: 4 / 12, 5: 1, 6: 3 / 12, 7: 5 / 12, 8: 6 / 12, 9: 4 / 12, 10: 5 / 12 };
const gMobile = { 2: 80, 6: 80, 9: 80, 3: 86 };
const gItems = g.nuotraukos.map((p, i) => {
  const n = i + 1;
  const extra = n > 10;
  const cls = extra ? `g-item g-x ${n % 2 ? 'g-x--l' : 'g-x--r'}` : `g-item g-${n}`;
  const style = extra ? ` style="grid-row:${7 + Math.floor((n - 11) / 2)}"` : '';
  return `<figure class="${cls}"${style} data-reveal="media">${lbButton(p, 'paroda', i, { sizes: sizes(gSizes[n] || 6 / 12, gMobile[n] || 100) })}${caption(p.parasas)}</figure>`;
});
const gText = `<p class="g-text" data-reveal>${esc(g.tekstas)}</p>`;
const elHtml = `
    <div class="g-el">
      <div class="g-el__photos">
        ${el.nuotraukos.map((p, i) => `<figure class="g-el__photo g-el__photo--${i ? 'now' : 'then'}" data-reveal="media" style="--d:${i * 0.1}s;flex-grow:${(images[p.failas].w / images[p.failas].h).toFixed(3)}">${popButton(p, el.id, { sizes: sizes(i ? 0.24 : 0.42, i ? 70 : 100) })}${caption(p.parasas)}</figure>`).join('\n        ')}
      </div>
      <div class="g-el__body" data-reveal>
        <div>
          <h2 class="h-section">${tie(el.pavadinimas)}</h2>
          <p class="g-el__text">${esc(el.santrauka)}</p>
        </div>
        ${moreBtn(el.id)}
      </div>
    </div>`;
const galleryHtml = `
<section class="gallery wrap" id="paroda" aria-label="${esc(page.nav.punktai[0].tekstas)}">
  <div class="gallery__grid">
    ${gItems[0]}
    ${gItems[1]}
    ${gItems[2]}
    ${gText}
    ${gItems.slice(3, 5).join('\n    ')}
    ${elHtml}
    ${gItems.slice(5).join('\n    ')}
  </div>
</section>`;

// Objekto sekcija: nuotrauka + tekstas šone (IA, KAP, ZV)
function featureSection(o, { id = '', mod = '', imgSizes, showMore = true } = {}) {
  const p = o.nuotraukos[0];
  return `
<section class="feature feature--${mod} wrap"${id ? ` id="${id}"` : ''} aria-labelledby="h-${o.id}">
  <div class="grid feature__grid">
    <figure class="feature__media" data-reveal="media">
      ${popButton(p, o.id, { sizes: imgSizes })}
      ${caption(p.parasas)}
    </figure>
    <div class="feature__body" data-reveal style="--d:.1s">
      <h2 class="h-section" id="h-${o.id}">${tie(o.pavadinimas)}</h2>
      ${o.poantraste ? `<p class="sub mono">${esc(o.poantraste)}</p>` : ''}
      ${o.santrauka ? `<p class="feature__text">${esc(o.santrauka)}</p>` : ''}
      ${o.citata ? `<blockquote class="quote"><p>${esc(o.citata)}</p>${o.citatos_parasas ? `<footer class="caption">${esc(o.citatos_parasas)}</footer>` : ''}</blockquote>` : ''}
      ${showMore || (o.nuorodos || []).length ? `<div class="actions">
        ${showMore ? moreBtn(o.id) : ''}
        ${(o.nuorodos || []).map(n => ext(n.url, n.tekstas)).join('\n        ')}
      </div>` : ''}
    </div>
  </div>
</section>`;
}

const ia = obj(page.atminties_sodas.objektas);
const iaHtml = featureSection(ia, { mod: 'ia', imgSizes: sizes(7 / 12) });

const insertHtml = `
<section class="insert wrap" aria-labelledby="h-insert">
  <h2 class="insert__title" id="h-insert" data-reveal>${tie(page.intarpas.antraste)}</h2>
  <blockquote class="insert__quote" data-reveal style="--d:.1s"><p>${esc(page.intarpas.citata)}</p></blockquote>
</section>`;

// Akimirkos – savaime slenkanti juosta
const ak = page.akimirkos;
const momentsHtml = `
<section class="moments" id="akimirkos" aria-labelledby="h-akimirkos">
  <div class="wrap section-head" data-reveal>
    <h2 class="h-section" id="h-akimirkos">${esc(ak.antraste)}</h2>
  </div>
  <div class="autostrip" data-autostrip>
    <ul class="autostrip__track" data-track>
      ${ak.nuotraukos.map((p, i) => {
        const por = isPortrait(p.failas);
        return `<li class="autostrip__item ${por ? 'is-portrait' : 'is-landscape'}"><figure>${lbButton(p, 'akimirkos', i, { sizes: por ? '(min-width: 768px) 23vw, 62vw' : '(min-width: 768px) 31vw, 80vw' })}${caption(p.parasas)}</figure></li>`;
      }).join('\n      ')}
    </ul>
  </div>
</section>`;

// Šabo šventimas + Paroda keliavo
const sb = obj(page.sabas.objektas);
const pk = page.paroda_keliavo;
const sabbathHtml = `
<section class="sabbath wrap" aria-labelledby="h-keliavo">
  <div class="grid sabbath__grid">
    <figure class="sabbath__media" data-reveal="media">
      ${popButton(sb.nuotraukos[0], sb.id, { sizes: sizes(4 / 12, 88) })}
      ${caption(sb.nuotraukos[0].parasas)}
    </figure>
    <div class="sabbath__tour" data-reveal style="--d:.1s">
      <h2 class="h-section" id="h-keliavo">${esc(pk.antraste)}</h2>
      <ol class="tour">
        ${pk.vietos.map((v, i) => `<li class="tour__row">
          <span class="tour__place">${v.url ? `<a href="${esc(v.url)}" target="_blank" rel="noopener">${i + 1}. ${esc(v.vieta)}</a>` : `${i + 1}. ${esc(v.vieta)}`}</span>
          <time class="tour__date mono" datetime="${esc(String(v.data))}">${esc(String(v.data))}</time>
        </li>`).join('\n        ')}
      </ol>
    </div>
  </div>
</section>`;

// Vila „Mahorta“ + X1
const vm = obj(page.vila.objektas);
const villaHtml = `
<section class="villa wrap" id="vietos" aria-label="${esc(vm.pavadinimas)}">
  <div class="grid villa__grid">
    ${vm.nuotraukos.map((p, i) => `<figure class="villa__photo villa__photo--${i + 1}" data-reveal="media" style="--d:${i * 0.1}s">${popButton(p, vm.id, { sizes: sizes(i ? 3 / 12 : 6 / 12, i ? 80 : 100) })}${caption(p.parasas)}</figure>`).join('\n    ')}
    <figure class="villa__x1" data-reveal="media" style="--d:.2s">${lbButton(page.vila.be_teksto, 'be-teksto', 0, { sizes: sizes(2 / 12, 56) })}</figure>
  </div>
</section>`;

const kap = obj(page.kapines.objektas);
const kapHtml = featureSection(kap, { mod: 'kap', imgSizes: sizes(6 / 12) });

// Paveldo pažinimas E1–E3
const pv = page.paveldas;
const heritageHtml = `
<section class="heritage wrap" aria-labelledby="h-paveldas">
  <div class="grid heritage__grid">
    <div class="heritage__head" data-reveal>
      <h2 class="h-section" id="h-paveldas">${esc(pv.antraste)}</h2>
      <p class="caption">${esc(pv.poantraste)}</p>
    </div>
    ${pv.nuotraukos.map((p, i) => `<figure class="heritage__photo heritage__photo--${i + 1}" data-reveal="media" style="--d:${i * 0.1}s">${lbButton(p, 'paveldas', i, { sizes: sizes(3 / 12, 100) })}${caption(p.parasas)}</figure>`).join('\n    ')}
  </div>
</section>`;

// Bendruomenė ir užkulisiai – tempiama juosta
const bd = page.bendruomene;
const communityHtml = `
<section class="community" aria-labelledby="h-bendruomene">
  <div class="wrap section-head" data-reveal>
    <h2 class="h-section" id="h-bendruomene">${esc(bd.antraste)}</h2>
  </div>
  <div class="dragstrip" data-dragstrip tabindex="0" role="region" aria-label="${esc(bd.antraste)}">
    <ul class="dragstrip__track">
      ${bd.nuotraukos.map((p, i) => {
        const ar = images[p.failas].w / images[p.failas].h;
        return `<li class="dragstrip__item" style="--ar:${ar.toFixed(4)}">${lbButton(p, 'bendruomene', i, { sizes: `(min-width: 768px) ${Math.round(26 * ar)}vw, ${Math.round(62 * ar)}vw` })}</li>`;
      }).join('\n      ')}
    </ul>
  </div>
  <div class="wrap dragbar" data-dragbar hidden>
    <div class="dragbar__track" data-dragbar-track aria-hidden="true"><span class="dragbar__thumb" data-dragbar-thumb></span></div>
    <div class="dragbar__nav">
      <button type="button" class="round-btn" data-drag-prev aria-label="${esc(page.ui.ankstesne)}">${icons.prev}</button>
      <button type="button" class="round-btn" data-drag-next aria-label="${esc(page.ui.kita)}">${icons.next}</button>
    </div>
  </div>
</section>`;

const zv = obj(page.zudyniu_vieta.objektas);
const zvHtml = featureSection(zv, { mod: 'zv', imgSizes: sizes(5 / 12), showMore: false });

// Apie projektą + partneriai
const ap = page.apie;
const apObj = obj(ap.objektas);
const pr = page.partneriai;
const aboutHtml = `
<section class="about" id="apie" aria-labelledby="h-apie">
  <div class="wrap grid about__grid">
    <div class="about__main" data-reveal>
      <h2 class="h-section h-section--lg" id="h-apie">${esc(ap.antraste)}</h2>
      <p class="about__project">${tie(ap.poantraste)}</p>
      <div class="about__lead">
        ${firstParagraphs(apObj.body, ap.rodomu_pastraipu).map(t => `<p>${mdInline(t)}</p>`).join('\n        ')}
      </div>
      <div class="actions">${moreBtn(apObj.id, ap.mygtukas)}</div>
      <p class="about__authors">${esc(ap.autoriai)}</p>
      <p>${(ap.nuorodos || []).map(n => ext(n.url, n.tekstas)).join(' ')}</p>
    </div>
    <div class="about__partners" data-reveal style="--d:.1s">
      <h3 class="label mono">${esc(pr.antraste)}</h3>
      <ul class="partners">
        ${pr.sarasas.map(s => `<li>${esc(s)}</li>`).join('\n        ')}
      </ul>
      <ul class="logos">
        ${logos.map(l => `<li class="logos__item${l.platus ? ' logos__item--wide' : ''}"><img src="${l.src}" width="${l.w}" height="${l.h}" alt="${esc(l.pavadinimas)}" loading="lazy" decoding="async"></li>`).join('\n        ')}
      </ul>
      <div class="funding">
        ${pr.finansavimas.map(t => `<p>${esc(t)}</p>`).join('\n        ')}
        <p>${ext(pr.finansavimo_nuoroda.url, pr.finansavimo_nuoroda.tekstas)}</p>
      </div>
    </div>
  </div>
</section>`;

const footerHtml = `
<footer class="site-footer">
  <div class="wrap site-footer__inner">
    <p>${esc(page.porauste.teises)}</p>
    <ul class="site-footer__links">
      ${page.porauste.nuorodos.map(n => `<li><a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.tekstas)}</a></li>`).join('\n      ')}
    </ul>
  </div>
</footer>`;

// ---------- Pop-up langai (visi objektai) ----------
function popupHtml(o) {
  const photos = o.nuotraukos || [];
  const textOnly = photos.length === 0;
  const body = `
      <div class="popup__body">
        <header class="popup__head">
          <h2 class="popup__title" id="t-${o.id}">${tie(o.pavadinimas)}</h2>
          ${o.poantraste ? `<p class="sub mono">${esc(o.poantraste)}</p>` : ''}
        </header>
        ${o.citata ? `<blockquote class="quote"><p>${esc(o.citata)}</p>${o.citatos_parasas ? `<footer class="caption">${esc(o.citatos_parasas)}</footer>` : ''}</blockquote>` : ''}
        ${o.body ? `<div class="prose">${md(o.body)}</div>` : ''}
        ${o.saltinis ? `<p class="popup__source caption">${mdInline(o.saltinis)}</p>` : ''}
        ${(o.nuorodos || []).length ? `<p class="actions">${o.nuorodos.map(n => ext(n.url, n.tekstas)).join(' ')}</p>` : ''}
      </div>`;
  const media = textOnly ? '' : `
      <div class="popup__media${photos.length > 1 ? ' popup__media--multi' : ''}">
        ${photos.map(p => `<figure class="popup__figure" style="--ar:${(images[p.failas].w / images[p.failas].h).toFixed(3)};--iar:${(images[p.failas].h / images[p.failas].w).toFixed(3)}"><div class="popup__frame">${img(p, { sizes: photos.length > 1 ? '(min-width: 900px) 25vw, 50vw' : '(min-width: 900px) 50vw, 100vw' })}</div>${caption(p.parasas)}</figure>`).join('\n        ')}
      </div>`;
  return `
<dialog class="popup${textOnly ? ' popup--text' : ''}" id="o-${o.id}" aria-labelledby="t-${o.id}" data-popup>
  <div class="popup__panel">
    <button type="button" class="popup__close" data-close aria-label="${esc(page.ui.uzdaryti)}">${icons.close}</button>
    <div class="vbar" data-vbar aria-hidden="true" hidden><span class="vbar__thumb" data-vbar-thumb></span></div>
    <div class="popup__scroll">${media}${body}
    </div>
  </div>
</dialog>`;
}

const lightboxHtml = `
<dialog class="lightbox" aria-label="Nuotraukų peržiūra" data-lightbox>
  <figure class="lightbox__figure">
    <img class="lightbox__img" alt="" decoding="async" data-lb-img>
    <figcaption class="lightbox__caption caption" data-lb-caption></figcaption>
  </figure>
  <p class="lightbox__count mono" data-lb-count></p>
  <button type="button" class="lightbox__btn lightbox__prev" data-lb-prev aria-label="${esc(page.ui.ankstesne)}">${icons.prev}</button>
  <button type="button" class="lightbox__btn lightbox__next" data-lb-next aria-label="${esc(page.ui.kita)}">${icons.next}</button>
  <button type="button" class="lightbox__btn lightbox__close" data-close aria-label="${esc(page.ui.uzdaryti)}">${icons.close}</button>
</dialog>`;

// ---------- Ištekliai (CSS/JS/šriftai) ----------
const hash = s => createHash('md5').update(s).digest('hex').slice(0, 8);
const css = readFileSync(P('src/styles.css'), 'utf8');
const js = readFileSync(P('src/main.js'), 'utf8');
writeFileSync(P('dist/assets/css/style.css'), css);
writeFileSync(P('dist/assets/js/main.js'), js);
for (const f of readdirSync(P('src/fonts'))) copyFileSync(P('src/fonts', f), P('dist/assets/fonts', f));

const heroIm = images[hero.nuotrauka.failas];
const url = page.meta.url;
const html = `<!doctype html>
<html lang="lt" class="no-js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">${process.env.NOINDEX ? '\n<meta name="robots" content="noindex, nofollow">' : ''}
<title>${esc(page.meta.title)}</title>
<meta name="description" content="${esc(page.meta.description)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website">
<meta property="og:locale" content="lt_LT">
<meta property="og:title" content="${esc(page.meta.title)}">
<meta property="og:description" content="${esc(page.meta.description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(url)}assets/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ffffff">
<link rel="icon" type="image/png" href="assets/favicon.png">
<link rel="apple-touch-icon" href="assets/apple-touch-icon.png">
<link rel="preload" href="assets/fonts/libre-caslon-condensed-normal-400-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="assets/fonts/instrument-sans-normal-400-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" as="image" imagesrcset="${srcset(heroIm)}" imagesizes="${sizes(1)}" fetchpriority="high">
<link rel="stylesheet" href="assets/css/style.css?v=${hash(css)}">
<script>document.documentElement.className='js'</script>
<script src="assets/js/main.js?v=${hash(js)}" defer></script>
</head>
<body>
${headerHtml}
<main id="turinys">
${heroHtml}
${marqueeHtml}
${galleryHtml}
${iaHtml}
${insertHtml}
${momentsHtml}
${sabbathHtml}
${villaHtml}
${kapHtml}
${heritageHtml}
${communityHtml}
${zvHtml}
${aboutHtml}
</main>
${footerHtml}
${Object.values(objects).map(popupHtml).join('\n')}
${lightboxHtml}
</body>
</html>
`;
writeFileSync(P('dist/index.html'), html);
writeFileSync(cachePath, JSON.stringify(cache, null, 1));

// Išvalom nebenaudojamas nuotraukas
const { unlinkSync } = await import('node:fs');
for (const f of readdirSync(OUT_IMG)) if (!usedImageFiles.has(f)) { unlinkSync(join(OUT_IMG, f)); console.log('  pašalinta:', f); }

const kb = n => (n / 1024).toFixed(0) + ' KB';
console.log(`Paruošta: dist/index.html (${kb(html.length)}), CSS ${kb(css.length)}, JS ${kb(js.length)}, objektų: ${Object.keys(objects).length}, nuotraukų: ${allPhotoFiles.size}`);
