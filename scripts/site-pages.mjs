// Assemble les pages du site de présentation (dossier site/) dans un dossier de sortie.
// Chaque page contient des repères :
//   <!--@include header-->  → recopie site/_partials/header.html (pareil pour head, footer, cta, sprite)
//   <!--@page tarifs-->      → l'onglet « Tarifs » du menu est marqué comme page en cours
// Les fichiers qui ne sont pas des pages (images, CSS, JS) sont recopiés tels quels.
// Utilisation seule (aperçu) : node scripts/site-pages.mjs <dossier-de-sortie>
import { cpSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const SRC = 'site';
const PARTIALS = join(SRC, '_partials');

function include(html, depth = 0) {
  if (depth > 5) throw new Error('site : inclusions en boucle');
  return html.replace(/<!--@include ([a-z-]+)-->/g, (_, name) =>
    include(readFileSync(join(PARTIALS, `${name}.html`), 'utf8'), depth + 1));
}

export function renderPage(html) {
  const page = html.match(/<!--@page ([a-z-]+)-->/)?.[1];
  let out = include(html).replace(/<!--@page [a-z-]+-->\n?/, '');
  if (page) {
    const mark = `data-page="${page}"`;
    if (!out.includes(mark)) throw new Error(`site : onglet « ${page} » absent du menu`);
    out = out.replace(mark, `${mark} aria-current="page"`);
  }
  if (/<!--@/.test(out)) throw new Error('site : repère non remplacé');
  return out;
}

export function renderSite(outDir, dir = SRC) {
  mkdirSync(outDir, { recursive: true });
  for (const name of readdirSync(dir)) {
    if (name.startsWith('_')) continue; // morceaux communs et brouillons : pas publiés
    const from = join(dir, name), to = join(outDir, name);
    if (statSync(from).isDirectory()) renderSite(to, from);
    else if (name.endsWith('.html')) writeFileSync(to, renderPage(readFileSync(from, 'utf8')));
    else cpSync(from, to);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = process.argv[2];
  if (!out) throw new Error('usage : node scripts/site-pages.mjs <dossier-de-sortie>');
  renderSite(out);
  console.log(`site assemblé dans ${out}`);
}
