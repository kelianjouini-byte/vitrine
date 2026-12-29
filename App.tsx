import React, { useEffect, useState } from 'react';
import { Platform, Pressable, Text, useWindowDimensions, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppProvider, TAB_ROUTES, TEAM_TAB, useApp } from './src/lib/store';
import { colors, fonts, glassSurface } from './src/lib/theme';
import { GlassBackground } from './src/components/GlassBackground';
import { useSeason } from './src/components/SeasonDecor';
import { ChartUpIcon, GridIcon, HomeIcon, LogoMark, PeopleIcon, PlanningIcon, SendIcon } from './src/components/icons';
import { CountBadge } from './src/components/ui';
import { newsBadge } from './src/lib/stats';
import { Onboarding } from './src/screens/Onboarding';
import { Home } from './src/screens/Home';
import { Create } from './src/screens/Create';
import { Story } from './src/screens/Story';
import { Capture } from './src/screens/Capture';
import { Montage } from './src/screens/Montage';
import { Choose } from './src/screens/Choose';
import { Reel } from './src/screens/Reel';
import { Published } from './src/screens/Published';
import { Offers } from './src/screens/Offers';
import { isBlocked } from './src/lib/billing';
import { Posts } from './src/screens/Posts';
import { MySent } from './src/screens/MySent';
import { Settings } from './src/screens/Settings';
import { Ideas } from './src/screens/Ideas';
import { Report } from './src/screens/Report';
import { Planning } from './src/screens/Planning';
import { PlanDay } from './src/screens/PlanDay';
import { Referral } from './src/screens/Referral';
import { Review } from './src/screens/Review';
import { Team, TeamAdd, TeamGoalScreen, TeamMemberScreen } from './src/screens/Team';
import { ShopAdd } from './src/screens/ShopAdd';
import { Connect } from './src/screens/Connect';
import { EmployeePaused } from './src/screens/EmployeePaused';

// Polices de la marque (Fraunces pour les titres, Inter pour le texte). Chargées ici, et pas dans index.html,
// pour qu'elles soient aussi dans les applis App Store / Google Play, qui reprennent cette même appli web.
if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('vitrine-fonts')) {
  const link = document.createElement('link');
  link.id = 'vitrine-fonts';
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Inter:wght@400;500;600;700&display=swap';
  document.head.appendChild(link);
}

// L'écran d'ouverture natif reste affiché jusqu'à ce que l'app soit prête.
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <StatusBar style="dark" />
        <Root />
      </AppProvider>
    </SafeAreaProvider>
  );
}

function Root() {
  const { ready, business, route, billing, isPatron, canPublish, teamTab } = useApp();
  // Un employé qui envoie ses posts au patron a « Mes envois » à la place de « Mes posts ».
  const sendsToPatron = !isPatron && !canPublish;
  const insets = useSafeAreaInsets();
  // Fête du moment : le fond de l'appli prend ses couleurs (sauf si désactivé dans Réglages).
  const season = useSeason();
  // Écran d'ouverture court : le temps de charger, avec un minimum pour ne pas « clignoter ».
  const [minDone, setMinDone] = useState(false);
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
    const t = setTimeout(() => setMinDone(true), 700);
    return () => clearTimeout(t);
  }, []);
  if (!ready || !minDone) return <Splash />;
  if (!business) return <Onboarding />;
  // Essai gratuit terminé sans abonnement : seul l'écran des offres reste (avec « Supprimer mon compte »).
  if (isBlocked(billing)) {
    // Un employé ne voit ni les prix ni le paiement : on lui dit simplement de prévenir son patron.
    if (!isPatron) return <EmployeePaused />;
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <GlassBackground />
        <View style={{ flex: 1, paddingTop: insets.top, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
          <Offers blocked payment={route.name === 'offers' ? route.payment : undefined} />
        </View>
      </View>
    );
  }

  const isTab = (TAB_ROUTES as readonly string[]).includes(route.name) || (route.name === TEAM_TAB && teamTab);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <GlassBackground tint={season?.season.blobs} />
      <View style={{ flex: 1, paddingTop: insets.top, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
        {route.name === 'home' && <Home key={route.openAt ?? 'home'} open={Boolean(route.openAt)} />}
        {route.name === 'planning' && <Planning />}
        {route.name === 'planDay' && <PlanDay key={route.day} day={route.day} />}
        {route.name === 'posts' && (sendsToPatron ? <MySent /> : <Posts />)}
        {route.name === 'settings' && <Settings />}
        {route.name === 'ideas' && <Ideas />}
        {route.name === 'report' && <Report key={route.month ? `${route.month.year}-${route.month.month}` : 'now'} initialMonth={route.month} />}
        {route.name === 'create' && <Create key={(route.plannedFor ?? '') + (route.occasionId ?? route.idea?.title ?? 'new')} occasionId={route.occasionId} initialPhoto={route.photo} idea={route.idea} plannedFor={route.plannedFor} note={route.note} alsoStory={route.alsoStory} />}
        {route.name === 'story' && <Story initial={route.media} />}
        {route.name === 'capture' && <Capture />}
        {route.name === 'montage' && <Montage clips={route.clips} />}
        {route.name === 'choose' && <Choose media={route.media} />}
        {route.name === 'reel' && <Reel video={route.video} alsoStory={route.alsoStory} />}
        {route.name === 'published' && <Published postId={route.postId} alsoId={route.alsoId} />}
        {route.name === 'offers' && <Offers payment={route.payment} />}
        {route.name === 'referral' && <Referral />}
        {route.name === 'review' && <Review />}
        {route.name === 'team' && <Team />}
        {route.name === 'teamAdd' && <TeamAdd initialRole={route.role} />}
        {route.name === 'teamMember' && <TeamMemberScreen key={route.id} id={route.id} code={route.code} />}
        {route.name === 'shopAdd' && <ShopAdd />}
        {route.name === 'connect' && <Connect justAdded={route.justAdded} />}
        {route.name === 'teamGoal' && <TeamGoalScreen />}
      </View>
      {isTab && <TabBar />}
    </View>
  );
}

function Splash() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 }}>
      <LogoMark size={130} onGreen />
      <Text style={{ color: colors.white, fontSize: 42, fontFamily: fonts.title, fontWeight: '600' }}>Vitrine</Text>
      <Text style={{ color: colors.white, fontSize: 17, fontFamily: fonts.body, textAlign: 'center' }}>Une photo, on s'occupe du reste.</Text>
    </View>
  );
}

