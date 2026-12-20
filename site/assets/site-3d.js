/* Site Vitrine : effets 3D.
   - À la souris : les cartes, les prix et les images s'inclinent vers le curseur, avec un reflet de lumière
     et les icônes / images qui bougent en profondeur. L'animation du haut suit la souris.
   - Au téléphone (pas de souris) : les cartes et les images bougent doucement en 3D pendant qu'on fait défiler.
   - Les prix comptent jusqu'à leur valeur quand ils apparaissent. Une fine barre en haut montre la lecture.
   - Rien de tout ça si la personne a demandé « moins d'animations » dans son téléphone ou ordinateur. */
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const root = document.documentElement;
  root.classList.add(fine ? 'fx-mouse' : 'fx-touch');
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const main = document.querySelector('main');
  if (!main) return;

  /* ---------- Les éléments qui s'inclinent ---------- */
  const TILT = [
    '.trust > .glass', '.pain', '.step', '.feat', '.price', '.price-more > .glass', '.team-cta', '.founder-offer',
    '.video-frame', '.founder-img', '.scene', '.row', '.ew-scene', '.team-board', '.validate', '.final', '.trades', '.ctrl',
    '.trial', 'section .glass:not(details):not(.chip)'
  ].join(',');
  // ce qui « flotte » au-dessus de la carte quand elle penche (effet de profondeur)
  const DEPTH = [['.fi', 14], ['.num', 12], ['.n', 12], ['.art', 6], ['.amount', 10], ['.badge-best', 16], ['.fo-badge', 14],
    ['.fo-count', 8], ['.vbadge', 16], ['.tc-main b', 6], ['.row-img', 8], ['.dot', 10], ['h3', 4], [':scope > svg', 12]];
  // les images qui glissent dans leur cadre (effet de fenêtre)
  const PIMG = '.art, .scene, .row-img, .founder-img, .ew-scene';

  const items = [];
  const seen = new Set();
  main.querySelectorAll(TILT).forEach(el => {
    if (seen.has(el) || el.closest('.stage-box') || el.closest('.faq') || el.closest('.team-board')) return; // on ne penche pas ce qu'on doit viser du doigt
    for (const s of seen) if (s.contains(el)) return; // pas de carte inclinée dans une carte inclinée
    seen.add(el);
    el.classList.add('tilt');
    const glare = document.createElement('span');
    glare.className = 'glare'; glare.setAttribute('aria-hidden', 'true');
    el.appendChild(glare);
    DEPTH.forEach(([sel, d]) => el.querySelectorAll(sel).forEach(c => { c.classList.add('dz'); c.style.setProperty('--d', d); }));
    const it = { el, rx: 0, ry: 0, px: 0, py: 0, go: 0, tz: 0, t: { rx: 0, ry: 0, px: 0, py: 0, go: 0, tz: 0 }, rect: null, hot: false, vis: false, img: el.matches('.founder-img, .scene, .ew-scene, .video-frame') };
    // la carte peut bouger une fois qu'elle est apparue
    const ready = () => el.classList.add('tilt-on');
    if (!el.classList.contains('rv')) ready();
    else el.addEventListener('transitionend', e => { if (e.target === el && e.propertyName === 'transform' && el.classList.contains('in')) ready(); });
    items.push(it);
  });
  main.querySelectorAll(PIMG).forEach(el => el.classList.add('pimg'));
  const pimgs = [...main.querySelectorAll('.pimg')].map(el => ({ el, sp: 0 }));

  /* Amplitude : les grandes cartes penchent moins que les petites. */
  const amp = it => clamp(2600 / (it.rect ? it.rect.width : 400), 2.5, 9);

  /* ---------- Souris ---------- */
  if (fine) {
    items.forEach(it => {
      const el = it.el;
      el.addEventListener('pointerenter', () => {
        it.rect = el.getBoundingClientRect(); it.hot = true; el.classList.add('hot');
        if (el.classList.contains('in')) el.classList.add('tilt-on');
        wake();
      });
      el.addEventListener('pointermove', e => {
        if (!it.rect) it.rect = el.getBoundingClientRect();
        const r = it.rect;
        const x = clamp((e.clientX - r.left) / r.width, 0, 1), y = clamp((e.clientY - r.top) / r.height, 0, 1);
        const a = amp(it);
        it.t.ry = (x - .5) * 2 * a; it.t.rx = -(y - .5) * 2 * a;
        it.t.px = (x - .5) * 2; it.t.py = (y - .5) * 2;
        it.t.go = 1; it.t.tz = 18;
        el.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
        el.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
        wake();
      });
      el.addEventListener('pointerleave', () => {
        it.hot = false; it.rect = null; el.classList.remove('hot');
        Object.assign(it.t, { rx: 0, ry: 0, px: 0, py: 0, go: 0, tz: 0 });
        wake();
      });
    });
    addEventListener('scroll', () => items.forEach(it => { if (it.hot) it.rect = it.el.getBoundingClientRect(); }), { passive: true });

    /* Boutons « aimantés » : ils suivent un peu le curseur. */
    main.querySelectorAll('.btn-primary, .btn-white').forEach(b => {
      b.classList.add('magnet');
      b.addEventListener('pointermove', e => {
        const r = b.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        b.style.translate = `${(dx * .18).toFixed(1)}px ${(dy * .3).toFixed(1)}px`;
      });
      b.addEventListener('pointerleave', () => { b.style.translate = ''; });
    });

    /* Lueur douce qui suit le curseur. */
    const glow = document.createElement('div');
    glow.className = 'cursor-glow'; glow.setAttribute('aria-hidden', 'true');
    document.body.appendChild(glow);
    let gx = innerWidth / 2, gy = innerHeight / 3, cgx = gx, cgy = gy;
    addEventListener('pointermove', e => { gx = e.clientX; gy = e.clientY; hero.tx = e.clientX / innerWidth * 2 - 1; hero.ty = e.clientY / innerHeight * 2 - 1; wake(); }, { passive: true });
    glow.step = () => {
      cgx = lerp(cgx, gx, .12); cgy = lerp(cgy, gy, .12);
      glow.style.transform = `translate3d(${cgx - 300}px, ${cgy - 300}px, 0)`;
      return Math.abs(cgx - gx) + Math.abs(cgy - gy) > .5;
    };
    var cursorGlow = glow;
  }

  /* ---------- L'animation du haut (accueil) ---------- */
  const box = document.getElementById('stageBox');
  const hero = { tx: 0, ty: 0, x: 0, y: 0 };
  const card = document.getElementById('photoCard');
  const heroParts = box ? [
    ...[...box.querySelectorAll('.chip')].map((el, i) => ({ el, k: [-22, -30, -16, -26][i] || -20 })),
    { el: document.getElementById('phone'), k: 10 },
    { el: document.getElementById('hearts'), k: 10 },   // les cœurs suivent le téléphone, sinon ils partent à côté du cœur
    { el: document.getElementById('shopScene'), k: -12 },
  ].filter(p => p.el) : [];
  const blobs = [...document.querySelectorAll('.blobs span')].map((el, i) => ({ el, k: [46, -38, 30][i] || 30 }));

  /* ---------- Au téléphone : mouvement lié au défilement ---------- */
  const io = new IntersectionObserver(es => es.forEach(e => { const it = items.find(i => i.el === e.target); if (it) it.vis = e.isIntersecting; }), { rootMargin: '80px 0px' });
  items.forEach(it => io.observe(it.el));
  const onScroll = () => {
    const vh = innerHeight;
    if (!fine) {
      items.forEach(it => {
        if (!it.vis) return;
        const r = it.el.getBoundingClientRect();
        const p = clamp(((r.top + r.height / 2) - vh / 2) / (vh / 2 + r.height / 2), -1, 1);
        // au téléphone, seules les images penchent : un texte penché devient flou
        it.t.rx = it.img ? p * 6 : 0; it.t.py = p; it.t.ry = 0; it.t.px = 0;
      });
      if (box) { const p = clamp(scrollY / vh, 0, 1); hero.tx = 0; hero.ty = p * 1.4; }
    }
    pimgs.forEach(pi => {
      const r = pi.el.getBoundingClientRect();
      if (r.bottom < -100 || r.top > vh + 100) return;
      pi.sp = clamp(((r.top + r.height / 2) - vh / 2) / vh, -1, 1);
      pi.el.style.setProperty('--sp', pi.sp.toFixed(3));
    });
    if (bar) bar.style.transform = `scaleX(${clamp(scrollY / Math.max(1, document.documentElement.scrollHeight - vh), 0, 1).toFixed(4)})`;
    wake();
  };

  /* Fine barre de lecture en haut de la page. */
  let bar = null;
  if (document.documentElement.scrollHeight > innerHeight * 1.6) {
    bar = document.createElement('div'); bar.className = 'sprog'; bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll, { passive: true });

  /* ---------- Une seule boucle d'animation, qui s'arrête quand tout est immobile ---------- */
  let raf = 0;
  function wake() { if (!raf) raf = requestAnimationFrame(frame); }
  function frame() {
    raf = 0;
    let moving = false;
    const k = fine ? .14 : .1;
    for (const it of items) {
      const t = it.t;
      let d = 0;
      for (const p of ['rx', 'ry', 'px', 'py', 'go', 'tz']) { it[p] = lerp(it[p], t[p], k); d += Math.abs(it[p] - t[p]); }
      if (d < .002) { for (const p of ['rx', 'ry', 'px', 'py', 'go', 'tz']) it[p] = t[p]; } else moving = true;
      if (!it.vis && !it.hot) continue;
      const s = it.el.style;
      s.setProperty('--rx', it.rx.toFixed(2) + 'deg'); s.setProperty('--ry', it.ry.toFixed(2) + 'deg');
      s.setProperty('--px', it.px.toFixed(3)); s.setProperty('--py', it.py.toFixed(3));
      s.setProperty('--go', it.go.toFixed(3)); s.setProperty('--tz', it.tz.toFixed(1) + 'px');
    }
    if (box) {
      const dragging = card && (card.classList.contains('dragging') || card.classList.contains('flying'));
      if (!dragging) { hero.x = lerp(hero.x, hero.tx, .06); hero.y = lerp(hero.y, hero.ty, .06); }
      if (Math.abs(hero.x - hero.tx) + Math.abs(hero.y - hero.ty) > .001 && !dragging) moving = true;
      const inView = scrollY < innerHeight * 1.4;
      if (inView) {
        box.style.transform = fine
          ? `perspective(1600px) rotateY(${(hero.x * 7).toFixed(2)}deg) rotateX(${(-hero.y * 5).toFixed(2)}deg)`
          : `perspective(1600px) rotateX(${(hero.y * 9).toFixed(2)}deg) translateY(${(hero.y * 30).toFixed(1)}px)`;
        heroParts.forEach(p => { p.el.style.translate = `${(hero.x * p.k).toFixed(1)}px ${(hero.y * p.k * .7).toFixed(1)}px`; });
      }
    }
    blobs.forEach(b => { b.el.style.translate = `${(hero.x * b.k).toFixed(1)}px ${(hero.y * b.k - scrollY * .08 * (b.k > 0 ? 1 : .6)).toFixed(1)}px`; });
    if (typeof cursorGlow !== 'undefined' && cursorGlow && cursorGlow.step()) moving = true;
    if (moving) wake();
  }


  /* ---------- Exemples : les publications tournent en cercle (3D) ---------- */
  const ringEl = document.getElementById('ring'), ringIn = document.getElementById('ringIn');
  if (ringEl && ringIn) {
    const posts = [...ringIn.querySelectorAll('.rpost')];
    const n = posts.length, step = 360 / n;
    ringEl.classList.add('on');
    const floor = document.createElement('div'); floor.className = 'ring-floor'; ringEl.appendChild(floor);
    let ang = 0, target = 0, vel = 0, tiltX = 0, tiltT = 0, drag = null, visible = false, hover = false, idleAt = 0;
    const radius = () => (posts[0].offsetWidth / 2) / Math.tan(Math.PI / n) + 46;
    let R = radius();
    addEventListener('resize', () => { R = radius(); }, { passive: true });
    const render = () => {
      ringIn.style.transform = `translateZ(${-R}px) rotateX(${tiltX.toFixed(2)}deg) rotateY(${ang.toFixed(2)}deg)`;
      posts.forEach((p, i) => {
        const a = ((i * step + ang) % 360 + 540) % 360 - 180;           // -180..180, 0 = devant
        const f = Math.cos(a * Math.PI / 180);                            // 1 devant, -1 derrière
        p.style.transform = `rotateY(${i * step}deg) translateZ(${R}px)`;
        p.style.opacity = (0.35 + 0.65 * Math.max(0, f)).toFixed(3);
        p.style.filter = f < .6 ? `saturate(${(.5 + .5 * Math.max(0, f)).toFixed(2)})` : '';
        p.setAttribute('aria-hidden', Math.abs(a) > step / 2 ? 'true' : 'false');
      });
    };
    let rr = 0;
    const loop = () => {
      rr = 0;
      if (!drag) {
        const now = performance.now();
        if (now > idleAt) target -= hover ? 0.05 : 0.12;                  // tourne doucement tout seul
        ang = lerp(ang, target, .08);
      }
      tiltX = lerp(tiltX, tiltT, .08);
      render();
      if (visible) rr = requestAnimationFrame(loop);
    };
    new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible && !rr) rr = requestAnimationFrame(loop); }).observe(ringEl);
    ringEl.addEventListener('pointerdown', e => {
      if (e.button) return;
      drag = { x: e.clientX, a: ang, id: e.pointerId, moved: false, y: e.clientY };
      ringEl.classList.add('grab');
    });
    addEventListener('pointermove', e => {
      if (drag && e.pointerId === drag.id) {
        const dx = e.clientX - drag.x;
        if (!drag.moved && Math.abs(e.clientY - drag.y) > Math.abs(dx) + 6 && e.pointerType !== 'mouse') { drag = null; ringEl.classList.remove('grab'); return; }
        if (Math.abs(dx) > 4) drag.moved = true;
        ang = target = drag.a + dx * .32;
        render();
      }
    }, { passive: true });
    const end = () => {
      if (!drag) return;
      drag = null; ringEl.classList.remove('grab');
      target = Math.round(target / step) * step;                          // s'arrête bien en face d'une publication
      idleAt = performance.now() + 2500;
    };
    addEventListener('pointerup', end); addEventListener('pointercancel', end);
    if (fine) {
      ringEl.addEventListener('pointerenter', () => { hover = true; });
      ringEl.addEventListener('pointerleave', () => { hover = false; tiltT = 0; });
      ringEl.addEventListener('pointermove', e => { const r = ringEl.getBoundingClientRect(); tiltT = -((e.clientY - r.top) / r.height - .5) * 10; });
    }
    const go = d => { target = Math.round(target / step) * step + d * step; idleAt = performance.now() + 4000; if (!rr) rr = requestAnimationFrame(loop); };
    document.getElementById('ringPrev').addEventListener('click', () => go(1));
    document.getElementById('ringNext').addEventListener('click', () => go(-1));
    render();
  }

  /* ---------- Les prix comptent jusqu'à leur valeur ---------- */
  const nums = [...main.querySelectorAll('.amount b')].filter(b => /^\d+ €$/.test(b.textContent.trim()));
  const nio = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    nio.unobserve(e.target);
    const b = e.target, to = parseInt(b.textContent, 10), t0 = performance.now(), dur = 1100;
    b.style.minWidth = b.getBoundingClientRect().width + 'px';
    const tick = now => {
      const p = Math.min(1, (now - t0) / dur), v = Math.round(to * (1 - Math.pow(1 - p, 4)));
      b.textContent = v + ' €';
      if (p < 1) requestAnimationFrame(tick); else b.classList.add('pop');
    };
    requestAnimationFrame(tick);
  }), { threshold: .6 });
  nums.forEach(b => nio.observe(b));

  onScroll();
})();
