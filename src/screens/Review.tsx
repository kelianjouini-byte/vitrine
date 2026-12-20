import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, TextInput, View } from 'react-native';
import { BackButton, Badge, Body, Button, Card, Field, IconTile, Notice, Title } from '../components/ui';
import { CheckIcon, PencilIcon, PersonIcon, VideoIcon } from '../components/icons';
import { colors, fonts } from '../lib/theme';
import { useApp } from '../lib/store';
import { approvePost, FriendlyError, NotConfiguredError, pendingPosts, rejectPost, type ApprovePoints } from '../lib/api';
import { PointsScene } from '../components/PointsScene';
import { unlockSounds } from '../lib/sfx';
import { deVille, type PendingPost } from '../lib/team';

/** Les posts préparés par les employés : le patron publie, modifie le texte, ou refuse avec un petit mot. */
export function Review() {
  const { back, refreshTeam, prefs } = useApp();
  // Le patron vient de publier le post d'un employé : les points de cette personne et de l'équipe montent.
  const [celebrate, setCelebrate] = useState<ApprovePoints | null>(null);
  const [posts, setPosts] = useState<PendingPost[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ title: string; text?: string; tone: 'green' | 'orange' | 'red' } | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setPosts(await pendingPosts());
    } catch (e) {
      setError(e instanceof NotConfiguredError ? "La validation n'est pas encore activée sur le serveur." : e instanceof FriendlyError ? e.message : 'Réessayez dans un instant.');
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  // En quittant, l'accueil remet à jour le nombre de posts à valider.
  useEffect(() => () => { refreshTeam(); }, [refreshTeam]);

  const removeFromList = (id: string) => setPosts((l) => (l ? l.filter((p) => p.id !== id) : l));

  if (celebrate) {
    return (
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingTop: 48, paddingBottom: 48 }}>
        <PointsScene
          who={{ name: celebrate.by }}
          before={celebrate.mine - celebrate.gained}
          gained={celebrate.gained}
          goal={celebrate.goal}
          sound={prefs.sounds !== false}
          header={(
            <View style={{ alignItems: 'center', gap: 12 }}>
              <View style={{ width: 92, height: 92, borderRadius: 46, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 68, height: 68, borderRadius: 34, backgroundColor: colors.greenDark, alignItems: 'center', justifyContent: 'center' }}>
                  <CheckIcon size={36} />
                </View>
              </View>
              <Title size={28} style={{ textAlign: 'center' }}>C'est publié !</Title>
              <Body soft center>{`Le post de ${celebrate.by} est en ligne. ${celebrate.gained ? `+${celebrate.gained} points pour ${celebrate.by} et pour l'équipe.` : ''}`}</Body>
            </View>
          )}
          footer={<Button title={posts && posts.length ? 'Voir le post suivant' : 'Continuer'} onPress={() => setCelebrate(null)} style={{ minHeight: 60, marginTop: 8 }} />}
        />
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <BackButton onPress={back} />
        <Title size={26} style={{ flex: 1 }}>{posts && posts.length > 1 ? `${posts.length} posts à valider` : 'Post à valider'}</Title>
      </View>

      {done && <Notice tone={done.tone} title={done.title} text={done.text} />}
      {error && <Notice tone="red" title="Les posts n'ont pas pu être chargés" text={error} />}
      {error && <Button title="Réessayer" kind="secondary" onPress={load} />}
      {!posts && !error && <ActivityIndicator color={colors.green} style={{ marginTop: 40 }} />}
      {posts && !posts.length && (
        <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 28 }}>
          <IconTile size={56}><CheckIcon size={26} color={colors.green} /></IconTile>
          <Body style={{ fontWeight: '700' }} center>Tout est validé</Body>
          <Body soft center size={15}>Quand un employé vous enverra un post, il apparaîtra ici.</Body>
        </Card>
      )}
      {posts?.map((p) => (
        <ReviewCard
          key={p.id}
          post={p}
          onDone={(result, points) => { setDone(result); removeFromList(p.id); if (points?.gained) setCelebrate(points); }}
        />
      ))}
    </ScrollView>
  );
}

