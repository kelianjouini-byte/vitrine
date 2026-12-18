/* Page « Grandes équipes » : le visiteur joue le patron.
   Trois publications préparées par l'équipe arrivent ; il appuie sur « Valider et publier »,
   la carte se retourne (Instagram + Facebook), les points montent un par un, puis la suivante arrive.
   Chaque tour tire au hasard des rayons, des prénoms et des photos différents. */
(() => {
  const board = document.querySelector('.team-board');
  if (!board) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const RAYONS = [
    { r: 'fruits et légumes', who: ['Julie', 'Inès', 'Thomas', 'Nadia'], posts: [
      ['fl-clementines', '🍊 Les premières clémentines de Corse sont arrivées, avec leurs feuilles ! Juteuses et sucrées, parfaites pour le goûter. Venez les choisir au rayon ! 😋', '#aixenprovence #clementines #fruitsdesaison #corse #primeur #mangerlocal'],
      ['fl-legumes', '🥕 Courge, poireaux, carottes : le panier de saison est prêt ! De quoi faire une bonne soupe bien chaude cette semaine. 🍲 Tout est frais au rayon, venez vous servir !', '#aixenprovence #legumesdesaison #soupe #primeur #mangersain #mangerlocal'],
      ['fl-pommes', '🍎 Pommes et poires bien croquantes, à croquer ou en tarte ! Notre équipe vous conseille les meilleures variétés. Passez au rayon, on vous attend ! 😊', '#aixenprovence #pommes #fruitsdesaison #tarteauxpommes #primeur #circuitcourt']] },
    { r: 'boucherie', who: ['Marc', 'Karim', 'Pierre', 'Yanis'], posts: [
      ['bou-cote', '🥩 La côte de bœuf persillée est prête pour le week-end ! Coupée à l’épaisseur que vous voulez. 🔥 Passez la choisir au rayon boucherie !', '#aixenprovence #boucherie #cotedeboeuf #viandedequalite #barbecue #weekend'],
      ['bou-roti', '🍖 Le rôti du dimanche, ficelé ce matin par nos bouchers ! Tendre et prêt à mettre au four. 👨‍🍳 Réservez le vôtre au rayon, on vous conseille la cuisson !', '#aixenprovence #boucherie #rotidudimanche #faitmaison #repasdefamille #artisanboucher'],
      ['bou-plateau', '🥓 Plateau de charcuterie maison pour vos apéritifs des fêtes ! Saucisson, jambon, terrines… 🎄 Commandez le vôtre au rayon boucherie !', '#aixenprovence #charcuterie #aperitif #plateauapero #fetesdefinannee #faitmaison'],
      ['bou-grill', '🔥 Brochettes et saucisses maison, prêtes à griller ! Préparées ce matin par l’équipe. Passez au rayon boucherie, il y en a pour tous les goûts ! 😉', '#aixenprovence #barbecue #brochettes #saucissesmaison #faitmaison #boucherie']] },
    { r: 'boulangerie', who: ['Sonia', 'Léa', 'Hugo', 'Manon'], posts: [
      ['bo-viennoiseries', '🥐 Croissants et baguettes tradition, tout juste sortis du four ! Dorés, croustillants, encore tièdes. ☕ Venez les chercher au rayon boulangerie !', '#aixenprovence #boulangerie #croissants #baguettetradition #viennoiseries #painchaud'],
      ['bo-galette', '👑 La galette frangipane est de retour, avec sa fève ! Feuilletée et bien dorée. Qui sera le roi cette année ? Venez la chercher au rayon ! 😄', '#aixenprovence #galettedesrois #frangipane #epiphanie #boulangerie #faitmaison'],
      ['bo-pains', '🍞 Pain de campagne, pain aux céréales et éclairs du jour ! Tout est cuit sur place. Passez au rayon boulangerie, ça sent bon ! 😋', '#aixenprovence #painfrais #painartisanal #patisserie #eclairs #boulangerie']] },
    { r: 'fromagerie', who: ['Claire', 'Antoine', 'Sarah'], posts: [
      ['fr-plateau', '🧀 Comté, camembert, chèvre : notre plateau de fromages des fêtes est prêt ! 🍇 Notre équipe vous aide à composer le vôtre. Venez goûter au rayon !', '#aixenprovence #fromage #plateaudefromages #fromagerie #fetesdefinannee #fromagesfrancais'],
      ['fr-raclette', '🫕 La raclette est servie : fromage, pommes de terre et charcuterie ! Le repas parfait des soirées d’hiver. ❄️ Tout est au rayon fromagerie !', '#aixenprovence #raclette #hiver #fromage #soireeentreamis #fromagerie']] },
    { r: 'poissonnerie', who: ['Lucas', 'Amandine', 'Mehdi'], posts: [
      ['po-huitres', '🦪 Huîtres et crevettes : l’étal des fêtes est sur la glace ! Bien fraîches pour vos réveillons. 🎄 Passez commande au rayon, on vous les ouvre !', '#aixenprovence #huitres #fruitsdemer #poissonnerie #reveillon #produitsfrais'],
      ['po-dorades', '🐟 Dorades entières, arrivées ce matin ! On les vide et on les prépare pour vous. 🍋 Venez les choisir au rayon poissonnerie !', '#aixenprovence #poissonnerie #poissonfrais #dorade #produitsdelamer #mediterranee']] },
    { r: 'cave', who: ['Paul', 'Émilie', 'Romain'], posts: [
      ['cave-rouge', '🍷 Un rouge du Luberon, souple et fruité, parfait avec un bon plat d’hiver ! Notre caviste vous conseille au rayon. Venez le découvrir ! 🍇', '#aixenprovence #vin #vinsduluberon #vinrouge #provence #accordsmetsvins'],
      ['cave-champagne', '🍾 Le champagne est au frais pour le réveillon ! Brut, rosé, demi-sec : on vous aide à choisir. 🥂 Passez nous voir au rayon cave !', '#aixenprovence #champagne #reveillon #nouvelan #fetesdefinannee #caviste']] },
  ];

  const pick = a => a[Math.floor(Math.random() * a.length)];
  const shuffle = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const img = k => `/img/equipe/${k}.jpg`;
  RAYONS.forEach(R => R.posts.forEach(p => { new Image().src = img(p[0]); }));

  let team = 1240 + Math.floor(Math.random() * 6) * 10;   // points de l'équipe (exemple)
  let texts = 214;                                          // textes écrits ce mois-ci (exemple)
  const GOAL = 2000;
  const STAR = '<svg class="st" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0C12.9 6.3 17.7 11.1 24 12 17.7 12.9 12.9 17.7 12 24 11.1 17.7 6.3 12.9 0 12 6.3 11.1 11.1 6.3 12 0Z"/></svg>';
  
  board.classList.add('td');
  board.setAttribute('aria-label', 'Exemple : vous êtes le patron, publiez ou refusez les posts préparés par votre équipe');
  board.innerHTML = `<div class="td-screen"><span class="td-notch"></span><div class="td-toast" aria-live="polite"></div>
    <div class="td-top">
      <div><p class="td-title">À valider aujourd'hui</p><p class="td-sub">Préparé par votre équipe</p></div>
      <div class="td-pill" aria-live="polite">${STAR}<b id="tdTeam">${team.toLocaleString('fr-FR')}</b><small>points de l'équipe</small></div>
    </div>
    <div class="td-goal"><span>Objectif de l'équipe</span><b><span id="tdGoalTxt">${team.toLocaleString('fr-FR')}</span> / ${GOAL.toLocaleString('fr-FR')}</b><i><em id="tdBar" style="width:${(team / GOAL * 100).toFixed(1)}%"></em></i></div>
    <div class="td-members" id="tdMembers"></div>
    <div class="td-stack" id="tdStack"></div>
    <div class="td-foot"><span>Textes écrits ce mois-ci : <b id="tdTexts">${texts}</b> sur 600</span><span>Exemple d'illustration</span></div></div>`;
  const stack = board.querySelector('#tdStack'), members = board.querySelector('#tdMembers');
  const teamEl = board.querySelector('#tdTeam'), goalTxt = board.querySelector('#tdGoalTxt'), bar = board.querySelector('#tdBar');
  const pill = board.querySelector('.td-pill'), textsEl = board.querySelector('#tdTexts');

  const igfb = `<span class="logos" aria-hidden="true"><svg class="lg ig" viewBox="0 0 32 32"><defs><radialGradient id="igg2" cx="30%" cy="107%" r="150%"><stop offset="0" stop-color="#FDF497"/><stop offset=".05" stop-color="#FDF497"/><stop offset=".45" stop-color="#FD5949"/><stop offset=".6" stop-color="#D6249F"/><stop offset=".9" stop-color="#285AEB"/></radialGradient></defs><rect width="32" height="32" rx="8" fill="url(#igg2)"/><rect x="7" y="7" width="18" height="18" rx="5.5" fill="none" stroke="#fff" stroke-width="2.4"/><circle cx="16" cy="16" r="4.3" fill="none" stroke="#fff" stroke-width="2.4"/><circle cx="21.4" cy="10.6" r="1.4" fill="#fff"/></svg><svg class="lg fb" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#1877F2"/><path d="M17.6 26v-8h2.7l.4-3.2h-3.1v-2c0-.9.3-1.6 1.6-1.6h1.7V8.3c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.4h-2.7V18h2.7v8z" fill="#fff"/></svg></span>`;

  const wait = ms => new Promise(r => setTimeout(r, reduce ? Math.min(ms, 250) : ms));

  /* Les points montent un par un, avec un petit « clac » visuel à chaque pas. */
  const tickTo = (el, from, to, dur, onStep) => new Promise(res => {
    const steps = Math.max(1, Math.round((to - from) / 2));
    if (reduce) { el.textContent = to.toLocaleString('fr-FR'); onStep && onStep(to); return res(); }
    let i = 0;
    const iv = setInterval(() => {
      i++;
      const v = Math.round(from + (to - from) * i / steps);
      el.textContent = v.toLocaleString('fr-FR');
      el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick');
      onStep && onStep(v);
      if (i >= steps) { clearInterval(iv); res(); }
    }, dur / steps);
  });

  /* Des étoiles qui volent de la carte vers une cible, en tournant. */
  const fly = (fromEl, toEl, n, delay = 0) => {
    if (reduce) return;
    const a = fromEl.getBoundingClientRect(), b = toEl.getBoundingClientRect(), o = board.getBoundingClientRect();
    for (let i = 0; i < n; i++) {
      const c = document.createElement('span');
      c.className = 'td-fly'; c.innerHTML = STAR;
      const x0 = a.left - o.left + a.width / 2 + (Math.random() * 60 - 30), y0 = a.top - o.top + a.height / 2 + (Math.random() * 30 - 15);
      c.style.left = x0 + 'px'; c.style.top = y0 + 'px';
      c.style.setProperty('--dx', (b.left - o.left + 18 - x0) + 'px');
      c.style.setProperty('--dy', (b.top - o.top + b.height / 2 - y0) + 'px');
      c.style.setProperty('--arc', (Math.random() * 80 - 120) + 'px');
      c.style.setProperty('--s', (0.7 + Math.random() * 0.6).toFixed(2));
      c.style.animationDelay = (delay + i * 0.06) + 's';
      board.appendChild(c);
      setTimeout(() => c.remove(), (delay + 1.2 + i * 0.06) * 1000);
    }
  };
  /* Petite explosion d'étoiles autour d'un élément (quand les points arrivent). */
  const sparkle = el => {
    if (reduce) return;
    const r = el.getBoundingClientRect(), o = board.getBoundingClientRect();
    for (let i = 0; i < 6; i++) {
      const c = document.createElement('span');
      c.className = 'td-spark'; c.innerHTML = STAR;
      c.style.left = (r.left - o.left + r.width / 2) + 'px'; c.style.top = (r.top - o.top + r.height / 2) + 'px';
      const ang = i / 6 * Math.PI * 2, d = 26 + Math.random() * 14;
      c.style.setProperty('--x', Math.cos(ang) * d + 'px'); c.style.setProperty('--y', Math.sin(ang) * d + 'px');
      board.appendChild(c);
      setTimeout(() => c.remove(), 800);
    }
  };

  const toastEl = board.querySelector('.td-toast');
  let toastT;
  const toast = (tone, text) => {
    toastEl.className = 'td-toast ' + tone; toastEl.textContent = text;
    void toastEl.offsetWidth; toastEl.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 2400);
  };
  let round = [], cur = 0, busy = false, stats = { pub: 0, ref: [] };
  const makeRound = () => shuffle(RAYONS).slice(0, 3).map(R => {
    const p = pick(R.posts);
    return { rayon: R.r, who: pick(R.who), key: p[0], text: p[1], tags: p[2], pts: 120 + Math.floor(Math.random() * 30) * 10 };
  });

  const memberHTML = (d, i) => `<div class="td-mem" data-i="${i}"><span class="td-av">${d.who[0]}</span><span class="td-mn"><b>${d.who}</b><span class="td-mp">${STAR}<b>${d.pts}</b></span></span><em class="td-mtag"></em></div>`;
  const cardHTML = (d, i) => `
    <article class="td-card" style="--k:${i}"><div class="td-inner">
      <div class="td-face td-front">
        <div class="td-who"><span class="td-av">${d.who[0]}</span><span><b>${d.who}</b><small>Rayon ${d.rayon}</small></span><span class="td-sent">Envoyé ${STAR} +10</span></div>
        <div class="td-img"><img src="${img(d.key)}" alt="Photo du rayon ${d.rayon}" width="640" height="400" draggable="false"></div>
        <p class="td-cap">${d.text}</p>
        <p class="td-tags">${d.tags}</p>
        <div class="td-btns">
          <button class="td-no" type="button" tabindex="-1">Refuser</button>
          <button class="td-ok" type="button" tabindex="-1"><svg><use href="#i-check"/></svg>Publier</button>
        </div>
        <span class="td-hint">À vous, patron : publiez ou refusez</span>
        <div class="td-refuse" aria-hidden="true">
          <label class="td-flabel" for="tdNote${i}">Un petit mot pour ${d.who} (facultatif)</label>
          <textarea class="td-field" id="tdNote${i}" rows="2" maxlength="300" placeholder="Ex. : Prends la photo avec plus de lumière" tabindex="-1"></textarea>
          <button class="td-reject" type="button" tabindex="-1">Refuser ce post</button>
          <button class="td-cancel" type="button" tabindex="-1">Annuler</button>
        </div>
      </div>
      <div class="td-face td-back td-back-ok" aria-hidden="true">
        ${igfb}
        <b>Publié sur Instagram et Facebook</b>
        <span class="td-big">${STAR}<span>+50</span></span>
        <span class="td-plus">pour ${d.who} et pour l'équipe</span>
      </div>
      <div class="td-face td-back td-back-no" aria-hidden="true">
        <span class="td-seen">Ce que voit ${d.who} sur son téléphone</span>
        <span class="td-thumb"><img src="${img(d.key)}" alt="" width="640" height="400"></span>
        <b>Le patron a refusé ce post</b>
        <span class="td-msg"></span>
        <span class="td-redo">Refaire un post</span>
      </div>
    </div></article>`;

  const setFocus = () => {
    stack.querySelectorAll('.td-card').forEach((c, j) => c.querySelectorAll('.td-front > .td-btns button').forEach(b => { b.tabIndex = j === cur ? 0 : -1; }));
  };

  const render = () => {
    cur = 0; stats = { pub: 0, ref: [] };
    members.innerHTML = round.map(memberHTML).join('');
    stack.innerHTML = round.map(cardHTML).join('') + `
      <div class="td-done" aria-live="polite">
        <span class="td-done-ic"><svg><use href="#i-check"/></svg></span>
        <b class="td-done-t"></b>
        <span class="td-done-s">Votre équipe prépare, vous gardez le dernier mot.</span>
        <button class="btn btn-primary td-again" type="button">Voir d'autres publications</button>
      </div>`;
    stack.classList.remove('all-done');
    stack.querySelectorAll('.td-card').forEach((card, i) => {
      card.querySelector('.td-ok').addEventListener('click', () => publish(card, i));
      card.querySelector('.td-no').addEventListener('click', () => { if (busy || i !== cur) return; card.classList.add('refusing'); card.querySelectorAll('.td-refuse button, .td-refuse textarea').forEach(b => b.tabIndex = 0); });
      card.querySelector('.td-cancel').addEventListener('click', () => { card.classList.remove('refusing'); card.querySelectorAll('.td-refuse button, .td-refuse textarea').forEach(b => b.tabIndex = -1); });
      card.querySelector('.td-reject').addEventListener('click', () => refuse(card, i, card.querySelector('.td-field').value.trim()));
    });
    stack.querySelector('.td-again').addEventListener('click', () => { round = makeRound(); render(); });
    stack.querySelector('.td-card').classList.add('front-now');
    setFocus();
  };

  const next = async (card, i) => {
    await wait(700);
    card.classList.add('gone'); card.classList.remove('front-now');
    stack.querySelectorAll('.td-card').forEach((c, j) => c.style.setProperty('--k', j - i - 1));
    cur = i + 1;
    const nx = stack.querySelectorAll('.td-card')[cur];
    if (nx) nx.classList.add('front-now');
    else {
      const n = stats.pub;
      stack.querySelector('.td-done-t').textContent = stats.ref.length
        ? `${n} publié${n > 1 ? 's' : ''}, ${stats.ref.length} renvoyé${stats.ref.length > 1 ? 's' : ''} à ${stats.ref.join(' et ')}.`
        : 'Toute l’équipe a publié aujourd’hui.';
      stack.classList.add('all-done');
    }
    setFocus();
    await wait(450);
    busy = false;
  };

  const publish = async (card, i) => {
    if (busy || i !== cur) return;
    busy = true;
    const d = round[i], mem = members.querySelector(`.td-mem[data-i="${i}"]`);
    card.classList.add('press');
    await wait(160);
    card.classList.add('flip', 'ok');
    toast('green', `Publié ! Le post de ${d.who} est en ligne.`);
    await wait(700);
    const big = card.querySelector('.td-big');
    fly(big, mem, 6); fly(big, pill, 6, 0.12);
    await wait(900);
    mem.classList.add('lit'); pill.classList.add('glow');
    sparkle(mem); sparkle(pill);
    const t0 = team; team += 50; texts += 1; textsEl.textContent = texts; stats.pub++;
    mem.querySelector('.td-mtag').textContent = 'Publié';
    await Promise.all([
      tickTo(teamEl, t0, team, 1000, v => { goalTxt.textContent = v.toLocaleString('fr-FR'); bar.style.width = Math.min(100, v / GOAL * 100).toFixed(1) + '%'; }),
      tickTo(mem.querySelector('.td-mp b'), d.pts, d.pts + 50, 1000),
    ]);
    pill.classList.remove('glow'); mem.classList.remove('lit');
    next(card, i);
  };

  const refuse = async (card, i, note) => {
    if (busy || i !== cur) return;
    busy = true;
    const d = round[i], mem = members.querySelector(`.td-mem[data-i="${i}"]`);
    const msg = card.querySelector('.td-msg');
    if (note) { msg.innerHTML = '<small>Son message</small>'; msg.appendChild(document.createTextNode(note)); msg.classList.add('has'); }
    else msg.textContent = "Il n'a pas laissé de message.";
    toast('orange', `Post refusé. ${d.who} verra votre message.`);
    card.classList.remove('refusing');
    card.classList.add('flip', 'no');
    stats.ref.push(d.who);
    mem.classList.add('back'); mem.querySelector('.td-mtag').textContent = 'À refaire';
    await wait(2600);
    next(card, i);
  };

  round = makeRound();
  render();
})();
