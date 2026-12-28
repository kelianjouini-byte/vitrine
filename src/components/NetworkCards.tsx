import React, { useEffect, useState } from 'react';
import { Platform as RNPlatform, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as AuthSession from 'expo-auth-session';
import { Badge, Body, Button, Card, Notice } from './ui';
import { FacebookIcon, InstagramIcon } from './icons';
import { colors } from '../lib/theme';
import { useApp } from '../lib/store';
import { isBackendConfigured } from '../lib/config';
import { chooseMetaPage, metaConfigured, metaLoginUrl, metaPendingPages, NotConfiguredError, FriendlyError, type MetaPageChoice } from '../lib/api';
import type { Platform } from '../lib/types';
import { takeMetaReturn } from '../lib/metaReturn';
import { deVille } from '../lib/team';
import { MetaTutorial } from './MetaTutorial';
import { InstagramHelp } from './InstagramHelp';

/**
 * Connexion Instagram / Facebook via l'OAuth officiel de Meta.
 * Le serveur fabrique l'URL de connexion Meta ; Meta renvoie ensuite vers notre serveur
 * qui stocke les jetons chiffrés, puis rouvre l'app (vitrine://meta-connected).
 */
/**
 * Adresse où Meta renvoie le commerçant après la connexion.
 * Appli : vitrine://meta-connected. Web : la page de Vitrine elle-même (ex. vitrineappli.fr/app/meta-connected).
 */
function redirectUri(): string {
  if (RNPlatform.OS === 'web' && typeof window !== 'undefined') {
    const base = window.location.pathname.replace(/[^/]*$/, ''); // « /app/ »
    return `${window.location.origin}${base}meta-connected`;
  }
  return AuthSession.makeRedirectUri({ scheme: 'vitrine', path: 'meta-connected' });
}

/** Message simple selon la raison renvoyée par le serveur après la connexion. */
function failureText(url: string, here: string): string {
  const reason = /[?&]reason=([^&#]+)/.exec(url)?.[1];
  if (reason === 'page_used') return `Sur Facebook, il faut cocher la Page de ${here}. Touchez « Réessayer » : la petite vidéo vous montre où.`;
  if (reason === 'no_page') return "Aucune Page Facebook n'a été trouvée. Créez une Page pour votre boutique, puis réessayez.";
  if (reason === 'no_instagram') return "Facebook est connecté, mais votre Instagram n'est pas encore relié à votre Page.";
  if (reason === 'expired') return 'La connexion a pris trop de temps. Réessayez.';
  if (reason === 'access_denied' || reason === 'denied') return "Vous n'avez pas donné l'autorisation. Vous pouvez réessayer quand vous voulez.";
  return 'Vérifiez que votre Instagram est un compte professionnel relié à votre Page Facebook, puis réessayez.';
}

/** Ville de l'autre boutique renvoyée par le serveur (« …&shop=Aix-en-Provence »). */
function usedByFrom(url: string): string {
  const m = /[?&]shop=([^&#]+)/.exec(url)?.[1];
  try { return m ? decodeURIComponent(m.replace(/\+/g, ' ')) : ''; } catch { return ''; }
}

/**
 * onDone : « C'est bon » après la connexion (ex. revenir à l'accueil).
 * onAvailability : dit si la connexion Meta est possible sur ce serveur (sinon l'écran ne doit pas bloquer).
 */
export function NetworkCards({ onDone, onAvailability }: { onDone?: () => void; onAvailability?: (ready: boolean) => void } = {}) {
  const { connections, refreshConnections, business, team } = useApp();
  // Plusieurs boutiques : on écrit partout laquelle on connecte (« votre boutique d'Aubagne »).
  const many = (team?.shops.length ?? 0) > 1 && Boolean(business?.city);
  const here = many ? `votre boutique ${deVille(business?.city ?? '')}` : 'votre boutique';
  // Facebook se souvient des Pages déjà autorisées : pour en ajouter une, il faut passer par « Modifier les paramètres ».
  const hint = `Sur Facebook, cochez la Page de ${here}. Si Facebook affiche « Modifier les paramètres », touchez-le d'abord.`;
  // Juste après la connexion : on montre sur quelle Page et quel Instagram la boutique publiera.
  const [confirm, setConfirm] = useState(false);
  // Retour de Facebook en échec (adresse « …?status=error&reason=… ») : le message s'écrit à l'affichage.
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // null = on demande au serveur ; false = pas encore branché (« Bientôt disponible »).
  const [ready, setReady] = useState<boolean | null>(isBackendConfigured ? null : false);
  const [message, setMessage] = useState<{ tone: 'orange' | 'red' | 'green'; title: string; text?: string; retry?: boolean; help?: boolean } | null>(null);
  // Le compte gère plusieurs Pages : le commerçant choisit celle de sa boutique.
  const [choices, setChoices] = useState<MetaPageChoice[] | null>(null);
  const [choosing, setChoosing] = useState<string | null>(null);
  // Mini vidéo montrée avant la page Facebook : quel bouton toucher sur chaque écran.
  const [tutorial, setTutorial] = useState(false);
  // Aide pas à pas : Instagram professionnel + Page Facebook + les deux reliés.
  const [help, setHelp] = useState(false);
  // Question où l'aide commence : 1 = « Page Facebook » quand Facebook dit qu'il n'y a aucune Page.
  const helpStart = failure && /[?&]reason=no_page/.test(failure) ? 1 : 0;

  useEffect(() => {
    if (!isBackendConfigured) return;
    let alive = true;
    metaConfigured().then((ok) => { if (alive) { setReady(ok); onAvailability?.(ok); } });
    // Version web : on revient de la page Facebook avec le résultat dans l'adresse.
    const back = takeMetaReturn();
    if (back) handleResult(back).catch(() => {});
    return () => { alive = false; };
  }, []);

  /** Affiche le résultat de la connexion (« …?status=ok|error|choose&reason=… »). */
  async function handleResult(url: string) {
    await refreshConnections();
    if (url.includes('status=choose')) {
      const pages = await metaPendingPages();
      if (pages.length) setChoices(pages);
      else setMessage({ tone: 'red', title: "La connexion n'a pas abouti", text: 'Le choix a expiré. Réessayez.' });
    } else {
      if (url.includes('status=ok')) setConfirm(true);
      // Le texte est écrit à l'affichage : la boutique ouverte n'est pas toujours connue à ce moment-là.
      else setFailure(url);
    }
  }

  async function connect() {
    setMessage(null);
    setFailure(null);
    setConfirm(false);
    setBusy(true);
    try {
      const redirect = redirectUri();
      const url = await metaLoginUrl(redirect);
      if (RNPlatform.OS === 'web' && typeof window !== 'undefined') {
        // Même onglet : une fenêtre à part serait bloquée par le navigateur (Safari surtout).
        window.location.assign(url);
        return;
      }
      const res = await WebBrowser.openAuthSessionAsync(url, redirect);
      if (res.type === 'success') await handleResult(res.url);
      else await refreshConnections();
    } catch (e) {
      if (e instanceof NotConfiguredError) setReady(false);
      else setMessage({ tone: 'red', title: 'Nous avons besoin de votre attention', text: e instanceof FriendlyError ? e.message : 'Réessayez dans un instant.' });
    }
    setBusy(false);
  }

  async function pick(page: MetaPageChoice) {
    setChoosing(page.id);
    setMessage(null);
    try {
      const hasIg = await chooseMetaPage(page.id);
      await refreshConnections();
      setChoices(null);
      if (hasIg) setConfirm(true);
      else setMessage({ tone: 'orange', title: 'Facebook est connecté', text: "Cette Page n'a pas encore d'Instagram relié.", help: true });
    } catch (e) {
      // Page déjà prise par une autre boutique : on laisse la liste ouverte pour en choisir une autre.
      if (!(e instanceof FriendlyError && /déjà celle/.test(e.message))) setChoices(null);
      setMessage({ tone: 'red', title: 'Nous avons besoin de votre attention', text: e instanceof FriendlyError ? e.message : 'Réessayez dans un instant.' });
    } finally {
      setChoosing(null);
    }
  }

  if (choices) {
    return (
      <View style={{ gap: 12 }}>
        <Body style={{ fontWeight: '700' }} size={18}>Sur quelle Page publier ?</Body>
        <Body soft size={14}>{`Votre compte gère plusieurs Pages. Choisissez celle de ${here}.`}</Body>
        {message && <Notice {...message} />}
        {choices.map((p) => (
          <Card key={p.id} onPress={choosing || p.usedBy ? undefined : () => pick(p)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, opacity: p.usedBy ? 0.55 : 1 }}>
            <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: '#E7F0FD', alignItems: 'center', justifyContent: 'center' }}><FacebookIcon color="#1877F2" /></View>
            <View style={{ flex: 1 }}>
              <Body style={{ fontWeight: '700' }}>{p.name}</Body>
              <Body soft size={14}>{p.usedBy ? `Déjà la Page de votre boutique ${deVille(p.usedBy)}` : p.instagram ? `Instagram : ${p.instagram}` : 'Pas d\'Instagram relié'}</Body>
            </View>
            {choosing === p.id ? <Badge text="Un instant..." tone="green" /> : null}
          </Card>
        ))}
        <Button title="Annuler" kind="ghost" disabled={!!choosing} onPress={() => setChoices(null)} />
      </View>
    );
  }

  const row = (platform: Platform, label: string, icon: React.ReactNode, bg: string) => {
    const c = connections.find((x) => x.platform === platform);
    const connected = c?.status === 'connected';
    return (
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
        <View style={{ flex: 1 }}>
          <Body style={{ fontWeight: '700' }}>{label}</Body>
          <Body soft size={14}>{connected ? c?.accountName ?? 'Connecté' : c?.status === 'expired' ? 'À reconnecter' : 'Pas encore connecté'}</Body>
        </View>
        {connected ? <Badge text="Connecté" tone="green" /> : c?.status === 'expired' ? <Badge text="À reconnecter" tone="red" /> : null}
      </Card>
    );
  };

  const usedBy = failure ? usedByFrom(failure) : '';
  const shown = message ?? (failure ? {
    tone: 'red' as const,
    title: usedBy ? `Cette Page est déjà celle de votre boutique ${deVille(usedBy)}` : "La connexion n'a pas abouti",
    text: failureText(failure, here),
    retry: true,
    // Pas d'Instagram relié, pas de Page, ou raison inconnue : l'aide pas à pas explique quoi faire.
    help: !usedBy && !/[?&]reason=(expired|access_denied|denied)/.test(failure),
  } : null);

  const allConnected = ['instagram', 'facebook'].every((p) => connections.find((c) => c.platform === p)?.status === 'connected');
  const nameOf = (platform: Platform) => connections.find((c) => c.platform === platform && c.status === 'connected')?.accountName;

  if (confirm && (nameOf('facebook') || nameOf('instagram'))) {
    return (
      <View style={{ gap: 12 }}>
        <Card style={{ gap: 10, borderWidth: 1.5, borderColor: colors.green }}>
          <Body style={{ fontWeight: '700' }} size={18}>{`${here.charAt(0).toUpperCase()}${here.slice(1)} publiera sur :`}</Body>
          {nameOf('facebook') ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <FacebookIcon color="#1877F2" />
              <Body style={{ flex: 1 }}>{`Facebook : ${nameOf('facebook')}`}</Body>
            </View>
          ) : null}
          {nameOf('instagram') ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <InstagramIcon color="#C13584" />
              <Body style={{ flex: 1 }}>{`Instagram : ${nameOf('instagram')}`}</Body>
            </View>
          ) : null}
        </Card>
        <Button title="C'est bon" onPress={() => { setConfirm(false); onDone?.(); }} />
        <Button title="Ce n'est pas la bonne Page" kind="ghost" onPress={() => { setConfirm(false); setTutorial(true); }} />
        <MetaTutorial visible={tutorial} hint={many ? hint : undefined} onClose={() => setTutorial(false)} onGo={() => { setTutorial(false); connect(); }} />
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      {row('instagram', 'Instagram', <InstagramIcon color="#C13584" />, '#FCE8F1')}
      {row('facebook', 'Facebook', <FacebookIcon color="#1877F2" />, '#E7F0FD')}
      {!allConnected && ready === false && (
        <Notice tone="orange" title="Bientôt disponible" text="La connexion à Instagram et Facebook arrive très bientôt. Vos posts restent gardés dans « Mes posts » en attendant." />
      )}
      {!allConnected && ready !== false && !shown?.retry && (
        <Button title="Connecter Instagram et Facebook" kind="secondary" onPress={() => setTutorial(true)} loading={busy || ready === null} />
      )}
      {allConnected && ready !== false && (
        // Déjà connecté : sert à accepter de nouvelles autorisations ou à changer de Page.
        <Button title="Reconnecter" kind="ghost" onPress={() => setTutorial(true)} loading={busy} />
      )}
      {shown && <Notice tone={shown.tone} title={shown.title} text={shown.text} />}
      {shown?.help && <Button title={"Comment faire\u00A0? (3 étapes)"} kind="secondary" onPress={() => setHelp(true)} />}
      {shown?.retry && <Button title="Réessayer" onPress={() => setTutorial(true)} />}
      <MetaTutorial visible={tutorial} hint={many ? hint : undefined} onClose={() => setTutorial(false)} onGo={() => { setTutorial(false); connect(); }} />
      {!allConnected && ready !== false && !shown?.help && (
        <Button title={"Mon Instagram est-il prêt\u00A0?"} kind="ghost" onPress={() => setHelp(true)} />
      )}
      <InstagramHelp visible={help} start={helpStart} onClose={() => setHelp(false)} onDone={ready === false ? undefined : () => { setHelp(false); setTutorial(true); }} />
    </View>
  );
}

// Nécessaire pour terminer la redirection OAuth sur le web.
WebBrowser.maybeCompleteAuthSession();