function TabBar() {
  const { route, go, isPatron, canPublish, teamTab, team, news } = useApp();
  const sendsToPatron = !isPatron && !canPublish;
  // Posts proposés par les employés : pastille rouge sur l'onglet « Mes employés ».
  const waiting = teamTab ? team?.pending ?? 0 : 0;
  // Nouveaux j'aime et commentaires depuis la dernière visite du bilan : pastille verte sur « Bilan ».
  const fresh = newsBadge(news);
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const tabs = [
    { name: 'home' as const, label: 'Accueil', Icon: HomeIcon },
    { name: 'planning' as const, label: 'Planning', Icon: PlanningIcon },
    sendsToPatron ? { name: 'posts' as const, label: 'Mes envois', Icon: SendIcon } : { name: 'posts' as const, label: 'Mes posts', Icon: GridIcon },
    { name: 'report' as const, label: 'Bilan', Icon: ChartUpIcon },
    ...(teamTab ? [{ name: 'team' as const, label: 'Employés', Icon: PeopleIcon }] : []),
  ];
  // Petit téléphone avec 5 onglets : texte un peu plus petit, sur une seule ligne.
  const tight = tabs.length >= 5 && win.width < 380;
  const badge = (name: string) => (name === 'team' ? waiting : name === 'report' && route.name !== 'report' ? fresh : 0);
  return (
    // Barre d'onglets « flottante » en verre, posée au-dessus du fond.
    <View style={{ paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 12), paddingTop: 4 }}>
      <View style={{ ...glassSurface, flexDirection: 'row', borderRadius: 26, paddingVertical: 6, paddingHorizontal: 4, width: '100%', maxWidth: 528, alignSelf: 'center' }}>
        {tabs.map(({ name, label, Icon }) => {
          const active = route.name === name;
          const c = active ? colors.green : colors.textSoft;
          return (
            <Pressable key={name} onPress={() => go({ name })} accessibilityRole="tab" accessibilityState={{ selected: active }} style={{ flex: 1, alignItems: 'center', gap: 4, minHeight: 52, justifyContent: 'center' }}>
              <View>
                <Icon color={c} size={26} />
                {badge(name) > 0 && (
                  <View style={{ position: 'absolute', top: -6, right: -12 }}>
                    <CountBadge n={badge(name)} tone={name === 'team' ? 'red' : 'green'} label={name === 'team' ? `${waiting} à valider` : `${fresh} nouveaux j'aime et commentaires`} />
                  </View>
                )}
              </View>
              <Text numberOfLines={1} style={{ color: c, fontSize: tight ? 11.5 : 13, fontWeight: active ? '700' : '500', fontFamily: fonts.body }}>{tight && label === 'Mes posts' ? 'Posts' : label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
