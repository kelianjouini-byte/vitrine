# Vitrine

> Une photo, on s'occupe du reste.

Application mobile (iOS / Android) qui permet aux commerçants indépendants de publier sur Instagram et Facebook en prenant simplement une photo. L'IA écrit le texte, le commerçant valide, Vitrine publie.

**État : Phase 1 (MVP) en construction.** L'app fonctionne en local ; l'IA et la publication s'activent dès que les comptes ci-dessous sont configurés. Tant qu'ils ne le sont pas, l'app l'affiche clairement (jamais de faux succès).

---

## 1. Installation

Prérequis : Node.js 20+ et npm. Pour essayer sur téléphone : l'application **Expo Go** (gratuite).

```bash
npm install
cp .env.example .env        # puis remplir les 2 valeurs EXPO_PUBLIC_…
npx expo start              # scanner le QR code avec Expo Go
npx expo start --web        # ou l'ouvrir dans le navigateur
```

## 2. Variables d'environnement

| Variable | Où | Rôle |
|---|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | `.env` (app) | Adresse du projet Supabase (publique) |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | `.env` (app) | Clé publique Supabase (la sécurité repose sur la RLS) |
| `OPENAI_API_KEY` | secrets Supabase | Écriture des posts par l'IA |
| `OPENAI_MODEL` | secrets Supabase | Modèle multimodal (défaut `gpt-4.1-mini`) |
| `GROQ_API_KEY` | secrets Supabase | Facultatif, offre gratuite Groq : IA essayée en premier (très rapide), Gemini prend le relais |
| `GROQ_MODEL` | secrets Supabase | Modèle Groq qui lit les photos (défaut `qwen/qwen3.8-27b`) |
| `AI_FALLBACK_MODEL` | secrets Supabase | Modèle de secours lancé si le premier est saturé ou met plus de 7 s (Gemini : `gemini-3.5-flash-lite` par défaut) |
| `META_APP_ID`, `META_APP_SECRET` | secrets Supabase | Application Meta (connexion + publication) |
| `META_CONFIG_ID` | secrets Supabase | Facultatif : configuration Facebook Login for Business |
| `META_GRAPH_VERSION` | secrets Supabase | Version Graph API (défaut `v23.0`) |
| `TOKEN_ENCRYPTION_KEY` | secrets Supabase | Chiffrement des jetons Meta (`openssl rand -base64 32`) |
| `PUBLIC_SITE_URL` | secrets Supabase | Site public (pages légales, suivi de suppression) |
| `AI_PAID` | secrets Supabase (facultatif) | `1` quand la facturation de l'IA est activée chez Google : le tableau de bord affiche alors le coût réellement payé |
| `AI_PRICES` | secrets Supabase (facultatif) | Prix de l'IA en dollars pour 1 million de tokens (entrée, sortie), en JSON : `{"gemini-3.8-flash": [1.5, 7.5]}`. Prix par défaut dans `supabase/functions/_shared/aiCost.ts` |
| `USD_EUR` | secrets Supabase (facultatif) | 1 dollar = X euros pour afficher le coût de l'IA en euros (défaut `0.93`) |
| `ADMIN_USER_IDS` | secrets Supabase (facultatif) | Comptes qui ouvrent le tableau de bord privé `/tableau-de-bord/` (par défaut : celui de Kelian) |
| `PUBLIC_APP_URL` | secrets Supabase | Facultatif : adresse de la version web, seule adresse https autorisée au retour de la connexion Meta (par défaut `https://vitrineappli.fr/` ; l'ancienne adresse `https://kelianjouini-byte.github.io/vitrine/` reste acceptée) |
| `STRIPE_SECRET_KEY` | secrets Supabase | Paiement des abonnements (clé secrète Stripe, `sk_test_…` ou `sk_live_…`) |
| `STRIPE_WEBHOOK_SECRET` | secrets Supabase | Vérifie que les messages du webhook viennent bien de Stripe (`whsec_…`) |
| `STRIPE_API_BASE` | essais seulement | Adresse d'un faux Stripe pour tester sur un serveur local. **Jamais en vrai** (par défaut `https://api.stripe.com`) |
| `BREVO_API_KEY` | secrets Supabase | Envoie les e-mails de fin d'essai par Brevo (`xkeysib-…`) |

**Aucune clé secrète ne doit jamais être mise dans l'app ou dans Git.**

## 3. Configuration Supabase

1. Créer un projet sur https://supabase.com (région Europe, ex. Paris / Francfort).
2. Installer la CLI : `npm i -g supabase`, puis `supabase login` et `supabase link --project-ref <ref>`.
3. Appliquer le schéma : `supabase db push` (tables, RLS, bucket privé `post-images`, offres).
4. Auth → Providers → Email : activer, **désactiver « Confirm email »** (connexion par e-mail + mot de passe, sans e-mail à l'inscription), longueur minimale du mot de passe : 6. Dans le modèle d'e-mail « Reset Password », afficher `{{ .Token }}` (code à 6 chiffres pour « Mot de passe oublié »).
5. Déployer les fonctions : `supabase functions deploy` (la config `verify_jwt=false` de `meta-oauth` et `meta-data-deletion` est dans `supabase/config.toml`).
6. Définir les secrets : `supabase secrets set OPENAI_API_KEY=… META_APP_ID=… META_APP_SECRET=… TOKEN_ENCRYPTION_KEY=…`
7. Copier l'URL et la clé `anon` dans `.env`.

## 4. Configuration OpenAI

Créer une clé sur https://platform.openai.com → API keys, ajouter un moyen de paiement et **une limite de dépense mensuelle**. La mettre uniquement dans les secrets Supabase. Coût indicatif : quelques centimes par post (image en `detail: low`).

## 5. Configuration Meta (Instagram + Facebook)

1. https://developers.facebook.com → Créer une app (type Business).
2. Ajouter les produits **Facebook Login for Business** et **Instagram Graph API**.
3. URL de redirection OAuth valide : `https://<ref>.supabase.co/functions/v1/meta-oauth`.
4. URL de suppression des données : `https://<ref>.supabase.co/functions/v1/meta-data-deletion`.
5. Permissions : `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `instagram_basic`, `instagram_content_publish`, `business_management` (à revérifier dans la doc Meta à jour).
6. Domaine de l'app : `vitrineappli.fr` (la version web revient sur `https://vitrineappli.fr/app/meta-connected` après la connexion). Dès que `META_APP_ID`, `META_APP_SECRET` et `TOKEN_ENCRYPTION_KEY` sont posés, le bouton « Connecter Instagram et Facebook » apparaît ; avant, l'appli affiche « Bientôt disponible ».
7. Plusieurs Pages sur le compte : Vitrine demande « Sur quelle Page publier ? » (jetons gardés chiffrés 30 minutes dans `meta_pending_pages`, lisible seulement par le serveur).
7b. Publication : posts (1 à 10 photos) via `publish-post`, stories photo ou vidéo (MP4/MOV) via `publish-story`, Reels (vidéo de 3 à 90 s, Instagram + Facebook) via `publish-post` avec `video_path` + `cover_path`. Un petit texte court + emoji (écrit par l'IA, `generate-post` en `mode: 'overlay'`, modifiable) est dessiné sur les stories et les Reels avant l'envoi (web uniquement).
7c. Statistiques : `post-stats` lit chez Meta les likes, commentaires, vues et personnes touchées des posts publiés (90 jours), gardés 30 min dans `post_stats`. Affichés dans « Mes posts », l'écran d'un post et « Mon bilan ». Un chiffre que Meta ne donne pas reste vide (jamais estimé).
8. En mode développement, ajouter vos comptes comme testeurs. Le compte Instagram doit être **professionnel** et relié à une **Page Facebook**.
9. Avant le public : vérification de l'entreprise, politique de confidentialité, CGU, vidéo de démo, demande d'accès avancé (revue Meta, compter plusieurs semaines).

## 6. Configuration Stripe (paiement)

Offres : **15 jours offerts** (sans carte bancaire), puis **Mensuel 39 €/mois** (sans engagement) ou **Annuel 29 €/mois** (engagement 1 an, payé chaque mois). Les montants vivent dans la table `plans`.

**Offre fondateur** (12 nov. 2026) : 29 €/mois sans engagement pour les 15 premières boutiques (`plans.places`), prix gardé tant que l'abonnement continue, boutique en plus 15 €. Tant qu'il reste des places, l'appli propose Fondateur + Mensuel (l'Annuel est masqué). Les places prises = abonnements `founder` en cours ; le webhook donne un numéro (`subscriptions.founder_number`). Pour fermer l'offre : `update public.plans set active = false where id = 'founder';` (les fondateurs la gardent).

**Vitrine Équipe** (17 déc. 2026) : pour UNE boutique avec beaucoup d'employés (grande surface, franchisé). 69 €/mois sans engagement, employés illimités, **600 textes écrits par l'IA par mois**. Produit Stripe séparé « Vitrine Équipe » (`lookup_key` `vitrine_equipe`, créé automatiquement). Proposée à part (« Une grande équipe ? ») dans l'appli, mise en avant pour les équipes de 6 personnes ou plus, et dans l'e-mail de fin d'essai seulement pour elles. Un abonné peut y passer (ou revenir au Mensuel) sans repayer : action `switch` de la fonction `billing` (même carte, prorata Stripe).

**Textes écrits par l'IA chaque mois** (`_shared/aiQuota.ts`) : 150 par boutique (Mensuel, Annuel, Fondateur, essai), 600 avec Vitrine Équipe (boutique principale), 150 pour une boutique en plus. « Refaire » compte, le petit texte des stories/Reels non. Compteur remis à zéro le 1er du mois (heure de Paris), visible dans « Mon abonnement » et sous chaque texte. Au-delà : erreur `monthly_ai_limit`, le commerçant écrit son texte lui-même et publie. Les nombres vivent dans `plans.limits.ai_generations_per_month`. Accès offert (`free`) : pas de limite.

- Écran « Mon abonnement » (Réglages) → fonction `billing` → page de paiement Stripe Checkout (carte enregistrée, 1er prélèvement à la fin de l'essai).
- Fin de l'essai sans abonnement : l'appli n'affiche plus que « Mon abonnement » (bilan des 15 jours + offres + suppression du compte), et le serveur refuse d'écrire ou de publier (`_shared/access.ts`, erreur `trial_over`). Seulement quand `STRIPE_SECRET_KEY` est défini. Accès offert à la main : `status = 'free'` dans `subscriptions`.
- Bilan de l'essai (3 jours avant la fin) : posts et stories vraiment publiés, temps gagné, et projection sur un mois au même rythme.
- Le produit « Vitrine », les prix (`lookup_key` `vitrine_mensuel` / `vitrine_annuel`) et deux réglages du portail client (avec et sans résiliation) sont **créés automatiquement** au premier usage.
- Offre Annuel : pendant les 12 mois d'engagement, le portail permet de changer de carte et de voir les factures, mais pas de résilier en un clic.
- Webhook `stripe-webhook` (signature vérifiée, idempotent via `stripe_events`) : met à jour `subscriptions`.
- Suppression du compte : l'abonnement Stripe est arrêté immédiatement.
- Parrainage (fonction `referral`, tables `referral_codes`, `referrals`, `referral_rewards`, lues seulement par le serveur) : chaque boutique a un code (`FLEURS-7K4Q9`). Le filleul le tape au paiement : coupon Stripe `vitrine_parrainage_filleul` (-10 € pendant 3 mois, créé automatiquement). À chaque facture payée du filleul (`invoice.paid`), le parrain reçoit 10 € de crédit sur son solde Stripe, sans jamais dépasser le prix d'un mois. Même carte, même adresse ou même nom de facturation : parrainage bloqué. Lien de partage : `…/app/?parrain=CODE`.

- Plusieurs boutiques : chaque boutique en plus coûte **19 €/mois** (Mensuel) ou **15 €/mois** (Annuel, engagement aligné sur la 1re). Colonne `plans.extra_shop_price_cents`. Une ligne d'abonnement Stripe « Boutique en plus » (`lookup_key` `vitrine_boutique_mensuel` / `vitrine_boutique_annuel`, créée automatiquement) suit le nombre de boutiques, au prorata. Parrainage : la réduction du parrain reste plafonnée au prix de sa 1re boutique ; ses propres boutiques ne comptent jamais comme filleuls.

Réglages à faire une fois :
1. Secret `STRIPE_SECRET_KEY` dans Supabase (Edge Functions → Secrets).
2. Dans Stripe → Webhooks : adresse `https://<projet>.supabase.co/functions/v1/stripe-webhook`, événements `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`, `invoice.paid` (parrainage). Copier la clé de signature dans le secret `STRIPE_WEBHOOK_SECRET`.

## 6 bis. Équipe et plusieurs boutiques

Fonction `team` (déployée avec `verify_jwt = false`, le jeton est vérifié dans la fonction sauf pour `login`) et migration `20261109160000_team_shops.sql`.
- Rôles : **patron** (le créateur du compte, ou un patron ajouté : mêmes droits, un seul paie) et **employé** (gratuit). Table `team_members`, lue seulement par le serveur.
- Le patron ajoute un employé avec son prénom et son e-mail : Vitrine crée son compte et un **code à 6 caractères** (ex. `4K7Q2M`) qui sert de mot de passe. Le code est chiffré en base (clé `TOKEN_ENCRYPTION_KEY`, ou à défaut une clé dérivée de la clé serveur) et reste visible par le patron sur la fiche de l'employé (« Faire un nouveau code »). Connexion par code seulement via la fonction `team` : 5 erreurs = 15 minutes de blocage.
- Un employé prépare les posts et les stories, puis « Envoyer au patron » (`review_state = pending`). Le patron publie, modifie le texte ou refuse avec un petit mot (écran « Posts à valider »). Interrupteur « Publie seul » dans la liste « Mon équipe », éteint par défaut.
- La boutique ouverte dans l'appli est envoyée dans l'en-tête `x-vitrine-shop`, toujours vérifiée côté serveur.

### Le petit rappel du jour (notifications)
- Une notification chaque jour où la boutique est ouverte, à l'heure choisie (10 h par défaut), dans Réglages → « Le petit rappel du jour ». Plus de 100 textes : surtout des rappels courts (« Postez aujourd'hui », « Une petite story ? »), parfois une fête proche, un mot après plusieurs jours sans post, une idée du métier. Textes et choix : `supabase/functions/_shared/nudges.ts`.
- Rappels locaux programmés par l'application (14 prochains jours d'ouverture, reprogrammés à chaque ouverture et à chaque post : celui du jour saute si un post est fait). Aucun serveur, aucun compte Firebase. Toucher la notification ouvre l'accueil sur Photo / Vidéo. Pas de rappel sur la version internet.

## 7. Déploiement

- Serveur : `supabase db push` + `supabase functions deploy`.
- App : `npx eas-cli@latest build -p all` (compte Expo nécessaire, compte Apple Developer 99 $/an, compte Google Play 25 $ une fois), puis `eas submit`.
- Démo web : `npm run build:web && node scripts/build-demo.mjs` → `demo/index.html`.
- Icônes et écran d'ouverture (logo « La devanture ») : `NODE_PATH=$(npm root -g) node scripts/build-icons.mjs` → `assets/*.png`.
- Recommencer depuis l'inscription (test web) : ouvrir `https://vitrineappli.fr/app/?nouveau` (efface les données de cet appareil seulement).

## 8. Tests

```bash
npm test                                   # calendrier commercial (Pâques, fête des mères, soldes…)
npx tsc --noEmit                           # types de l'app
deno check supabase/functions/*/index.ts   # Edge Functions
```

## 9. Documentation

- `CLAUDE.md` : guide du projet + règles.
- `docs/ARCHITECTURE.md` : architecture, parcours, contraintes Meta.
- `.claude/skills/` : 5 skills Claude Code (`/vitrine-architect`, `/vitrine-meta`, `/vitrine-design`, `/vitrine-ai`, `/vitrine-security`).

## Adresses en ligne (GitHub Pages)
- `https://vitrineappli.fr/` : site de présentation (`site/index.html`). Nom de domaine acheté chez OVH ; le fichier `CNAME` est écrit par `scripts/build-site.mjs`. L'ancienne adresse `https://kelianjouini-byte.github.io/vitrine/…` est renvoyée par GitHub vers `vitrineappli.fr`.
- `https://vitrineappli.fr/app/` : l'appli web. Même origine que le site.
- Pages légales : `…/conditions/`, `…/confidentialite/`, `…/suppression/`, `…/mentions-legales/` (dossier `public/`).
- Les anciens liens (`…/vitrine/…`, `…/abonnement`, `…/meta-connected`) sont renvoyés vers `…/app/…` par `404.html` (voir `scripts/build-site.mjs`).
