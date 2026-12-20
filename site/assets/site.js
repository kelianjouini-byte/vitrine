/* Site de présentation Vitrine : animation de l'accueil (la photo à glisser dans le post) et apparitions au défilement. */
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const params = new URLSearchParams(location.search);
  const $ = id => document.getElementById(id);

  /* ---------- Apparitions au défilement ---------- */
  const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }), { threshold: .12 });
  document.querySelectorAll('.rv').forEach(el => io.observe(el));
  if (params.has('tout')) document.querySelectorAll('.rv').forEach(el => el.classList.add('in'));

  /* ---------- Téléphone : menu derrière un bouton, bouton d'essai fixé en bas après le premier écran ---------- */
  const nav = document.querySelector('.nav'), menuBtn = document.querySelector('.menu-btn');
  if (nav && menuBtn) menuBtn.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', open);
  });
  const mbar = document.querySelector('.mbar');
  if (mbar) {
    const onScroll = () => {
      const show = scrollY > innerHeight * 0.8 && innerHeight + scrollY < document.body.scrollHeight - 260;
      mbar.classList.toggle('show', show);
      mbar.setAttribute('aria-hidden', !show);
      mbar.querySelectorAll('a').forEach(a => a.tabIndex = show ? 0 : -1);
      if (nav) nav.classList.toggle('scrolled', scrollY > 40);
    };
    addEventListener('scroll', onScroll, { passive: true }); onScroll();
  }

  /* ---------- Accueil : la photo à glisser (seulement sur la page d'accueil) ---------- */
  const box0 = $('stageBox'), stage = $('stage');
  if (!box0 || !stage) return;

  /* Les commerces qui tournent : images dessinées en 3D (pas de vraies photos). */
  const SHOPS = [
    { key: 'boulangerie', trade: 'Boulangerie', handle: 'lefournil.marseille', city: 'Marseille',
      lines: ['🥖 Ça sent bon', 'le pain chaud ! Nos baguettes', 'tradition sortent du four toute', 'la journée, croustillantes et', 'tièdes. Passez les goûter, on', 'vous attend au comptoir ! 😋☀️'],
      tags: ['#marseille', '#boulangeriemarseille', '#baguettetradition', '#painartisanal', '#faitmaison', '#artisanboulanger', '#commercedeproximite'],
      who: 'julien.mrs', said: 'J’en prends deux en rentrant !', likes: 214, views: 1870 },
    { key: 'boucherie', trade: 'Boucherie', handle: 'boucheriemartin', city: 'Marseille',
      lines: ['🥩 Le week-end', 'se prépare ici ! Notre côte de', 'bœuf persillée, coupée devant', 'vous, parfaite pour le grill. 🔥', 'Réservez la vôtre ou passez', 'nous voir, on vous conseille ! 😉'],
      tags: ['#marseille', '#boucheriemarseille', '#cotedeboeuf', '#artisanboucher', '#viandedequalite', '#barbecue', '#commercedeproximite'],
      who: 'marc.mrs', said: 'Je passe la réserver demain !', likes: 167, views: 1530 },
    { key: 'caviste', trade: 'Caviste', handle: 'lacavedepaul', city: 'Aix-en-Provence',
      lines: ['🍷 Nouvel arrivage à', 'la cave ! Un rouge du Luberon,', 'souple et fruité, parfait avec', 'vos plats d’hiver et vos fêtes. 🎄', 'Venez le goûter : Paul vous', 'le fait déguster en boutique ! 🥂'],
      tags: ['#aixenprovence', '#cavisteaix', '#vinsduluberon', '#vinrouge', '#degustation', '#provence', '#commercedeproximite'],
      who: 'sophie.aix', said: 'Je viens le goûter samedi !', likes: 96, views: 980 },
    { key: 'fleuriste', trade: 'Fleuriste', handle: 'fleursdemarie', city: 'Aix-en-Provence',
      lines: ['🌸 Le bouquet de la', 'semaine est arrivé ! Pivoines,', 'marguerites et eucalyptus,', 'composés ce matin. 💐 À offrir', 'ou pour se faire plaisir : il vous', 'attend en boutique ! 😊'],
      tags: ['#aixenprovence', '#fleuristeaix', '#bouquetdelasemaine', '#pivoines', '#fleursfraiches', '#artisanfleuriste', '#provence'],
      who: 'claire.aix', said: 'Magnifique ! Je passe demain.', likes: 128, views: 1240 },
  ];
  const photo = k => `/img/photo-${k}.jpg`, shopImg = k => `/img/boutique-${k}.jpg`;
  SHOPS.forEach(d => { new Image().src = photo(d.key); new Image().src = shopImg(d.key); }); // déjà chargées quand elles tournent

  /* ---------- Le téléphone, de face et en grand ---------- */
  const K = 1.62, PX = 268, PY = 14;
  const phone = $('phone');
  phone.style.left = PX + 'px'; phone.style.top = PY + 'px';
  phone.style.transform = `scale(${K})`;
  const ph = (u, v) => [PX + u * K, PY + v * K];
  Object.assign($('gshadow').style, { left: (PX - 20) + 'px', top: (PY + 420 * K - 30) + 'px', width: (212 * K + 40) + 'px', height: '70px' });

  /* ---------- Mise à l'échelle ---------- */
  let sc = 1;
  const fit = () => { sc = box0.clientWidth / 620; stage.style.transform = `scale(${sc})`; };
  fit(); addEventListener('resize', fit);

  /* ---------- La photo à faire glisser ---------- */
  const card = $('photoCard'), hint = $('dragHint'), replay = $('replay');
  const frameEl = phone.querySelector('.frame');
  const CW = 150;
  const home = [30, 250];
  const homeT = `translate(${home[0]}px, ${home[1]}px) rotate(-7deg)`;
  const FRAME_H = 108; // même hauteur que .frame dans site.css
  const fr0 = ph(9, 9 + 64), frW = 194 * K, frH = FRAME_H * K;
  const endT = `translate(${fr0[0]}px, ${fr0[1]}px) scale(${frW / CW}, ${frH / CW})`;
  Object.assign(hint.style, { left: '40px', top: (home[1] + CW + 34) + 'px' });
  Object.assign(replay.style, { left: '40px', top: (home[1] + CW + 30) + 'px' });
  stage.style.setProperty('--hx0', (home[0] + CW / 2 - 24) + 'px');
  stage.style.setProperty('--hy0', (home[1] + CW / 2 - 24) + 'px');
  stage.style.setProperty('--hx1', (fr0[0] + frW / 2 - 24) + 'px');
  stage.style.setProperty('--hy1', (fr0[1] + frH / 2 - 24) + 'px');

  let cur = 0, rotTimer = null;
  const applyShop = i => {
    const d = SHOPS[i];
    $('cardPic').src = photo(d.key); $('framePic').src = photo(d.key);
    $('cardPic').alt = `Photo d'exemple : ${d.trade.toLowerCase()}`;
    const scene = $('shopScene'); scene.src = shopImg(d.key);
    $('pcTag').textContent = d.trade; $('sHandle').textContent = d.handle; $('sCity').textContent = d.city;
    const ls = document.querySelectorAll('#caption .cap-line');
    ls[0].innerHTML = `<b>${d.handle}</b> ${d.lines[0]}`; for (let k = 1; k < ls.length; k++) ls[k].textContent = d.lines[k] || '';
    const tg = $('tags'); tg.textContent = '';
    d.tags.forEach((t, k) => { const e = document.createElement('span'); e.className = 'tag'; e.style.setProperty('--d', (k * 0.09) + 's'); e.textContent = t; tg.append(e, ' '); });
    $('cmName').textContent = d.who; $('cmText').textContent = d.said;
  };
  const nextShop = () => {
    cur = (cur + 1) % SHOPS.length;
    card.classList.remove('swap'); void card.offsetWidth; card.classList.add('swap');
    $('shopScene').classList.add('fade');
    setTimeout(() => { applyShop(cur); $('shopScene').classList.remove('fade'); }, 240);
  };
  const startRotation = () => { stopRotation(); if (!reduce) rotTimer = setInterval(nextShop, 3600); };
  const stopRotation = () => { clearInterval(rotTimer); rotTimer = null; };

  /* ---------- Ce qui se passe une fois la photo posée ---------- */
  const likesTxt = $('likesTxt'), cL = $('cLikes'), cV = $('cViews'), hearts = $('hearts');
  let timers = [], counting;
  const at = (ms, fn) => timers.push(setTimeout(fn, ms));
  const add = c => stage.classList.add(c);
  const count = (to1, to2, dur) => {
    const t0 = performance.now();
    cancelAnimationFrame(counting);
    const tick = now => {
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      cL.textContent = Math.round(to1 * e); cV.textContent = Math.round(to2 * e).toLocaleString('fr-FR');
      likesTxt.textContent = Math.round(to1 * e) + ' j’aime';
      if (p < 1) counting = requestAnimationFrame(tick);
    };
    counting = requestAnimationFrame(tick);
  };
  // Les cœurs partent du vrai cœur du post (sous la photo) et montent sur tout le téléphone, en ondulant.
  const HEART = ph(9 + 12 + 9, 9 + 64 + FRAME_H + 7 + 9);   // centre de l'icône cœur, en coordonnées de la scène
  const COLORS = ['#E8554E', '#F2B66D', '#F07A8A', '#E8554E', '#FF9A76'];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const burst = (first) => {
    if (first) {   // le « double tap » d'Instagram : un grand cœur blanc sur la photo
      const big = document.createElementNS(NS, 'svg');
      big.setAttribute('viewBox', '0 0 24 24'); big.classList.add('bigheart');
      big.innerHTML = '<use href="#i-heart-f"/>';
      const c = ph(9 + 97, 9 + 64 + FRAME_H / 2);
      big.style.left = (c[0] - 45) + 'px'; big.style.top = (c[1] - 45) + 'px';
      hearts.appendChild(big); setTimeout(() => big.remove(), 1300);
    }
    for (let i = 0; i < 20; i++) {
      const h = document.createElementNS(NS, 'svg');
      h.setAttribute('viewBox', '0 0 24 24'); h.classList.add('fheart');
      h.innerHTML = '<use href="#i-heart-f"/>';
      const size = rnd(16, 32), end = rnd(-10, 270);   // jusqu'où il va : sur toute la largeur du post
      h.style.width = h.style.height = size + 'px';
      h.style.left = (HEART[0] - size / 2) + 'px';
      h.style.top = (HEART[1] - size / 2) + 'px';
      h.style.color = COLORS[i % COLORS.length];
      h.style.setProperty('--h', rnd(300, 470) + 'px');
      h.style.setProperty('--a', end * .1 + rnd(-14, 14) + 'px');   // il ondule en montant
      h.style.setProperty('--b', end * .4 + rnd(-32, 32) + 'px');
      h.style.setProperty('--c', end * .72 + rnd(-32, 32) + 'px');
      h.style.setProperty('--d', end + 'px');
      h.style.setProperty('--r1', rnd(-25, 25) + 'deg');
      h.style.setProperty('--r2', rnd(-25, 25) + 'deg');
      const dur = rnd(2.2, 3.2);
      h.style.animationDuration = dur + 's';
      h.style.animationDelay = (i * 0.11) + 's';
      hearts.appendChild(h);
      setTimeout(() => h.remove(), (dur + i * 0.11) * 1000 + 100);
    }
  };
  const reset = () => {
    timers.forEach(clearTimeout); timers = [];
    stage.className = 'stage ready';
    if (typeof pubBtn !== 'undefined') pubBtn.tabIndex = -1;
    card.className = 'photo-card idle';
    card.style.transition = 'none'; card.style.opacity = 1; card.style.transform = homeT;
    startRotation();
    cL.textContent = 0; cV.textContent = 0; likesTxt.innerHTML = '&nbsp;';
    const quick = document.querySelectorAll('.cap-line, .tag, .published, .publish, .chip, .frame-photo, .frame-empty');
    quick.forEach(e => e.style.transition = 'none');
    void card.offsetWidth; card.style.transition = '';
    quick.forEach(e => e.style.transition = '');
  };
  const final = () => {
    stage.classList.remove('ready'); card.style.opacity = 0;
    ['lit', 'glowoff', 'l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'tags-on', 'done', 'social', 'social2', 'ended'].forEach(add);
    const D = SHOPS[cur]; cL.textContent = D.likes; cV.textContent = D.views.toLocaleString('fr-FR'); likesTxt.textContent = D.likes + ' j’aime';
  };
  let busy = false;
  const play = () => {
    busy = true; stopRotation();
    const D = SHOPS[cur];
    stage.classList.remove('ready');
    card.classList.remove('idle', 'dragging'); card.classList.add('flying');
    card.style.transform = endT;
    at(650, () => { add('lit'); card.style.opacity = 0; });
    at(1200, () => add('writing-on'));
    at(2100, () => { stage.classList.remove('writing-on'); add('l1'); add('glowoff'); });
    at(2500, () => add('l2'));
    at(2900, () => add('l3'));
    at(3300, () => add('l4'));
    at(3700, () => add('l5'));
    at(4100, () => add('l6'));
    at(4500, () => add('tags-on'));
    // à la personne d'appuyer : le bouton brille et attend son clic
    at(5500, () => { add('await-pub'); pubBtn.tabIndex = 0; if (params.has('auto')) at(1200, publishNow); });
  };
  const pubBtn = stage.querySelector('.publish');
  const publishNow = () => {
    if (!stage.classList.contains('await-pub')) return;
    const D = SHOPS[cur];
    stage.classList.remove('await-pub'); pubBtn.tabIndex = -1;
    add('press');
    at(300, () => { stage.classList.remove('press'); add('done'); });
    at(900, () => { add('social'); count(D.likes, D.views, 2600); burst(true); });
    at(2200, () => { add('social2'); burst(); });
    at(3600, () => { add('ended'); busy = false; });
    at(8500, () => { if (stage.classList.contains('ended') && !busy) { cur = (cur + 1) % SHOPS.length; applyShop(cur); reset(); } });
  };
  pubBtn.addEventListener('click', publishNow);
  replay.addEventListener('click', () => { if (!busy || stage.classList.contains('await-pub')) { timers.forEach(clearTimeout); cur = (cur + 1) % SHOPS.length; applyShop(cur); reset(); } });

  // glisser-déposer (souris et doigt)
  let drag = null;
  const overFrame = (x, y) => {
    const cx = x + CW / 2, cy = y + CW / 2, m = 40;
    return cx > fr0[0] - m && cx < fr0[0] + frW + m && cy > fr0[1] - m && cy < fr0[1] + frH + m;
  };
  card.addEventListener('pointerdown', ev => {
    if (busy || stage.classList.contains('ended')) return;
    ev.preventDefault();
    card.setPointerCapture(ev.pointerId); stopRotation(); card.classList.remove('swap');
    drag = { sx: ev.clientX, sy: ev.clientY, x: home[0], y: home[1], moved: false };
    card.classList.remove('idle'); card.classList.add('dragging');
    stage.classList.remove('ready');
  });
  card.addEventListener('pointermove', ev => {
    if (!drag) return;
    const dx = (ev.clientX - drag.sx) / sc, dy = (ev.clientY - drag.sy) / sc;
    if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
    drag.x = home[0] + dx; drag.y = home[1] + dy;
    card.style.transform = `translate(${drag.x}px, ${drag.y}px) rotate(${Math.max(-10, Math.min(10, dx / 30))}deg) scale(1.04)`;
    frameEl.classList.toggle('target', overFrame(drag.x, drag.y));
  });
  const drop = () => {
    if (!drag) return;
    const d = drag; drag = null;
    frameEl.classList.remove('target');
    card.classList.remove('dragging');
    if (!d.moved || overFrame(d.x, d.y)) play();   // un simple toucher marche aussi
    else { card.style.transform = homeT; card.classList.add('idle'); stage.classList.add('ready'); startRotation(); }
  };
  card.addEventListener('pointerup', drop);
  card.addEventListener('pointercancel', drop);
  card.addEventListener('keydown', ev => { if ((ev.key === 'Enter' || ev.key === ' ') && !busy && !stage.classList.contains('ended')) { ev.preventDefault(); play(); } });

  // pour les captures : ?commerce=0..3 fige un commerce, ?etape=1..4 fige un moment
  const etape = params.get('etape');
  if (params.has('commerce')) cur = +params.get('commerce') % SHOPS.length;
  applyShop(cur);
  reset();
  if (params.has('commerce') || etape !== null) stopRotation();
  if (etape !== null) {
    const e = +etape;
    if (e === 1) { stage.classList.remove('ready'); card.classList.remove('idle'); card.classList.add('dragging'); card.style.transition = 'none';
      card.style.transform = `translate(${fr0[0] - 60}px, ${fr0[1] + 10}px) rotate(4deg) scale(1.04)`; frameEl.classList.add('target'); }
    if (e === 2) { stage.classList.remove('ready'); card.style.opacity = 0; ['lit', 'l1', 'l2', 'glowoff'].forEach(add); }
    if (e === 3) { stage.classList.remove('ready'); card.style.opacity = 0; ['lit', 'glowoff', 'l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'tags-on'].forEach(add); }
    if (e >= 4) { final(); burst(); }
  }
})();

// Offre fondateur : le compteur lit le vrai nombre de places restantes (le même que l'appli).
// Si la lecture échoue, le chiffre écrit dans la page reste affiché.
(() => {
  const blocks = document.querySelectorAll('.founder-offer');
  if (!blocks.length || !window.fetch) return;
  const URL = 'https://fcnkaomxrmcprqrmpycu.supabase.co/rest/v1/rpc/founder_places_left';
  const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZjbmthb214cm1jcHJxcm1weWN1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM1NzMwNzYsImV4cCI6MjEwOTE0OTA3Nn0.zyqASi9YUs-DJyW4TslLIxJe7XXci5Q7-6aosY3u0uQ'; // clé publique (déjà dans l'appli web)
  fetch(URL, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: '{}' })
    .then(r => (r.ok ? r.json() : null))
    .then(left => {
      if (typeof left !== 'number' || left < 0 || left > 15) return;
      if (left === 0) {
        blocks.forEach(b => (b.style.display = "none"));
        document.querySelectorAll('.fo-after').forEach(p => (p.style.display = "none"));
        return;
      }
      blocks.forEach(b => {
        const num = b.querySelector('.fo-num');
        if (num) num.innerHTML = `<b>${left}</b> ${left > 1 ? 'places restantes' : 'place restante'}`;
        b.querySelectorAll('.fo-bar i').forEach((dot, i) => dot.classList.toggle('x', i >= left));
        const when = b.querySelector('.fo-when');
        if (when) when.textContent = 'Compteur en direct';
      });
    })
    .catch(() => {});
})();
