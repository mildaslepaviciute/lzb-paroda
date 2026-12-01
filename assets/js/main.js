/* Šabo stalas – virtuali paroda. Be priklausomybių. */
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => reduceMQ.matches;
  const root = document.documentElement;

  /* ---------- Puslapio slinkimo užrakinimas (atidarius langą) ---------- */
  let locks = 0;
  const lock = () => { if (locks++ === 0) root.classList.add('is-locked'); };
  const unlock = () => { if (locks > 0 && --locks === 0) root.classList.remove('is-locked'); };

  /* ---------- Antraštė ---------- */
  const header = $('[data-header]');
  const toggle = $('[data-nav-toggle]');
  let lastY = window.scrollY;
  let ticking = false;
  function onScroll() {
    const y = window.scrollY;
    header.classList.toggle('is-scrolled', y > 8);
    if (!header.classList.contains('is-open')) {
      header.classList.toggle('is-hidden', y > 320 && y > lastY + 2);
      if (y < lastY - 2) header.classList.remove('is-hidden');
    }
    lastY = y;
    ticking = false;
  }
  window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  function setMenu(open) {
    header.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    open ? lock() : unlock();
  }
  toggle?.addEventListener('click', () => setMenu(!header.classList.contains('is-open')));
  $$('.mobile-nav__link').forEach(a => a.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && header.classList.contains('is-open')) { setMenu(false); toggle.focus(); } });
  window.matchMedia('(min-width: 768px)').addEventListener('change', e => { if (e.matches && header.classList.contains('is-open')) setMenu(false); });

  // Aktyvus navigacijos punktas – paskutinė sekcija, kurios viršus jau virš ekrano vidurio
  const navLinks = $$('.nav__link');
  const sections = navLinks.map(a => $(a.getAttribute('href'))).filter(Boolean);
  let activeId = '';
  function updateActive() {
    const mid = window.innerHeight * 0.45;
    let id = '';
    sections.forEach(s => { if (s.getBoundingClientRect().top < mid) id = s.id; });
    if (sections.length && window.innerHeight + window.scrollY >= root.scrollHeight - 4) id = sections[sections.length - 1].id;
    if (id === activeId) return;
    activeId = id;
    navLinks.forEach(a => a.classList.toggle('is-active', a.getAttribute('href') === '#' + id));
  }
  window.addEventListener('scroll', () => requestAnimationFrame(updateActive), { passive: true });
  window.addEventListener('resize', updateActive, { passive: true });
  updateActive();

  /* ---------- Atsiradimo animacijos ---------- */
  const revealEls = $$('[data-reveal]');
  if (!('IntersectionObserver' in window) || reduced()) {
    revealEls.forEach(el => el.classList.add('is-in'));
  } else {
    const rio = new IntersectionObserver(entries => {
      entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('is-in'); rio.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.01 });
    revealEls.forEach(el => rio.observe(el));
  }

  /* ---------- Judanti eilutė: užpildom plotį ---------- */
  const marquee = $('[data-marquee] .marquee__track');
  if (marquee) {
    const fill = () => {
      const groups = $$('.marquee__group', marquee);
      const w = groups[0].offsetWidth;
      if (!w) return;
      const need = Math.ceil((window.innerWidth * 2) / w) + 1;
      // poros grupių skaičius, kad -50% poslinkis būtų besiūlis
      let count = groups.length;
      while (count < need || count % 2) { marquee.appendChild(groups[0].cloneNode(true)); count++; }
      marquee.style.animationDuration = Math.round((w * count / 2) / 45) + 's';
    };
    document.fonts?.ready ? document.fonts.ready.then(fill) : fill();
    let rt;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(fill, 200); }, { passive: true });
  }

  /* ---------- Kopijos besiūliams ciklams ---------- */
  // Kuriamos per <template> be src/srcset, o šie grąžinami tik įdėjus į puslapį –
  // kitaip naršyklė klonuotas nuotraukas krautų iškart (ignoruotų lazy).
  function cloneSet(items) {
    const tpl = document.createElement('template');
    tpl.innerHTML = items.map(li => li.outerHTML).join('').replace(/ (srcset|src)="/g, ' data-c$1="');
    Array.from(tpl.content.children).forEach(c => {
      c.setAttribute('aria-hidden', 'true');
      c.dataset.clone = '';
      $$('button, a', c).forEach(b => { b.tabIndex = -1; b.dataset.clone = ''; });
    });
    return tpl.content;
  }
  function restoreSrc(root) {
    $$('img[data-csrc]', root).forEach(img => {
      img.setAttribute('srcset', img.dataset.csrcset); img.removeAttribute('data-csrcset');
      img.setAttribute('src', img.dataset.csrc); img.removeAttribute('data-csrc');
    });
  }
  const mod = (n, m) => ((n % m) + m) % m;

  /* ---------- Savaime slenkanti juosta (akimirkos) ---------- */
  $$('[data-autostrip]').forEach(strip => {
    const track = $('[data-track]', strip);
    if (reduced()) { strip.classList.add('is-static'); return; }
    track.appendChild(cloneSet(Array.from(track.children)));
    restoreSrc(track);
    const setSpeed = () => { track.style.setProperty('--dur', Math.round(track.scrollWidth / 2 / 48) + 's'); };
    setSpeed();
    window.addEventListener('resize', setSpeed, { passive: true });
    // Neužimam resursų, kai juosta nematoma
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([en]) => strip.classList.toggle('is-paused', !en.isIntersecting)).observe(strip);
    }
    // Lietimas: sustabdom trumpam
    let t;
    strip.addEventListener('touchstart', () => { strip.classList.add('is-paused'); clearTimeout(t); }, { passive: true });
    strip.addEventListener('touchend', () => { t = setTimeout(() => strip.classList.remove('is-paused'), 2500); }, { passive: true });
    reduceMQ.addEventListener('change', () => strip.classList.toggle('is-static', reduced()));
  });

  /* ---------- Begalinė tempiama juosta (bendruomenė) ---------- */
  // Trys vienodi rinkiniai: [kopija][originalai][kopija]. Slinkimo padėtis visada laikoma
  // vidurinio rinkinio ribose – peršokus pusę rinkinio, nematomai perkeliama per vieną rinkinį.
  $$('[data-dragstrip]').forEach(el => {
    const list = $('.dragstrip__track', el);
    const originals = Array.from(list.children);
    list.insertBefore(cloneSet(originals), originals[0]);
    list.appendChild(cloneSet(originals));
    restoreSrc(list);
    // Priartėjus prie sekcijos užkraunam visas juostos nuotraukas iš karto (kopijos naudoja
    // tuos pačius failus), kad sukant ratu nebūtų tuščių vietų.
    const eager = () => $$('img', list).forEach(i => { i.loading = 'eager'; });
    if ('IntersectionObserver' in window) {
      const pio = new IntersectionObserver(([en]) => { if (en.isIntersecting) { eager(); pio.disconnect(); } }, { rootMargin: '800px 0px' });
      pio.observe(el);
    } else eager();

    const bar = el.parentElement.querySelector('[data-dragbar]');
    let setW = 0, base = 0, controlled = false, touching = false, raf = 0, idleT = 0, pending = false;
    function measure() {
      const p = setW ? mod(el.scrollLeft - base, setW) / setW : 0;
      setW = originals[0].offsetLeft - list.firstElementChild.offsetLeft;
      base = originals[0].offsetLeft - parseFloat(getComputedStyle(el).paddingLeft);
      el.scrollLeft = base + p * setW;
    }
    // grąžina, per kiek perkelta (kad tempimas / animacija galėtų pasikoreguoti)
    function wrap() {
      if (!setW) return 0;
      const d = el.scrollLeft - base;
      if (d < -setW / 2) { el.scrollLeft += setW; return setW; }
      if (d > setW / 2) { el.scrollLeft -= setW; return -setW; }
      return 0;
    }
    function stopAnim() { cancelAnimationFrame(raf); controlled = false; }
    measure();

    // Natūralus slinkimas (pirštas, trackpad, klaviatūra): perkeliam, kai sustoja
    const nearEdge = () => el.scrollLeft < 40 || el.scrollLeft > el.scrollWidth - el.clientWidth - 40;
    const idleWrap = delay => { clearTimeout(idleT); idleT = setTimeout(() => { if (!touching && !controlled) wrap(); }, delay); };
    el.addEventListener('scroll', () => {
      schedule();
      if (controlled) return;
      if (nearEdge()) wrap(); else idleWrap(140);
    }, { passive: true });
    el.addEventListener('scrollend', () => { if (!touching && !controlled) wrap(); });
    el.addEventListener('touchstart', () => { touching = true; stopAnim(); }, { passive: true });
    el.addEventListener('touchend', () => { touching = false; idleWrap(250); }, { passive: true });

    // Tempimas pele su inercija
    let down = false, moved = false, startX = 0, startLeft = 0, lastX = 0, lastT = 0, vel = 0;
    el.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      stopAnim();
      down = true; moved = false; controlled = true;
      startX = lastX = e.clientX; startLeft = el.scrollLeft; lastT = performance.now(); vel = 0;
    });
    window.addEventListener('pointermove', e => {
      if (!down) return;
      const dx = e.clientX - startX;
      if (!moved && Math.abs(dx) > 5) { moved = true; el.classList.add('is-dragging'); }
      if (moved) {
        el.scrollLeft = startLeft - dx;
        startLeft += wrap();
        const now = performance.now();
        vel = (e.clientX - lastX) / Math.max(1, now - lastT);
        lastX = e.clientX; lastT = now;
        e.preventDefault();
      }
    });
    const end = () => {
      if (!down) return;
      down = false;
      if (!moved || reduced()) { controlled = false; if (moved) setTimeout(() => el.classList.remove('is-dragging'), 0); return; }
      let v = vel * 16;
      const step = () => {
        if (Math.abs(v) < 0.4) { controlled = false; return; }
        el.scrollLeft -= v; wrap(); v *= 0.93;
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
      setTimeout(() => el.classList.remove('is-dragging'), 0);
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    // Po tempimo nepaleidžiam paspaudimo
    el.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
    el.addEventListener('dragstart', e => e.preventDefault());

    // Sklandus paslinkimas rodyklėmis (savas, kad veiktų kartu su perkėlimu)
    function animateBy(dist) {
      stopAnim();
      if (reduced()) { el.scrollLeft += dist; wrap(); return; }
      controlled = true;
      let from = el.scrollLeft;
      const t0 = performance.now(), D = 650;
      const step = now => {
        const t = Math.min(1, (now - t0) / D);
        el.scrollLeft = from + dist * (1 - Math.pow(1 - t, 3));
        from += wrap();
        if (t < 1) raf = requestAnimationFrame(step); else controlled = false;
      };
      raf = requestAnimationFrame(step);
    }

    // Indikatorius: „apskritas“ – pasiekęs galą, tęsiasi nuo pradžios
    function schedule() { if (bar && !pending) { pending = true; requestAnimationFrame(update); } }
    window.addEventListener('resize', () => { measure(); schedule(); }, { passive: true });
    window.addEventListener('load', () => { measure(); schedule(); });
    if (!bar) return;
    const track = $('[data-dragbar-track]', bar);
    const thumb = $('[data-dragbar-thumb]', bar);
    const thumb2 = thumb.cloneNode();
    track.appendChild(thumb2);
    const ratio = () => Math.min(1, el.clientWidth / setW);
    const progress = () => mod(el.scrollLeft - base, setW) / setW;
    function update() {
      pending = false;
      if (!setW) return;
      bar.hidden = false;
      const W = track.clientWidth;
      const tw = Math.max(ratio() * W, 32);
      const x = progress() * W;
      const w1 = Math.min(tw, W - x);
      const w2 = tw - w1;
      thumb.style.width = w1 + 'px';
      thumb.style.transform = `translateX(${x}px)`;
      thumb2.style.width = w2 + 'px';
      thumb2.style.opacity = w2 > 0.5 ? '1' : '0';
    }
    update();

    $('[data-drag-prev]', bar).addEventListener('click', () => animateBy(-el.clientWidth * 0.75));
    $('[data-drag-next]', bar).addEventListener('click', () => animateBy(el.clientWidth * 0.75));

    // Linijos tempimas / paspaudimas
    let grab = 0;
    const seek = x => {
      const r = track.getBoundingClientRect();
      el.scrollLeft = base + mod((x - r.left) / r.width - grab, 1) * setW;
      wrap();
    };
    track.addEventListener('pointerdown', e => {
      stopAnim();
      controlled = true;
      const r = track.getBoundingClientRect();
      const at = (e.clientX - r.left) / r.width;
      grab = (e.target === thumb || e.target === thumb2) ? mod(at - progress(), 1) : Math.max(ratio(), 32 / r.width) / 2;
      track.setPointerCapture(e.pointerId);
      bar.classList.add('is-grabbing');
      seek(e.clientX);
    });
    track.addEventListener('pointermove', e => { if (bar.classList.contains('is-grabbing')) seek(e.clientX); });
    const release = () => { bar.classList.remove('is-grabbing'); controlled = false; };
    track.addEventListener('pointerup', release);
    track.addEventListener('pointercancel', release);
  });

  /* ---------- Dialogų animacija ---------- */
  const DUR = 450;
  function openDialog(dlg) {
    if (dlg.open) return;
    dlg.showModal();
    if (!dlg.dataset.locked) { dlg.dataset.locked = '1'; lock(); }
    requestAnimationFrame(() => requestAnimationFrame(() => dlg.classList.add('is-open')));
  }
  function closeDialog(dlg) {
    if (!dlg.open || dlg.dataset.closing) return;
    dlg.dataset.closing = '1';
    dlg.classList.remove('is-open');
    setTimeout(() => { if (dlg.open) dlg.close(); }, reduced() ? 0 : DUR);
  }
  function wireDialog(dlg, onClose) {
    dlg.addEventListener('cancel', e => { e.preventDefault(); closeDialog(dlg); });
    // „close“ įvyksta bet kuriuo atveju (ir kai naršyklė uždaro dialogą pati) – čia visada atrakinam
    dlg.addEventListener('close', () => {
      dlg.classList.remove('is-open');
      delete dlg.dataset.closing;
      if (dlg.dataset.locked) { delete dlg.dataset.locked; unlock(); }
      onClose?.();
    });
    $$('[data-close]', dlg).forEach(b => b.addEventListener('click', () => closeDialog(dlg)));
    // paspaudimas už turinio ribų
    dlg.addEventListener('click', e => {
      if (e.target === dlg) closeDialog(dlg);
    });
  }

  /* ---------- Pop-up langai ---------- */
  // Vertikalus slinkimo indikatorius pop-up lange (desktop; telefone – sisteminis)
  function setupVbar(dlg) {
    const bar = $('[data-vbar]', dlg);
    if (!bar) return () => {};
    const thumb = $('[data-vbar-thumb]', bar);
    const cands = [$('.popup__body', dlg), $('.popup__scroll', dlg)].filter(Boolean);
    let sc = null, pending = false, grab = 0;
    const range = () => (sc ? sc.scrollHeight - sc.clientHeight : 0);
    function update() {
      pending = false;
      const m = range();
      bar.hidden = m <= 2;
      const H = bar.clientHeight;
      if (m <= 2 || !H) return;
      const th = Math.max(H * (sc.clientHeight / sc.scrollHeight), 32);
      thumb.style.height = th + 'px';
      thumb.style.transform = `translateY(${(sc.scrollTop / m) * (H - th)}px)`;
    }
    const schedule = () => { if (!pending) { pending = true; requestAnimationFrame(update); } };
    // kuris elementas slenka, priklauso nuo ekrano pločio (tekstas ar visas langas)
    function attach() {
      const next = cands.find(c => /(auto|scroll)/.test(getComputedStyle(c).overflowY)) || null;
      if (next !== sc) {
        sc?.removeEventListener('scroll', schedule);
        sc = next;
        sc?.addEventListener('scroll', schedule, { passive: true });
      }
      schedule();
    }
    if ('ResizeObserver' in window) { const ro = new ResizeObserver(schedule); cands.forEach(c => { ro.observe(c); [...c.children].forEach(ch => ro.observe(ch)); }); }
    const seek = y => {
      const r = bar.getBoundingClientRect();
      const p = (y - r.top - grab) / Math.max(1, r.height - thumb.offsetHeight);
      sc.scrollTop = Math.min(1, Math.max(0, p)) * range();
    };
    bar.addEventListener('pointerdown', e => {
      if (!sc) return;
      e.preventDefault();
      grab = e.target === thumb ? e.clientY - thumb.getBoundingClientRect().top : thumb.offsetHeight / 2;
      bar.setPointerCapture(e.pointerId);
      bar.classList.add('is-grabbing');
      seek(e.clientY);
    });
    bar.addEventListener('pointermove', e => { if (bar.classList.contains('is-grabbing')) seek(e.clientY); });
    const release = () => bar.classList.remove('is-grabbing');
    bar.addEventListener('pointerup', release);
    bar.addEventListener('pointercancel', release);
    bar.addEventListener('wheel', e => { if (sc) { sc.scrollTop += e.deltaY; e.preventDefault(); } }, { passive: false });
    window.addEventListener('resize', () => { if (dlg.open) attach(); }, { passive: true });
    return attach;
  }
  $$('[data-popup]').forEach(dlg => { wireDialog(dlg); dlg._vbar = setupVbar(dlg); });
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-pop]');
    if (!t) return;
    const dlg = document.getElementById(t.dataset.pop);
    if (!dlg) return;
    e.preventDefault();
    const scroller = $('.popup__body', dlg);
    const outer = $('.popup__scroll', dlg);
    openDialog(dlg);
    if (scroller) scroller.scrollTop = 0;
    if (outer) outer.scrollTop = 0;
    dlg._vbar?.();
  });
  // Tiesioginė nuoroda: paroda.lzb.lt/#o-vila-mahorta
  const fromHash = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    const dlg = id && document.getElementById(id);
    if (dlg && dlg.matches('[data-popup]')) { openDialog(dlg); dlg._vbar?.(); }
  };
  fromHash();
  window.addEventListener('hashchange', fromHash);

  /* ---------- Lightbox ---------- */
  const lb = $('[data-lightbox]');
  if (lb) {
    const lbImg = $('[data-lb-img]', lb);
    const lbCap = $('[data-lb-caption]', lb);
    const lbCount = $('[data-lb-count]', lb);
    const prev = $('[data-lb-prev]', lb);
    const next = $('[data-lb-next]', lb);
    let group = [], index = 0;

    const itemsOf = name => $$(`[data-lb="${name}"]:not([data-clone])`).sort((a, b) => a.dataset.index - b.dataset.index);
    function show(i) {
      index = (i + group.length) % group.length;
      const btn = group[index];
      const src = $('img', btn);
      lbImg.classList.add('is-loading');
      lbImg.onload = () => lbImg.classList.remove('is-loading');
      lbImg.sizes = '100vw';
      lbImg.srcset = src.getAttribute('srcset');
      lbImg.src = src.getAttribute('src');
      lbImg.alt = src.alt;
      lbImg.setAttribute('width', src.getAttribute('width'));
      lbImg.setAttribute('height', src.getAttribute('height'));
      if (lbImg.complete && lbImg.naturalWidth) lbImg.classList.remove('is-loading');
      lbCap.textContent = btn.dataset.caption || '';
      const many = group.length > 1;
      prev.hidden = next.hidden = !many;
      lbCount.textContent = many ? `${String(index + 1).padStart(2, '0')} / ${String(group.length).padStart(2, '0')}` : '';
      // iš anksto užkraunam kaimynes
      if (many) [index + 1, index - 1].forEach(j => {
        const n = $('img', group[(j + group.length) % group.length]);
        const pre = new Image(); pre.sizes = '100vw'; pre.srcset = n.getAttribute('srcset');
      });
    }
    wireDialog(lb, () => { lbImg.removeAttribute('srcset'); lbImg.removeAttribute('src'); });
    lb.addEventListener('click', e => { if (e.target === lb || e.target.classList.contains('lightbox__figure')) closeDialog(lb); });
    prev.addEventListener('click', () => show(index - 1));
    next.addEventListener('click', () => show(index + 1));
    lb.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(index - 1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); show(index + 1); }
    });
    // braukimas telefone
    let sx = 0, sy = 0;
    lb.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    lb.addEventListener('touchend', e => {
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (group.length > 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) show(index + (dx < 0 ? 1 : -1));
      else if (dy > 90 && Math.abs(dy) > Math.abs(dx) * 1.5) closeDialog(lb);
    }, { passive: true });

    document.addEventListener('click', e => {
      const t = e.target.closest('[data-lb]');
      if (!t) return;
      e.preventDefault();
      group = itemsOf(t.dataset.lb);
      openDialog(lb);
      show(Number(t.dataset.index) || 0);
    });
  }
})();
