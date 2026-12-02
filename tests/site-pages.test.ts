import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// @ts-ignore : script de build en JavaScript
import { renderPage } from '../scripts/site-pages.mjs';

const PAGES: Record<string, string> = {
  'site/index.html': 'accueil',
  'site/comment-ca-marche/index.html': 'comment',
  'site/fonctionnalites/index.html': 'fonctions',
  'site/tarifs/index.html': 'tarifs',
  'site/questions/index.html': 'questions',
};

test('chaque page du site a le menu, le pied de page et son onglet marqué', () => {
  for (const [file, page] of Object.entries(PAGES)) {
    const html: string = renderPage(readFileSync(file, 'utf8'));
    assert.ok(!html.includes('<!--@'), `${file} : repère non remplacé`);
    assert.ok(html.includes('<nav class="nav-links"'), `${file} : menu absent`);
    assert.ok(html.includes('<footer>'), `${file} : pied de page absent`);
    assert.equal(html.match(/aria-current="page"/g)?.length, 1, `${file} : un seul onglet en cours`);
    assert.ok(html.includes(`data-page="${page}" aria-current="page"`), `${file} : mauvais onglet`);
  }
});

test('le site ne promet pas « on écrit vos textes » et garde les bons prix', () => {
  const all = Object.keys(PAGES).map(f => readFileSync(f, 'utf8')).join('\n');
  assert.ok(!/on écrit vos textes|écrit le texte/i.test(all));
  assert.ok(all.includes('39 €') && all.includes('29 €'));
});
