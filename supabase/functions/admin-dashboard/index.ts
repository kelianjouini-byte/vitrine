// Tableau de bord privé de Kelian (page vitrineappli.fr/tableau-de-bord/). POST {} -> chiffres, boutiques, alertes.
// Lecture seule. Réservé aux comptes listés dans _shared/adminDashboard.ts (ou le secret ADMIN_USER_IDS) :
// la vérification se fait ICI, côté serveur, avec le jeton de connexion. Tout autre compte reçoit « 403 ».
// Aucun jeton Meta ni donnée de paiement (carte) n'est renvoyé : seulement ce que Kelian doit voir pour suivre ses clients.
import { env, handler, HttpError, json } from '../_shared/http.ts';
import { admin } from '../_shared/db.ts';
import { buildDashboard, isAdmin, parisMonthStart } from '../_shared/adminDashboard.ts';

const DAY = 86_400_000;
const SHOP_COLUMNS = 'id, owner_id, main_business_id, owner_first_name, business_name, business_type, city, employee_count, created_at';

// La colonne « phone » arrive avec la migration 20261217140000 : tant qu'elle n'existe pas, on lit sans elle.
async function loadBusinesses() {
  const db = admin();
  const withPhone = await db.from('businesses').select(`${SHOP_COLUMNS}, phone`);
  if (!withPhone.error) return withPhone;
  return await db.from('businesses').select(SHOP_COLUMNS);
}

Deno.serve(handler(async (req) => {
  if (req.method !== 'POST') throw new HttpError(405, 'method', 'Méthode refusée.');
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) throw new HttpError(401, 'unauthenticated', 'Veuillez vous connecter.');
  const db = admin();
  const { data: u, error } = await db.auth.getUser(token);
  if (error || !u.user) throw new HttpError(401, 'unauthenticated', 'Veuillez vous reconnecter.');
  if (!isAdmin(u.user.id, env('ADMIN_USER_IDS'))) {
    console.warn('[admin-dashboard] accès refusé', u.user.id);
    throw new HttpError(403, 'forbidden', "Cette page est réservée à l'équipe Vitrine.");
  }

  const now = new Date();
  const monthStart = parisMonthStart(now);
  const since = new Date(Math.min(monthStart.getTime(), now.getTime() - 60 * DAY)).toISOString();

  const [businesses, subscriptions, plans, team, social, posts, ai, usage] = await Promise.all([
    loadBusinesses(),
    db.from('subscriptions').select('business_id, plan, status, stripe_subscription_id, cancel_at_period_end, founder_number, current_period_end'),
    db.from('plans').select('id, name, monthly_price_cents, extra_shop_price_cents, places, active, limits'),
    db.from('team_members').select('company_id, role'),
    // Jamais la colonne du jeton chiffré.
    db.from('social_accounts').select('business_id, platform, connection_status'),
    db.from('posts').select('business_id, published_at').in('status', ['published', 'partially_published']).gte('published_at', since).limit(20000),
    // Un texte IA compté = génération réussie liée à un post (même règle que le plafond 150 / 600).
    db.from('ai_generations').select('business_id').is('error', null).not('post_id', 'is', null).gte('created_at', monthStart.toISOString()).limit(50000),
    // Coût de l'IA ce mois-ci (migration 20261221170000 ; table absente = rien à afficher).
    db.from('ai_usage').select('business_id, user_id, cost_usd, billed').gte('created_at', monthStart.toISOString()).limit(100000),
  ]);
  if (usage.error) console.warn('[admin-dashboard] coût IA illisible', usage.error.message);
  for (const r of [businesses, subscriptions, plans, team, social, posts, ai]) {
    if (r.error) throw new Error(r.error.message);
  }

  // E-mails des propriétaires (pour pouvoir les contacter).
  const emails: Record<string, string | null> = {};
  for (let page = 1; page <= 20; page++) {
    const { data, error: e } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (e) break;
    for (const usr of data.users) emails[usr.id] = usr.email ?? null;
    if (data.users.length < 1000) break;
  }

  return json(buildDashboard({
    now, monthStart, emails,
    businesses: businesses.data ?? [],
    subscriptions: subscriptions.data ?? [],
    plans: plans.data ?? [],
    teamMembers: team.data ?? [],
    socialAccounts: social.data ?? [],
    posts: posts.data ?? [],
    aiTexts: ai.data ?? [],
    aiUsage: usage.error ? [] : usage.data ?? [],
    usdToEur: Number(env('USD_EUR')) || undefined,
    aiPaid: env('AI_PAID') === '1',
  }));
}));
