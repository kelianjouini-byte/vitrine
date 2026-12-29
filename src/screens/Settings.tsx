import React, { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, Switch, View } from 'react-native';
import { Body, Button, Card, Chevron, Chip, ClosedDaysPicker, Field, Fold, IconTile, Label, Notice, Title, BackButton } from '../components/ui';
import { BackIcon, ClockIcon, LockIcon, PeopleIcon, PersonIcon, PhoneIcon, PlusIcon, StoreIcon } from '../components/icons';
import { NetworkCards } from '../components/NetworkCards';
import { IdentityFields, type Identity } from '../components/IdentityFields';
import { colors } from '../lib/theme';
import { useApp } from '../lib/store';
import { subscriptionSummary } from '../lib/billing';
import { toneLabel, tradeLabel } from '../lib/business';
import { isBackendConfigured } from '../lib/config';
import { notificationsSupported } from '../lib/notifications';
import { nudgeHour } from '../lib/dailyNudge';
import { NUDGE_HOURS } from '../../supabase/functions/_shared/nudges';
import { accountState, FriendlyError, protectAccount, removeShop, saveBusinessRemote, signOut, type AccountState } from '../lib/api';
import { EmailPasswordForm } from '../components/AccountForms';
import { normalizePhone, phoneError } from '../lib/phone';
import { DeleteAccount } from '../components/DeleteAccount';

/** Pages légales publiques (public/confidentialite, public/conditions), servies par GitHub Pages. */
const LEGAL_SITE = 'https://vitrineappli.fr';