function ReviewCard({ post, onDone }: { post: PendingPost; onDone: (r: { title: string; text?: string; tone: 'green' | 'orange' | 'red' }, points?: ApprovePoints | null) => void }) {
  const { team, switchShop, go } = useApp();
  // Plusieurs boutiques : on dit clairement pour laquelle est ce post (et sur quels comptes il partira).
  const shop = (team?.shops.length ?? 0) > 1 ? team?.shops.find((s) => s.id === post.shopId) : undefined;
  const place = shop?.city ? `boutique ${deVille(shop.city)}` : null;
  // Publication impossible parce que les réseaux de CETTE boutique ne sont pas connectés.
  const [notConnected, setNotConnected] = useState(false);
  const [caption, setCaption] = useState(post.caption);
  const [editing, setEditing] = useState(false);
  const [refusing, setRefusing] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'publish' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const story = post.kind === 'story';

  async function publish() {
    setBusy('publish');
    setError(null);
    unlockSounds();
    try {
      const { publications: pubs, points } = await approvePost(post.id, story ? undefined : caption.trim());
      const ok = pubs.filter((x) => x.status === 'published').length;
      if (!ok) {
        const err = pubs.find((x) => x.error)?.error ?? "La publication n'a pas pu partir. Le post reste à valider.";
        const missing = /pas connecté|n'est pas connecté|not connected/i.test(err);
        setNotConnected(missing && Boolean(place));
        setError(missing && place ? `Le post n'est pas parti : l'Instagram et le Facebook de la ${place} ne sont pas encore connectés.` : err);
        return;
      }
      onDone(ok === pubs.length
        ? { tone: 'green', title: `Publié ! Le post de ${post.by} est en ligne.` }
        : { tone: 'orange', title: 'Publié en partie', text: pubs.filter((x) => x.status !== 'published').map((x) => x.error).filter(Boolean).join(' ') }, points);
    } catch (e) {
      setError(e instanceof NotConfiguredError
        ? "La publication sur Instagram et Facebook n'est pas encore branchée. Le post reste ici, à valider."
        : e instanceof FriendlyError ? e.message : 'La publication a échoué. Réessayez.');
    } finally {
      setBusy(null);
    }
  }

  async function reject() {
    setBusy('reject');
    setError(null);
    try {
      await rejectPost(post.id, note.trim());
      onDone({ tone: 'orange', title: `Post refusé. ${post.by} verra votre message.` });
    } catch (e) {
      setError(e instanceof FriendlyError ? e.message : 'Réessayez dans un instant.');
    } finally {
      setBusy(null);
    }
  }

  const when = new Date(post.submittedAt);
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <IconTile size={36}><PersonIcon size={18} color={colors.green} /></IconTile>
        <View style={{ flex: 1 }}>
          <Body size={15} style={{ fontWeight: '700' }}>Préparé par {post.by}</Body>
          {place ? <Body size={14} style={{ fontWeight: '700', color: colors.greenDark }}>{`Pour la ${place}`}</Body> : null}
          <Body soft size={13}>{post.shopName && !place ? `${post.shopName} · ` : ''}{when.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</Body>
        </View>
        {story && <Badge text="Story" tone="sand" />}
      </View>

      {post.mediaType === 'video' && (story || !post.mediaUrls[0]) ? (
        <View style={{ height: 200, borderRadius: 16, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <VideoIcon size={36} color={colors.green} />
          <Body soft size={15}>{story ? 'Story en vidéo' : 'Reel en vidéo'}</Body>
        </View>
      ) : post.mediaUrls[0] ? (
        <View>
          <Image source={{ uri: post.mediaUrls[0] }} accessibilityLabel={post.mediaType === 'video' ? 'Image du Reel' : 'Photo du post'} style={{ width: '100%', aspectRatio: story || post.mediaType === 'video' ? 9 / 16 : 4 / 5, maxHeight: 420, borderRadius: 16, backgroundColor: colors.greenSoft }} resizeMode="cover" />
          {post.mediaType === 'video' && (
            <View style={{ position: 'absolute', top: 10, right: 10 }}><Badge text="Reel" tone="grey" /></View>
          )}
          {post.mediaType !== 'video' && post.mediaUrls.length > 1 && (
            <View style={{ position: 'absolute', top: 10, right: 10 }}><Badge text={`${post.mediaUrls.length} photos`} tone="grey" /></View>
          )}
        </View>
      ) : null}

      {!story && (editing ? (
        <View style={{ gap: 8 }}>
          <TextInput
            value={caption}
            onChangeText={setCaption}
            multiline
            accessibilityLabel="Texte du post"
            style={{ minHeight: 140, borderRadius: 14, borderWidth: 1.5, borderColor: colors.green, backgroundColor: '#fff', padding: 14, fontSize: 16, lineHeight: 23, color: colors.text, fontFamily: fonts.body, textAlignVertical: 'top' }}
          />
          <Button title="Valider mes modifications" kind="secondary" icon={<CheckIcon size={18} color={colors.green} />} onPress={() => setEditing(false)} />
        </View>
      ) : (
        <View style={{ gap: 6 }}>
          <Body size={16} style={{ lineHeight: 23 }}>{caption}</Body>
          {post.hashtags.length ? <Body size={15} style={{ color: colors.green }}>{post.hashtags.join(' ')}</Body> : null}
        </View>
      ))}

      {error && <Notice tone="red" title={error} />}
      {notConnected && shop?.id && (
        <Button title={`Connecter la ${place}`} kind="secondary" onPress={async () => { await switchShop(shop.id!); go({ name: 'connect' }); }} />
      )}

      {refusing ? (
        <View style={{ gap: 10 }}>
          <Field label={`Un petit mot pour ${post.by} (facultatif)`} value={note} onChangeText={setNote} maxLength={300} placeholder="Ex. : Prends la photo avec plus de lumière" />
          <Button title="Refuser ce post" kind="danger" loading={busy === 'reject'} onPress={reject} />
          <Button title="Annuler" kind="ghost" onPress={() => setRefusing(false)} />
        </View>
      ) : (
        <>
          <Button title={place ? `Publier pour la ${place}` : 'Publier'} icon={<CheckIcon size={20} />} loading={busy === 'publish'} disabled={!caption.trim() && !story} onPress={publish} style={{ minHeight: 60 }} />
          {!story && !editing && <Button title="Modifier le texte" kind="secondary" icon={<PencilIcon size={18} color={colors.green} />} onPress={() => setEditing(true)} />}
          <Button title="Refuser" kind="danger" onPress={() => setRefusing(true)} />
        </>
      )}
    </Card>
  );
}
