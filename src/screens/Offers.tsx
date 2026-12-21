import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform as RNPlatform, Pressable, ScrollView, Text, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { BackButton, Badge, Body, Button, Card, Field, IconTile, Label, Notice, SecurePayment, Title } from '../components/ui';
import { StarIcon } from '../components/icons';
import { EmailPasswordForm } from '../components/AccountForms';
import { DeleteAccount } from '../components/DeleteAccount';
import { TrialReportCard } from '../components/TrialReportCard';
import { colors, fonts } from '../lib/theme';
import { useApp } from '../lib/store';
import { isBackendConfigured } from '../lib/config';
import {
  accountState, AccountNotProtectedError, billingPortalUrl, billingStatus, checkoutUrl, checkReferralCode,
  FriendlyError, NotConfiguredError, protectAccount, signOut, switchPlan, type AccountState,
} from '../lib/api';
import { AiTextsMeter } from '../components/AiTexts';
import {
  chooseLabel, daysLeft, euros, frenchDate, isBigTeam, isLiveStatus, offersFrom, offersToShow, offerTitle, statusText, teamOffer, TRIAL_DAYS, TRIAL_REPORT_DAYS_BEFORE, yearlySaving, type BillingStatus, type FounderOffer, type Offer, type PlanId,
} from '../lib/billing';
import { loadPendingCode, normalizeCode, REFEREE_DISCOUNT_CENTS, REFEREE_DISCOUNT_MONTHS } from '../lib/referral';

const SITE = 'https://vitrineappli.fr/app';

/** Adresse où Stripe renvoie le commerçant après le paiement. */
function returnUrl(): string {
  if (RNPlatform.OS === 'web' && typeof window !== 'undefined') {
    const base = window.location.pathname.replace(/[^/]*$/, ''); // « /app/ »
    return `${window.location.origin}${base}abonnement`;
  }
  return `${SITE}/abonnement`;
}

/** Ouvre une page Stripe : même onglet sur la version web, navigateur intégré dans l'appli. */
async function openStripe(url: string, onBack: () => void) {
  if (RNPlatform.OS === 'web' && typeof window !== 'undefined') {
    window.location.assign(url);
    return;
  }
  await WebBrowser.openBrowserAsync(url);
  onBack();
}

/**
 * Mon abonnement : les deux offres, l'essai gratuit de 15 jours, puis le paiement par Stripe.
 * blocked : l'essai est terminé sans abonnement. Cet écran est alors le seul de l'appli (avec « Supprimer mon compte »).
 */
