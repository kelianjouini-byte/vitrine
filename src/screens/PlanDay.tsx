import React, { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { BackButton, Badge, Body, Button, Card, Chip, IconTile, Label, Notice, PostThumb, Title, unconnectedPlatforms } from '../components/ui';
import { BulbIcon, CameraIcon, ClockIcon, RefreshIcon, StoryIcon } from '../components/icons';
import { colors } from '../lib/theme';
import { useApp } from '../lib/store';
import { upcomingEvents, upcomingHolidays, usefulDates } from '../lib/events';
import { HolidayCard } from '../components/HolidayCard';
import { isBackendConfigured } from '../lib/config';
import { approvePost, FriendlyError, NotConfiguredError, publishPost, publishReel, setAutoPublish, submitPost, unplanPost } from '../lib/api';
import { PublishModeChoice } from '../components/SchedulePicker';
import { unlockSounds } from '../lib/sfx';
import { notificationsSupported } from '../lib/notifications';
import { announceDate, buildWeek, dayKey, dayLabel, DAY_NAMES, holidayAnswer, holidayNote, hourLabel, parseDayKey, postsOfDay, statusAfterPublish, weekday, weekStart, type DayKind } from '../lib/planning';
import { KIND_BADGE } from './Planning';
import type { Post, PublicationResult } from '../lib/types';

/** Un jour du planning : le conseil de Vitrine, ou le post préparé à l'avance. */
export function PlanDay({ day: key }: { day: string }) {
  const { business, posts, prefs, planChoices, setDayChoice, go, back, upsertPost, saveBusiness, canPublish, isPatron, team, refreshTeam, connections } = useApp();
  const b = business!;
  const date = parseDayKey(key);
  const day = useMemo(() => buildWeek(b, weekStart(date), planChoices, upcomingEvents(b, weekStart(date), 2, b.postalCode), upcomingHolidays(weekStart(date), 2, b.postalCode), usefulDates(weekStart(date), 2, b.postalCode)).find((d) => d.key === key)!, [b, key, planChoices]);
  const today = dayKey(new Date());
  const isToday = key === today;
  const past = key < today;
  const mine = postsOfDay(posts, key);
  const ready = mine.find((p) => p.status === 'scheduled');
  const done = mine.filter((p) => p.status !== 'scheduled');
  const [publishing, setPublishing] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Programmé pour plus tard : « Publier maintenant » demande une confirmation (on l'a pris pour « valider »).
  const [confirmNow, setConfirmNow] = useState(false);

  const choice = planChoices[key] ?? {};
  const choose = (kind: DayKind) => setDayChoice(key, { kind: kind === day.advice ? undefined : kind, shift: choice.shift });
  const otherIdea = () => setDayChoice(key, { ...choice, shift: (choice.shift ?? 0) + 1 });
  // L'heure du post programmé (choisie en programmant), sinon celle des rappels.
  const readyAt = ready?.scheduledFor ? new Date(ready.scheduledFor) : null;
  const when = `${DAY_NAMES[weekday(date)]} à ${readyAt ? hourLabel(readyAt) : `${prefs.hour} h`}`;

  /** Employé : le post préparé part chez le patron, qui le publie. */
  async function sendReady(p: Post) {
    unlockSounds();
    setPublishing(true);
    setError(null);
    try {
      if (!isBackendConfigured) throw new NotConfiguredError('serveur');
      if (!p.imagePaths?.length) throw new FriendlyError("Les photos de ce post ne sont plus disponibles. Préparez-le à nouveau.");
      const idempotencyKey = p.idempotencyKey ?? Crypto.randomUUID();
      await submitPost({ postId: p.id, caption: p.caption, hashtags: p.hashtags, platforms: p.platforms, imagePaths: p.imagePaths, idempotencyKey });
      upsertPost({ ...p, idempotencyKey, status: 'awaiting_approval', reviewState: 'pending', reviewNote: null });
      refreshTeam();
      go({ name: 'published', postId: p.id });
    } catch (e) {
      setError(e instanceof NotConfiguredError ? "L'envoi au patron n'est pas encore activé sur le serveur." : e instanceof FriendlyError ? e.message : "Le post n'a pas pu être envoyé. Réessayez.");
    } finally {
      setPublishing(false);
    }
  }

  /** Changer d'avis : « Il part tout seul » ou « Je le publie moi-même », jusqu'à l'heure prévue. */
  async function switchMode(p: Post, auto: boolean) {
    if (!!p.autoPublish === auto) return;
    setSwitching(true);
    setError(null);
    try {
      await setAutoPublish(p.id, auto);
      upsertPost({ ...p, autoPublish: auto, autoError: null });
    } catch (e) {
      setError(e instanceof FriendlyError ? e.message : "Le changement n'a pas pu être enregistré. Vérifiez votre connexion et réessayez.");
    } finally {
      setSwitching(false);
    }
  }

  async function publishReady(p: Post, early = false) {
    if (!canPublish) return sendReady(p);
    setPublishing(true);
    setError(null);
    let publications: PublicationResult[];
    try {
      if (!isBackendConfigured) throw new NotConfiguredError('meta');
      const key = p.idempotencyKey ?? Crypto.randomUUID();
      if (p.reviewState === 'approved') {
        // Post d'un employé programmé par le patron : ses photos (ou sa vidéo) sont déjà sur le serveur.
        publications = (await approvePost(p.id, p.caption, p.hashtags)).publications;
      } else if (p.mediaType === 'video') {
        if (!p.videoPath) throw new FriendlyError("La vidéo de ce Reel n'est plus disponible. Préparez-le à nouveau.");
        publications = await publishReel({ postId: p.id, caption: p.caption, hashtags: p.hashtags, platforms: p.platforms, videoPath: p.videoPath, coverPath: p.coverPath ?? null, idempotencyKey: key, publishEarly: early });
      } else {
        if (!p.imagePaths?.length) throw new FriendlyError("Les photos de ce post ne sont plus disponibles. Préparez-le à nouveau.");
        publications = await publishPost({ postId: p.id, caption: p.caption, hashtags: p.hashtags, platforms: p.platforms, imagePaths: p.imagePaths, idempotencyKey: key, publishEarly: early });
      }
    } catch (e) {
      // Déjà en train de partir tout seul : on ne le renvoie pas, on ne dit pas « raté ».
      if (e instanceof FriendlyError && /déjà en cours/.test(e.message)) {
        setPublishing(false);
        setError('Il est déjà en train de partir. Revenez dans quelques minutes.');
        return;
      }
      const notConfigured = e instanceof NotConfiguredError;
      publications = p.platforms.map((platform) => ({
        platform,
        status: notConfigured ? 'not_configured' : 'failed',
        error: notConfigured ? null : e instanceof FriendlyError ? e.message : 'La publication a échoué.',
      }));
    }
    const status = statusAfterPublish(publications);
    const ok = status === 'published' || status === 'partially_published';
    if (status === 'draft') {
      // Publication pas encore branchée : le post reste prévu, on le dit honnêtement.
      setPublishing(false);
      setError("La publication sur Instagram et Facebook n'est pas encore branchée. Votre post reste prêt dans le planning.");
      return;
    }
    upsertPost({ ...p, status, publications, publishedAt: ok ? new Date().toISOString() : null });
    setPublishing(false);
    go({ name: 'published', postId: p.id });
  }

  const unplan = (p: Post) => {
    upsertPost({ ...p, status: 'draft', scheduledFor: null, autoPublish: false, autoError: null });
    // Retiré aussi sur le serveur : il ne revient pas sur un autre téléphone.
    if (canPublish && (p.plannedOnServer || p.reviewState === 'approved')) unplanPost(p.id).catch(() => {});
  };

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <BackButton onPress={back} />
      <Title size={24} style={{ flex: 1 }}>{isToday ? `Aujourd'hui, ${dayLabel(date).toLowerCase()}` : dayLabel(date)}</Title>
    </View>
  );

  // Vacances, pont, changement d'heure... : une petite carte pour s'en souvenir.
  const datesInfo = day.dates.length > 0 && (
    <Card style={{ gap: 8 }}>
      {day.dates.map((e) => (
        <View key={e.id} style={{ gap: 2 }}>
          <Body style={{ fontWeight: '700' }}>{e.name}</Body>
          <Body soft size={15}>{e.description}</Body>
        </View>
      ))}
    </Card>
  );

  const dayName = isToday ? "aujourd'hui" : DAY_NAMES[weekday(date)].toLowerCase();
  const reel = ready?.mediaType === 'video';
  const what = reel ? 'votre Reel' : 'votre post';
  // Le bouton du jour venu : un employé envoie au patron, le patron publie.
  const press = canPublish ? (isToday ? 'Publier maintenant' : 'Publier') : 'Envoyer au patron';
  const honest = (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <ClockIcon size={20} color={colors.green} />
      <Body size={15} style={{ flex: 1 }}>
        {isToday
          ? `C'est le jour : il ne reste qu'à appuyer sur « ${press} ».`
          : notificationsSupported
            ? `${when}, Vitrine vous enverra un rappel. Vous n'aurez qu'à appuyer sur « ${press} ».`
            : `Ouvrez Vitrine ${dayName} : ${what} vous attendra sur l'accueil. Vous n'aurez qu'à appuyer sur « ${press} ».`}
      </Body>
    </View>
  );

  const hasPost = day.kind === 'post' || day.kind === 'both';
  const hasStory = day.kind === 'story' || day.kind === 'both';
  const storyDone = done.some((p) => p.kind === 'story');
  // La story se fait le jour même : un bouton aujourd'hui, sinon on explique.
  const storyPart = isToday ? (
    <Button title="Faire ma story" icon={<StoryIcon size={22} />} style={{ minHeight: 64 }} kind={day.kind === 'both' ? 'secondary' : 'primary'} onPress={() => go({ name: 'story' })} />
  ) : (
    <Notice tone="green" title="Une story se fait le jour même"
      text={notificationsSupported ? `C'est fait pour être sur le vif. ${when}, Vitrine vous enverra l'idée.` : 'C\'est fait pour être sur le vif. Revenez ce jour-là : le bouton pour la faire sera ici.'} />
  );

  // Un post est déjà préparé pour ce jour.
  const notConnected = !!ready && canPublish && unconnectedPlatforms(ready.platforms, connections).length > 0;
  // Le choix « tout seul / moi-même » se change tant que l'heure n'est pas passée (post rangé sur le serveur).
  const canSwitch = !!ready && canPublish && isBackendConfigured && (!!ready.plannedOnServer || ready.reviewState === 'approved') && ready.kind !== 'story';
  const beforeTime = !!readyAt && readyAt.getTime() > Date.now() + 60_000;
  // « Tout seul » et l'heure est arrivée : le serveur s'en occupe (toutes les 5 minutes).
  const leaving = !!ready?.autoPublish && !beforeTime;
  if (ready) {
    return (
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40 }}>
        {header}
        {datesInfo}
        <Card style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Badge text={reel ? 'Reel' : 'Post'} tone="green" />
            <Badge text={ready.autoError ? 'Pas parti' : ready.autoPublish ? 'Part tout seul' : 'Programmé'} tone={ready.autoError ? 'orange' : 'green'} />
          </View>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <PostThumb post={ready} width={96} height={120} />
            <View style={{ flex: 1, gap: 6 }}>
              <Body size={15}>{ready.caption.length > 100 ? `${ready.caption.slice(0, 100).trim()}...` : ready.caption}</Body>
            </View>
          </View>
        </Card>
        {ready.autoError && (
          <Notice tone="orange" title={reel ? "Votre Reel n'est pas parti" : "Votre post n'est pas parti"} text={ready.autoError} />
        )}
        {leaving ? (
          <Notice tone="green" title="Il est en train de partir" text="Revenez dans quelques minutes." />
        ) : ready.autoError ? null : canSwitch && beforeTime && !notConnected ? (
          <Card style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <ClockIcon size={20} color={colors.green} />
              <Body style={{ fontWeight: '700' }}>{when}</Body>
            </View>
            <PublishModeChoice value={!!ready.autoPublish} onChange={(auto) => switchMode(ready, auto)} disabled={switching || publishing} />
          </Card>
        ) : !(isToday && notConnected) && <Card style={{ gap: 10 }}>{honest}</Card>}
        {error && <Notice tone="orange" title="Pas encore possible" text={error} />}
        {notConnected ? (
          <>
            <Notice tone="orange" title="Instagram et Facebook ne sont pas encore connectés"
              text={!isPatron ? `${reel ? 'Votre Reel' : 'Votre post'} reste programmé en attendant.` : isToday ? `Connectez-les, puis revenez ici pour publier. ${reel ? 'Votre Reel' : 'Votre post'} reste programmé en attendant.` : `Connectez-les avant le jour prévu : ${what} reste programmé en attendant.`} />
            {isPatron
              ? <Button title="Connecter mes réseaux" onPress={() => go({ name: 'connect' })} style={{ minHeight: 64 }} />
              : <Body soft size={15} center>{`C'est ${team?.ownerFirstName || 'votre patron'} qui connecte Instagram et Facebook.`}</Body>}
          </>
        ) : (
          !leaving && (canPublish && beforeTime && !ready.autoError ? (
            confirmNow ? (
              <Card style={{ gap: 10 }}>
                <Body style={{ fontWeight: '700' }} center>{`Le publier tout de suite, au lieu de ${readyAt ? hourLabel(readyAt) : 'l\'heure prévue'} ?`}</Body>
                <Button title="Oui, maintenant" onPress={() => { setConfirmNow(false); publishReady(ready, true); }} loading={publishing} disabled={switching} style={{ minHeight: 60 }} />
                <Button title="Non, à l'heure prévue" kind="ghost" onPress={() => setConfirmNow(false)} disabled={publishing} />
              </Card>
            ) : (
              <Button title="Publier maintenant" kind={ready.autoPublish ? 'ghost' : 'secondary'} onPress={() => setConfirmNow(true)} loading={publishing} disabled={switching} />
            )
          ) : <Button title={canPublish ? 'Publier maintenant' : 'Envoyer au patron'} kind="primary" onPress={() => publishReady(ready)} loading={publishing} disabled={switching} style={{ minHeight: 64 }} />)
        )}
        {!leaving && <Button title="Retirer du planning" kind="ghost" onPress={() => unplan(ready)} disabled={publishing || switching} />}
        <Body soft size={15} center>Le post retiré reste dans « Mes posts ».</Body>
        {day.kind === 'both' && !storyDone && (
          <>
            <Label>Et la story du jour</Label>
            {day.storyIdea && <Body>{day.storyIdea.photo}</Body>}
            {storyPart}
          </>
        )}
      </ScrollView>
    );
  }

  const idea = day.idea;
  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 40 }}>
      {header}
      {datesInfo}

      {done.length > 0 && (
        <>
          <Label>Publié ce jour-là</Label>
          {done.map((p) => (
            <Card key={p.id} onPress={() => go({ name: 'published', postId: p.id })} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <PostThumb post={p} width={56} height={70} />
              <Body size={15} style={{ flex: 1 }}>{p.kind === 'story' ? 'Votre story' : p.caption.split('\n')[0].slice(0, 60)}</Body>
              <Badge text="Publié" tone="green" />
            </Card>
          ))}
        </>
      )}

      {!past && (day.holiday ?? day.announce) && (
        <HolidayCard business={b} holiday={(day.holiday ?? day.announce)!} onSave={saveBusiness}
          announceLabel={dayLabel(announceDate(b, (day.holiday ?? day.announce)!)).toLowerCase()} />
      )}

      {past ? (
        done.length === 0 && <Body soft>Ce jour est passé. Regardez les jours qui viennent pour préparer vos prochains posts.</Body>
      ) : (
        <>
          <Card style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <IconTile size={44}><BulbIcon size={24} color={colors.green} /></IconTile>
              <View style={{ gap: 4, flex: 1 }}>
                <Label>Le conseil de Vitrine</Label>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  <Badge text={KIND_BADGE[day.kind].text} tone={KIND_BADGE[day.kind].tone} />
                  {day.occasion && <Badge text={day.occasion.name} tone="orange" />}
                </View>
              </View>
            </View>
            {day.kind === 'rest' ? (
              <Body soft>{day.holiday && holidayAnswer(b, day.holiday)?.open === false ? 'Jour férié : la boutique est fermée. Vos clients sont prévenus avec le post de la veille.' : day.closed ? 'La boutique est fermée : profitez-en pour souffler.' : 'Une journée sans publier, c\'est très bien aussi. Vos clients ne veulent pas un post tous les jours.'}</Body>
            ) : idea ? (
              <>
                {day.kind === 'both' && <Label>Le post</Label>}
                <Title size={21}>{idea.title}</Title>
                <Body>{idea.photo}</Body>
                <Body soft size={15}>{idea.why}</Body>
              </>
            ) : null}
            {day.kind === 'both' && day.storyIdea && (
              <View style={{ gap: 6, marginTop: 6 }}>
                <Label>La story</Label>
                <Title size={19}>{day.storyIdea.title}</Title>
                <Body>{day.storyIdea.photo}</Body>
              </View>
            )}
          </Card>

          <Label>Vous préférez ?</Label>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {(['post', 'story', 'both', 'rest'] as DayKind[]).map((k) => (
              <Chip key={k} label={KIND_BADGE[k].text} selected={day.kind === k} onPress={() => choose(k)} />
            ))}
          </View>

          {hasPost && (
            <Button title={isToday ? 'Faire mon post' : 'Programmer un post'} icon={<CameraIcon size={22} />} style={{ minHeight: 64 }}
              onPress={() => go({ name: 'create', idea: idea ?? undefined, occasionId: day.occasion?.id, plannedFor: isToday ? undefined : key, note: day.announce ? holidayNote(b, day.announce) : undefined })} />
          )}
          {hasStory && !storyDone && storyPart}
          {day.kind !== 'rest' && !day.feteDay && !day.announce && (
            <Button title="Une autre idée" kind="secondary" icon={<RefreshIcon size={18} color={colors.green} />} onPress={otherIdea} />
          )}
          {hasPost && !isToday && (
            <Body soft size={15}>{canPublish && isBackendConfigured
              ? "Vous prenez la photo, l'IA écrit le texte, et le post est rangé dans ce jour. Le jour venu, il part tout seul ou en un appui : c'est vous qui choisissez."
              : "Vous prenez la photo, l'IA écrit le texte, et le post est rangé dans ce jour. Le jour venu, il ne reste qu'à appuyer sur « Publier »."}</Body>
          )}
        </>
      )}
    </ScrollView>
  );
}
