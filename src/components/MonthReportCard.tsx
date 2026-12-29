import React, { useMemo } from 'react';
import { Text, View } from 'react-native';
import { Body, Card, Chevron, CountBadge, IconTile, Title } from './ui';
import { ChartUpIcon, EyeIcon } from './icons';
import { colors, fonts } from '../lib/theme';
import { useApp } from '../lib/store';
import { addMonths, monthOf, postsOfMonth, storiesOfMonth } from '../lib/report';
import { formatCount, newsBadge, viewsOf, viewsTrend } from '../lib/stats';

/**
 * Petite carte « Mon bilan » de l'accueil : les vraies vues du mois (Instagram + Facebook), la hausse
 * par rapport au mois d'avant, et une pastille verte quand il y a de nouveaux j'aime ou commentaires.
 * Un appui ouvre l'onglet « Bilan ». Sans chiffre de Meta : le nombre de posts du mois (jamais de vue inventée).
 */
export function MonthReportCard() {
  const { posts, stats, news, go } = useApp();
  const { views, trend, count } = useMemo(() => {
    const month = monthOf(new Date());
    const of = (m: typeof month) => [...postsOfMonth(posts, m), ...storiesOfMonth(posts, m)];
    const now = viewsOf(of(month), stats);
    return { views: now, trend: viewsTrend(now, viewsOf(of(addMonths(month, -1)), stats)), count: postsOfMonth(posts, month).length };
  }, [posts, stats]);
  const fresh = newsBadge(news);
  const main = views !== null ? `${formatCount(views)}` : count > 0 ? String(count) : null;
  const unit = views !== null ? (views > 1 ? 'vues' : 'vue') : count > 1 ? 'posts' : 'post';
  return (
    <Card onPress={() => go({ name: 'report' })} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <IconTile size={48}>{views !== null ? <EyeIcon size={24} color={colors.green} /> : <ChartUpIcon size={24} color={colors.green} />}</IconTile>
      <View style={{ flex: 1 }} accessible accessibilityLabel={main ? `Mon bilan : ${main} ${unit} ce mois-ci${trend ? `, ${trend} par rapport au mois dernier` : ''}.` : 'Mon bilan du mois'}>
        {main ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <Title size={30}>{main}</Title>
              <Body style={{ fontWeight: '700' }} size={18}>{unit}</Body>
            </View>
            <Body soft size={15}>ce mois-ci{trend ? ' · ' : ''}{trend ? <Text style={{ color: colors.greenDark, fontWeight: '800', fontFamily: fonts.body }}>{trend}</Text> : null}</Body>
          </>
        ) : (
          // Pas de « 0 » mis en avant en début de mois : on invite à ouvrir le bilan.
          <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700', fontFamily: fonts.body }}>Mon bilan du mois</Text>
        )}
      </View>
      {fresh > 0 && <CountBadge n={fresh} tone="green" label={`${fresh} nouveaux j'aime et commentaires`} />}
      <Chevron />
    </Card>
  );
}
