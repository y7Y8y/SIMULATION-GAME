# Journal des décisions (ADR léger)

> Décisions structurantes et arbitrages majeurs. Date, contexte, choix, conséquences.
> Les décisions réversibles mineures ne sont pas listées ici.

## D1 — Aucun backend, 100 % local (2026-12-13)
**Contexte** : budget 0 €, jeu personnel, hors ligne obligatoire.
**Choix** : pas de serveur applicatif ; tout l'état en IndexedDB ; hébergement statique
optionnel (GitHub Pages) uniquement pour les mises à jour.
**Conséquences** : pas de sync multi-appareils (accepté) ; export/import fichier pour
sauvegarder/migrer ; SW + précache pour le 100 % offline.

## D2 — Cœur de simulation pur (headless) séparé de la vue (2026-12-13)
**Contexte** : complexité d'un jeu type Sims ; exigence de tests et de non-régression.
**Choix** : `src/sim/**` sans DOM ni Three.js ; toute mutation via commandes ; la vue lit.
**Conséquences** : tests Node instantanés (des milliers de minutes de jeu/seconde) ;
la 3D peut être réécrite sans toucher au gameplay ; discipline à respecter en revue.
*Inspiré des architectures des projets open source étudiés (Sim_game, hearth, OpenSims,
lifesim) — voir `docs/01` §5.*

## D3 — Stack : Vite + TypeScript strict + Three.js + Vitest, UI DOM sans framework (2026-12-13)
**Contexte** : évaluation (imposée par rien, exigée par l'usage) des options.
**Choix** :
- **Three.js** : standard WebGL, écosystème, glTF, licences (MIT), documentation — retenu
  face à Babylon.js (équivalent mais plus lourd à tree-shaker) et aux moteurs natifs
  (impossibles en PWA).
- **TypeScript strict** : indispensable sur un codebase de cette ampleur.
- **Vite** : dev server + build léger, standard.
- **Vitest** : même écosystème Vite, tests du cœur sans navigateur.
- **UI DOM/CSS** : le HUD d'un jeu mobile se fait mieux en DOM (accessibilité, tactile,
  transitions) qu'en canvas ; évite React/Vue (surcoût, non nécessaire à cette échelle —
  réversible si l'UI explose en complexité).
**Conséquences** : ~4 dépendances de prod/dev principales ; budget 0 € respecté.

## D4 — Service worker écrit à la main (2026-12-13)
**Contexte** : options vite-plugin-pwa/Workbox vs SW maison.
**Choix** : SW maison (~100 lignes), précache versionné, stratégies simples.
**Conséquences** : contrôle total, zéro dépendance ; à maintenir nous-mêmes (acceptable
pour un shell statique simple). Révocable si le besoin de runtime caching complexe arrive.

## D5 — Assets : uniquement CC0 / libres, jamais d'EA (2026-12-13)
**Contexte** : propriété intellectuelle (contrainte du projet) + zéro budget.
**Choix** : bibliothèques retenues — **Kenney** (CC0), **Quaternius** (CC0/QAL, usage perso
libre), **KayKit** (CC0), **Poly Haven/ambientCG** (CC0 textures/HDR), **Mixamo**
(animations gratuites, usage perso OK, pas de redistribution des fichiers bruts),
**Universal Animation Library** de Quaternius (CC0, 120+ clips).
Interdiction ferme : aucun nom, modèle, texte, son, musique ou code d'Electronic Arts.
**Conséquences** : `docs/06-ASSETS.md` (à créer) inventaire chaque asset : source, licence,
date ; style artistique unifié défini par nous (palettes, proportions).

## D6 — Budget performance mobile :30 FPS cible, qualité adaptative (2026-12-13)
**Contexte** : iPhone 14 Pro, chaleur, batterie, limites WebKit (cf. `docs/02`).
**Choix** : pas fixe simulé découplé du rendu ; dirty flag ; DPR ≤ 1.5–2 ; pas d'AA ni de
post-traitement ; détection de qualité au boot ; overlay debug `renderer.info`.
**Conséquences** : gameplay fluide prioritaire sur effets ; surbrillance de lisibilité
plutôt que réalisme.

## D7 — PWA standalone hors UE (2026-12-13)
**Contexte** : l'utilisateur est en Côte d'Ivoire → la restriction DMA UE (iOS 17.4) ne
s'applique pas ; installation via Partager → Accueil.
**Choix** : cible officielle = iOS récent (17+), instructions d'intégration intégrées.
**Conséquences** : aucun risque réglementaire PWA ; à réévaluer si voyage dans l'UE
(bascule en onglet Safari : le jeu reste fonctionnel, seul le plein écran disparaît).

## D8 — Langue du contenu et de l'UI (2026-12-13)
**Contexte** : projet de l'utilisateur en français.
**Choix** : UI et contenu en **français** dès l'origine (strings centralisées dans le
contenu JSON pour permettre une traduction future sans refonte).
**Conséquences** : pas de refonte i18n plus tard si désir.

## D9 — Orientation paysage + direction artistique stylée chaude (2026-12-13)
**Contexte** : retour utilisateur sur le M0 — visuel « en carton », UX médiocre, attente
du paysage (comme les Sims sur mobile/tablette).
**Choix** :
- **Paysage = orientation principale** (`manifest.orientation: landscape`, HUD pensé
  d'abord pour 844×390, portrait fonctionnel en repli).
- **Palette unique et maîtrisée** (`src/render/palette.ts`) : herbe chaude, murs crème,
  toit terracotta, accent bleu UI — aucun Couleur au hasard (règle projet §5).
- **Passe artistique complète** : ciel en dégradé shader + étoiles, cycle jour/nuit avec
  fenêtres/réverbère lumineux, chemin en pierres, végétation instanciée variée, nuages,
  pollen, ombre douce, vignette cinéma.
- **Personnage articulé** procédural (tête grosse, yeux/sourire) avec **animation de
  marche** ; idle statif volontairement (battery : pas d'animation permanente).
- **UX** : contrôle segmenté des vitesses, cartes verre, toast d'aide première visite,
  tap sur le sol = déplacement (lancement anticipé d'une partie de M1).
**Conséquences** : le M0 restait un squelette assumé ; ce lot (M0.5) fixe le niveau
visuel minimal acceptable pour la suite. Une passe polish sera refaite en M9.

---
### À arbitrer plus tard (listé pour transparence)
- Compression géométrie (Draco/meshopt) : à benchmarker sur l'appareil.
- Ombres : blob vs shadow map selon mesure.
- Audio : synthèse vs fichiers CC0 (taille cache).
- Nombre de Sims simultanés par lot (budget CPU) : à mesurer en M5.
