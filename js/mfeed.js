// Мобильная версия-«лента» (r48). Работает только на телефоне (до 767px), на ПК блоки .mx скрыты CSS.
// Главный экран: видео-работа на весь экран (или живая стена из работ), дальше лента работ
// в полный размер с автоплеем видео в кадре, коротко «как работаем» и финальный экран с Telegram.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const mq = matchMedia('(max-width: 767px)');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const C = window.SITE_CONFIG || {};
  const TG = C.TELEGRAM || '';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const t = (...a) => (window.I18N ? I18N.t(...a) : a[0]);
  const PAGE_M = 6, PAGE_D = 9;
  const pageN = () => mq.matches ? PAGE_M : PAGE_D;
  let data = [], filter = 'all', shown = 0;

  const thumb = w => w.type === 'video' ? w.poster : w.type === 'carousel' ? w.slides[0] : w.src;
  const tgLink = a => { if (TG) { a.href = TG; a.target = '_blank'; a.rel = 'noopener'; } };

  // ---------- логотип-надпись: «О» в слове КОНТЕНТ — красная кнопка play ----------
  const PLAY = '<svg class="mh-o" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12"/><path d="M9.6 7.4l7.4 4.6-7.4 4.6z"/></svg>';
  function wordmark() {
    const el = $('#mh-wm'), txt = String(t('hero.wm'));
    const sp = txt.indexOf(' '), k = txt.slice(sp + 1).search(/[ОOо]/);
    if (sp < 0 || k < 0) { el.textContent = txt; return; }
    const at = sp + 1 + k;
    el.innerHTML = `${esc(txt.slice(0, at))}${PLAY}${esc(txt.slice(at + 1))}`;
  }

  // медленный интернет или экономия трафика: на первом экране только обложка
  const slow = () => { const c = navigator.connection; return !!(c && (c.saveData || /(^|-)2g|3g/.test(c.effectiveType || ''))); };
  const SB = (C.SUPABASE_URL || '').replace(/\/$/, '');
  let teaser = null; // { src, poster } из админки → reel/teaser.mp4 (телефон)
  let reel = null;   // reel/reel.mp4 — горизонтальный шоурил (ПК)

  // ---------- главный экран: зелёный экран (хромакей) ----------
  // В зелёный экран с метками трекинга по очереди «вклеиваются» работы: сканирующая линия
  // проявляет кадр сверху вниз. Если есть шоурил (ПК) или тизер (телефон) — он играет в главном окне.
  const slotsEl = $('#ck-slots'), tag = $('#ck-tag'), tagT = $('#ck-tag-t');
  let ckTimer = 0, ckOn = true, ckSlots = [], ckPool = [], ckNext = 0, ckTurn = 0, ckVideo = false;
  const imgOf = w => thumb(w) || '';

  function slotFill(sl, w, animate) {
    sl.btn.dataset.i = w ? w.i : '';
    sl.w = w;
    sl.btn.setAttribute('aria-label', w ? t('works.open', w.title, t('type.' + w.type)) : '');
    const src = w && imgOf(w);
    const el = src ? Object.assign(new Image(), { src, alt: '', decoding: 'async' })
      : Object.assign(document.createElement('span'), { className: 'ck-ph', textContent: w ? t('type.' + w.type) : '' });
    if (animate && !reduce) {
      el.classList.add('k-in'); sl.btn.classList.remove('scan'); void sl.btn.offsetWidth; sl.btn.classList.add('scan');
      const old = [...sl.btn.querySelectorAll('img,.ck-ph')];
      sl.btn.appendChild(el);
      setTimeout(() => old.forEach(o => o.remove()), 900);
    } else { sl.btn.querySelectorAll('img,.ck-ph,video').forEach(o => o.remove()); sl.btn.appendChild(el); }
  }
  function setTag(text, i) {
    tag.hidden = !text; tagT.textContent = text || '';
    tag.onclick = i == null ? () => { const v = slotsEl.querySelector('video'); if (v) v.muted = !v.muted; } : () => window.AIC && AIC.open(i);
  }
  function ckTick() {
    if (!ckOn || document.hidden || ckPool.length < 2) return;
    // по кругу меняем окна; главное (0) — реже, если в нём играет видео
    const order = ckVideo ? ckSlots.slice(1) : ckSlots;
    if (!order.length) return;
    const sl = order[ckTurn++ % order.length];
    const busy = new Set(ckSlots.map(x => x.w && x.w.i));
    let w = null;
    for (let k = 0; k < ckPool.length; k++) { const c = ckPool[(ckNext + k) % ckPool.length]; if (!busy.has(c.i)) { w = c; ckNext = (ckNext + k + 1) % ckPool.length; break; } }
    if (!w) return;
    slotFill(sl, w, true);
    if (sl === ckSlots[0] || ckVideo) setTag(`${w.title} · ${t('type.' + w.type)}`, w.i);
  }

  function hero() {
    $('#mh-n').textContent = data.length ? data.length : '';
    const desk = !mq.matches;
    const reelSrc = C.REEL && C.REEL.src;
    const pick = desk ? (reel || (reelSrc ? { src: reelSrc, poster: C.REEL.poster } : null))
      : teaser || (reelSrc ? { src: reelSrc, poster: C.REEL.poster } : null);
    // окна: ПК — три, телефон — два
    const n = desk ? 3 : 2;
    slotsEl.innerHTML = '';
    ckSlots = [];
    for (let k = 0; k < n; k++) {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'ck-s ck-s' + k; btn.style.setProperty('--d', [1, .55, .75][k]);
      slotsEl.appendChild(btn); ckSlots.push({ btn, w: null });
    }
    ckPool = data.filter(w => imgOf(w));
    if (!ckPool.length) ckPool = data.slice();
    ckVideo = false;
    ckSlots.forEach((sl, k) => slotFill(sl, ckPool.length ? ckPool[k % ckPool.length] : null, false));
    ckNext = n % Math.max(1, ckPool.length);
    if (pick && !(slow() || reduce)) {
      const v = document.createElement('video');
      v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true;
      v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.preload = 'auto';
      if (pick.poster) v.poster = pick.poster;
      v.src = pick.src;
      const main = ckSlots[0];
      main.btn.querySelectorAll('img,.ck-ph').forEach(o => o.remove());
      main.btn.appendChild(v); main.btn.classList.add('vid'); main.w = null; main.btn.dataset.i = '';
      main.btn.setAttribute('aria-label', t('m.reel'));
      ckVideo = true;
      setTag(t('m.reel'), null);
    } else {
      const w = ckSlots[0].w;
      setTag(w ? `${w.title} · ${t('type.' + w.type)}` : '', w ? w.i : null);
    }
    clearInterval(ckTimer);
    if (!reduce) ckTimer = setInterval(ckTick, 2400);
  }
  slotsEl.addEventListener('click', e => {
    const b = e.target.closest('.ck-s'); if (!b || !window.AIC) return;
    if (b.dataset.i !== '') AIC.open(+b.dataset.i);
  });
  // пауза, когда первый экран не виден
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { ckOn = es[0].isIntersecting; }).observe($('#mh-media'));
  // ПК: окна чуть смещаются за курсором — глубина, как у предметов перед зелёным экраном
  if (!reduce && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const st = $('#mh-media'); let raf = 0, mx = 0, my = 0;
    st.addEventListener('pointermove', e => {
      const r = st.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width - .5; my = (e.clientY - r.top) / r.height - .5;
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; st.style.setProperty('--mx', mx.toFixed(3)); st.style.setProperty('--my', my.toFixed(3)); });
    });
    st.addEventListener('pointerleave', () => { st.style.setProperty('--mx', 0); st.style.setProperty('--my', 0); });
  }

  // ---------- фильтры ----------
  function filters() {
    const el = $('#mw-f'), counts = { all: data.length };
    data.forEach(w => counts[w.type] = (counts[w.type] || 0) + 1);
    const keys = ['all', 'video', 'photo', 'carousel', 'flyer'].filter(k => counts[k]);
    el.innerHTML = keys.map(k => `<button type="button" data-f="${k}" aria-pressed="${k === filter}">${esc(t('filter.' + k))}<sup>${counts[k]}</sup></button>`).join('');
    el.hidden = keys.length < 3;
  }

  // ---------- лента работ ----------
  const vio = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
    const v = e.target;
    if (e.isIntersecting && e.intersectionRatio >= .55 && !reduce) {
      if (v.preload === 'none') v.preload = 'auto';
      const p = v.play(); if (p && p.catch) p.catch(() => {});
    } else v.pause();
  }), { threshold: [0, .55, .9] }) : null;

  function mediaHTML(w) {
    if (w.type === 'video' && w.src) {
      // без обложки браузер покажет первый кадр (#t=0.1 + preload=metadata)
      const src = w.poster ? w.src : w.src + (w.src.includes('#') ? '' : '#t=0.1');
      return `<video muted loop playsinline preload="${w.poster ? 'none' : 'metadata'}" src="${esc(src)}" ${w.poster ? `poster="${esc(w.poster)}"` : ''} aria-hidden="true"></video><span class="mwi-play" aria-hidden="true"></span>`;
    }
    if (w.type === 'carousel' && w.slides.length) {
      return `<div class="mwi-car">${w.slides.map((s, k) => `<img src="${esc(s)}" alt="${k ? '' : esc(w.alt || w.title)}" loading="lazy" decoding="async">`).join('')}</div><span class="mwi-cn">1 / ${w.slides.length}</span>`;
    }
    const s = thumb(w);
    if (s) return `<img src="${esc(s)}" alt="${esc(w.alt || w.title)}" loading="lazy" decoding="async">`;
    return `<span class="mwi-ph"><b>${esc(t('type.' + w.type))}</b><i>${esc(t('ph.tag'))}</i></span>`;
  }

  function item(w, n) {
    const r = clampR(w.rn || .8);
    return `<article class="mwi" data-type="${w.type}" style="--r:${r.toFixed(4)}">
      <div class="mwi-m" role="button" tabindex="0" data-i="${w.i}" aria-label="${esc(t('works.open', w.title, t('type.' + w.type)))}">${mediaHTML(w)}</div>
      <p class="mwi-cap"><span class="mwi-n">${String(n).padStart(2, '0')}</span><b>${esc(w.title)}</b><span class="mwi-t">${esc(t('type.' + w.type))}</span></p>
      ${w.res ? `<p class="mwi-res">${esc(w.res)}</p>` : ''}
    </article>`;
  }

  // пропорция рамки = пропорция файла (в базе она может быть неточной или пустой)
  const clampR = r => Math.max(.3, Math.min(3.5, r));
  function fitRatio(root) {
    const set = (el, w, h) => { if (w > 0 && h > 0) { const a = el.closest('.mwi'); if (a) a.style.setProperty('--r', clampR(w / h).toFixed(4)); } };
    root.querySelectorAll('.mwi-m').forEach(m => {
      const car = m.querySelector('.mwi-car');
      const img = car ? car.querySelector('img') : m.querySelector(':scope > img');
      const vid = m.querySelector(':scope > video');
      if (img) {
        const go = () => set(m, img.naturalWidth, img.naturalHeight);
        img.complete && img.naturalWidth ? go() : img.addEventListener('load', go, { once: true });
      }
      if (vid) {
        if (vid.poster) { const pi = new Image(); pi.onload = () => set(m, pi.naturalWidth, pi.naturalHeight); pi.src = vid.poster; }
        vid.addEventListener('loadedmetadata', () => set(m, vid.videoWidth, vid.videoHeight), { once: true });
      }
      // битая ссылка: аккуратная заглушка вместо пустого квадрата
      m.querySelectorAll('img,video').forEach(x => x.addEventListener('error', () => {
        if (m.querySelector('.mwi-ph')) return;
        const ph = document.createElement('span'); ph.className = 'mwi-ph';
        ph.innerHTML = `<b>${esc(t('type.' + (m.closest('.mwi').dataset.type || 'photo')))}</b><i>${esc(t('ph.tag'))}</i>`;
        m.appendChild(ph);
      }, { once: true }));
    });
  }

  function inlineCTA() {
    return `<aside class="mwc"><p class="mwc-t">${esc(t('m.inT'))}</p><p class="mwc-s">${esc(t('m.inS'))}</p><a class="mbtn light" href="#m-end" data-tg>${esc(t('m.inB'))}</a></aside>`;
  }

  function list() {
    const el = $('#mw-list');
    const v = data.filter(w => filter === 'all' || w.type === filter);
    if (!shown) shown = pageN();
    const part = v.slice(0, shown);
    let h = '';
    part.forEach((w, k) => { h += item(w, k + 1); if (k === 2 && part.length > 4) h += inlineCTA(); });
    el.innerHTML = h;
    el.querySelectorAll('[data-tg]').forEach(tgLink);
    fitRatio(el);
    if (vio) el.querySelectorAll('video').forEach(x => vio.observe(x));
    el.querySelectorAll('.mwi-car').forEach(car => {
      const cn = car.parentNode.querySelector('.mwi-cn'), n = car.children.length;
      car.addEventListener('scroll', () => { cn.textContent = `${Math.round(car.scrollLeft / Math.max(1, car.clientWidth)) + 1} / ${n}`; }, { passive: true });
    });
    const more = $('#mw-more'), rest = v.length - part.length;
    more.hidden = rest <= 0;
    if (rest > 0) more.textContent = t('m.more', Math.min(rest, pageN()));
  }

  function render() { wordmark(); hero(); filters(); list(); }

  // тизер из админки: если загружен, заменяет видео на первом экране телефона
  async function findReel() {
    if (!SB || mq.matches || (C.REEL && C.REEL.src)) return;
    const base = `${SB}/storage/v1/object/public/portfolio/reel/`, v = Math.floor(Date.now() / 300000);
    try {
      const h = await fetch(base + 'reel.mp4', { method: 'HEAD' });
      if (!h.ok) return;
      reel = { src: base + 'reel.mp4?v=' + v, poster: '' };
      try { const p = await fetch(base + 'poster.webp', { method: 'HEAD' }); if (p.ok) reel.poster = base + 'poster.webp?v=' + v; } catch { /* без обложки */ }
      hero();
    } catch { /* остаётся стена работ */ }
  }
  async function findTeaser() {
    if (!SB || !mq.matches) return;
    const base = `${SB}/storage/v1/object/public/portfolio/reel/`, v = Math.floor(Date.now() / 300000);
    try {
      const h = await fetch(base + 'teaser.mp4', { method: 'HEAD' });
      if (!h.ok) return;
      teaser = { src: base + 'teaser.mp4?v=' + v, poster: '' };
      try { const p = await fetch(base + 'teaser.webp', { method: 'HEAD' }); if (p.ok) teaser.poster = base + 'teaser.webp?v=' + v; } catch { /* без обложки */ }
      hero();
    } catch { /* остаётся видео из работ */ }
  }

  // ---------- события ----------
  $('#mw-f').addEventListener('click', e => {
    const b = e.target.closest('[data-f]'); if (!b) return;
    filter = b.dataset.f; shown = pageN();
    $('#mw-f').querySelectorAll('[data-f]').forEach(x => x.setAttribute('aria-pressed', x === b));
    list();
    const top = $('#mw-list').getBoundingClientRect().top + scrollY - 140;
    if (scrollY > top) scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
  });
  $('#mw-more').addEventListener('click', () => { shown += pageN(); list(); });
  $('#mw-list').addEventListener('click', e => {
    const b = e.target.closest('.mwi-m'); if (!b || !window.AIC) return;
    AIC.open(+b.dataset.i);
  });
  $('#mw-list').addEventListener('keydown', e => {
    const b = e.target.closest('.mwi-m'); if (!b || !window.AIC || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault(); AIC.open(+b.dataset.i);
  });

  // меню и якоря на телефоне ведут в новые блоки
  const remap = () => {
    const map = { '#works': '#m-works', '#process': '#m-proc', '#contact': '#m-end' };
    document.querySelectorAll('.nav a[href], .menu a[href], .ftr a[href], .hdr-cta[href]').forEach(a => {
      const o = a.dataset.href || a.getAttribute('href');
      if (!(o in map)) return;
      a.dataset.href = o; a.setAttribute('href', map[o]);
    });
  };
  remap();
  // смена телефон ↔ ПК (поворот, ресайз): перестроить первый экран
  if (mq.addEventListener) mq.addEventListener('change', () => { if (data.length) { hero(); findTeaser(); findReel(); } });
  let rw = innerWidth; addEventListener('resize', () => { if (!mq.matches && Math.abs(innerWidth - rw) > 120 && data.length) { rw = innerWidth; hero(); } });

  // плашка Telegram не нужна там, где кнопка и так перед глазами
  if ('IntersectionObserver' in window) {
    const seen = new Set(), root = document.documentElement;
    const zio = new IntersectionObserver(es => {
      es.forEach(e => e.isIntersecting ? seen.add(e.target) : seen.delete(e.target));
      root.classList.toggle('m-quiet', seen.size > 0);
    }, { threshold: .25 });
    ['#mh', '#m-end'].forEach(s => { const el = $(s); if (el) zio.observe(el); });
  }

  // ник Telegram в финале
  try { const u = new URL(TG); $('#me-handle').textContent = '@' + u.pathname.replace(/^\/+|\/+$/g, ''); } catch { /* нет ссылки */ }

  const start = () => { data = window.AIC && AIC.raw ? AIC.raw() : []; render(); findTeaser(); findReel(); };
  wordmark();
  if (window.AIC && window.AIC.raw) start(); else document.addEventListener('aic:ready', start, { once: true });
  if (window.I18N) I18N.onChange(() => { wordmark(); if (window.AIC && AIC.raw) { data = AIC.raw(); hero(); filters(); list(); } });
})();
