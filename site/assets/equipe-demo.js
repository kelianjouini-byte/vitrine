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
      ['fl-clementines', 'Les premières clémentines de Corse sont arrivées, avec leurs feuilles.', '#clementines #fruitsdesaison'],
      ['fl-legumes', 'Courge, poireaux, carottes : le panier de saison est prêt.', '#legumesdesaison #faitmaison'],
      ['fl-pommes', 'Pommes et poires croquantes, à croquer ou en tarte.', '#pommes #circuitcourt']] },
    { r: 'boucherie', who: ['Marc', 'Karim', 'Pierre', 'Yanis'], posts: [
      ['bou-cote', 'La côte de bœuf persillée est prête pour le week-end.', '#boucherie #cotedeboeuf'],
      ['bou-roti', 'Le rôti du dimanche, ficelé ce matin par nos bouchers.', '#rotidudimanche #boucherie'],
      ['bou-plateau', 'Plateau de charcuterie maison pour vos apéritifs des fêtes.', '#charcuterie #aperitif'],
      ['bou-grill', 'Brochettes et saucisses maison, prêtes à griller.', '#barbecue #faitmaison']] },
    { r: 'boulangerie', who: ['Sonia', 'Léa', 'Hugo', 'Manon'], posts: [
      ['bo-viennoiseries', 'Croissants et baguettes tradition, tout juste sortis du four.', '#boulangerie #croissants'],
      ['bo-galette', 'La galette frangipane est de retour, avec sa fève.', '#galettedesrois #frangipane'],
      ['bo-pains', 'Pain de campagne, pain aux céréales et éclairs du jour.', '#painfrais #patisserie']] },
    { r: 'fromagerie', who: ['Claire', 'Antoine', 'Sarah'], posts: [
      ['fr-plateau', 'Comté, camembert, chèvre : notre plateau de fromages des fêtes.', '#fromage #plateaudefromages'],
      ['fr-raclette', 'La raclette est servie : fromage, pommes de terre et charcuterie.', '#raclette #hiver']] },
    { r: 'poissonnerie', who: ['Lucas', 'Amandine', 'Mehdi'], posts: [
      ['po-huitres', 'Huîtres et crevettes : l’étal des fêtes est sur la glace.', '#huitres #fruitsdemer'],
      ['po-dorades', 'Dorades entières, arrivées ce matin. On les prépare pour vous.', '#poissonnerie #poissonfrais']] },
    { r: 'cave', who: ['Paul', 'Émilie', 'Romain'], posts: [
      ['cave-rouge', 'Un rouge du Luberon, souple et fruité, à petit prix.', '#vin #luberon'],
      ['cave-champagne', 'Champagne au frais pour le réveillon : on vous conseille au rayon.', '#champagne #reveillon']] },
  ];

  const pick = a => a[Math.floor(Math.random() * a.length)];
  const shuffle = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const img = k => `/img/equipe/${k}.jpg`;
  RAYONS.forEach(R => R.posts.forEach(p => { new Image().src = img(p[0]); }));

  let team = 1240 + Math.floor(Math.random() * 6) * 10;   // points de l'équipe (exemple)
  let texts = 214;                                          // textes écrits ce mois-ci (exemple)
  const GOAL = 2000;

  board.classList.add('td');
  board.setAttribute('aria-label', 'Exemple : vous êtes le patron, validez les publications préparées par votre équipe');
  board.innerHTML = `
    <div class="td-top">
      <div><p class="td-title">À valider aujourd'hui</p><p class="td-sub">Préparé par votre équipe</p></div>
      <div class="td-pill" aria-live="polite"><span class="td-coin"></span><b id="tdTeam">${team.toLocaleString('fr-FR')}</b><small>points de l'équipe</small></div>
    </div>
    <div class="td-goal"><span>Objectif de l'équipe</span><b><span id="tdGoalTxt">${team.toLocaleString('fr-FR')}</span> / ${GOAL.toLocaleString('fr-FR')}</b><i><em id="tdBar" style="width:${(team / GOAL * 100).toFixed(1)}%"></em></i></div>
    <div class="td-stack" id="tdStack"></div>
    <div class="td-foot"><span>Textes écrits ce mois-ci : <b id="tdTexts">${texts}</b> sur 600</span><span>Exemple d'illustration</span></div>`;
  const stack = board.querySelector('#tdStack');
  const teamEl = board.querySelector('#tdTeam'), goalTxt = board.querySelector('#tdGoalTxt'), bar = board.querySelector('#tdBar');
  const pill = board.querySelector('.td-pill'), textsEl = board.querySelector('#tdTexts');

  const igfb = `<span class="logos" aria-hidden="true"><svg class="lg ig" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="url(#igg2)"/><defs><radialGradient id="igg2" cx="30%" cy="107%" r="150%"><stop offset="0" stop-color="#FDF497"/><stop offset=".05" stop-color="#FDF497"/><stop offset=".45" stop-color="#FD5949"/><stop offset=".6" stop-color="#D6249F"/><stop offset=".9" stop-color="#285AEB"/></radialGradient></defs><rect x="7" y="7" width="18" height="18" rx="5.5" fill="none" stroke="#fff" stroke-width="2.4"/><circle cx="16" cy="16" r="4.3" fill="none" stroke="#fff" stroke-width="2.4"/><circle cx="21.4" cy="10.6" r="1.4" fill="#fff"/></svg><svg class="lg fb" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#1877F2"/><path d="M17.6 26v-8h2.7l.4-3.2h-3.1v-2c0-.9.3-1.6 1.6-1.6h1.7V8.3c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.4h-2.7V18h2.7v8z" fill="#fff"/></svg></span>`;

  /* Points qui montent un par un : clac, clac, clac. */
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

  const coins = (fromEl, toEl, n = 6) => {
    if (reduce) return;
    const a = fromEl.getBoundingClientRect(), b = toEl.getBoundingClientRect(), o = board.getBoundingClientRect();
    for (let i = 0; i < n; i++) {
      const c = document.createElement('span');
      c.className = 'td-fly';
      c.style.left = (a.left - o.left + a.width / 2 + (Math.random() * 40 - 20)) + 'px';
      c.style.top = (a.top - o.top + a.height / 2) + 'px';
      c.style.setProperty('--dx', (b.left - a.left + b.width * .15 - a.width / 2) + 'px');
      c.style.setProperty('--dy', (b.top - a.top + b.height / 2 - a.height / 2) + 'px');
      c.style.animationDelay = (i * 0.07) + 's';
      board.appendChild(c);
      setTimeout(() => c.remove(), 1400 + i * 70);
    }
  };

  let round = [];
  const makeRound = () => shuffle(RAYONS).slice(0, 3).map(R => {
    const p = pick(R.posts);
    return { rayon: R.r, who: pick(R.who), key: p[0], text: p[1], tags: p[2], pts: 120 + Math.floor(Math.random() * 30) * 10 };
  });

  const cardHTML = (d, i) => `
    <article class="td-card" style="--k:${i}"><div class="td-inner">
      <div class="td-face td-front">
        <div class="td-who"><span class="td-av">${d.who[0]}</span><span><b>${d.who}</b><small>Rayon ${d.rayon}</small></span><span class="td-mine"><b>${d.pts}</b> pts</span></div>
        <div class="td-img"><img src="${img(d.key)}" alt="Photo du rayon ${d.rayon}" width="480" height="480" draggable="false"></div>
        <p class="td-cap">${d.text}</p>
        <p class="td-tags">${d.tags}</p>
        <button class="td-ok" type="button" tabindex="${i === 0 ? 0 : -1}"><svg><use href="#i-check"/></svg>Valider et publier</button>
        <span class="td-hint">À vous, patron : appuyez ici</span>
      </div>
      <div class="td-face td-back" aria-hidden="true">
        ${igfb}
        <b>Publié sur Instagram et Facebook</b>
        <span class="td-plus">+50 points pour ${d.who}</span>
      </div>
    </div></article>`;

  const render = () => {
    stack.innerHTML = round.map(cardHTML).join('') + `
      <div class="td-done" aria-live="polite">
        <span class="td-done-ic"><svg><use href="#i-check"/></svg></span>
        <b>Toute l'équipe a publié aujourd'hui.</b>
        <span>Vous, vous avez juste validé.</span>
        <button class="btn btn-primary td-again" type="button">Voir d'autres publications</button>
      </div>`;
    stack.classList.remove('all-done');
    stack.querySelectorAll('.td-card').forEach((card, i) => {
      card.querySelector('.td-ok').addEventListener('click', () => validate(card, i));
    });
    stack.querySelector('.td-again').addEventListener('click', () => { round = makeRound(); cur = 0; render(); stack.querySelector('.td-card').classList.add('front-now'); });
  };

  let busy = false, cur = 0;
  const validate = async (card, i) => {
    if (busy || i !== cur) return;
    busy = true;
    const d = round[i];
    card.classList.add('press');
    await wait(180);
    card.classList.add('flip');
    await wait(reduce ? 0 : 520);
    coins(card.querySelector('.td-back .logos') || card, pill);
    const mine = card.querySelector('.td-mine b');
    const t0 = team;
    team += 50; texts += 1;
    textsEl.textContent = texts;
    await Promise.all([
      tickTo(teamEl, t0, team, 1100, v => { goalTxt.textContent = v.toLocaleString('fr-FR'); bar.style.width = Math.min(100, v / GOAL * 100).toFixed(1) + '%'; pill.classList.add('glow'); }),
      tickTo(mine, d.pts, d.pts + 50, 1100),
    ]);
    pill.classList.remove('glow');
    await wait(reduce ? 400 : 650);
    card.classList.add('gone'); card.classList.remove('front-now');
    const next = stack.querySelectorAll('.td-card')[i + 1];
    stack.querySelectorAll('.td-card').forEach((c, j) => c.style.setProperty('--k', j - i - 1));
    if (next) { next.classList.add('front-now'); next.querySelector('.td-ok').tabIndex = 0; }
    else stack.classList.add('all-done');
    cur = i + 1;
    await wait(reduce ? 0 : 450);
    busy = false;
  };
  const wait = ms => new Promise(r => setTimeout(r, ms));

  round = makeRound();
  render();
  stack.querySelector('.td-card').classList.add('front-now');
})();
