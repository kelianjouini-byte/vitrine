import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { captureMetaReturn } from './metaReturn';
import type { DayChoice, PlanChoices } from './planning';
import { load, save, clearAll } from './storage';
import { onNotificationTap, scheduleReminders } from './notifications';
import { billingStatus, currentUserId, fetchBusinessRemote, fetchPostStats, fetchRemotePosts, NotConfiguredError, saveShopSettingsRemote, setCurrentShop, signOut, socialConnections, teamContext } from './api';
import { isPatron as isPatronRole, type TeamContext } from './team';
import { isLiveStatus, type BillingStatus } from './billing';
import { isBackendConfigured } from './config';
import { mergePosts } from './sync';
import { codeFromUrl, savePendingCode } from './referral';
import { AppState as RNAppState, Platform } from 'react-native';
import type { Business, NotificationPrefs, Post, PostIdea, SocialConnection } from './types';
import type { Captured, RawPhoto } from './photo';
import type { Month } from './report';
import { newsSince, seenOf, type News, type SeenStats, type StatsMap } from './stats';

export type Route =
  /** openAt : ouvert par le rappel du jour, le choix Photo / Vidéo s'affiche tout de suite. */
  | { name: 'home'; openAt?: number }
  | { name: 'posts' }
  | { name: 'planning' }
  | { name: 'planDay'; day: string }
  | { name: 'settings' }
  | { name: 'teamGoal' }
  | { name: 'ideas' }
  | { name: 'report'; month?: Month }
  | { name: 'create'; occasionId?: string; photo?: RawPhoto; idea?: PostIdea; plannedFor?: string; note?: string; alsoStory?: boolean }
  | { name: 'story'; media?: Captured }
  /** Caméra vidéo de l'appli (version web), ouverte par le bouton « Vidéo » de l'accueil. */
  | { name: 'capture' }
  /** Reel en plusieurs bouts : Vitrine colle les vidéos ensemble, puis « Où la publier ? ». */
  | { name: 'montage'; clips: { uri: string; thumb?: string | null }[] }
  /** Après la photo ou la vidéo : « Où la publier ? » (Post / Reel, Story, ou les deux). */
  | { name: 'choose'; media: Captured }
  | { name: 'reel'; video: Extract<Captured, { kind: 'video' }>; alsoStory?: boolean }
  /** alsoId : la story publiée en même temps que le post ou le Reel. */
  | { name: 'published'; postId: string; alsoId?: string }
  | { name: 'offers'; payment?: 'ok' | 'annule' }
  | { name: 'referral' }
  | { name: 'review' }
  | { name: 'team' }
  | { name: 'teamAdd'; role?: 'patron' | 'employe' }
  | { name: 'teamMember'; id: string; code?: string }
  | { name: 'shopAdd' }
  | { name: 'connect'; justAdded?: boolean };

export const TAB_ROUTES = ['home', 'planning', 'posts', 'report'] as const;
/** Onglet « Mes employés » : seulement pour un patron qui a des employés ou plusieurs boutiques. */
export const TEAM_TAB = 'team';