export function Offers({ payment, blocked }: { payment?: 'ok' | 'annule'; blocked?: boolean }) {
  const { back, refreshBilling, business, resetAll } = useApp();
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [account, setAccount] = useState<AccountState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notReady, setNotReady] = useState(!isBackendConfigured);
  const [choice, setChoice] = useState<PlanId>('annual');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Code de parrainage (facultatif), tapé ici ou reçu par un lien « ?parrain=… ».
  const [code, setCode] = useState('');
  const [referral, setReferral] = useState<{ code: string; by: string } | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  useEffect(() => { loadPendingCode().then((c) => c && setCode(c)); }, []);

  /** Vérifie le code auprès du serveur. Renvoie le code bon, undefined s'il n'y en a pas, ou lève une erreur. */
  async function verifyCode(): Promise<string | undefined> {
    const c = normalizeCode(code);
    if (!c) { setReferral(null); return undefined; }
    if (referral?.code === c) return c;
    setChecking(true);
    setCodeError(null);
    try {
      const by = await checkReferralCode(c);
      setReferral({ code: c, by });
      setCode(c);
      return c;
    } catch (e) {
      setReferral(null);
      setCodeError(e instanceof FriendlyError ? e.message : 'Le code n\'a pas pu être vérifié. Réessayez.');
      throw new FriendlyError('Vérifiez le code de parrainage, ou effacez-le pour continuer sans.');
    } finally {
      setChecking(false);
    }
  }

  const refresh = useCallback(async () => {
    setLoadError(null);
    try {
      setAccount(await accountState());
      const s = await billingStatus();
      setStatus(s);
      // Offre fondateur disponible : elle est choisie d'avance. Plus de place : on revient à l'Annuel.
      setChoice((c) => (s.founder?.eligible ? (c === 'annual' ? 'founder' : c) : c === 'founder' ? 'annual' : c));
      if (!s.configured) setNotReady(true);
    } catch (e) {
      if (e instanceof NotConfiguredError) setNotReady(true);
      else setLoadError(e instanceof FriendlyError ? e.message : 'Réessayez dans un instant.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isBackendConfigured) { setLoading(false); return; }
    refresh();
  }, [refresh]);

  // Après le paiement, Stripe prévient le serveur en quelques secondes : on relit toutes les 3 s
  // jusqu'à voir l'abonnement (1 minute au plus). L'appli se débloque alors toute seule.
  const [waiting, setWaiting] = useState(payment === 'ok');
  const isLiveNow = Boolean(status?.subscription && isLiveStatus(status.subscription.status));
  useEffect(() => {
    if (!waiting) return;
    if (isLiveNow) { setWaiting(false); refreshBilling(); return; }
    let tries = 0;
    const t = setInterval(() => {
      tries += 1;
      refresh();
      if (tries >= 20) { clearInterval(t); setWaiting(false); refreshBilling(); }
    }, 3000);
    return () => clearInterval(t);
  }, [waiting, isLiveNow, refresh, refreshBilling]);

  async function run(fn: () => Promise<string>) {
    setBusy(true);
    setError(null);
    try {
      await openStripe(await fn(), refresh);
    } catch (e) {
      if (e instanceof AccountNotProtectedError) setAccount({ kind: 'guest' });
      else if (e instanceof NotConfiguredError) setNotReady(true);
      else {
        setError(e instanceof FriendlyError ? e.message : 'Réessayez dans un instant.');
        // Par exemple la dernière place fondateur vient d'être prise : on relit les offres.
        refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  const offers = offersFrom(status);
  const sub = status?.subscription ?? null;
  const live = sub && isLiveStatus(sub.status);
  const trialEnd = status?.trialEndsAt ?? null;
  const trialDays = trialEnd ? daysLeft(trialEnd) : null;
  const founder = status?.founder ?? null;
  const team = teamOffer(offers);
  // Vitrine Équipe se choisit comme les autres offres, présentée à part (« Une grande équipe ? »).
  const shown = offersToShow(offers, founder);
  const chosen = [...shown, ...(team ? [team] : [])].find((o) => o.id === choice) ?? shown[0];
  const bigTeam = isBigTeam(business?.employeeCount);

  /** Passer à Vitrine Équipe (ou en revenir) : même carte, Stripe ajuste au prorata. */
  async function changePlan(plan: PlanId) {
    setBusy(true);
    setError(null);
    try {
      await switchPlan(plan);
      await refresh();
      refreshBilling();
    } catch (e) {
      setError(e instanceof FriendlyError ? e.message : 'Le changement n\'a pas pu se faire. Réessayez dans un instant.');
    } finally {
      setBusy(false);
    }
  }
  const monthlyCents = offers.find((o) => o.id === 'monthly')?.priceCents ?? 3900;
  const annualCents = offers.find((o) => o.id === 'annual')?.priceCents ?? 0;

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 48 }}>
      {blocked ? (
        <View style={{ gap: 6 }}>
          <Title size={28}>Votre essai gratuit est terminé</Title>
          <Body soft>Choisissez une offre pour continuer à publier avec Vitrine. Votre boutique et vos posts sont gardés.</Body>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <BackButton onPress={back} />
          <Title size={26}>Mon abonnement</Title>
        </View>
      )}

      {payment === 'ok' && (isLiveNow
        ? <Notice tone="green" title="Merci, c'est enregistré !" text="Votre abonnement est en place. Vos factures se trouvent ici, dans « Gérer mon paiement »." />
        : waiting
          ? (
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <ActivityIndicator color={colors.green} />
              <Body style={{ flex: 1 }}>Paiement reçu. Nous activons votre abonnement, cela prend quelques secondes…</Body>
            </Card>
          )
          : <Notice tone="orange" title="Votre paiement est bien parti" text="L'activation prend un peu plus de temps que prévu. Fermez puis rouvrez Vitrine dans une minute. Si rien ne change, écrivez-nous à contact@vitrineappli.fr." />)}
      {payment === 'annule' && !live && <Notice tone="orange" title="Paiement annulé" text="Rien n'a été prélevé. Vous pouvez choisir une offre quand vous voulez." />}

      {loading ? (
        <View style={{ paddingVertical: 40, alignItems: 'center' }}><ActivityIndicator color={colors.green} size="large" /></View>
      ) : loadError ? (
        <>
          <Notice tone="red" title="Impossible de charger votre abonnement" text={loadError} />
          <Button title="Réessayer" kind="secondary" onPress={() => { setLoading(true); refresh(); }} />
        </>
      ) : status?.access === 'free' && !sub ? (
        // Accès offert à la main (compte de la famille, compte de test Meta…) : rien à payer, pas d'essai.
        <Card style={{ gap: 6, borderColor: colors.green }}>
          <Body style={{ fontWeight: '700' }} size={18}>Accès offert par Vitrine</Body>
          <Body soft size={15}>Vous n'avez rien à payer : toutes les fonctions sont ouvertes{status.shops && status.shops.length > 1 ? `, pour vos ${status.shops.length} boutiques` : ''}.</Body>
        </Card>
      ) : live && sub ? (
        <Card style={{ gap: 12 }}>
          {sub.plan === 'founder' && <FounderBadge number={sub.founderNumber ?? null} />}
          <Notice {...statusText(sub, offers)} />
          {sub.plan === 'founder' && (
            <Body soft size={15}>Sans engagement. Ce prix reste le vôtre tant que vous restez abonné. Si vous arrêtez puis revenez plus tard, le prix fondateur ne sera plus disponible.</Body>
          )}
          {sub.plan === 'annual' && sub.commitmentEndsAt && new Date(sub.commitmentEndsAt) > new Date() && (
            <Body soft size={15}>Engagement d'un an jusqu'au {frenchDate(sub.commitmentEndsAt)}. Ensuite, l'abonnement continue au même prix, mois par mois.</Body>
          )}
          {status?.shops && status.shops.length > 1 && <ShopLines billing={status} offers={offers} plan={sub.plan} />}
          <AiTextsMeter texts={status?.aiTexts} />
          {team && <SwitchTeam key={sub.plan} current={sub.plan} team={team} offers={offers} busy={busy} onSwitch={changePlan} shops={status?.shops?.length ?? 1} nowTotal={status?.monthlyTotalCents ?? null} />}
          <Button title="Gérer mon paiement" kind="secondary" loading={busy} onPress={() => run(() => billingPortalUrl(returnUrl()))} />
          <Body soft size={15}>Changer de carte bancaire, voir vos factures{sub.plan === 'monthly' ? ' ou arrêter votre abonnement' : ''}.</Body>
          {error && <Notice tone="red" title={error} />}
        </Card>
      ) : (
        <>
          {status && (trialDays === 0 || (trialDays ?? 99) <= TRIAL_REPORT_DAYS_BEFORE) && status.access !== 'free' && (
            <TrialReportCard billing={status} ended={trialDays === 0} />
          )}
          {!blocked && (
            <Card style={{ gap: 6, borderColor: colors.green }}>
              <Body style={{ fontWeight: '700' }} size={18}>{TRIAL_DAYS} jours offerts</Body>
              <Body soft size={15}>
                {trialEnd && trialDays ? `Encore ${trialDays} jour${trialDays > 1 ? 's' : ''} gratuit${trialDays > 1 ? 's' : ''}, jusqu'au ${frenchDate(trialEnd)}.` : trialEnd ? 'Votre essai gratuit est terminé.' : 'Pour les deux offres, sans carte bancaire.'}
              </Body>
            </Card>
          )}

          {/* Essai terminé : l'appli est en pause, le compteur de textes n'apporte rien ici. */}
          {!blocked && <AiTextsMeter texts={status?.aiTexts} />}

          <Label>Choisissez votre offre</Label>
          {shown.map((o) => (
            <OfferCard
              key={o.id} offer={o} selected={chosen.id === o.id} saving={o.id === 'annual' ? yearlySaving(offers) : 0}
              founder={o.id === 'founder' ? founder : null} normalCents={monthlyCents} onPress={() => setChoice(o.id)}
            />
          ))}
          <Body soft size={15}>Tout est compris : les textes écrits par l'IA, la publication sur Instagram et Facebook, les fêtes de votre métier, le planning et le bilan du mois.</Body>
          {founder?.eligible && annualCents ? (
            <Body soft size={15}>{`Une fois les places fondateur parties : ${euros(monthlyCents)} par mois sans engagement, ou ${euros(annualCents)} par mois avec un engagement d'un an.`}</Body>
          ) : null}
          {team && (
            <>
              <Label>Une grande équipe ?</Label>
              <OfferCard key={team.id} offer={team} selected={chosen.id === team.id} saving={0} normalCents={monthlyCents} normalTexts={offers.find((o) => o.id === 'monthly')?.aiTexts} advised={bigTeam} onPress={() => setChoice(team.id)} />
            </>
          )}

          {notReady ? (
            <Notice tone="orange" title="Le paiement en ligne arrive bientôt" text="Vous pouvez continuer à utiliser Vitrine en attendant. Vous pourrez choisir votre offre ici." />
          ) : account?.kind === 'guest' ? (
            <Card style={{ gap: 12 }}>
              <Body style={{ fontWeight: '700' }}>D'abord, protégez votre compte</Body>
              <EmailPasswordForm
                intro="Ajoutez votre e-mail et un mot de passe : l'e-mail sert à vous envoyer vos reçus, et les deux à retrouver votre boutique si vous changez de téléphone."
                submitLabel="Protéger mon compte"
                isNew
                onSubmit={async (email, password) => { await protectAccount(email, password); setAccount(await accountState()); }}
              />
            </Card>
          ) : (
            <>
              <Card style={{ gap: 10 }}>
                <Field
                  label="Code de parrainage (facultatif)"
                  value={code}
                  onChangeText={(t) => { setCode(t); if (normalizeCode(t) !== referral?.code) setReferral(null); setCodeError(null); }}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  placeholder="Par exemple MARIE-7K4Q9"
                  error={codeError ?? undefined}
                  hint="Un commerçant vous a donné son code ? Tapez-le ici."
                />
                {referral ? (
                  <>
                    <Notice tone="green" title={`Code de ${referral.by}`} text={`${euros(REFEREE_DISCOUNT_CENTS)} de moins pendant vos ${REFEREE_DISCOUNT_MONTHS} premiers mois.`} />
                    <View style={{ gap: 4 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Body soft size={15}>Les {REFEREE_DISCOUNT_MONTHS} premiers mois</Body>
                        <Body size={15} style={{ fontWeight: '700' }}>{euros(chosen.priceCents - REFEREE_DISCOUNT_CENTS)} par mois</Body>
                      </View>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Body soft size={15}>Ensuite</Body>
                        <Body size={15} style={{ fontWeight: '700' }}>{euros(chosen.priceCents)} par mois</Body>
                      </View>
                    </View>
                  </>
                ) : normalizeCode(code) ? (
                  <Button title="Vérifier le code" kind="secondary" loading={checking} onPress={() => { verifyCode().catch(() => {}); }} />
                ) : null}
              </Card>
              <Button title={chooseLabel(chosen)} loading={busy} onPress={() => run(async () => checkoutUrl(choice, returnUrl(), await verifyCode()))} />
              <SecurePayment />
              {trialEnd && trialDays ? <Body soft size={15} center>Vous ne payez rien avant le {frenchDate(trialEnd)}.</Body> : null}
              {error && <Notice tone="red" title={error} />}
            </>
          )}
        </>
      )}

      <Body soft size={15} center>TVA non applicable, art. 293 B du CGI.</Body>
      {blocked && <Button title="Se déconnecter de ce téléphone" kind="ghost" onPress={async () => { await signOut(); await resetAll(); }} />}
      {blocked && <DeleteAccount />}
      <Button title="Conditions d'utilisation" kind="ghost" onPress={() => Linking.openURL(`${SITE}/conditions/`)} />
    </ScrollView>
  );
}

function OfferCard({ offer, selected, saving, founder, normalCents, normalTexts = 150, advised, onPress }: {
  offer: Offer; selected: boolean; saving: number; founder?: FounderOffer | null; normalCents: number; normalTexts?: number; advised?: boolean; onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected }}>
      <Card style={{
        gap: 6, borderWidth: selected ? 2.5 : 1, borderColor: selected ? colors.green : 'rgba(36,51,43,0.12)',
        ...(founder ? { backgroundColor: 'rgba(252,239,217,0.75)' } : null),
      }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: selected ? colors.green : colors.textSoft, alignItems: 'center', justifyContent: 'center' }}>
            {selected && <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors.green }} />}
          </View>
          <Body style={{ fontWeight: '700', flex: 1 }} size={20}>{offerTitle(offer)}</Body>
        </View>
        {/* Badge sous le titre (plus à côté) : il ne déborde plus de la carte sur un petit téléphone. */}
        {(saving > 0 || founder || advised) && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingLeft: 34 }}>
            {saving > 0 && <Badge tone="orange" text={`${euros(saving)} d'économie par an`} />}
            {founder && <Badge tone="orange" text={`Réservée aux ${founder.places} premières boutiques`} />}
            {advised && <Badge tone="green" text="Conseillé pour votre équipe" />}
          </View>
        )}
        <Text style={{ fontFamily: fonts.title, fontSize: 32, fontWeight: '600', color: colors.text }}>
          {euros(offer.priceCents)}<Text style={{ fontFamily: fonts.body, fontSize: 17, fontWeight: '500', color: colors.textSoft }}> par mois</Text>
        </Text>
        {founder && normalCents > offer.priceCents && <Body soft size={15}>au lieu de {euros(normalCents)}</Body>}
        <Body soft size={15}>
          {founder
            ? 'Sans engagement. Ce prix reste le vôtre tant que vous restez abonné.'
            : offer.commitmentMonths ? `Engagement ${offer.commitmentMonths === 12 ? "d'un an" : `de ${offer.commitmentMonths} mois`}, payé chaque mois.` : 'Sans engagement. Vous arrêtez quand vous voulez.'}
        </Body>
        {offer.id === 'team' && <Body soft size={15}>{`Pour une grande boutique avec beaucoup d'employés : supérette, grande surface, franchise. La différence : ${offer.aiTexts} textes par mois au lieu de ${normalTexts}, pour que toute l'équipe puisse publier.`}</Body>}
        <Body size={15} style={{ fontWeight: '600' }}>{aiTextsLine(offer.aiTexts, offer.id === 'team')}</Body>
        {offer.extraShopCents > 0 && offer.id !== 'team' && <Body soft size={15}>Plusieurs boutiques : {euros(offer.extraShopCents)} par mois pour chaque boutique en plus.</Body>}
      </Card>
    </Pressable>
  );
}