export function Settings() {
  const { business, prefs, setPrefs, back, go, saveBusiness, refreshConnections, isPatron, team, billing } = useApp();
  const b = business!;
  const people = team?.teamSize ?? 0;

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 48 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <BackButton onPress={back} />
        <Title size={26}>Réglages</Title>
      </View>

      <Label>Ma boutique</Label>
      <Card style={{ gap: 4 }}>
        <Body style={{ fontWeight: '700' }} size={18}>{b.businessName}</Body>
        <Body soft>{tradeLabel(b)} · {b.city} ({b.postalCode})</Body>
        <Body soft size={15}>Ton : {toneLabel(b.tone)}</Body>
      </Card>

      {isPatron && isBackendConfigured && (
        <>
          <Label>Mon équipe</Label>
          <Card onPress={() => go({ name: 'team' })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconTile size={44}><PersonIcon size={24} color={colors.green} /></IconTile>
            <View style={{ flex: 1, gap: 2 }}>
              <Body style={{ fontWeight: '700' }}>{people ? `${people + 1} personnes dans l'équipe` : 'Ajouter un employé'}</Body>
              <Body soft size={15}>Ils préparent, vous validez. Gratuit.</Body>
            </View>
            <Chevron />
          </Card>

          <Label>Mes boutiques</Label>
          <Shops />
        </>
      )}

      <Label>Mon compte</Label>
      <Account />

      {!isPatron && (
        <Body soft size={15}>L'abonnement, les réseaux et la carte d'identité de la boutique sont gérés par votre patron.</Body>
      )}

      {isPatron && <>
      <Label>Mon abonnement</Label>
      <Card onPress={() => go({ name: 'offers' })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Body style={{ fontWeight: '700' }}>Voir les offres</Body>
          <Body soft size={15}>{subscriptionSummary(billing)}</Body>
        </View>
        <Chevron />
      </Card>

      <Label>Parler de Vitrine</Label>
      <Card onPress={() => go({ name: 'referral' })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconTile size={44}><PeopleIcon size={24} color={colors.green} /></IconTile>
        <View style={{ flex: 1, gap: 2 }}>
          <Body style={{ fontWeight: '700' }}>Recommander Vitrine à un commerçant</Body>
          <Body soft size={15}>Votre code et un message tout prêt.</Body>
        </View>
        <Chevron />
      </Card>

      <Label>Mes réseaux</Label>
      <NetworkCards />

      {/* Le reste est replié : une ligne chacun, on ouvre seulement ce qu'on veut changer (Kelian, 29 déc. 2026). */}
      <Label>Plus de réglages</Label>
      <Fold icon={<StoreIcon size={22} color={colors.green} />} title="Ce que l'IA sait de ma boutique" summary="Produits, clients, points forts">
        <IdentityCard />
      </Fold>

      {!business?.mainBusinessId && (
        <Fold icon={<PhoneIcon size={22} color={colors.green} />} title="Mon téléphone" summary={b.phone || 'À ajouter'}>
          <PhoneCard />
        </Fold>
      )}
      </>}
      {!isPatron && <Label>Plus de réglages</Label>}

      <Fold icon={<ClockIcon size={22} color={colors.green} />} title="Mes rappels" summary={remindersSummary(prefs)}>
        <DailyNudge />
        <View style={{ height: 1, backgroundColor: 'rgba(36,51,43,0.08)' }} />
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Body style={{ flex: 1, fontWeight: '600' }}>Avant chaque fête</Body>
          <Switch value={prefs.enabled} onValueChange={(v) => setPrefs({ ...prefs, enabled: v })} trackColor={{ true: colors.green, false: '#C9D1CB' }} thumbColor="#fff" {...({ activeThumbColor: '#fff' } as object)} />
        </View>
        {prefs.enabled && (
          <>
            <Body soft size={15}>Combien de jours avant ?</Body>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {[3, 7, 14].map((n) => <Chip key={n} label={`${n} jours`} selected={prefs.daysBefore === n} onPress={() => setPrefs({ ...prefs, daysBefore: n })} />)}
            </View>
            <Body soft size={15}>À quelle heure ?</Body>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {[8, 9, 12, 18].map((h) => <Chip key={h} label={`${h}h`} selected={prefs.hour === h} onPress={() => setPrefs({ ...prefs, hour: h })} />)}
            </View>
          </>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Body style={{ flex: 1, fontWeight: '600' }}>Le lundi : 3 idées</Body>
          <Switch value={prefs.weeklyIdeas !== false} onValueChange={(v) => setPrefs({ ...prefs, weeklyIdeas: v })} trackColor={{ true: colors.green, false: '#C9D1CB' }} thumbColor="#fff" {...({ activeThumbColor: '#fff' } as object)} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Body style={{ flex: 1, fontWeight: '600' }}>L'idée du jour du planning</Body>
          <Switch value={prefs.planReminders !== false} onValueChange={(v) => setPrefs({ ...prefs, planReminders: v })} trackColor={{ true: colors.green, false: '#C9D1CB' }} thumbColor="#fff" {...({ activeThumbColor: '#fff' } as object)} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Body style={{ flex: 1, fontWeight: '600' }}>Le 1er du mois : mon bilan</Body>
          <Switch value={prefs.monthlyReport !== false} onValueChange={(v) => setPrefs({ ...prefs, monthlyReport: v })} trackColor={{ true: colors.green, false: '#C9D1CB' }} thumbColor="#fff" {...({ activeThumbColor: '#fff' } as object)} />
        </View>
        {people > 0 || !isPatron ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Body style={{ flex: 1, fontWeight: '600' }}>Sons des points</Body>
            <Switch value={prefs.sounds !== false} onValueChange={(v) => setPrefs({ ...prefs, sounds: v })} trackColor={{ true: colors.green, false: '#C9D1CB' }} thumbColor="#fff" {...({ activeThumbColor: '#fff' } as object)} accessibilityLabel="Sons des points" />
          </View>
        ) : null}
        {!notificationsSupported && <Notice tone="orange" title="Sur internet, les rappels n'arrivent pas encore" text="Ils arriveront avec l'application à installer sur votre téléphone." />}
      </Fold>

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Body style={{ fontWeight: '600' }}>Décorations de fêtes</Body>
          <Body soft size={15}>Noël, Pâques, Halloween...</Body>
        </View>
        <Switch value={prefs.seasonDecor !== false} onValueChange={(v) => setPrefs({ ...prefs, seasonDecor: v })} trackColor={{ true: colors.green, false: '#C9D1CB' }} thumbColor="#fff" {...({ activeThumbColor: '#fff' } as object)} accessibilityLabel="Décorations de fêtes" />
      </Card>

      <Fold icon={<LockIcon size={22} color={colors.green} />} title="Mes données" summary="Supprimer mon compte">
        <Body soft size={15}>Vos photos et vos textes vous appartiennent. Vous pouvez tout supprimer à tout moment.</Body>
        <DeleteAccount />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
          <Button title="Confidentialité" kind="ghost" onPress={() => Linking.openURL(`${LEGAL_SITE}/confidentialite/`)} />
          <Button title="Conditions d'utilisation" kind="ghost" onPress={() => Linking.openURL(`${LEGAL_SITE}/conditions/`)} />
        </View>
      </Fold>
    </ScrollView>
  );
}

/** Modifier ce que l'IA sait de la boutique (produits, ce qui la rend unique, clients). */
function IdentityCard() {
  const { business, saveBusiness } = useApp();
  const b = business!;
  const initial: Identity = { specialties: b.specialties ?? '', strengths: b.strengths ?? '', audience: b.audience ?? '', description: b.description ?? '', employeeCount: b.employeeCount };
  const [form, setForm] = useState<Identity>(initial);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const changed = (Object.keys(initial) as (keyof Identity)[]).some((k) => (form[k] ?? '').trim() !== (initial[k] ?? '').trim()) || form.employeeCount !== initial.employeeCount;

  async function submit() {
    setSaving(true);
    setStatus(null);
    const next = { ...b, ...Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v?.trim() || undefined])) };
    try {
      const id = await saveBusinessRemote(next);
      await saveBusiness({ ...next, id: id ?? next.id });
      setStatus({ ok: true, text: "C'est enregistré. L'IA en tient compte dès maintenant." });
    } catch (e) {
      setStatus({ ok: false, text: e instanceof FriendlyError ? e.message : "L'enregistrement a échoué. Réessayez." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ gap: 14 }}>
      <Body soft size={15}>Plus l'IA vous connaît, plus ses textes vous ressemblent.</Body>
      <IdentityFields value={form} onChange={(v) => { setForm(v); setStatus(null); }} />
      {status && <Notice tone={status.ok ? 'green' : 'red'} title={status.text} />}
      <Button title="Enregistrer" loading={saving} disabled={!changed} onPress={submit} />
    </View>
  );
}

/** Numéro du commerçant (obligatoire à l'inscription depuis le 17 déc. 2026) : vu seulement par l'équipe Vitrine, pour l'aider. */
function PhoneCard() {
  const { business, saveBusiness } = useApp();
  const b = business!;
  const [phone, setPhone] = useState(b.phone ?? '');
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const error = phoneError(phone);
  const changed = (normalizePhone(phone) ?? '') !== (b.phone ?? '');

  async function submit() {
    if (error) return;
    setSaving(true);
    setStatus(null);
    const next = { ...b, phone: normalizePhone(phone) ?? '' };
    try {
      const id = await saveBusinessRemote(next);
      await saveBusiness({ ...next, phone: next.phone || undefined, id: id ?? next.id });
      setPhone(next.phone);
      setStatus({ ok: true, text: "C'est enregistré." });
    } catch (e) {
      setStatus({ ok: false, text: e instanceof FriendlyError ? e.message : "L'enregistrement a échoué. Réessayez." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ gap: 14 }}>
      <Field label="Votre téléphone" value={phone} onChangeText={(v) => { setPhone(v); setStatus(null); }} placeholder="Ex. : 06 12 34 56 78" keyboardType="phone-pad" autoComplete="tel" error={phone.trim().length >= 10 ? error : ''} hint="Seule l'équipe Vitrine le voit, pour vous aider si besoin. Jamais publié." />
      {status && <Notice tone={status.ok ? 'green' : 'red'} title={status.text} />}
      <Button title="Enregistrer" loading={saving} disabled={!changed || Boolean(error) || !phone.trim()} onPress={submit} />
    </View>
  );
}

/**
 * Mon compte. Un compte « invité » (créé sans e-mail à l'inscription) est protégé en lui ajoutant un e-mail :
 * c'est le MÊME compte, rien n'est perdu. Sans e-mail, on ne propose pas de se déconnecter (le compte serait perdu).
 */
function Account() {
  const { resetAll } = useApp();
  const [state, setState] = useState<AccountState | null>(null);
  const [confirmOut, setConfirmOut] = useState(false);
  useEffect(() => { accountState().then(setState); }, []);

  if (!isBackendConfigured) {
    return <Notice tone="orange" title="Compte en ligne bientôt disponible" text="Pour l'instant, vos informations restent sur cet appareil." />;
  }
  if (!state) return null;

  if (state.kind === 'email') {
    return (
      <Card style={{ gap: 10 }}>
        <Body style={{ fontWeight: '700' }}>Votre compte est protégé</Body>
        <Body soft size={15}>Adresse : {state.email}. Avec elle et votre mot de passe, vous retrouvez votre boutique sur un autre téléphone.</Body>
        {!confirmOut ? (
          <Button title="Se déconnecter de ce téléphone" kind="ghost" onPress={() => setConfirmOut(true)} />
        ) : (
          <>
            <Body size={15}>Vitrine s'effacera de ce téléphone. Votre boutique et vos posts restent en sécurité : vous les retrouverez avec votre e-mail et votre mot de passe.</Body>
            <Button title="Oui, me déconnecter" kind="secondary" onPress={async () => { await signOut(); await resetAll(); }} />
            <Button title="Annuler" kind="ghost" onPress={() => setConfirmOut(false)} />
          </>
        )}
      </Card>
    );
  }

  return (
    <Card style={{ gap: 12, backgroundColor: 'rgba(252,239,217,0.75)' }}>
      <Body style={{ fontWeight: '700' }} size={18}>Protégez votre compte</Body>
      <EmailPasswordForm
        intro="Ajoutez votre e-mail et un mot de passe : si vous changez de téléphone, vous retrouverez votre boutique, vos posts et vos réseaux."
        submitLabel="Protéger mon compte"
        isNew
        onSubmit={async (email, password) => { await protectAccount(email, password); setState(await accountState()); }}
      />
    </Card>
  );
}

/** Les boutiques de l'entreprise : la principale, celles ajoutées (qu'on peut retirer), et « Ajouter une boutique ». */
function Shops() {
  const { team, go, refreshTeam, refreshBilling, business, switchShop } = useApp();
  const shops = team?.shops ?? (business ? [business] : []);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove(id: string) {
    setBusy(true);
    setError(null);
    try {
      if (business?.id === id && team?.companyId) await switchShop(team.companyId);
      await removeShop(id);
      await refreshTeam();
      await refreshBilling();
      setConfirm(null);
    } catch (e) {
      setError(e instanceof FriendlyError ? e.message : 'Réessayez dans un instant.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={{ gap: 4, paddingVertical: 8 }}>
      {shops.map((s, i) => (
        <View key={s.id ?? i} style={{ gap: 8, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: 'rgba(36,51,43,0.08)' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconTile size={40}><StoreIcon size={20} color={colors.green} /></IconTile>
            <View style={{ flex: 1 }}>
              <Body style={{ fontWeight: '700' }}>{s.businessName}</Body>
              <Body soft size={14}>{s.city}{!s.mainBusinessId && shops.length > 1 ? ' · boutique principale' : ''}</Body>
            </View>
            {s.mainBusinessId && confirm !== s.id && <Button title="Retirer" kind="ghost" onPress={() => setConfirm(s.id!)} />}
          </View>
          {confirm === s.id && (
            <View style={{ gap: 8 }}>
              <Body size={15}>Retirer {s.businessName} ({s.city}) ? Ses posts et ses réglages seront effacés, et elle ne sera plus facturée.</Body>
              <Button title="Oui, retirer cette boutique" kind="danger" loading={busy} onPress={() => remove(s.id!)} />
              <Button title="Annuler" kind="ghost" onPress={() => setConfirm(null)} />
            </View>
          )}
        </View>
      ))}
      {error && <Notice tone="red" title={error} />}
      <Pressable onPress={() => go({ name: 'shopAdd' })} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: 'rgba(36,51,43,0.08)' }}>
        <IconTile size={40}><PlusIcon size={20} color={colors.green} /></IconTile>
        <Body style={{ flex: 1, fontWeight: '700', color: colors.green }}>Ajouter une boutique</Body>
        <Chevron />
      </Pressable>
    </Card>
  );
}

/** « Le petit rappel du jour » : oui / non, heure du rappel, jours de fermeture. */
/** Résumé du volet « Mes rappels » quand il est fermé. */
function remindersSummary(prefs: ReturnType<typeof useApp>['prefs']): string {
  if (prefs.dailyNudge === false) return prefs.enabled ? 'Avant chaque fête' : 'Aucun rappel';
  return `Tous les jours à ${nudgeHour(prefs)} h`;
}

function DailyNudge() {
  const { business, prefs, setPrefs, saveBusiness, isPatron } = useApp();
  const b = business!;
  const on = prefs.dailyNudge !== false;
  const hour = nudgeHour(prefs);
  return (
    <>
      <View style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Body style={{ fontWeight: '600' }}>Me rappeler de publier</Body>
            <Body soft size={15}>Chaque jour ouvert, sauf si c'est déjà fait.</Body>
          </View>
          <Switch value={on} onValueChange={(v) => setPrefs({ ...prefs, dailyNudge: v })} trackColor={{ true: colors.green, false: '#C9D1CB' }} thumbColor="#fff" {...({ activeThumbColor: '#fff' } as object)} accessibilityLabel="Me rappeler de publier" />
        </View>
        {on && (
          <>
            <Body soft size={15}>À quelle heure ?</Body>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {NUDGE_HOURS.map((h) => <Chip key={h} label={`${h} h`} selected={hour === h} onPress={() => setPrefs({ ...prefs, nudgeHour: h })} />)}
            </View>
            {isPatron && (
              <>
                <Body soft size={15}>Jours de fermeture (pas de rappel)</Body>
                <ClosedDaysPicker value={b.closedDays ?? []} onChange={(next) => saveBusiness({ ...b, closedDays: next })} />
              </>
            )}
          </>
        )}
      </View>
    </>
  );
}