interface AppState {
  ready: boolean;
  business: Business | null;
  posts: Post[];
  prefs: NotificationPrefs;
  connections: SocialConnection[];
  route: Route;
  go: (r: Route) => void;
  /** Remplace l'écran actuel (le bouton retour ne revient pas dessus). */
  replace: (r: Route) => void;
  back: () => void;
  saveBusiness: (b: Business) => Promise<void>;
  upsertPost: (p: Post) => void;
  /** Choix du commerçant dans le planning (post, story, repos, « une autre idée »). */
  planChoices: PlanChoices;
  setDayChoice: (day: string, c: DayChoice) => void;
  setPrefs: (p: NotificationPrefs) => void;
  refreshConnections: () => Promise<void>;
  resetAll: () => Promise<void>;
  /** Relit l'historique des posts sur le serveur (nouveau téléphone, autre appareil). */
  syncPosts: () => Promise<void>;
  /** Après « Retrouver mon compte » : reprend la boutique et l'historique du serveur. false = aucune boutique trouvée. */
  restoreFromServer: () => Promise<boolean>;
  /** Essai gratuit et abonnement (null : pas de serveur, ou pas encore lu). */
  billing: BillingStatus | null;
  refreshBilling: () => Promise<void>;
  /** Likes, commentaires, vues des posts publiés (lus chez Instagram et Facebook). Vide sans connexion. */
  stats: StatsMap;
  refreshStats: () => Promise<void>;
  /** Ce qui a bougé sur les réseaux depuis la dernière visite de « Mon bilan » (pastille rouge). */
  news: News;
  /** Le commerçant a vu ses chiffres (il quitte « Mon bilan ») : la pastille s'éteint. */
  markStatsSeen: () => void;
  /** Il y a un écran derrière celui-ci (sinon c'est un onglet ouvert depuis la barre du bas). */
  hasBack: boolean;
  /** Équipe et boutiques (null : pas de serveur, ou pas encore lu). */
  team: TeamContext | null;
  refreshTeam: () => Promise<void>;
  /** Ouvre une autre boutique de l'entreprise (bouton en haut de l'accueil). */
  switchShop: (id: string) => Promise<void>;
  /** Patron (ou commerçant seul) : abonnement, équipe, boutiques, réseaux, validation. */
  isPatron: boolean;
  /** Le patron voit l'onglet « Mes employés » (il a des employés ou plusieurs boutiques). */
  teamTab: boolean;
  /** Publie directement ; sinon le post est envoyé au patron. */
  canPublish: boolean;
}

/** Boutique ouverte sur ce téléphone. La principale garde les clés d'origine (« business », « posts »…). */
interface ShopRef { id: string; main: boolean }
const suffix = (ref: ShopRef | null) => (ref && !ref.main ? `:${ref.id}` : '');