/** « 150 textes écrits par l'IA chaque mois (environ 5 par jour). Jusqu'à 5 employés compris. » */
function aiTextsLine(n: number, bigTeam = false): string {
  // Offre normale : jusqu'à 5 employés (règle de Kelian). Vitrine Équipe : toute l'équipe.
  return `${n} textes écrits par l'IA chaque mois (environ ${Math.round(n / 30)} par jour). ${bigTeam ? 'Toute votre équipe est comprise.' : "Jusqu'à 5 employés compris."}`;
}

/**
 * Abonnement en cours : passer à Vitrine Équipe (plus de textes), ou en revenir au Mensuel.
 * Deux temps : le commerçant lit ce qui change, puis confirme.
 */
function SwitchTeam({ current, team, offers, busy, onSwitch, shops, nowTotal }: {
  current: string; team: Offer; offers: Offer[]; busy: boolean; onSwitch: (plan: PlanId) => void;
  /** Nombre de boutiques : avec plusieurs, on donne le vrai total (69 € + 19 € par boutique en plus). */
  shops: number; nowTotal: number | null;
}) {
  const [confirm, setConfirm] = useState(false);
  const monthly = offers.find((o) => o.id === 'monthly');
  const now = offers.find((o) => o.id === current);
  const extra = Math.max(0, shops - 1);
  const teamTotal = team.priceCents + team.extraShopCents * extra;
  const nowCents = nowTotal ?? (now ? now.priceCents + now.extraShopCents * extra : null);
  const teamPrice = extra
    ? `${euros(team.priceCents)} par mois pour la 1re boutique, + ${euros(team.extraShopCents)} pour chacune des autres, soit ${euros(teamTotal)} par mois pour vos ${shops} boutiques`
    : `${euros(team.priceCents)} par mois`;
  if (current === 'team') {
    if (!monthly) return null;
    return confirm ? (
      <View style={{ gap: 8 }}>
        <Body size={15}>Revenir au Mensuel : {euros(monthly.priceCents + monthly.extraShopCents * extra)} par mois{extra ? ` pour vos ${shops} boutiques` : ''}, {monthly.aiTexts} textes écrits par l'IA chaque mois. Le changement est immédiat, Stripe ajuste au prorata.</Body>
        <Button title="Oui, revenir au Mensuel" kind="secondary" loading={busy} onPress={() => onSwitch('monthly')} />
        <Button title="Non, garder Vitrine Équipe" kind="ghost" onPress={() => setConfirm(false)} />
      </View>
    ) : <Button title="Revenir à l'offre Mensuel" kind="ghost" onPress={() => setConfirm(true)} />;
  }
  return (
    <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: 'rgba(36,51,43,0.1)', paddingTop: 12 }}>
      <Body style={{ fontWeight: '700' }}>Besoin de plus de textes ?</Body>
      <Body soft size={15}>{team.name} : {teamPrice}, sans engagement. {aiTextsLine(team.aiTexts)}</Body>
      {confirm ? (
        <>
          <Body size={15}>
            Votre abonnement passe à {euros(teamTotal)} par mois{nowCents ? ` au lieu de ${euros(nowCents)}` : ''}, tout de suite, avec la même carte. Stripe ajuste au prorata.
            {current === 'founder' ? " Attention : vous quittez l'offre fondateur et ne pourrez pas la reprendre." : ''}
            {current === 'annual' ? " Votre engagement d'un an s'arrête : Vitrine Équipe est sans engagement." : ''}
          </Body>
          <Button title={`Oui, passer à ${team.name}`} loading={busy} onPress={() => onSwitch('team')} />
          <Button title="Non, garder mon offre" kind="ghost" onPress={() => setConfirm(false)} />
        </>
      ) : <Button title={`Passer à ${team.name}`} kind="secondary" onPress={() => setConfirm(true)} />}
    </View>
  );
}

/** Après le paiement : « Boutique fondatrice n°7 ». */
function FounderBadge({ number }: { number: number | null }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <IconTile size={44} tone="orange"><StarIcon size={22} color={colors.orangeText} /></IconTile>
      <View style={{ flex: 1 }}>
        <Body style={{ fontWeight: '700' }} size={18}>{number ? `Boutique fondatrice n°${number}` : 'Boutique fondatrice'}</Body>
        <Body soft size={15}>Merci d'être parmi les premières.</Body>
      </View>
    </View>
  );
}

/** Le détail du prix quand l'entreprise a plusieurs boutiques : une ligne par boutique, puis le total. */
function ShopLines({ billing, offers, plan }: { billing: BillingStatus; offers: Offer[]; plan: string }) {
  const offer = offers.find((o) => o.id === plan);
  if (!offer || !billing.shops) return null;
  const total = billing.monthlyTotalCents ?? offer.priceCents + offer.extraShopCents * (billing.shops.length - 1);
  return (
    <View style={{ gap: 6 }}>
      {billing.shops.map((s, i) => (
        <View key={s.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
          <Body soft size={15} style={{ flex: 1 }}>{s.name}</Body>
          <Body size={15}>{euros(i ? offer.extraShopCents : offer.priceCents)}</Body>
        </View>
      ))}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: 'rgba(36,51,43,0.1)', paddingTop: 6 }}>
        <Body style={{ fontWeight: '700' }}>Total par mois</Body>
        <Body style={{ fontWeight: '700' }}>{euros(total)}</Body>
      </View>
    </View>
  );
}