const DEFAULT_PREFS: NotificationPrefs = { enabled: true, daysBefore: 7, hour: 9, weeklyIdeas: true, monthlyReport: true };

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [business, setBusiness] = useState<Business | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [prefs, setPrefsState] = useState<NotificationPrefs>(DEFAULT_PREFS);
  const [connections, setConnections] = useState<SocialConnection[]>([]);
  const [planChoices, setPlanChoices] = useState<PlanChoices>({});
  const [stack, setStack] = useState<Route[]>([{ name: 'home' }]);
  const [billing, setBilling] = useState<BillingStatus | null>(null);
  const [stats, setStats] = useState<StatsMap>({});
  // Chiffres déjà vus (gardés sur le téléphone, boutique par boutique). null : jamais encore vus.
  const [seen, setSeen] = useState<SeenStats | null>(null);

  const refreshStats = useCallback(async () => {
    if (!isBackendConfigured) return;
    try { setStats(await fetchPostStats()); } catch { /* hors ligne ou pas connecté : on garde les derniers chiffres */ }
  }, []);
  const statsRef = useRef(stats);
  statsRef.current = stats;
  const markStatsSeen = useCallback(() => {
    const snap = seenOf(statsRef.current);
    if (!Object.keys(snap).length) return;
    setSeen(snap);
    save(k('seenStats'), snap);
  }, []);
  // 1ers chiffres reçus sur ce téléphone : ils servent de point de départ (aucun « nouveau » inventé d'un coup).
  useEffect(() => { if (seen === null && Object.keys(stats).length) markStatsSeen(); }, [stats, seen, markStatsSeen]);
  const news = useMemo(() => newsSince(stats, seen), [stats, seen]);
  const [team, setTeam] = useState<TeamContext | null>(null);
  // Boutique ouverte : lue au démarrage, avant tout le reste (les données de chaque boutique sont rangées à part).
  const shopRef = useRef<ShopRef | null>(null);
  // Dernière équipe connue (lue par switchShop juste après l'ajout d'une boutique).
  const teamRef = useRef<TeamContext | null>(null);
  // La fiche ouverte, lue sans attendre un nouveau rendu (pour voir ce qui a changé à l'enregistrement).
  const businessRef = useRef<Business | null>(null);
  useEffect(() => { businessRef.current = business; }, [business]);
  const k = (base: string) => `${base}${suffix(shopRef.current)}`;

  const refreshBilling = useCallback(async () => {
    if (!isBackendConfigured) return;
    try { setBilling(await billingStatus()); } catch { /* hors ligne : on garde le dernier état connu */ }
  }, []);

  // Retour dans l'appli (par exemple après avoir payé depuis le lien de l'e-mail, dans un autre onglet ou le navigateur) :
  // si l'appli était bloquée, on relit l'abonnement pour qu'elle se débloque toute seule, sans rien recharger.
  const billingRef = useRef<BillingStatus | null>(null);
  billingRef.current = billing;
  useEffect(() => {
    const sub = RNAppState.addEventListener('change', (state) => {
      if (state === 'active' && billingRef.current?.access === 'expired') refreshBilling();
    });
    return () => sub.remove();
  }, [refreshBilling]);

  useEffect(() => {
    (async () => {
      // Lien de test « …/app/?nouveau » : on repart de zéro sur cet appareil (rien n'est supprimé sur le serveur).
      if (Platform.OS === 'web' && typeof window !== 'undefined' && /[?&]nouveau\b/.test(window.location.search)) {
        await clearAll();
        await signOut().catch(() => {});
        window.history.replaceState(null, '', window.location.pathname);
      }
      // Lien de parrainage « …/app/?parrain=CODE » : on garde le code pour le moment du paiement.
      if (Platform.OS === 'web') {
        const code = codeFromUrl();
        if (code) await savePendingCode(code);
      }
      // Retour de la connexion Instagram / Facebook (version web) : on rouvre l'écran de connexion, qui affiche le résultat.
      if (captureMetaReturn()) setStack([{ name: 'home' }, { name: 'connect' }]);
      // Retour de la page de paiement Stripe (version web) : « …/app/abonnement?paiement=ok ».
      if (Platform.OS === 'web' && typeof window !== 'undefined' && /\/abonnement\/?$/.test(window.location.pathname)) {
        const p = new URLSearchParams(window.location.search).get('paiement');
        setStack([{ name: 'home' }, { name: 'settings' }, { name: 'offers', payment: p === 'ok' || p === 'annule' ? p : undefined }]);
        window.history.replaceState(null, '', window.location.pathname.replace(/abonnement\/?$/, ''));
      }
      shopRef.current = await load<ShopRef | null>('shop', null);
      setCurrentShop(shopRef.current?.id);
      setBusiness(await load<Business | null>(k('business'), null));
      setPosts(await load<Post[]>(k('posts'), []));
      setPrefsState(await load('prefs', DEFAULT_PREFS));
      setPlanChoices(await load<PlanChoices>(k('planChoices'), {}));
      setSeen(await load<SeenStats | null>(k('seenStats'), null));
      // On affiche l'app tout de suite ; l'état des réseaux arrive juste après.
      setReady(true);
      // Personne n'est encore connecté (1re visite) : rien à demander au serveur, la connexion s'en chargera.
      if (isBackendConfigured && !(await currentUserId().catch(() => null))) return;
      setConnections(await socialConnections());
      // Équipe et boutiques : qui est connecté (patron, employé) et quelle boutique est ouverte.
      await loadTeam().catch(() => {});
      // Essai gratuit / abonnement : décide si l'appli est ouverte ou si seules les offres s'affichent.
      await refreshBilling();
      // L'historique du serveur complète celui du téléphone (posts publiés depuis un autre appareil).
      await syncPosts().catch(() => {});
      await refreshStats();
    })();
  }, []);

  // Onglet « Mes employés » visible ? (lu par go, pour qu'il se comporte comme les autres onglets)
  const teamTabRef = useRef(false);
  const go = useCallback((r: Route) => {
    const tab = (TAB_ROUTES as readonly string[]).includes(r.name) || (r.name === TEAM_TAB && teamTabRef.current);
    setStack((s) => (tab ? [r] : [...s, r]));
  }, []);

  // Appui sur une notification : le rappel du lundi ouvre les idées, celui du 1er du mois ouvre le bilan.
  useEffect(() => onNotificationTap((data) => {
    if (data?.route === 'create') setStack([{ name: 'home', openAt: Date.now() }]);
    if (data?.route === 'offers') setStack([{ name: 'home' }, { name: 'offers' }]);
    if (data?.route === 'ideas') setStack([{ name: 'home' }, { name: 'ideas' }]);
    if (data?.route === 'planDay' && typeof data.day === 'string') setStack([{ name: 'planning' }, { name: 'planDay', day: data.day }]);
    if (data?.route === 'report') {
      const [y, m] = String(data.month ?? '').split('-').map(Number);
      setStack([{ name: 'report', month: y && m ? { year: y, month: m - 1 } : undefined }]);
    }
  }), []);
  const back = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);
  const replace = useCallback((r: Route) => setStack((s) => [...s.slice(0, -1), r]), []);

  const saveBusiness = useCallback(async (b: Business) => {
    const prev = businessRef.current;
    businessRef.current = b;
    // Réglages de la boutique changés par un patron : envoyés aussi au serveur (employés, autres téléphones).
    const shared = (x: Business | null) => JSON.stringify([x?.closedDays ?? null, x?.holidays ?? null, x?.myDates ?? null]);
    const patron = !teamRef.current || isPatronRole(teamRef.current.role);
    if (b.id && patron && isBackendConfigured && shared(prev) !== shared(b)) saveShopSettingsRemote(b).catch(() => {});
    setBusiness(b);
    setTeam((t) => (t && b.id ? { ...t, shops: t.shops.map((s) => (s.id === b.id ? { ...s, ...b } : s)) } : t));
    await save(k('business'), b);
  }, []);

  const upsertPost = useCallback((p: Post) => {
    setPosts((list) => {
      const next = [p, ...list.filter((x) => x.id !== p.id)].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      save(k('posts'), next);
      return next;
    });
  }, []);

  const syncPosts = useCallback(async () => {
    const remote = await fetchRemotePosts(shopRef.current?.id);
    if (!remote.length) return;
    setPosts((list) => {
      // Un patron reçoit aussi les posts d'employés qu'il a programmés (un employé, non : c'est le patron qui publie).
      const next = mergePosts(list, remote, { patron: !teamRef.current || isPatronRole(teamRef.current.role) });
      save(k('posts'), next);
      return next;
    });
  }, []);

  /** Ouvre une boutique : ses données à elle (fiche, posts, planning), complétées par ce que dit le serveur. */
  const openShop = useCallback(async (shop: Business, companyId: string) => {
    if (!shop.id) return;
    const ref: ShopRef = { id: shop.id, main: shop.id === companyId };
    const changed = shopRef.current?.id !== ref.id || shopRef.current?.main !== ref.main;
    shopRef.current = ref;
    setCurrentShop(ref.id);
    await save('shop', ref);
    const local = changed ? await load<Business | null>(k('business'), null) : null;
    // Jours de fermeture, jours fériés, mes dates : ceux du serveur (choisis par le patron), sinon ceux du téléphone.
    setBusiness((cur) => {
      const base = changed ? local : cur;
      const next: Business = { ...(base ?? {}), ...shop, closedDays: shop.closedDays ?? base?.closedDays, holidays: shop.holidays ?? base?.holidays, myDates: shop.myDates ?? base?.myDates };
      save(k('business'), next);
      return next;
    });
    if (changed) {
      setPosts(await load<Post[]>(k('posts'), []));
      setPlanChoices(await load<PlanChoices>(k('planChoices'), {}));
      setSeen(await load<SeenStats | null>(k('seenStats'), null));
    }
  }, []);

  /** Lit l'équipe sur le serveur. null si le serveur ne connaît pas encore cette fonction (ancienne version). */
  const loadTeam = useCallback(async (): Promise<TeamContext | null> => {
    if (!isBackendConfigured) return null;
    let ctx: TeamContext;
    try {
      ctx = await teamContext();
    } catch (e) {
      if (e instanceof NotConfiguredError) setTeam(null);
      return null;
    }
    setTeam(ctx);
    teamRef.current = ctx;
    const shop = ctx.shops.find((s) => s.id === shopRef.current?.id) ?? ctx.shops[0];
    if (shop) await openShop(shop, ctx.companyId);
    return ctx;
  }, [openShop]);

  const refreshTeam = useCallback(async () => { await loadTeam().catch(() => {}); }, [loadTeam]);

  const switchShop = useCallback(async (id: string) => {
    const t = teamRef.current;
    if (!t || id === shopRef.current?.id) return;
    const shop = t.shops.find((s) => s.id === id);
    if (!shop) return;
    await openShop(shop, t.companyId);
    setStack([{ name: 'home' }]);
    setConnections(await socialConnections());
    setStats({});
    await syncPosts().catch(() => {});
    await refreshStats();
  }, [openShop, syncPosts, refreshStats]);

  // Les posts à valider (patron) ou la réponse du patron (employé) : on regarde toutes les minutes.
  useEffect(() => {
    if (!team) return;
    const t = setInterval(() => {
      loadTeam().catch(() => {});
      // Un employé voit aussi le refus (et le petit mot) du patron sur ses posts.
      if (!isPatronRole(team.role)) syncPosts().catch(() => {});
    }, 60_000);
    return () => clearInterval(t);
  }, [team !== null, team?.role, loadTeam, syncPosts]);

  const restoreFromServer = useCallback(async () => {
    // Membre d'une équipe (employé, patron ajouté) ou patron avec plusieurs boutiques : le serveur dit quelle boutique ouvrir.
    const ctx = await loadTeam().catch(() => null);
    if (!ctx?.shops.length) {
      const b = await fetchBusinessRemote();
      if (!b) return false;
      setBusiness(b);
      await save(k('business'), b);
    }
    await syncPosts().catch(() => {});
    setConnections(await socialConnections());
    await refreshBilling();
    setStack([{ name: 'home' }]);
    return true;
  }, [syncPosts, loadTeam, refreshBilling]);

  const setPrefs = useCallback((p: NotificationPrefs) => {
    setPrefsState(p);
    save('prefs', p);
  }, []);

  const setDayChoice = useCallback((day: string, c: DayChoice) => {
    setPlanChoices((all) => {
      const next = { ...all, [day]: c };
      // On garde seulement les choix des 60 derniers jours et à venir.
      const old = new Date(Date.now() - 60 * 86_400_000).toISOString().slice(0, 10);
      for (const k of Object.keys(next)) if (k < old) delete next[k];
      save(k('planChoices'), next);
      return next;
    });
  }, []);

  // Les rappels (fêtes, idées du lundi, bilan, planning) sont reprogrammés dès que quelque chose change.
  useEffect(() => {
    if (!ready || !business) return;
    // Rappels de fin d'essai seulement si le commerçant n'a pas encore choisi d'offre.
    const trialEndsAt = billing?.access === 'trial' && !isLiveStatus(billing.subscription?.status) ? billing.trialEndsAt : null;
    const t = setTimeout(() => scheduleReminders(business, prefs, { posts, choices: planChoices, trialEndsAt }).catch(() => {}), 800);
    return () => clearTimeout(t);
  }, [ready, business, prefs, posts, planChoices, billing]);

  const refreshConnections = useCallback(async () => setConnections(await socialConnections()), []);

  const resetAll = useCallback(async () => {
    await clearAll();
    setBusiness(null);
    setPosts([]);
    setPrefsState(DEFAULT_PREFS);
    setPlanChoices({});
    setSeen(null);
    setBilling(null);
    setTeam(null);
    teamRef.current = null;
    shopRef.current = null;
    setCurrentShop(null);
    setStack([{ name: 'home' }]);
  }, []);

  const isPatron = !team || isPatronRole(team.role);
  const teamTab = Boolean(team) && isPatron && ((team?.teamSize ?? 0) > 0 || (team?.shops.length ?? 0) > 1);
  teamTabRef.current = teamTab;
  const canPublish = !team || team.canPublish;

  const value = useMemo<AppState>(
    () => ({ ready, business, posts, prefs, connections, route: stack[stack.length - 1], teamTab, go, replace, back, saveBusiness, upsertPost, planChoices, setDayChoice, setPrefs, refreshConnections, resetAll, syncPosts, restoreFromServer, billing, refreshBilling, team, refreshTeam, switchShop, isPatron, canPublish, stats, refreshStats, news, markStatsSeen, hasBack: stack.length > 1 }),
    [ready, business, posts, prefs, connections, stack, teamTab, go, replace, back, saveBusiness, upsertPost, planChoices, setDayChoice, setPrefs, refreshConnections, resetAll, syncPosts, restoreFromServer, billing, refreshBilling, team, refreshTeam, switchShop, isPatron, canPublish, stats, refreshStats, news, markStatsSeen],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp hors AppProvider');
  return v;
}
