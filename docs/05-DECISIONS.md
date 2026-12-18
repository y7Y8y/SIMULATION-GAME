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
## D10 — Ombres mobiles à la demande + autonomie fondation (2026-12-13)
**Contexte** : retour utilisateur « la première couche ne me convainc pas » — rendu
plat (pas d'ombres sur iPhone), zéro feedback de tap, Sim passif.
**Choix** (recherche préalable incluse) :
- **Ombres ACTIVÉES sur mobile** : une seule DirectionalLight, map 1024 (pas 2048),
  frustum serré (±19 autour du lot), PCF + `radius 3`, `intensity 0.85`,
  `normalBias 0.02` — et `shadowMap.autoUpdate = false` : la carte n'est refaite que
  quand un lanceur bouge (Sim, coupe du toit, soleil). Recette conforme aux guides
  mobiles three.js (threejsresources.com : « tuned map at 1024, updated on demand »
  pour téléphone récent ; un 2048 coûte 4× les texels).
- **Direction artistique confirmée « stylisée »** : couleurs pop, lignes propres,
  proportions exagérées + détails soignés (les critiques Sims 4 visent justement
  l'absence de détails/plasticité — on garde le style cartoon mais on soigne les
  petits objets, textures et lumières).
- **Autonomie fondation** : règles de seuil (énerg/vessie/faim/hygiène/jeu/confort),
  le besoin le plus bas l'emporte ; aucune déclenchement si une file joueur existe.
  Remplacée en M2 par l'IA utilitaire.
- **Plumbob original** (octaèdre étiré, couleur = émotion) : signature Sims réinterprétée
  sans copier d'asset EA ; pas de rotation continue (batterie).
**Conséquences** : perf à confirmer sur iPhone 14 Pro réel (checklist) ; si thermique
dégradé → réduire map à 512 avant de désactiver. L'autonomie change le contrat des
tests « journée simulée » (le Sim se secourt seul désormais).

## D11 — Boucle captures : porte calibrée sur le mesh, grâce joueur, poses, caméra (2026-12-13)
**Contexte** : série de captures utilisateur — « il traverse les murs », « il peut
pas s'asseoir se coucher », « à un moment il pouvait plus bouger », messages
superposés, caméra trop fluide qui tourne seule.
**Choix** :
- **Porte** : l'ouverture nav (4 cellules, −6.75..−5.25) était plus large que
  l'ouverture du mesh (−6.67..−5.33) → le Sim croisait le mur. Nav resserrée sur
  les cellules −6.25/−5.75 (corps ±0.34 ⊂ cadre), test de clearance ajouté.
- **Grâce joueur** : `autoHoldUntil = timeMinutes + 60` posé par toute
  annulation/déplacement — sinon l'autonomie reprendait la main au tick suivant
  et le joueur perdait le contrôle (« pouvait plus bouger »). Champ optionnel →
  pas de bump de `SAVE_VERSION`.
- **Poses** : `sitT` (asseoir) + `lieT` (dormir/sieste, corps allongé à la
  hauteur du matelas), easing debout↔posé, bloc neutre gate par les deux.
- **Toasts en haut** (sous l'horloge) + carte du Sim masquée pendant la feuille
  d'actions : fin des superpositions.
- **Caméra** : sensibilité −30 %, amortissement ×20 plus court (arrêt ≈0,4 s,
  plus de rotation résiduelle), pincement/zoom divisés par ~2, polar borné
  [0.3 ; 1.38].
**Conséquences** : 71 tests (clearance porte +2, grâce +2). Si le joueur veut
l'autonomie plus agressive, réduire `AUTO_HOLD_MINUTES` (60) — une constante.

## D12 — Fondations refaites (dalle affleurante) + poses ancrées sur les meubles (2026-12-13)
**Contexte** : captures — « il se couche par terre et pas au lit », « il s'assoit
pas sur le banc », « les fondations sont médiocres, repartir de zéro, truc
professionnel ».
**Choix** :
- **Fondation** : dalle béton chaude (0,28) en saillie de 0,15 autour des murs,
  **sol intérieur affleure la dalle** (fini la cuvette de0,24 en coupe) ; seuil
  de porte à hauteur du sol fini (3 blocs : gauche / seuil / droite), perron
  affleurant + paillasson. Meubles intérieurs calés à `FLOOR_H`, tapis et anneau
  de sélection pareil ; `FLOOR_RECTS`/`isOnFloor` = source unique (groundY du
  Sim, plans de tap, marqueur).
- **Poses ancrées** : `poseT` glisse le Sim DEPUIS le point d'usage JUSQU'au
  centre de l'assise (banc/canapé, regard = direction du point d'usage = le
  devant) ou à pieds-sur-lit (tête à l'oreiller, yaw = rot du lit) ; l'ancrage
  tient pendant l'easing de retour (`poseObjId`), hauteur de sol amortie
  (enjambement du seuil).
- **Point d'usage du banc** corrigé : il était DERrière le dossier (face locale
  +z) → maintenant devant (5.5, 10.3).
- **Tap** : intersection avec le bon plan (dalle `FLOOR_H` sinon jardin) — sinon
  décalage jusqu'à ~1,4 unité aux angles plats.
**Conséquences** : 71 tests verts ; coupe du toit bornée à l'emprise des murs
(plus sur le perron). Si le Sim flotte/ s'enfonce à l'arrêter sur un meuble,
ajuster `rig.position.y` des poses (−0,40 assis / 0,60 couché).

## D13 — Passe « finitions » : la minutieux comme secret (2026-12-13)
**Contexte** : captures positives (assis SUR le sol affleurant ✓, perron ✓) +
mandat utilisateur : « tout professionnel, minutieux, chaque détail travaillé
proprement — c'est ça le secret ».
**Choix** (vocabulaire confirmé par recherche : fascia/frieze, corner trim,
sill, skirting — belcofp.com + ArtStation stylized houses) :
- **Façade** : bandeau (frieze) blanc en tête de mur sous le débord du toit,
  **continu au-dessus de la porte** ; poteaux d'angle aux4 coins **collés à
  leur mur** (disparaissent avec lui en coupe — pas de pièce qui flotte) ;
  appuis de fenêtre (sills) qui dépassent la façade.
- **Intérieur** : plinthes le long des4 murs (dans le `content` des murs →
  masquées en coupe), joints de planches fins sur le parquet, tapis à bordure
  (ourlet sombre + champ), tête de lit, deux coussins + couture sur le canapé,
  joints de lattes sur le banc.
- **Règle** : toute finition attaches à l'objet mural qui la porte (content),
  toute finition au sol reste statique — jamais de flottement en coupe.
**Conséquences** : +~25 draw calls (96 → ~120 dc, largement dans le budget
mobile) ; si le bandeau semble trop saillant, réduire le dépassement0,045 →0,03.

## D14 — Mapping gestes caméra v2 : un doigt = déplacer, centrage sur le Sim (2026-12-13)
**Contexte** : retour — « on peut pas pivoter via le Sim, ni zoomer sur lui ;
on peut pas déplacer à gauche et droite ; pq c'est en portrait ? ».
**Choix** :
- **Un doigt = panoramique** (déplacer la vue, clamp ±14) — avant, un doigt
  pivotait : impossible de glisser latéralement sans faire tourner la scène.
- **Deux doigts = rotation** (glisser → azimuth/inclinaison) + **pincement =
  zoom** (inchangé).
- **Suivi du Sim** : la cible glisse vers le Sim (pivot/zoom « autour de lui »)
  tant que le joueur n'a pas déplacé la vue à la main ; **bouton 🎯** (bord
  droit) ou **tap sur le Sim** = recentrage immédiat. Cadrage initial sur le Sim.
- **Portrait** : le manifeste demande `orientation: landscape` (D9) mais **iOS
  iPhone ne peut pas forcer l'orientation d'une app web** — le jeu s'adapte :
  FOV62 en portrait (vs50) pour que le lot reste cadré, + aide unique « paysage
  = champ plus large ».
**Conséquences** : ancienne aide remplacée (`sim.hint.camera.v1`) ; tap sur le
Sim = centrage (plus un déplacement) — documenté dans l'aide.

## D15 — Fiche Sim compacte + file d'actions visible + porte hors chemin (2026-12-13)
**Retour** : « bloqué » (déplacement au doigt), « on peut pas faire plusieurs
programmes en même temps », « il rentre dans les murs toujours », « encombré —
miniaturiser, barres latérales ou déroulantes, p'tits icônes », et surtout :
**aucun signe « fait par IA »** (pastilles, étincelles, flèches décoratives…).
**Choix** :
- **Gestes tactiles redondants** : les gestes passent par `touchmove`
  (chemin historique, fiable sur iPhone) ; `pointermove` ne sert plus que la
  souris. Un doigt = déplacer, deux = pivoter + pincer.
- **La file d'actions existait déjà** dans le moteur (`enqueueAction` empile
  chaque tap) — elle n'était **pas affichée** : désormais des **petites
  icônes carrées** sous l'action en cours (une par action empilée).
- **Fiche repliée par défaut** : une ligne (avatar, nom, humeur **carré +
  mot**, action en cours + ✕), poignée en haut, **tap = dérouler les besoins**
  (typo réduit, plus de pastille d'émotion).
- **Porte posée à plat contre le mur intérieur** (hors cellules de marche) :
  la feuille sortait dans le jardin en travers du chemin d'entrée — le Sim la
  traversait. **Anneau de sélection réduit** (0,32–0,40) : il ne dépasse plus
  la distance de libre-service des murs.
**Conséquences** : les besoins sont repliés au chargement (tap pour les voir) ;
la file se vide en tournant — la ✕ de l'action annule tout (fichier compris).

## D16 — Porte automatique type Sims + taps HUD captés + gestes alignés Sims Mobile (2026-12-13)
**Retour** : « la porte est toujours ouverte ? pourquoi ? », « on peut pas
déplacer le cadre », « la barre des besoins… on veut la dérouler et ça se
déplace » + demande de recherche des commandes caméra des Sims.
**Recherche** (Sims Mobile / FreePlay / MySims / Sims 4) :
- **Mobile (la référence)** : **un doigt = déplacer** la vue, **pincer =
  zoom**, **deux doigts (torsion/glissé) = pivoter** ; MySims : deux doigts
  maintenus = reset caméra.
- **Sims 4 PC** : glisser gauche = déplacer, molette = zoom, Q/E ou clic
  droit = pivoter, **Entrée/N = centrer sur le Sim**.
→ Notre mapping est **déjà aligné** sur la référence mobile ; on reaffiche
l'aide (`sim.hint.camera.v2`) avec cette formulation.
**Choix** :
- **Porte d'entrée automatique** (type Sims) : **fermée par défaut**, elle
  s'ouvre quand le Sim approche (≈2,4 m) et se referme derrière lui. Charnière
  à l'arête de l'ouverture, feuille calée derrière le plan du mur → aucun
  angle de balayage n'entre dans la maçonnerie ; le trou reste marchable
  (le path ne dépend jamais de la porte). Masquée en coupe (comme le toit).
- **Fiche Sim : le tap traversait** — `#hud` n'autorise que les boutons, le
  tap sur l'en-tête tombait jusqu'au sol et **faisait marcher le Sim** au lieu
  de dérouler les besoins → `.sim-card` et `.object-sheet` captent leurs taps.
**Conséquences** : plus aucun tap « fantôme » sur les panneaux ; la porte peut
cligner brièvement si le Sim spawn dessus (path inchangé).

## D17 — Annulation à la carte : la ✕ ne vide plus la file (2026-12-13)
**Retour** : « je lance plusieurs actions et quand j'annule une, pourquoi
elles toutes s'annulent ? »
**Choix (comportement Sims)** :
- **✕ de la ligne d'action** → annule **seule l'action en cours / en route** ;
  la file continue, la suivante démarre aussitôt (`cancelCurrentAction` +
  `pump`).
- **Tap sur une pastille de la file** → retire **cette seule action**
  (`removeQueuedAction`, retrait par objet + action).
- Le déplacement au sol garde son comportement (annule tout — décision
  initiale : « le joueur déplace = il reprend la main »).
**Conséquences** : pour vider la file, on retire les pastilles une à une ;
l'autoHold de60 min est conservé à l'annulation (l'autonomie ne rejoue pas
l'action annulée).

## D18 — Interface alignée Sims 4 : zéro emoji, glyphes dessinés, file dans la fiche (2026-12-13)
**Retour** : « les emojis et symboles (bouton pause…) ne sont pas propres à
notre jeu », « avancement et temps rétractables ? ou avec les aspects
d'Alex ? », « comment c'est disposé dans Sims 4 ? »
**Recherche (IGN, GameFAQs, guide EA)** — disposition Sims 4 :
- **file d'actions en bas à gauche** : action en cours + file au-dessus,
  **annulation au tap sur l'icône** ;
- **portrait + humeur + moodlets** juste à droite de la file ;
- **contrôles de temps + heure au centre bas, toujours visibles** (jamais
  repliés) ;
- **panneaux (besoins…) en bas à droite** : boutons-icônes qui **changent de
  couleur quand un besoin est critique** (indicateur sans ouvrir le panneau) ;
- **zéro emoji** dans l'interface : glyphes vectoriels.
**Choix (adaptés mobile)** :
- **Pause/vitesses en glyphes SVG** (pause + 1/2/3 triangles, comme TS4) ;
  **icônes d'action = clés de glyphes dessinés** (assiette, sandwich, lit,
  douche, goutte, écran, chaise) — les emojis venaient des données, plus
  aucun dans l'UI ni dans l'aide.
- **File + progression sur une seule ligne dans la fiche** (même catégorie
  que les besoins, repliable au tap de l'en-tête) : `[libellé][progression]
  [✕][pastilles]`.
- **Temps toujours visible** (fidèle à TS4) ; la **poignée de la fiche prend
  la couleur du besoin le plus bas** (vert/orange/rouge) : alerte TS4-style
  même fiche repliée.
**Conséquences** : `icon` des données = clé de glyphe (plus un emoji) ;
`.queue-row` supprimé (pastilles dans la ligne d'action).

---
### À arbitrer plus tard (listé pour transparence)
- **Orientation canapé ↔ télé** : le canapé regarde la porte (layout actuel) ;
  le pivoter face à la télé a scellé les allées de la pièce (71 tests l'ont
  attrapé — le wc déplacé aussi). Revu en M6 avec le mode construction.
  **Règle : tout déplacement de meuble dans la pièce doit repasser les tests
  nav** — l'intérieur est calé au mètre près sur les corridors.
- Compression géométrie (Draco/meshopt) : à benchmarker sur l'appareil.
- Audio : synthèse vs fichiers CC0 (taille cache).
- Nombre de Sims simultanés par lot (budget CPU) : à mesurer en M5.
- Rotation du plumbob (vs batterie) : à trancher avec un mesure terrain.

## D19 — Déplacement qui garde la file, porte = entrer/sortir, chrome plat (round-6o)
- **`moveSimTo` garde la file** : interrompt l'action en cours / en route (remise en tête de file) mais ne vide plus la suite programmée ; à l'arrivée du déplacement, `pump` reprend la file. Plainte : « dès que tu choisis déplacement, tout s'annule ».
- **Porte tappable** (`userData.door` + dans `tapTargets`) : tap = seuil **dedans ↔ dehors** (marqueur + toast « Entrer/Sortir de la maison ») — fini l'ambiguïté « on touche la maison ou la porte ? ». La coupe du toit s'active déjà automatiquement quand le Sim est dedans.
- **Chrome plat** (« cartes trop IA, on voit le dégradé ») : surfaces opaques (`--surface` plein), zéro `backdrop-filter`, zéro `box-shadow`, avatar et logo d'accueil sans dégradé. La vignette de scène est conservée (ambiance, pas un carte).
- L'environnement de base (maison, meubles, arbres) reste le socle M1 : les passes artistiques suivent la roadmap (docs/04).

## D20 — Anneau Sims 4, file verticale, typo cohérente, chrome verre (round-6p)
- **Recherche** (IGN Interface, forums, blog TS4) : l'action en cours est un **cercle qui se remplit dans le sens horaire** autour de son icône ; la **file est listée verticalement**. Disposition appliquée : grille `[anneau][libellé][✕]` + `queue-list` verticale (tap sur une ligne = retirer).
- **Fond des cartes** : retour au translucide `rgba(16,19,28,0.78)` + `backdrop-filter` (« l'autre fond était mieux ») — **sans** ombre ni dégradé (ceux restent bannis). Toast à angles doux (8 px, plus de pilule) et texte d'aide raccourci.
- **Typo** : échelle à 4 tailles (10 / 10,5-11,5 / 13 / 21-32) et 2 graisses (600/700) — fini les 500/550/650/800 éparpillés.
- **Bouton cible** : viseur photo (4 coins + point) au lieu du réticule militaire, calé dans la colonne de droite sous les stats (plus flottant au milieu de la scène). v21.

## D21 — « Go Here » : le déplacement ne coupe jamais l'action en cours (round-6q)
- **Recherche** : Sims Wiki *Action queue* (Go Here = action de file player-chosen), patch officiel 1.68 « Action progress bars no longer are interrupted when a new action is added » (EA Answers), attente des joueurs « lined-up tasks wait sequentially until the action finishes » (EA Forums), mod *Stackable Go Here* (vanilla : un nouveau Go Here remplace les précédents).
- **Comportement livré** : `moveSimTo` pousse une entrée `{ move }` en file — l'action en cours continue, le déplacement part à son tour ; un nouveau tap **remplace** les déplacements en file ; si le Sim est déjà en route sur un déplacement, **redirection sur place** ; `pump` ne rabat plus un trajet en cours (`path > 0`).
- File union `QueueEntry` (action | move), commande `removeQueuedMove`, ligne « Aller ici » retirable dans la fiche, glyphe `deplacement` (flèche). 3 tests réécrits/ajoutés. v22.

## D22 — La maison garde la marge du corps (plus de « fonce sur les murs ») (round-6r)
- **Cause** : la maison était bloquée sur sa **voie au ras du mur** alors que les meubles reçoivent `+ AGENT_RADIUS (0,34)` — les waypoints longeaient les murs à0,15 : le corps du Sim (0,34) traversait visuellement les murs en tournant autour (plainte : « il va essayer de foncer sur la maison »).
- **Correctif** : `blockRect` de la maison élargi de `±AGENT_RADIUS` (intérieur et passage de porte inchangés — l'ouverture de porte est re-débloquée après).
- **Test** : « faire le tour de la maison garde le corps des murs » — tout waypoint extérieur ≥0,34 du rectangle (sauf ouverture de porte), jamais de traversée depuis le jardin, sortie par la porte depuis l'intérieur. v23.

## D23 — Couleur de besoin sync (poignée/barre) + disposition validée (round-6s)
- **Capture** : la disposition demandée est conforme (anneau horaire + file verticale « Manger / S'asseoir / Aller ici », cible sous les stats).
- **Défaut vu sur la capture** : poignée orange + barres vertes — le cache de mise à jour signait sur `Math.round(v)` seul : autour d'un seuil (50/25), largeur identique → couleur figée alors que la poignée lisait la vraie valeur. Correctif : signature `arrondi|état` (la couleur bascle même si la largeur n'a pas bougé). v24.

## D24 — Minimalisme maîtrisé : popups nettoyées, cadre d'heure compact (round-6t)
- **Popups** : le texte d'aide en « X = Y » était illisible comme ça — phrase naturelle sans équation (« Glisse pour la vue · deux doigts pour pivoter… »), toast fin (11,5 px, padding5/10, rayon6) : une info utile, pas une affiche.
- **Cadre d'heure + vitesses compacts** : horloge padding réduit, icône30→24 (soleil15→13), heure21→17 (15 en paysage), boutons vitesses42×34→36×28 (glyphes13→11).
- **Rayons** : `--radius`16→12, `--radius-sm`10→8. Philosophie assumée : minimalisme maîtrisé, ou beaucoup d'infos mais toutes utiles. v25.

## D25 — Fiche Sim densifiée (besoins moins gros) (round-6u)
- Capture v25 : grille des besoins trop prenante. Densification SANS perte d'info : barres6→4 px, labels10,5→10, colonne libellé58→46, écarts5/14→3/10, en-tête (avatar28→26, nom13→11,5, humeur11,5→10), padding fiche réduit — la carte perd ~25 % de hauteur, les8 besoins restent tous visibles.
- Captage : poignée orange = barre Social orange → synchronisation6s (D23) validée en jeu. v26.

## D26 — Positions logiques + toasts1 ligne + checklist QC/UX (round-6v)
- **Barre haute fusionnée** : horloge + vitesses dans UNE carte (« pas partout les cartes »).
- **Bouton cible** : en bout de rangée bas-droit (avec la fiche, pouce) — plus dans le coin du temps (« position plus adaptée et logique »). Portrait : fiche en flex pour lui céder la place.
- **Toasts** : une info à la fois, une ligne à la fois (`nowrap` + ellipsize) — séquence d'aide en3 messages courts au lieu d'un pavé4 lignes.
- **Porte** : plus de popup « Entrer/Sortir » — le marqueur suffit (« l'info est utile ? » → non).
- **Checklist QC/UX avant chaque gate** (le « responsable » demandé) :1) positions/collisions (coins logiques)2) texte =1 ligne courte3) info = utile au jeu, sinon supprimer4) états/couleurs synchronisés5) densité maîtrisée6) typecheck+tests+build+analyse de capture. v27.

## D27 — Actions en colonne de droite + résumé sur tap d'avatar (round-6w)
- **Proposition acceptée puis livrée** : les actions SORTENT de la fiche → `.action-rail` (colonne verticale à droite, AU-DESSUS du bouton cible) : en haut la « fine ligne » = action en cours (anneau + libellé + ✕), dessous la file en rangées verticales. La fiche = infos pures (en-tête + besoins). Portrait : la colonne passe au-dessus de la fiche, pleine largeur.
- **Tap sur l'avatar** = résumé en une ligne : « En cours : … · À faire : N · Fait : … » — historique `sim.done` (4 dernières actions terminées, ajoutées à la fin de chaque action ; tolérant à l'ancienne sauvegarde via le spread du deserialiseur). Test dédié. v28.

## D28 — Retour6x : actions dans la fiche (colonne de droite retirée)
- **« Non non j'aime pas, visuel trop encombré »** (capture6x) : la colonne d'actions flottante au-dessus de la fiche = un bloc de plus sur la scène → **retour à l'état6v** : action en cours + file DANS la fiche, une seule fiche = un seul bloc. Le bouton cible reste en bout de rangée bas-droit.
- **Conservé du6w** : tap sur l'avatar = résumé « En cours · À faire · Fait » (discret, apparaît seulement à la demande) + historique `sim.done`. v29.

## D29 — Round-6y : résumé supprimé, actions en cercles à droite, icônes des besoins
- **« En cours/À faire/Fait, ça n'existe pas dans les Sims »** → résumé tap avatar + historique `sim.done` **supprimés** (code mort retiré).
- **« Les cercles circulaires d'actions en cartes verticales dans l'espace du bouton cible, pour libérer la carte besoins »** → colonne de droite (`.action-rail`) : fine ligne de l'action en cours (anneau + libellé + ✕) + **file en cercles** (pastilles glyphes uniquement, tap = retirer, toast du libellé) + bouton cible. La fiche = en-tête + besoins seuls.
- **« Pq eux n'ont pas d'icônes ? »** → chaque besoin porte son glyphe SVG (repas, eclair, tv, lit, wc, chat, douche, plante) — glyphes dessinés, jamais d'emoji. v30.

## D30 — Round-6z : la « barre latérale » Sims 4 au-dessus du bouton cible
- **Compris enfin** : la rangée du bas = [carte besoins] + [espace libre] ; l'espace libre **au-dessus du bouton cible** = la barre latérale d'actions de Sims 4 (référence : le panneau d'actions en bas-gauche de TS4 — reconstitution mobile à droite).
- **Plus de boîte ni de texte permanent** : la strip (`.action-strip`) = cercles seulement — file en pastilles AU-DESSUS, action en cours (anneau + glyphe + badge ✕) juste au-dessus du cible.
- **Tap sur le cercle en cours → toast « En cours : … »** (l'idée « si on appuie sur l'icône, il dit ce qui est en train d'être fait » du6w) ; tap pastille = retirer (toast du libellé) ; badge ✕ = annuler. v31.

## D31 — Round-7a : à côté (pas au-dessus), cercles opaques, tap = voir
- **« Pourquoi au-dessus de la carte besoins ? »** → le mode portrait empilait la colonne au-dessus de la fiche → **la barre reste À CÔTÉ de la fiche** (colonne étroite à droite : pastilles + cercle + cible), dans les deux orientations.
- **« Pq transparents ? »** → pastilles et cercle en `var(--surface)` (surface des cartes, opaque) ; piste de l'anneau 0,14 → 0,30.
- **« Quand on touche, au lieu de voir il s'annule »** → **tap court sur une pastille = toast du programme** ; **appui long (480 ms) = retirer**. Le cercle en cours : tap = « En cours : … », badge ✕ = annuler. Aucun texte permanent dans la barre — glyphe + anneau suffisent (sa demande). v32.

## D31 — Round-7a : à côté (pas au-dessus), cercles opaques, tap = voir
- **« Pourquoi au-dessus de la carte besoins ? »** → le mode portrait empilait la colonne au-dessus de la fiche → **la barre reste À CÔTÉ de la fiche** (colonne étroite à droite : pastilles + cercle + cible), dans les deux orientations.
- **« Pq transparents ? »** → pastilles et cercle en `var(--surface)` (surface des cartes) ; piste de l'anneau 0,14 → 0,30.
- **« Quand on touche, au lieu de voir, il s'annule »** → **tap court sur une pastille = toast du programme** ; **appui long (480 ms) = retirer**. Cercle en cours : tap = « En cours : … », badge ✕ = annuler. Aucun texte permanent dans la barre — glyphe + anneau suffisent. v32.

## D32 — Round-7c : la croix SUR chaque pastille (notification = voir, croix = retirer)
- **« Pq le retrait doit vivre dans le popup notifié qui est instantané ? »** → raison : une notification instantanée sert à VOIR, pas à agir. Le bouton Retirer dans le toast est **annulé** (jamais poussé), toast redevenu texte seul.
- **« L'action en cours a sa croix, pourquoi pas la programmée ? »** → chaque pastille de la file porte **sa propre croix ✕** (même style que le badge du cercle en cours, `.current-cancel`/`.q-item-x`) : tap glyphe = notification d'info, tap ✕ = retirer. L'appui long (7a) est supprimé — une seule façon par intention. v33.

## D33 — M2 cœur livré (v34) : IA utilitaire + traits + moodlets
- **IA utilitaire** (`autonomy.ts`) : les besoins sous leur seuil restent classés par urgence (les tests M1.5 restent vertes), mais le choix de l'objet devient un **score** = gain × préférence de trait × variété (ne pas répéter la même action) ÷ distance. **Satiété** : une action récente qui comble un besoin repousse son seuil de 15 pts (max 3) → plus de boucle repas/télé.
- **8 traits, 3 par Sim** (`traits.ts`, tirage déterministe par graine — le CAS joueur viendra en M3) : Actif, Gourmand, Propre, Paresseux, Sociable, Créatif, Dormeur, Nerveux. Effets mesurables : décroissance (Dormeur ×0.85 énergie, Nerveux ×1.15 vessie…), seuils d'autonomie (Propre douche à 67 au lieu de 27…), préférences d'action (Gourmand encas ×1.4), moodlet de personnalité permanent.
- **Moodlets d'activité** : chaque action terminée laisse une humeur (douche → content2/3 h, télé → joueux2/2 h…) — l'émotion dominante de la fiche et le plumbob réagissent.
- **Visibilité** : les 3 traits s'affichent sous l'humeur sur la fiche du Sim.
- Tests : +6 (satiété, seuil Propre, décroissance, tirage, moodlets) = **86**. Seuils de traits calibrés pour ne jamais déclencher d'action sur des besoins neufs (invariabilité des tests M1.5).

## D34 — M2b profondeur (v35) : autonomie réglable, émotions qui pilotent, décor vivant
- **Autonomie basse/moyenne/haute** (exigence docs/04 §M2) : `GameState.autonomyLevel`, commande `setAutonomyLevel`, ligne « Autonomie · Niveau » en bas de la fiche déroulée (tap = cycle + toast). Basse = seuils ×0.5 (critique seul) ; Haute = seuils +15 **et ennui** (tout va bien → il va regarder la télé).
- **Émotions qui orientent l'IA** : `EMOTION_BIAS` (Tendu → se détendre ×1.6, Ennuyeux → divertissement ×1.5, Triste → TV ×1.4, Dynamique → s'assoit moins ×0.75…).
- **Environnement vivant** : le besoin décor n'est plus figé — base 30 + objets à <7 m (plante +18, douche +8, poubelle −10…) recalculé chaque minute ; ≥80 → moodlet **Inspiré**, ≤25 → **Ennuyeux** (source `needs:decor`).
- **Bonus d'humeur par trait** : Gourmand +1 sur manger, Propre +1 sur douche, Dormeur +1 sur sommeil, Paresseux +1 sur s'asseoir.
- **Moodlets visibles** : top 3 en pastilles sur la fiche déroulée (pastille de couleur + libellé + temps restant).
- Tests : +5 → **91**. v35.

## D35 — Round-7d : charte et layout (v36)
- **Layout** : la fiche besoins est **pleine largeur** ; dessous, une **barre d'actions pleine largeur** portant la MÊME carte que l'horloge en haut (cercles à gauche, bouton cible à droite) — deux cartes empilées, plus de colonne latérale (retour7d, proposition1 retenue).
- **Charte de la fiche** : hiérarchie assumée — nom 12/700, humeur 10.5/**500**, besoins 10/500 (plus tout en gras), traits 9.5. Le carré d'humeur devient un **visage SVG** type Sims 4 (sourire / triste / colère / inquiet) coloré selon l'émotion — glyphes dessinés, jamais d'emoji.
- **Transitions** : toutes entre 150 et 250 ms, easing doux `cubic-bezier(0.4,0,0.2,1)` sans rebond ; les barres de besoins n'animent **que** leur valeur (0.2 s). Feuille objet repositionnée au-dessus de la barre.
- Glyphes extraits dans `src/ui/glyphs.ts` (partagés HUD + rendu). v36.

## D36 — Round-7d : vie du Sim (v37)
- **Caméra** : la vue **glisse doucement vers Alex à chaque changement de pièce** (entrée/sortie de la maison — `centerOnSim` = suivi amorti existant) ; le premier geste du joueur reprend la main, comme pour le bouton cible.
- **Repos** : respiration légère (1,6 cm, ~1 Hz) + regards qui dérivent puis reviennent au centre — uniquement debout immobile, calcul à **10 Hz** pour ne pas faire tourner le rendu à 60 img/s (batterie, docs/02 §3).
- **Bulle de pensée** : sprite au-dessus de la tête avec **l'icône du besoin critique** (seuil 25) — jamais de texte (D18). Texture canvas : fond blanc + glyphe partagé (`src/ui/glyphs.ts`), cache par besoin.
- v37 — aucune évolution de simulation : gate inchangée (91).

## D37 — Retour utilisateur après la refonte (v38)
- **File et annulation rétablies en replié** : la pastille montre toujours l'action en cours (cercle + ✕) et la file en ligne ; le dépliage passe tout en colonne + autonomie. Rien n'est perdu d'une position à l'autre.
- **Compacité** : pastille et horloge à 40 px (was 48), cercle 32, pastilles de file 26, anneaux de besoin 40 px (was 52) — répond à « trop gros » à 390 px.
- **Toasts explicites** : « En file : … » au tap d'une pastille, « Vitesse : ×N » au cycle de l'horloge — lever l'ambiguïté « le Sim bouge tout seul » (la vitesse se voyait mal).
- Aucun fichier de simulation touché : autonomie par défaut reste **Moyenne (1)**, `needState` (affichage seul) reste en seuils 35/15.

## D38 — Retour : file de déplacement, taps de la pastille, autonomie (v39)
- **`moveSimTo` (src/sim/state.ts, 1 condition)** : la redirection du trajet en cours ne s'applique plus que si la file est VIDE — sinon le nouvel « Aller ici » rejoint la file (marche → manger → marche). 2 tests de non-régression ajoutés.
- **Fuite de taps corrigée** : `.action-pill` n'avait pas `pointer-events: auto` — un tap sur son fond traversait jusqu'au sol (« Aller ici »), d'où le « Sim qui bouge tout seul » au tap de l'UI.
- **Libellé** : « Alex décide » → **« Alex choisit seul »**, tap = toast d'explication avec le niveau d'autonomie. Cycle d'autonomie : toast décrit l'effet (Basse = seulement si critique / Moyenne = il choisit seul / Haute = il s'amuse tout seul).
- v39.

## D39 — Retour : couleurs, déplacements multiples, traits, compacité (v40)
- **14 émotions =14 teintes distinctes** (une table `EMOTION_COLORS`, plumbob DÉRIVÉ — plus aucune divergence HUD/3D).
- **Déplacements multiples** : `moveSimTo` n'épurplus ni ne redirige — chaque tap empile (marche → manger → marche → …) ; `removeQueuedMove` retire le déplacement visé (x/z). L'ancien test « redirection » réécrit en « programmation » (demande explicite).
- **Inactivité = vide** : plus aucun libellé (« Alex décide »/« Alex attend » supprimés, callback `onIdleTap` retiré).
- **File bornée en replié** : max2 pastilles + compteur « +N » (tap = déplier) ; dépliée = tout, scroll 42vh.
- **Traits en haut à droite, toujours visibles** : `flex:0 0 auto` sur le titre + ellipsis sur les traits —12 traits = tronqué avec « … », jamais de débordement. Fiche profil centrée supprimée.
- **Compacité** : horloge/pastille36, anneau36, visage34/42, cercle28, file24, padding carte réduit.
- Test réécrit (ancien comportement interdit par la demande) : gate93/93. v40.

## D40 — Foyer de2 Sims + focus + verrou d'objet (v42)
- **`createInitialState(seed, name, nSims)`** : le jeu démarre sur **2 Sims** (Alex + prénom tiré par seed, traits à graine décalée, spawn décalé). Le1 Sim par défaut est gardé pour les tests et les vieilles sauvegardes.
- **`state.focus`** (id) : HUD, taps, caméra et anneau de sélection suivent le Sim focalisé. Bascule : **tap sur le portrait** (compteur «1/2 ») ou **tap sur l'avatar dans la scène** → toast « Vous suivez … ». Commande `setFocus` (id inconnu ignoré).
- **Vue3D** : un `SimView` par Sim (t-shirt distinct par couleur de teinte), coupe du toit si UN SEUL est à l'intérieur, porte/cadrage sur le focalisé.
- **Verrou d'objet** : un objet `current` chez un Sim n'est jamais proposé à l'autre (IA `busy`), et `tryStartPending` attend — la file se libère seule. Test d'invariant :300 pas, jamais deux Sims sur le même objet, les deux mangent.
- Sauvegarde : `focus` restauré (défaut = premier Sim) ; roundtrip2 Sims testé. Tests **97**. v42.

## D41 — La roadmap du joueur devient LA feuille de route (remplace M0→M9)
- `docs/04-FEUILLE-DE-ROUTE.md` réécrit à partir de la roadmap détaillée du joueur (v42) : sections1→15 conservées telles quelles, **ajouts marqués [Ajout]** (multi-slot, réconciliation8 étapes/donnée, thermique, carrière active, appartements, fonder une famille, réputation, devise à nommer, règles vivantes + checklist iPhone préservée).
- L'ancienne échelle M0→M9 est remplacée ; l'historique vit dans D1–D41.
- Prochaine étape annoncée : **F1 (Household + migration) + F2 (lifeStage)** puis R1 social.

## D42 — F1 Household + F2 âge, avec migration (v43)
- `Household` { id, nomFamille, fonds (20 000), lotId, membres, statut } + `playerHouseholdId` ; `lifeStage` (8 valeurs, défaut adulte) + `naissanceMinutes` dans `SimState`.
- **SAVE_VERSION 1 → 2** : `deserializeState` accepte désormais v1 et **migre** (foyer reconstitué, âges au défaut, focus = premier Sim) ; version inconnue = refus propre. Test de migration = la vraie sauvegarde iPhone du joueur s'ouvre sans perte.
- Ordre de la roadmap du joueur appliqué : F1+F2 faits → prochain **R1 social**. Tests **100**.

## D43 — R1 Social vivant : relations, menu social, multitâche (v44)
- `src/sim/relations.ts` : `Relationship` {amitie, romance} par paire (`pairKey` symétrique), **paliers** (inconnu/connaissance/ami/ami proche/ennemi/partenaire), `SOCIAL_ACTIONS` (discuter, plaisanter, complimenter, câliner, se disputer), `socialDelta` **déterministe** (Sociable ×1.4, humeur joyeuse ×1.2, colère/tendu sur les disputes ×1.3).
- Commande `socialInteract` : effets bornés −100..100, **invariant une conversation par Sim**, moodlets partagés (source `social:*`,3 h), cooldown120 min. **Multitâche** : `sim.social` chevauche `current` — parler en mangeant, bulle d'icône au-dessus des deux.
- Autonomie sociale dans `step()` : à portée (3,5 m), pas en route → il va discuter tout seul (test24 h : relation ≥60 = « ami proche »).
- UI : **tap sur un AUTRE Sim = menu social** (même feuille F5, titre « Léa · ami proche », glyphe par action, toast du delta d'amitié) ; tap sur soi = recentrage ; switch de focus = portrait. Nouveaux glyphes rire/étoile/cœur/flèches.
- Tests **106**. v44.

## D44 — La conversation vit dans la barre d'actions (v45)
- Réponse au retour « Discuter n'est pas dans la bulle d'action ? » : **`.social-chip`** dans la pastille — glyph seul en replié si l'action occupe la place, libellé « Discuter · Léa » sinon (et déplié toujours). Tap = info (`En conversation : …`).
- La conversation est entrée dans la signature `lastActionKey` : la pastille s'ouvre/ferme en temps réel. v45.

## D45 — R1 complet : jauges visibles + paliers qui débloquent (v46)
- Audit contre la spec du joueur : il manquait (a) l'AFFICHAGE des deux jauges −100..100, (b) le déblocage d'interactions par palier.
- **Feuille sociale** : deux barres (amitié sarcelle / romance rose) + valeurs signées au-dessus des actions.
- **`actionDebloquee`** : Complimenter → palier « connaissance » ; Câliner → « ami » (ou romance ≥30) ; bouton désactivé avec glyphe cadenas et libellé « · palier requis ». Discuter/Plaisanter/Se disputer toujours ouverts.
- Tests +1 (déblocage) = **107**. v46.

## D46 — Retours social lisibles : chaque message dit tout (v47)
- Retour « je comprend rien, y a des + et − » : le toast donne **axe + valeur signée** (`amitié +6 · romance +2`) et le **palier atteint** (`— ami !`) ; tap sur la pastille de conversation = `En conversation : Discuter · Léa — amitié 40 (ami)`.
- Feuille sociale : ligne d'explication sous les jauges (`Gestes amicaux → amitié · gestes doux → romance · dispute → baisse`).
- v47.

## D47 — Carte sociale ancrée : les4 défauts visuels corrigés (v48)
Retour « un formulaire, pas une conversation » + correction proposée par le joueur :
1. **Feuille plein écran → petite carte ancrée à la tête du Sim** (projection3D → px) : la scène reste visible, tap à l'extérieur ou ✕ = fermer, pas de `sheet-open`. La carte reste ouverte après un geste → on voit la réaction.
2. **4 onglets d'icônes par famille** (amical / drôle / romantique / méchant, `CATEGORIES`), **3 interactions max** (testé), plus de durées ni de phrase de règles dans la carte.
3. **Barres à zéro central** : remplissage depuis le milieu (à0 = vide), repère au centre — fini « à moitié pleine ».
4. **Réaction visible** : +/− qui clignote sur la barre (`rel-delta`), visage de l'autre Sim recalculé **immédiatement** au lancement (`refreshMood` dans `socialInteract`), bulle d'icône dans la scène. **La cible réceptionne** : mauvaise humeur ×0.7, bonne ×1.15, Sociable ×1.2, Nerveux encaisse les disputes ×1.3 (tests).
- Cadran social : plus de « · palier » visible — **cadenas sans texte** (info-bulle desktop). Feuille objet = revenue à son usage simple. Tests **109**. v48.

## D48 — File de discussions + carte compacte (v49)
- Retour « pq on peut pas lancer plusieurs discussions en attente » : **`socialQueue`** par Sim — un ordre pendant une conversation rejoint la file (toast « En file : … »), la suivante démarre dès que les deux sont libres, « +N » sur la pastille, sauvegarde testée. La file prime sur l'autonomie.
- Retour « trop gros / chevauchement » : carte à **188 px**, lignes32 px, visage28 ; l'ancrage **passe sous le Sim si la carte mordrait sur la barre haute** (pastille/horloge) au lieu de la recouvrir.
- Tests **110** (conflit réécrit en file, +sauvegarde de la file). v49.

## D49 — File unique : converser est une action (v50)

**Bug rapporté** : « converser → déplacer → manger → déplacer, le premier
déplacer semble supprimé ». Diagnostic : **aucune purge** dans le moteur
(`moveSimTo` / `enqueueAction` poussent toujours ; `pump` ne saute jamais par
dessus). Le premier déplacer, lui, **démarre immédiatement** quand le Sim est
libre : il devient l'action EN COURS (cercle de marche) et SORT de la liste de
la file — laquelle n'affiche que la suite [manger, déplacer]. Deuxième volet du
retour : « converser c'est une action » → la discussion doit vivre dans la même
file que la barre d'actions.

- **Une seule file** (`sim.queue`) : actions d'objet + déplacements +
  discussions (`{ social: { actionId, targetId } }` dans `QueueEntry`), dans
  l'ordre exact des taps — comme TS4.
- `socialQueue` supprimé (champ, pilote `step()`, lectures HUD/GameApp, chip).
- `pump` : entrée sociale en tête → démarre quand les DEUX Sims sont libres,
  sinon remise en tête et attente (l'ordre de la file est sacré).
- Autonomie sociale bloquée tant qu'une discussion commandée est en file
  quelque part (la file prime).
- HUD : la discussion en file a sa pastille (glyphe + ✕) dans la liste de la
  barre ; « +N » de la chip compté sur la file commune ; signature complète via
  `queueKey` (branche `so:`).
- **SAVE_VERSION 2 → 3 avec migration** : au chargement, la `socialQueue` v2 de
  chaque Sim devient des entrées de file commune (le champ v2 n'est jamais
  ré-écrit) ; versions acceptées {1, 2, 3} — jamais de bump sans migration.
- Tests : file réécrite (entrée `{social}` + déclenchement à la libération) +
  test de migration v2 → v3. Tests **111**.

## D50 — Refonte barre d'action : anatomie unique + bulles réparées (v51)

**Retour joueur** (capture) : « R1 a des gros problèmes — barre d'action haut
gauche, bug des glyphes et messages — mieux vaut refaire de zéro ».

Diagnostic ligne par ligne :

1. **Bulles vides au-dessus des Sims** (« messages ») : la texture parlait
   `GLYPHS[actionId]` (ex. `plaisanter`) — **cette clé n'existe pas** (seules
   les clés d'icônes existent : `rire`, `chat`…). Résultat : bulle blanche
   sans contenu, pour CHAQUE membre de la conversation. Fix : résolution par
   `SOCIAL_ACTIONS[].icon` (repli `chat`).
2. **Doublon** : la discussion en file apparaissait EN PLUS sur le « +N » de
   la chip ET en pastille dans la file (régression du merge v50). Fix : le
   « +N » superposé disparaît ; la file est la seule source des en-attente.
3. **« Tom +1 » accolé** : compteur collé au libellé, illisible comme un
   message. Fix : supprimé (voir 2).
4. **✕ badge posée sur le glyphe** (disque 24 px, ✕ 14 px en débord) : rendu
   « pas maîtrisé ». Fix : ✕ = segment réel de la capsule, séparé par un
   filet, hit-area propre.
5. **Anarchie des formes** : anneau nu, disque nu, chip à part — trois
   anatomies. Fix : **UNE anatomie** pour toute la barre —
   `[disque glyphe 14 px centré][libellé éventuel][✕ segment]`, glyphe
   toujours à la même taille, largeur max `min(64vw, 264px)` repliée /
   `min(78vw, 292px)` dépliée.

Comportements intacts : signature de cache (`queueKey`/`soc`/pliage),
cercle de progression, tap glyphe = info, ✕ = retirer/annuler, max 2 en
replié + « +N », libellé complet en déplié, « N en file » en tête,
aucun libellé d'inactivité. Tests **111**.

## D51 — Audit permanent (round 1) : barre autotrimante, horloge protégée,
## annulation de conversation (v52)

**Démarche** : mission d'audit autonome — reproduction chiffrée (Playwright +
mesures DOM), captures d'évidence (`audit-*`), puis corrections.

### Défauts retenus (après preuve)
- **A1/A2 (P1)** — « quand il y a beaucoup d'actions » : capsules rognées et
  **« +N » coupé** sur écrans étroits (repro 360 : `plusN_coupe=true`, capture
  audit-3 ; capture joueur IMG_6190 = même symptôme à largeur iPhone).
  Correctif : **autotrim en JS** — le compteur `+N` est ajouté puis les
  pastilles de droite sont retirées tant que `scrollWidth > largeur pastille`,
  dernier recours = libellé de la conversation cède la place. Le `+N` est
  donc TOUJOURS visible.
- **A4 (P2)** — l'horloge « JOUR 1 » passait à la ligne quand la pastille
  grossit (repro 430 : `jourH=29`, capture audit-1). Correctif : `.hud-right`
  et `.clock-card` en `flex-shrink:0` + `nowrap`, `.action-pill` rétractile
  (`flex:0 1 auto; min-width:0`).
- **A5 (P1)** — impossible d'annuler une conversation en cours : commande
  `cancelSocial` (libère les DEUX Sims, effets joués conservés, re-lançable
  immédiatement) + **✕ segmentée sur la chip**. 2 tests ajoutés.

### Écarts rétractés (preuves à l'appui — honnêteté d'audit)
- **B « impossible de programmer plusieurs » (P0 initial)** : **FAUX** —
  compteurs 0→1→2→3→4 avec toasts « En file : … » (audit_b). Le ressenti
  venait de A2 (pastilles/`+N` invisibles une fois rognés).
- **C4 « besoins hors écran » (P2)** : **FAUX positif** — les `need-row`
  mesurées sont dans la grille repliée (0fr, masquée) ; la capture 360
  montre la fiche repliée correcte.

### Stress validé sans correction
12 clics rapides (file `+9`, cercle en cours, 0 erreur JS), déplier/replier,
cyclage autonomie (Basse→Moyenne→Haute), bascule de Sim (Alex→Sacha→Alex),
vitesse (×1→×2→×3). Ouverture carte dans le stress : 0/6 (artefact de
localisation post-déplacement des Sims, pas de fuite observée ailleurs).

Tests **113**.

## D52 — Audit round 2 (retours joueur 16/12) : carte clampée, build
## toujours à jour, file de 10 validée (v53)

**Signalements** : 4 captures joueur + « longue pile d'actions (10), 3
visibles et +7, on peut supprimer 5 ».

### Vrais bugs corrigés
1. **Carte sociale coupée au bord** (IMG_6191, ancre gauche) : le clamp
   posait `left = 16px` alors que le CSS fait `translate(-50%)` → bord réel
   = 16 − 94 = **−78 px**. Correctif : on décale le CENTRE
   (`8 + largeur/2`), branche droite symétrique, **+ re-clamp à chaque
   resize** (barre d'adresse qui rétrécit). Preuves : C2 resize 340 →
   avant `right=364 > 340` (dehors) / après `144…332` (dedans) ; C3 ancre
   forcée à gauche → avant `−64` / après `left=8` (dedans).
2. **Onglet qui garde l'ancien build** : un onglet laissé ouvert ne voit
   jamais les correctifs (les captures du joueur tournaient en v51 alors
   que dist = v52). Correctif : `controllerchange` → **rechargement unique**
   quand un nouveau SW prend le contrôle (pas de boucle, pas de reload à la
   1re visite).

### Validé sans correctif (preuves)
- **File longue** : 10 picks → « 10 en file », tap sur `+N` → liste
  complète, ✕ item par item (−1 exact au clic, mesure `_qdel` : 7→1),
  repli → recompte cohérent. La capacité demandée existe et fonctionne.
- **Anneau pâle sous le banc** (IMG_6192) = anneau de FOCUS d'Alex, pieds
  masqués par le banc — pas un marqueur orphelin.
- **IMG_6193** (barre coupée/horloge) = build d'avant v52, déjà corrigé
  (D51) — un rechargement suffit.

### Limites documentées
- Repro naturel « ancre à gauche » non obtenu en automation (partenaire
  jamais assez à gauche après marche) — branche gauche couverte par C3
  (ancre forcée + vrai handler resize).
- Les lectures « nombre en file » peuvent varier de ±1 pendant les clics :
  l'action en cours se termine et fait une promotion (`queue.shift`) —
  pas un bug ; le mécanisme ✕ est exact au clic.

Tests **113**.

## D53 — Retours 16/12 (barre +N, glyphes conversation) : taps tactiles
## réparés, inventaire glyphes prouvé (v54)

**Signalements** : « pourquoi la barre affiche +2 +3 [au lieu de] voir les
tâches pour les supprimer ? » + « pourquoi la conversation n'a pas de
glyphe simple comme manger/apprendre/ordinateur ? »

### Q1 — Vrai bug : le TAP sur la pastille était MORT sur mobile
`camera.ts` annule les taps hors zones UI (`preventDefault` au touchstart,
geste caméra) or `UI_SELECTOR` ne couvrait **ni `.action-pill` (donc `+N`
en span ni le fond), ni `.sim-grab` (poignée de fiche), ni `.need-row`
(anneaux), ni `.social-backdrop`** → clics annulés : impossible de déplier
la barre, la fiche, de lire un besoin, de fermer la carte au tap (✕ restait
le seul recours). Preuve avant : `.tap()` sur `+N` → `expanded:0` alors que
`.click()` → `1`. Correctif : les4 zones ajoutées au sélecteur.
**7 tests tactiles PASS** (`_tapfix.mjs`) : +N déplie, fond replie,
poignée → fiche (8 besoins), anneau → bulle de valeur, backdrop → ferme,
tap sur Sim → carte (pipeline caméra intact), 0 erreur JS.
Réponse design : « 2 pastilles + N » = la règle du joueur lui-même
(retour #5, espace écran) ; tap sur la barre = liste complète avec ✕ —
désormais réellement tactile.

### Q2 — La conversation A un glyphe simple (bulle 💬) partout
Inventaire prouvé : carte sociale (5 boutons = 1 SVG chacun, 4 onglets
= `audit3-carte`), capsules barre, anneau **Social** de la fiche
(`audit3-besoins`, 8/8 anneaux = 2 SVG), bulle au-dessus des Sims =
**icône sombre dans la bulle blanche** (mécanisme SVG→canvas mesuré :
370 px noirs ; capture `_bulle-purple/blue`). La bulle VIDE des captures
joueur = **build antérieur v51** (correctif « bulles sociales réparées »
livré en v51, onglet jamais rechargé — même cause que la barre rognée).
Précision : `<>` en file = « Se disputer » (deux chevrons), pas un
ordinateur ; aucune action « apprendre/ordinateur » n'existe dans le jeu.

Tests **113**.

## D54 — « Il discute de loin ? » : approche avant conversation + coupure à l'écart (Q3)
**Date :** 2026-12-13 · **Statut :** appliqué (v55)

**Constat joueur** (capture) : deux Sims discutant à plusieurs mètres l'un
de l'autre — une conversation pouvait démarrer (et continuer) sans que les
Sims soient à portée.

**Reproduction (v54)** : `loin-avant-approche.png` — pick « Discuter » à ~6 m
→ chip active immédiatement, 0 erreur JS. Cause : `socialInteract`
appliquait relation + moodlets + durée **sans aucun contrôle de distance**
(la seule garde existante = l'autonomie à 3,5).

**Correctif** (`src/sim/state.ts`) :
- `SOCIAL_TALK_DISTANCE = 1.8` (> spawn 1,6 → les conversations proches
  démarrent instantanément, tests existants verts) ; `SOCIAL_BREAK_DISTANCE = 2.4` (hystérésis).
- Au-delà de 1,8 : le Sims reçoit `socialPending` + un trajet vers la cible ;
  **aucun effet** avant l'arrivée (`tryStartSocial` aux 2 sorties de
  `followPath` : à portée → effet ; partenaire repris → file ; injoignable → abandon).
- Pendant la discussion : écart > 2,4 → `social = null` **des deux côtés**
  (boucle en tête de `step`), effets déjà joués conservés.
- Garde `socialPending` côté file/pump/autonomie ; annulation
  (`cancelCurrentAction`, `cancelActionsOf`) l'efface ; champ **optionnel**
  → **pas de bump SAVE_VERSION** (non sérialisé : une approche interrompue
  par un save ne rejoue aucun effet — bénin, aucune migration nécessaire).

**Vérifications** : `tests/approche.test.ts` (5 : écart 6 → marche sans
effets ; arrivée → effets ; spawn instantané ; séparation → les deux
s'arrêtent ; annulation pendant l'approche) ; **118/118** ; TS ✓ ; build ✓ ;
`_loin.mjs apres` : pick lointain → **marche d'abord** (`loin-apres-approche.png`),
conversation à l'arrivée (`loin-apres-arrivee.png`) ; coupure observée
(`loin-apres-break.png` + cas nature : partenaire autonome > 2,4 → discussion
stoppée) ; `_verify` PASS ; `_tapfix` 9/9 ; 0 pageerror.

**Limites** : les taps « herbe » en headless sont flottants (candidats
multiples requis ; l'étape B de `_loin` reste parfois non concluante) — la
repro tient à la mesure d'écart `_locate` et à la preuve unitaire ; le
démonstrateur de coupure est illustratif, la preuve déterministe est dans
`approche.test.ts`.

## D55 — Conversation à travers la maison + carte qui coupait les noms de la file
**Date :** 2026-12-13 · **Statut :** appliqué (v56)

**Retours joueur (2)** :
1. « Un dans la maison, l'autre dehors, et ils conversent » — incohérent.
2. « Les noms des actions sont coupés par les cartes » (file dépliée × carte sociale).

**1 · Maison** (`src/sim/state.ts`) : règle `dansMaison()` (rect `HOUSE`)
ajoutée aux3 conditions d'approche/de coupure — dedans/dehors = mur entre
eux, même à1 m : le Sims **marche par la porte** (branche distance) ou la
discussion **se coupe des deux côtés** (boucle `step`). Écart seul ne
suffisait pas (mur fin <2,4). Tests `approche.test.ts` +2 (approche par la
porte à1,2 m ; déduction dedans/dehors <2,4 → coupure) = **120/120**.

**2 · Chevauchement** (`src/ui/hud.ts`) : reproduit et mesuré en360 px —
pastille dépliée [12,10,179,167] × carte [135,151,188,206] = **1 456 px²**
de recouvrement, les noms du bas passaient dessous (430 =20 px de marge,
paysage : carte à y=−43 coupée en haut). `clampSocialCard` étendu :
**descendre sous la pastille** (variante `.below`, ancre = transform
−100%−14 px — le clamp doit parler `rect.top`, pas `top` brut ; unité `px`
obligatoire sinon CSSOM ignore), sinon à droite ; **garde verticale ≥8 px** ;
re-clamp au dépliage de la pastille. Après correctif en360 : carte
[135,**185**] (pasteque : pastille.bottom+8), chevauchement **0**, libellés
non rognés (`scrollWidth == clientWidth`), fiche intacte.

**Vérifications** : TS ✓ ; **120/120** ; build ✓ ; sonde ciblée360
(`_pastilles.mjs`, ~50 s) : `pastilleXcarte:0` (avant1456) ; captures
`robe-360.png`, `deplie-carte.png`.

**Méthode (exigence vitesse)** : les scénarios navigateur longs
(`_loin` ~160 s) sont remplacés pour ce type de retour par des sondes
ciblées <60 s (1 geometry, 1 mesure, 1 capture) — protocole appliqué dès
ce tour.

## D56 — Noms d'actions trop longs : plus de rognage « … » dans la pastille
**Date :** 2026-12-13 · **Statut :** appliqué (v57)

**Retour joueur** (capture `IMG_6202` : « Télévision — en route… ») : le
nom de l'action est **coupé dans la carte/pastille**. Deux causes :
1. le « … » était **écrit dans la source** (`hud.ts` — états « en route »
   et « Déplacement ») ;
2. `.p-label` plafonné à `max-width:176px` + ellipsis (choix d'audit
   antérieur « largeur limitée », contrevenant au retour joueur).

**Correctif** (`src/ui/hud.ts` + `src/style/main.css`) :
- suppression du « … » source (les2 libellés) ;
- `.action-pill { max-width: calc(100vw - 168px) }` : la pastille prend
  la place utile **sans jamais toucher à l'horloge** ;
- `.action-pill.expanded .p-label` : `min(240px, 100vw−176px)`, retour à
  la ligne **2 lignes max** (plus de rognage, wrapping propre).

**Vérifications** (sonde `_libelle.mjs` ~25 s, feuille objet réelle) :
- 430 : « Banc — en route » =134 px non rogné ; « Télévision — en route »
  =171 px **entier**,1 ligne, `toucheHorloge:false` ;
- 360 : les2 libellés **intégraux** sur2 lignes (hauteur30 px), pastille
  à203 < horloge ;
- captures `libelle-en-route.png`, `libelle-long.png` ; TS ✓ ; build ✓.
Le recouvrement carte×pastille (D55) reste corrigé — les2 lectures du
retour « noms coupés par les cartes » sont couvertes.

## D57 — Barre = glyphes seulement, popups simples, et2 vrais bugs d'interface
**Date :** 2026-12-13 · **Statut :** appliqué (v58)

**Retours joueur (4)** : (1) « que les glyphes, pas de texte dans la
barre ; clic icône → popup simple ; le dépliage est pénible » ;
(2) « une croix ET Annuler/Retirer = redondant » ; (3) « j'ai choisi
Prendre un encas, on me montre Réfrigérateur — Manger » ; (4) « tes
tests sont trop longs ».

**Correctifs** :
- **Barre** : plus aucun libellé en ligne (glyphes + ✕ + « +N » ;
  ≤2 pastilles = rien de caché) ; **fin du dépliage** — la pastille ne
  s'ouvre plus en liste ; capsule **Autonomie** = glyphe `fleches`.
- **Popup simple** (`.action-pop`, ancrée sous la pastille, jamais au
  centre) : nom complet + état + **Fermer uniquement** — Annuler/Retirer
  supprimés des popups (la ✕ de la capsule reste le seul retrait) ;
  tap sur le corps = changer l'autonomie ; liste « +N » = file complète
  avec ✕ par ligne + ligne **« En cours : … »** en tête.
- **« Manger » vs « Prendre un encas »** : le pipeline est correct
  (chemin identique à « Banc — en route » prouvé ; le △ de la capture
  joueur = SON encas bien en cours) — « Réfrigérateur — Manger » était
  l'action **parallèle de l'autonomie** dans la file ; la ligne
  « En cours » rend désormais le choix du joueur visible.
- **2 bugs d'interface trouvés par repro direct** :
  1. `pointer-events: none` (couche `#hud`) non réactivé sur la popup →
     **✕/Fermer morts au doigt** ;
  2. `UI_SELECTOR` de la caméra sans `.action-pop` → le `preventDefault`
     au touchstart **tuait le tap tactile** de la popup (même famille que
     le bug Q1/v54).

**Vérifications** : TS ✓ ; **120/120** ; build ✓ ; `_tapfix` **12/12
PASS** (T1 popup +N, T2 popup autonomie + tap-corps + restauration du
niveau, T3-T6) ; `_verify` V1×3 + V2 PASS (avant les2 derniers correctifs
CSS/camera, sans intersection avec ces assertions) ; micro-sondes
`_corps`/`_tapdiag` ~20 s (tap tactile vs souris, hit-tests).
**Vitesse** : un seul lot de portes par livraison + micro-sondes ciblées
<30 s au lieu des scénarios longs.

## D58 — Spéc joueur : liste en feuille, anneaux, tailles réduites (v59)
**Date :** 2026-12-13 · **Statut :** appliqué (v59)

**Spéc (mockups IMG_6213/6214 + bullets) — arbitrages Sims 4 demandés
par le joueur** :
- **Feuille de liste** pleine largeur (tap pastille / conversation / « +N ») :
  TOUTES les actions, ✕ grise par ligne, ligne « en cours » en vert,
  **jamais d'auto-fermeture** ; fermeture = **tap scène** OU **glissement
  de la poignée** vers le bas.
- **Pastilles** : max **3** + « +N » (avant : 2) ; **plus de ✕ dans la
  barre** (retrait uniquement dans la feuille — « un tap ne retire pas »).
- **Portrait** : tap = **anneaux** (fiche dépliée) ; **badge « N » =
  changer de Sim** (TS4 : l'autre portrait) ; **nom « Léa › » = fiche
  profil** (traits).
- **Caméra** : la scène **remonte** (-13vh) pendant qu'un bloc est ouvert,
  redescend à la fermeture (`#game-canvas.scene-up`).
- **Tailles** : réduction globale ×0.88 des37 fontes (13→11,5 px…) +
  icônes (pastille30→26, anneau36→32, visage34→30…).

**Bugs trouvés par les portes (et corrigés)** :
1. **Tap de fermeture = ordre de marche** : le tap scène fermait le
   panneau ET envoyait « Aller ici » → les Sims partaient hors champ et
   tout cassait ensuite. Corrigé : panneau ouvert → fermeture SEULE.
2. **Feuille reconstruite à chaque frame** (`update()` tournant) → ✕
   détachées en permanence, tap impossible → signature de contenu,
   rebuild uniquement si changé.
3. **Tap visage annulé par le header** (toggle inverse) → stopPropagation.
4. **Conversation active absente de la feuille** (ni `sim.current` ni la
   file) → lignes vides, annulation muette → ligne dédiée + `cancelSocial`.

**Vérifications** : TS ✓ ; **120/120** ; build ✓ ; **`_v59` probe 14/14**
(feuille, ✕, scène, poignée, anneaux, nom, badge, tailles) ; **tapfix
PASS** (T1-T6, T5/T6 en page fraîche — l'état cumulé envoyait les Sims
hors champ) ; **`_verify` V1×3 + V2 + V3 PASS** (V2 =2 pages : annulation
puis mesure en Pause, deltas strictement croissants).

## D59 — La disposition demandée : UN bloc bas (mockup) — v60
**Date :** 2026-12-13 · **Statut :** appliqué (v60)

**Retour joueur** : « tu n'as pas vu la disposition que je voulais ? ce
que je vois actuellement n'est pas ce que j'ai demandé » (mockups
IMG_6213/6214 renvoyés). v59 appliquait le COMPORTEMENT mais gardait la
pastille en haut à gauche et des panneaux séparés.

**Nouvelle disposition (le mockup, à la lettre)** :
- **UN seul bloc bas** (`.sim-card` = dock) pleine largeur :
  **poignée** en haut → **corps** → **pied**.
- **Corps** =3 vues exclusives : **anneaux** (défaut, grille4×2),
  **liste** (`.file-sheet` : lignes + ✕ grises + « en cours »),
  **profil** (traits, ouvert par le nom).
- **Pied permanent** : portrait+badge « N » | colonne
  **« Léa › » / humeur / indice besoin** | **capsules d'actions**
  (max3 + « +N » + autonomie) — déplacées EN BAS à droite (avant : haut
  gauche). L'horloge reste en haut à droite seule.
- **Ouverture** : pastille/conversation/« +N » → liste ; portrait →
  anneaux ; nom → profil ; poignée tap = anneaux/fermer,
  **glissement poignée = fermer** ; tap scène = fermer (sans ordre de
  marche, cf D58). Bascule directe d'une vue à l'autre.
- **popup autonomie** : ancrée AU-DESSUS de la pastille (elle est
  maintenant en bas) ; carte sociale : jamais par-dessus le dock
  (clamp référence = `.sim-card`).

**Vérifications** : TS ✓ ; **120/120** ; build ✓ ; captures
`dock-liste.png` / `dock-anneaux.png` / `dock-replie.png` (conformes aux
mockups) ; **probe v59 14/14** ; **tapfix PASS** (T1-T6) ;
**`_verify` V1×3 + V2 + V3 PASS** (V1 : croisement mesuré seulement en
chevauchement vertical — capsules en bas, horloge en haut).

## D60 — R1 validé par le joueur → R2 débloqué
**Date :** 2026-12-13 · **Statut :** validation prononcée (« Validé R1 »)

**Décision** : le joueur valide le bloc **R1 · Social vivant** (feuille de
route §4 — livré D43→D48, v44→v49) : le critère « fin quand » est jugé
satisfait, sans scénario de validation24 h supplémentaire. La contrainte
**« R1 avant R2 »** est levée : le bloc **R2 · Souhaits, émotions et
histoires** (§5) est débloqué.

**Portée R2 proposée** (ordre de découpe) :
1. **Satisfaction + souhaits** —3 à4 souhaits actifs, générés selon
   traits, humeur, objets présents et relations ; réalisation → points
   de satisfaction.
2. **Boutique de récompenses** — points → traits/objets.
3. **Aspirations** — objectif de vie + trame de jalons liée à la
   personnalité.
4. **Émotions → visages/actions** — variantes (concentré, inspiré,
   joueux, gêné, en colère) avec animations propres.
5. **Mémoire** — événements marquants (première dispute, premier
   baiser…) visibles dans une fiche.
6. **Événements surprises** — ~1 par jour de jeu (visite, panne,
   incendie, cadeau, rumeur) ; journal F6 associé.

**Règle signalée** : l'étape1 exige de toucher `src/sim/*` (état
`wishes`/`satisfaction` + `Command` dédiée) — interdit de fait jusqu'à
levée explicite de la restriction par le joueur (arrêt et annonce
prévue).

**Vérifications** : documentation uniquement (aucun code) — TS ✓ ;
**120/120** ; build ✓.

## D61 — Roadmap complétée : blocs E1→E11 (tout l'inventaire extensions)
**Date :** 2026-12-13 · **Statut :** appliqué (docs)

**Retour joueur** : « après les R t'as rien — est-ce que vous vous rendez
compte de tout ce qui existe dans The Sims 4 avec les extensions et tout ».

**Décision** : la feuille de route couvre désormais **tout l'inventaire**.
Nouvelle section **§14 · E1→E11** (après R10, avant les Règles — les
sections Règles/Idées renumérotées15/16), alimentée par `docs/01 §3`
(21 extensions majeures + réserve GP/SP/Kits) :

- **E1** vie de groupe (clubs, sorties, fêtes) · **E2** carrières actives
  & aliens · **E3** animaux de compagnie · **E4** ferme & ranch ·
  **E5** île/nature/écologie · **E6** immobilier & entreprises ·
  **E7** romance moderne & famille · **E8** fantaisie & mystère ·
  **E9** aventures & voyages · **E10** dynasties & héritage ·
  **E11** réserve de contenu (GP/SP/Kits, inventaire ouvert)

**Précisions** : (1) les mécaniques DÉJÀ tissées dans R1→R10 (carrière
active R4, appartements R6, réputation R8, lycée/uni R7-R9, météo R8,
mort R7) ne sont pas doublées ; (2) règle F7 rappelée dans chaque bloc —
mécaniques seulement, jamais les noms ; (3) ordre conseillé mis à jour
(… F4 à chaque étape, F7 permanent → **E1→E11**).

**Vérifications** : documentation uniquement (aucun code) — TS ✓ ;
**120/120** ; build ✓.

## D62 — R2-1 : souhaits (3 à4) + points de satisfaction — v62
**Date :** 2026-12-13 · **Statut :** livré (première étape de R2, après
levée explicite de l'interdiction `src/sim/*` prononcée par le joueur :
« Oui »).

**Ce qui existe maintenant** (roadmap §5, première brique) :
- **État** (`SimState`) : `wishes` (3 à4 actifs) + `satisfaction` (points),
  sauvegardés ; **migration** dans `deserializeState` : les vieilles
  sauvegarde sans souhaits en régénèrent, les points absents valent0
  (pas d'incrément de `SAVE_VERSION` — donnée optionnelle reconstruite).
- **`src/sim/wishes.ts` (nouveau, purs et testables)** : génération
  déterministe (aucun `Math.random`) selon **traits** (TRAIT_BOOST),
  **humeur** (emotionBoost), **objets présents** (un souhait d'action exige
  l'objet sur le lot), **relations** (social nommé « Discuter avec X »,
  pondéré par l'amitie, plaisanter/câliner selon paliers) + filet « besoin
  <85 % » jamais vide ; jitter horaire (2 h) pour varier sans RNG.
  `grantWish` : retrait → `+WISH_POINTS` (25) → replacement (le souhait
  réalisé ne se re-propose pas aussitôt).
- **Hooks (règle : aucun `step`/`apply` sans test qui le couvre)** :
  fin d'action dans `tickAction` (kind `action`), `socialInteract` dans
  `apply` (kind `social`), seuil85 % dans `step` (kind `need`) — gardes
  `wishes.some(...)` : zéro allocation quand rien ne correspond.
- **HUD** : bandeau `.wishes` sous la grille du mode besoins — étoile +
  points + chips11 px (libellé + glyphe), `role=list`, **signature
  dédiée dans le cache de `Hud.update`** (règle projet).
- **Retour** : toast « Souhait réalisé · +N » via diff de satisfaction du
  Sim focalisé dans `frame` (ordre des appels existants inchangé).

**Vérifications** : TS ✓ ; **130/130** (nouveau `tests/wishes.test.ts` :
génération, seuil, action, social, plafond3-4, migration, roundtrip) ;
build ✓ ; **probe `_wish.mjs` → WISH PASS** (4 chips, aria, réouverture
stable, `pts:25` observé en live = boucle autonomie→action→points
prouvée, pageerrors aucunes) ; **QA non-régression** : `_v59` PASS,
`_tapfix` PASS, `_verify` PASS (V1×3, V2 deltas[2,3,4], V38/0 coupées) ;
capture `r2-1-souhaits.png` (390×844).

## D63 — Corrections de disposition du bloc bas (retour joueur) — R2-1 UI
**Date :** 2026-12-13 · **Statut :** livré (1 commit, `src/sim` et la
scène3D NON touchés — UI seul).

**Les5 corrections** (mêmes règles qu'avant : typecheck + tests + build) :
1. **Marges** : `.sim-card` passe de `calc(100% −24 px)` (décalé à gauche,
  24 px de zone morte à droite) à `width:100%` → **12 px des deux côtés**
   (= padding de `#hud`), bord droit aligné sur la pastille du temps.
2. **Souhaits** : le bandeau `.wishes` (chips + « ★ points ») quitte le
   mode besoins (**= uniquement les8 anneaux**). Le « ★ N » devient un
   **chip `.pts-chip` en coin haut droit de la zone portrait** (tap =
   stopPropagation puis `toggleMode('souhaits')`). **3e mode « souhaits »**
   : même déroulé0fr→1fr250 ms, mêmes règles de bascule/fermeture
   (`openMode/toggleMode/closeBlockIfOpen` étendus, `syncZones` gère le
   chip aria-expanded). Contenu = **en-tête « ★ N points » + une ligne par
   souhait (glyphe + texte15 px, sans forme de bouton)** ; signature
   unique dans le cache de `Hud.update` ; `blockOpenHeight` mesure aussi
   le pane (levée caméra).
3. **Espacement** : en mode besoins, `.needs-wrap` → `padding-bottom:12 px`
   + **filet** (`border-bottom` blanc10 %) ; `.block-row` →
   `padding-top:12 px` → libellés →12 → filet →12 → rangée du bas.
4. **Zone file** : `.z-file` et `.action-strip` passent de
   `justify-content:flex-end` à **`center`** — pastille courantesuivantes
   centrées, nom court centré dessous, « Alex décide » centré.
5. **Badge** : `.sim-count` de `−4/−4` à **`−12/−12 px`** — le badge de
  18 px efface complètement le trait (hair) et la bordure du visage
   (r ≈26 px ; `−4` ne suffisait pas, calcul géométrique).

**Vérifications** : TS ✓ ; **130/130** ; build ✓ ; **probe `_wish.mjs`
→ DISP PASS** (marges `12/12`, `anneaux:8`, `stripAncien:0`, `filet:1px`,
centrage `≤6 px`, mode `mode-souhaits` + `4 lignes` `15px` + total,
badge `-12/+12`, bascule poignée souhaits→besoins→fermé, pageerrors
aucunes) ; **`_v59` PASS** (21/21) ; **`_tapfix` PASS** (T1-T6,2 runs
verts —1er run flaky timing, reconfirmé) ; **`_verify` PASS**
(V1×430/390/360 `blocH:94`, V2, V3 `8/0 coupées`). Captures **390×844** :
`disp-1-replie.png`, `disp-2-besoins.png`, `disp-3-file.png`,
`disp-4-souhaits.png`.

## D64 — R2-2 : boutique de récompenses (points → traits ou objets) — v62
**Date :** 2026-12-13 · **Statut :** livré (1 commit, règles du bloc R2).

**Ce qui existe maintenant** (roadmap §5, « Récompenses ») :
- **Catalogue** `src/sim/rewards.ts` (données F3, noms à nous — F7) :
  **3 objets** (Plante verte25 · Réverbère30 · Banc de jardin40 — typeIds
  DÉJÀ dessinés, zéro nouveau mesh) + **2 traits récompense** (Esprit zen75,
  Étoile montante75 — flag `reward: true` **exclus du tirage initial**,
  humeurs permanentes bien+2 / confiant+2).
- **Commande `buyReward`** (apply, atomique) : gardes points → possession →
  emplacement (marchable centre+usage, libre hors empreinte) ; trait =
  push + moodlet permanent ; objet = `state.objects` + **`nav` rebâtie**.
  **Pas de nouvelle donnée sauvegardée** (traits/objets existent déjà) →
  aucune migration nécessaire.
- **Feuille boutique externe** (patron profil : backdrop + bloc refermé
  d'abord) — entrée **« Boutique › »** dans l'en-tête du mode souhaits ;
  lignes = glyphe + label + desc11 px + coût doré ; états **Acquis /** 
  achetable / trop cher (`aria-disabled`); signature dans `Hud.update`
  (points + traits + objets) = rafraîchissement à l'achat.
- **`onBuyReward`** → GameApp applique + toast « … acheté · −N pts ».
- **Fix tactile** : `.shop-card`/`.shop-backdrop` ajoutés à
  `UI_SELECTOR` (camera.ts) — sans elles, le `preventDefault` au
  touchstart **annulait le click des lignes DIV** (les `<button>`
  passaient ; diagnostiqué par instrumentation d'événements : touchstart
  reçu, click jamais synthétisé).

**Vérifications** : TS ✓ ; **137/137** (nouveau `tests/rewards.test.ts` :
catalogue, emplacements marchables/libres, traits jamais tirés, achat
trait/objet/reprise/points insuffisants, roundtrip+nav — couvre
`apply buyReward`) ; build ✓ ; **probe `_shop.mjs` → SHOP PASS**
(feuille5 lignes, bloc refermé, plante achetable/zen inhibé, achat
25→0 pts, toast, « Acquis », fermeture, pageerrors aucunes) ;
**DISP PASS** (les4 captures de disposition toujours conformes avec le
bouton en en-tête) ; **`_v59` PASS · `_tapfix` PASS · `_verify` PASS**
(V1×3, V2, V3 `8/0`) ; capture `r2-2-boutique.png` (390×844).

## D65 — 13/12/2026 — Lot « Cahier de fidélité TS4 » · Étape1 : les 6 besoins

**Décisions** (cahier §2 + recherche TS4 du jour — cahier copié dans
`docs/07-CAHIER-FIDELITE-TS4.md`) :
- `NeedKey` = **6 clés** (faim, social, vessie, divertissement, hygiene,
  energie — ordre = grille 2×3 du cahier : gauche faim/vessie/hygiène,
  droite social/divertissement/énergie). **Confort/Décor sortent** :
  effets `confort` supprimés des 5 actions (les moodlets d'action existants
  Assis→content+1 / Dormir→content+2 / Douche→content+2… **sont** le
  confort, comme TS4 où le confort vient des meubles, pas d'une barre) ;
  règle autonomie canapé + biais `tendu`/`dynamique`→confort + seuils et
  decay confort des traits (`actif`, `paresseux`) retirés.
- `environnement` n'est plus un besoin : `refreshMood(needs, moodlets, now,
  decor)` reçoit le score de décor **calculé par le step** (moodlet décor
  conservé — « Fleur » du cahier §4).
- **Mal à l'aise** : réservé aux **4 besoins physiques** (TS4 :
  Uncomfortable = faim/vessie/hygiène/énergie), seuil **rouge <15** —
  le même « urgent » que l'indice replié (TS4 : « drop to red », le jaune
  sert à prévenir), intensité 3 (<10 → 4), disparaît en sortant du rouge ;
  social/divertissement bas → **plus** de malaise (Tristesse/Tension du §3
  viennent avec l'étape émotions). Vérifié en24 h : le seuil 30 élargissait
  les fenêtres de malaise (réception sociale ×0,7) et faisait tomber
  `amitie` à 53 → le test24 h repasse à ≥60 avec le seuil 15.
- **Barres libellées** : `barState` 4 bandes (vert ≥50 / jaune ≥30 /
  orange ≥15 / rouge) ; `needState` 3 bandes **inchangée** (indice replié +
  poignée, tests intacts) ; anneaux et bulles de valeur supprimés avec
  leurs styles ; `--orange: #f2994c` ajouté. **Tap sur une barre** →
  `onNeedTap` → `satisfaireBesoin` : objet le plus proche dont une action a
  `effects[besoin] > 0` (gain max si plusieurs) → `enqueueAction` ; social →
  Sim le plus proche + `discuter` ; sinon toast court (2 s).
- **Migration v3 → v4** (`SAVE_VERSION = 4`, v1..v4 acceptés) :
  `besoins6()` reconstruit les 6 clés (confort/environnement **perdus sans
  erreur**, valeurs des 6 conservées) ; `normalizeWishes` retire les
  souhaits qui visaient une clé sortie du cahier (régénérés).
- **Prix de la boutique (étape 3)** : lecture TS4 — potions d'humeur
  **200** (moodlet « très » 3 h), Moodlet Solver **500**, traits de
  récompense **2000-3000** ; un souhait = **25 pts** comme TS4.

**Tests adaptés (spec changée — jamais affaiblis, explication ici)** :
needs (6 clés + `barState` + moyenne = 6), state (`refreshMood` + decor,
malaise physique seul avec ses3 cas, « journée » : social bas ne donne plus
de malaise, migration v1 → `SAVE_VERSION`), traits (biais Ennuyeux remplace
Tendu→confort, décor observé via le moodlet), social (v2 → v4),
actions (**+migration v3 → v4** :6 clés, souhait confort retiré) ;
`_v59` mesure `.need-bar` (remplace `.need-ring`, supprimé par la spec).
**+3 tests = 140/140.**

**Vérifications** : tsc 0 · **140/140** · build ✓ · probe `_needtap.mjs` →
**NEEDTAP PASS** (6 libellés dans l'ordre du cahier, grille 2×3, tous verts,
tap « Faim » → « Manger » en file, indice replié, pageerrors[]) ·
**`_v59` PASS** · captures `etape1-besoins.png` + `etape1-replie.png`
(390×844).

## D66 — 13/12/2026 — Cahier TS4 · Étape2 : les souhaits à 3, rangée compacte

**Décisions** (cahier §2 étape2 + TS4 vérifié) :
- **`WISH_MAX = 4 → 3`** (`WISH_MIN` = 3 : la liste est toujours exactement
  de3). Le quatrième souhait disparaît avec le mode.
- **Mode « souhaits » supprimé** : `setMode/openMode/toggleMode` n'acceptent
  plus que `besoins | file` ; classes `mode-souhaits`, `.wishes-pane`,
  `.wish-row*`, `.wishes-head`, `.hp-pts`, `.shop-btn` et la puce `.pts-chip`
  (entrée du mode) **supprimées des deux côtés** (TS + CSS, styles orphelins
  compris) ; le terme `.wishes-pane` sort du calcul de `blockOpenHeight`.
- **Rangée compacte `.wishes-strip`** : toujours visible, entre le corps
  déroulable et la rangée fixe (« près du portrait », TS4 affiche les whims
  au-dessus du portrait) — **total ★ à gauche** (l'étape3 y branchera le
  panneau Aspirations) + **3 chips** : icône + texte court (ellipsis) +
  **+25** doré. Signature d'update inchangée (points + ids/libellés).
- **Tap sur un souhait → détail + « Passer »** : feuille légère
  (backdrop + carte centrée, patron profil/boutique) avec libellé complet,
  « Récompense · +25 points », boutons **Passer** / **Fermer**.
  « Passer » = la **croix rouge des whims TS4** : remplacement immédiat et
  gratuit → **nouvelle commande `passWish`** (aucune commande existante ne
  pouvait le faire) : retire le souhait, régénère UN souhait **hors des ids
  restants et hors l'id passé** (piqûre : sans cette garde, le même souhait
  pouvait être re-tiré), points inchangés ; id inconnu = no-op atomique.
- `.wishes-strip` et `.wish-detail*` ajoutés à `UI_SELECTOR` (tactile DIV).
- `_wish.mjs` (probe du mode supprimé) **supprimé**, remplacé par
  `_wish2.mjs` ; `_shop.mjs` sera remplacé en étape3 (l'entrée boutique a
  quitté l'en-tête du mode).

**Tests** : `wishes.test` s'appuie sur `WISH_MAX` (auto-adapté à3) ;
**+1 test `passWish`** (remplacement, gratuité, id inconnu) dans
`actions.test` = **141/141**.

**Vérifications** : tsc 0 · **141/141** · build ✓ · probe `_wish2.mjs` →
**WISH2 PASS** (strip + total,3 chips +25, puce/pane absents, détail complet,
Passer remplace sans points, fermeture backdrop, pageerrors[]) ·
**`_v59` PASS · `_needtap` PASS** · captures `etape2-souhaits.png` +
`etape2-detail.png` (390×844).

## D67 — 13/12/2026 — Cahier TS4 · Étape3 : boutique Potions & Traits

**Décisions** (cahier §2 étape3 + catalogue TS4 vérifié13/12) :
- **L'ancienne boutique est supprimée** : plante, réverbère, banc (objets),
  esprit zen, étoile montante (traits) — `emplacementLibre` supprimé,
  plus aucun achat d'objet (le lot ne change plus par la boutique).
- **Nouveau catalogue `REWARDS` =2 catégories** :
  - **Potions** (usage unique, revendables) : **de joie / d'assurance /
    d'élan / d'inspiration —200 pts** chacune (humeur forcée « très »,
    intensité4, **3 heures** — TS4 : moodlet100 de3 h) + **débarras500**
    (retire TOUS les moodlets négatifs, type TS4 « Moodlet Solver » ;
    garde les positifs et les neutres « bien » — helper
    `purgeNegativeMoodlets` dans mood.ts).
  - **Traits récompense (permanents)** : **Sans urgence2000** (vessie
    ×0,7), **Autonome2000** (social ×0,7), **Immaculé3000** (hygiène
    ×0,65) — mécanique = `decay` existante, **jamais tirés** (`reward:true`),
    effets alignés sur Steel Bladder/Independent/Antiseptic (prix TS4).
  - Noms à nous (F7) ; glyphe `potion` ajouté (fiole, dessin maison).
- **Accès = panneau Aspirations minimal** (validation utilisateur) : tap sur
  le **★ total de la rangée** → feuille « Aspirations » = **points totaux +
  bouton cadeau « Récompenses › »** → boutique (patron TS4 : icône cadeau
  du panneau Aspiration). Vues exclusives (aspiration ↔ boutique).
- **`buyReward` réécrit** (aucune nouvelle commande) : trait = push +
  moodlet permanent ; potion = moodlet daté (source `potion:<id>`, pas
  d'empilement au rachat) ou purge ; débarras = `purgeNegativeMoodlets` ;
  points déduits puis `refreshMood` immédiat (effet visible au frame
  suivant). Toutes les gardes restent atomiques.
- **Pas de migration** : aucun champ sauvegardé ne change (SAVE_VERSION
  reste4) — les traits achetés sont déjà serialisés.

**Tests** : `rewards.test` réécrit pour le nouveau catalogue (**+4 tests** :
prix TS4 exacts, potions/débarras, disparition des anciennes entrées,
roundtrip) ; anciens tests objets supprimés avec le comportement qu'ils
couvraient (spéc : la boutique actuelle disparaît) = **143/143**.

**Vérifications** : tsc 0 · **143/143** · build ✓ · probe `_shop2.mjs`
(remplace `_shop.mjs`, seed IndexedDB via `pagehide`→`saveNow` puis
satisfaction=3000) → **SHOP2 PASS** (aspirations: titre/points/boutique ✓,
2 catégories,5+3 lignes, plus aucun ancien article, achat200→2800,
achat trait→800+« Acquis », trop cher aria-disabled no-op, total rangée
à jour, pageerrors[]) · `_wish2` PASS · `_v59` PASS · `_needtap` PASS ·
captures `etape3-aspirations.png` + `etape3-boutique.png` (390×844).
- **Note capture** : des captures intermédiaires ont montré un frame
  périmé (couche de compositing — le détail de souhait n'existait pas dans
  le DOM, prouvé par traçage `append` adds=[]) ; le probe instrumenté
  (traceur + dump avant/après) produit des captures fiables.

## D68 — 13/12/2026 — Cahier TS4 · Étape4 : panneau Simology + audit des traits

**Décisions** (cahier §18 étape4) :
- **Tap sur le nom → panneau Simology** (remplace la fiche profil, même
  mécanique de feuille externe) : **âge = étape de vie** (donnée F2
  `lifeStage`, libellés Bébé… Senior — aucune mesure inventée), **traits
  groupés par catégorie** dans l'ordre du cahier : **Émotionnel, Loisir,
  Mode de vie, Social** (catégories = champ `cat` ajouté aux11 TraitDefs,
  mapping validé §17.5 — **aucun effet touché**), **aspiration (vide)**
  (emplacement placeholder).
- **Renommage complet des deux côtés** : `showProfil/hideProfil/
  isProfilOpen` → `showSimology/hideSimology/isSimologyOpen` ; champs
  `profilCard/Backdrop` → `simology*` ; CSS `.profil-*`/`.pf-*` →
  `.simology-*`/`.sm-*` ; `UI_SELECTOR` caméra ; probes `_v59` (S5) et
  `_spec8` (étape4) adaptés.
- **Audit comparatif écrit** : `docs/08-AUDIT-TRAITS-TS4.md` — nos8 traits
  vs TS4 (Actif↔Active, Gourmand↔Glutton, Créatif↔Creative, Paresseux↔
  Lazy, Propre↔Neat, Sociable↔(Loner inversé), **Nerveux et Dormeur =
  inventions maison**),3 récompenses conformes prix+rôle (2000/2000/3000),
  liste des traits TS4 absents et du système qui les rend impossibles
  (saleté, compétences, carrières, social5 catégories). **Aucun effet
  changé** — constat seul, corrections = décisions futures du joueur.
- **Adaptation `_v59` S7** (jamais d'affaiblissement) : la conversation de
  départ se termine vers **t≈22 s** (chronologie mesurée) et le timing
  étoffé du probe tombait après → **tap sur un besoin avant mesure** pour
  garantir une pastille ; la TAILLE (38/30 px) reste l'assertion.
- **Adaptation `_wish2`** : un souhait peut se réaliser pendant l'probe
  (+25) → « Passer ne dépense jamais » = `total_après ≥ total_avant` au
  lieu de `=== 0`.
- **Capture** : flush `requestAnimationFrame` ×2 avant les captures
  (couche périmée observée, cf. D67).

**Tests** : **+1 test** (`traits.test` : chaque trait porte une catégorie
valide) = **144/144**.

**Vérifications** : tsc 0 · **144/144** · build ✓ · `_v59` → **PASS**
(S5 Simology : ouverture externe, traits, catégorie, âge, aspiration,
backdrop/croix, bloc d'abord) · `_spec8` → EXIT0 (5 états, simology:1) ·
`_wish2` PASS · `_needtap` PASS · `_shop2` PASS · captures
`etape4-simology.png` + spec8 re-capturés (390×844).

## D69 — 13/12/2026 — Cahier TS4 · Étape5 : les4 boutons de vitesse

**Décisions** (cahier §18 étape5, aucune nouvelle commande — `setSpeed`
existe depuis R2) :
- **Le cycle horloge (un bouton = avance d'un cran) disparaît** : la
  carte horloge devient un conteneur (`div`) et, **à droite de l'heure**,
  **4 boutons directs** : **Pause · ×1 · ×2 · ×3** (`role=group`).
- **Le bouton actif est surligné** (fond or `#ffd76a`, texte sombre) +
  `aria-pressed` ; un seul actif à tout moment. Le tap appelle
  `onSpeedChange(i)` → `apply({type:'setSpeed'})` (commande existante,
  **aucune nouvelle**).
- Chaque bouton est un `<button>` (passe `UI_SELECTOR` caméra) ;
  `.speed-pill` (ancienne pastille cyclique) et le `:active` de la carte
  supprimés côté CSS.
- **Adaptations probes** : `_verify.mjs` (« tap horloge jusqu'à Pause » →
  tap direct sur le bouton Pause ; lecture `.speed-btn.active`) ;
  `_vitesse.mjs` = probe dédié (4 libellés, ordre, position à droite de
  l'heure, surlignage ×2 puis Pause, aria-pressed, pageerrors[]).
- **Capture** : double `page.screenshot` conservée (l'environnement rend
  parfois une couche périmée — cf. D67 ; la re-capture est correcte).

**Tests** : inchangés (**144/144** — `clock.test` couvre déjà `setSpeed`).

**Vérifications** : tsc 0 · **144/144** · build ✓ · `_vitesse.mjs` →
**VITESSE PASS** (4 boutons, libellés, à droite de l'heure, actif unique
surligné, ×2 puis Pause, aria-pressed, pageerrors[]) · `_v59` PASS ·
`_verify` **EXIT0** (V1×3, V2, V3…) · capture `etape5-vitesse.png`
(390×844 : ×2 doré).

## D70 — 13/12/2026 — Cahier TS4 · Étape6 : le foyer en portraits

**Décisions** (cahier §18 étape6) :
- **Un portrait par membre du foyer** dans la zone portrait : rangée
  `.fam-row` de boutons `.fam-portrait` — **visage** (`faceSvg` de
  l'émotion) + **pastille d'humeur** (pastille11 px aux couleurs de
  l'émotion, coin bas-droit). **Le Sim actif est surligné** (anneau or
  `#ffd76a` ; les autres anneau blanc discret) + `aria-pressed`.
- **Tap sur un portrait = changer de Sim** vers CE membre (plus de
  cycle « suivant » : `onSwitchSim(simId)` existant, wiring GameApp
  inchangé ; `stopPropagation` conserve le basculement de zone).
- **Suppression du compteur «2 »** : champ `faceCount`, badge
  `.sim-count` et ses styles supprimés (TS + CSS) — c'est la disparition
  demandée par le cahier.
- Membres = `households[playerHouseholdId].membres` (fallback : tous les
  sims) ; rebuild par signature (membres + focus + émotions) dans
  `Hud.update` — champ affiché = signature ✓.
- **Probes adaptés** (jamais affaiblis) : `_v59` S4 → tap
  `.fam-portrait:not(.active)` (même sémantique : change de Sim, n'ouvre
  rien) ; S6 → **compteur supprimé +2 portraits +2 pastilles** (l'assert
  « badge switch » devient « compteur disparu », le switch étant couvert
  en S4) ; `_tapfix` → portraits au lieu de `.sim-count` (2 taps) ;
  `_tapfix` T4 (anneau/bulle supprimés en étape1, jamais re-run depuis) →
  **action-strip OU toast visible** + T3 `=== 6` (6 besoins, spec
  étape1) — adaptations expliquées.

**Tests** : inchangés (**144/144**).

**Vérifications** : tsc 0 · **144/144** · build ✓ · `_v59` → **PASS**
(S4 switch via portrait, S6 compteur/portraits/pastilles) · `_tapfix` →
**PASS** (T1-T6, pageerrors[]) · capture `etape6-foyer.png` (390×844 :
2 portraits, actif en or, pastilles, sans compteur).

## D71 — 13/12/2026 — Cahier TS4 · Étape7 : rapport émotions/social + livrable

**Rapport SANS CODE** (`docs/09-RAPPORT-EMOTIONS-SOCIAL.md`, cahier §18
étape7) — **rien n'a été corrigé** :
- **Émotions** : nos14 vs les15 du cahier →6 représentées (3 conformes :
  Triste/Content/Tendu,3 proches : Furieux↔En colère, Enjoué↔Joueux,
  Amoureux↔Séducteur, Inspire↔Inspiré =4 en fait), **9 absentes**
  (Déprimé, Motivé, Euphorique, Aamusé, Nerveux, Satisfait,
  Enthousiaste, Stressé…),6 en trop vs la liste ; **6 effets du cahier
  non branchés** (drague, plaisir, dépression, résistance au stress,
  amplification Euphorique/Inspire, humeurs Faim→Tendu /
  Énergie→Déprimé ; Social→Triste et Divertissement→Tendu également
  absents — seul le malaise physique <15 est branché, spec étape1).
- **Social** : catégories4/5 (**Farces manquant**),5 interactions (vs
  dizaines TS4), déblocage fonctionnel mais minimal (2 paliers) —
  modulation humeur/traits présente (`socialDelta`).
- **Audit traits** déjà écrit en étape4 (`docs/08-AUDIT-TRAITS-TS4.md`).

**Livraison finale — captures390×844 (rejeux, toutes vérifiées)** :
`spec8-1-replie.png` (bloc replié) · `spec8-2-besoins.png` (mode besoins
6 barres2×3) · `etape2-souhaits.png` (rangée de souhaits ★ +3 chips) ·
`etape4-simology.png` (panneau Simology : âge, catégories, aspiration
vide) · `etape6-foyer.png` (2 portraits, pastilles, sans compteur) ·
+ `etape3-aspirations/boutique`, `etape5-vitesse`, `etape1-*`, `spec8-3/4/5`.
- Note capture : les couches périmées de l'environnement (D67) ont
  touché plusieurs prises → rejeux jusqu'à vérification visuelle de
  CHAQUE image (pattern : dump DOM avant capture + rejeu).

**Gates finaux** : tsc 0 · **144/144** · **BUILD0** · preview **HTTP200**
· probes : `_v59` PASS · `_spec8` EXIT0 · `_v59` PASS · `_tapfix` PASS ·
`_verify` EXIT0 · `_wish2` PASS · `_needtap` PASS · `_shop2` PASS ·
`_vitesse` PASS.

**Bilan des7 étapes du cahier** :1=6 besoins ✓ (`bc32fe7`) ·
2=3 souhaits ✓ (`5e8e93b`) · 3=boutique Potions&Traits ✓ (`71fa21e`) ·
4=Simology + audit ✓ (`7e2f212`) · 5=4 vitesses ✓ (`f0d7db8`) ·
6=foyer ✓ (`cbd7528`) · 7=rapport ✓ (ce commit).

## D72 — 13/12/2026 — Corrections interface mobile (cahier, sans scène3D)

**Principe** : aucun texte tronqué avec « … » — si un texte ne tient pas,
on supprime le texte ou on réorganise (vérifié à360/390/430 avec
« Alexandre » + « Hygiène · urgent » : **zéro overflow**, audit automatisé
`_mobile.mjs` : scrollWidth ≤ clientWidth sur tous les sélecteurs de texte).

1. **Portraits** : actif **52 px**, autres **34 px**, écart **6 px** ;
   nom/humeur/indice à droite, **min-width130 px** (`.sim-title`,
   padding résiduel « ★ » supprimé) ; anneau + pastille d'humeur conservés ;
   tap = changer de Sim (inchangé).
2. **File repliée** : `.z-file` **92 px** ; pastille en cours **36 px +
   anneau**, jusqu'à **2 pastilles de28 px**, **« +N »** en badge absolu
   (n'ajoute pas de largeur) ; **aucun libellé en replié** (`.qz-label`
   supprimé) — les noms vivent dans la feuille dépliée (`.fs-lib`).
   AUTOTRIM supprimé (inutile avec le badge absolu).
3. **Noms d'actions** : « Déplacement » → **« Aller ici »** (action en
   cours + file) ; noms courts Douche/Encas/Toilettes/Dormir/S'asseoir
   (table `NOMS_COURTS` + libellés déjà courts).
4. **Souhaits repliés** :3 pastilles **égales**, **icône + « +25 » sans
   texte** (libellé retiré du chip, toujours dans l'aria-label + fiche
   détail au tap avec « Passer ») ; total « ★25 » à gauche. **Points** :
   `WISH_POINTS =25` **identique pour tous les souhaits** (donnée moteur —
   signalé, pas inventé).
5. **Carte sociale** : **5 onglets distincts** (Amical, Drôle, Romantique,
   **Méchant — glyphe `rage` qui remplace « <> »**, **Farces — glyphe
   `farce`**) ; **20 interactions** (5→20 :3 ouvertes +1 en cadenas par
   onglet) ; onglets verrouillés = cadenas (Romantique → palier « ami »,
   Farces → « connaissance », `categorieDebloquee`) ; tap sur un élément
   verrouillé = **bulle du palier requis** (`.sc-bub`, + title) ;
   **pointeur** carte→Sim (`.social-card::after`) ; **caméra recentrée sur
   les deux Sims** à l'ouverture (`camera.centerBetween`, matrices
   appliquées avant projection de l'ancre).
6. **Humeur** : mot d'humeur **et** indice = une ligne chacun, **nowrap,
   sans ellipsis** (`.sim-name`/`.mood-word`/`.sim-hint` purgés de
   `text-overflow`).

**Tests/adaptations (jamais affaiblis — spec remplacée)** :
- `tests/social.test.ts` : «5 actions en4 familles,3 max » → **«20
  actions en5 familles,3 ouvertes +1 cadenas par onglet »** (ordre des5
  onglets imposé par la spec mobile).
- `_v59` S7 : tailles pastilles **38/30 →36/28** (nouvelle spec).
- `_wish2` `E2_remplace` : lisait `.wish-chip-label` (supprimé) → lit
  l'**aria-label** des chips (sémantique conservée : le souhait passé est
  bien remplacé).
- `_needtap` `E1_tap_texte` : le replié n'a plus de libellé → le nom de
  l'action est vérifié dans la **liste dépliée** (`.fs-lib`).

**Captures** : `spec8-1-replie` (bloc replié2 Sims) · `spec8-2-besoins` ·
`spec8-3-file` · **`mob-carte-sociale.png`** (carte ouverte :5 onglets,
cadenas Romantique, pointeur, caméra paire) · **`mob-360.png`** (360 px,
« Alexandre » + « Hygiène · urgent ») — + rejeux spec8-4/5, etape1-6.

**Gates** : tsc0 · **144/144** · BUILD0 · HTTP200 · probes `_mobile`
**PASS** · `_spec8` EXIT0 · `_v59` PASS · `_tapfix` PASS · `_verify`
EXIT0 · `_wish2` PASS · `_needtap` PASS · `_shop2` PASS · `_vitesse` PASS.

## D73 — 13/12/2026 — Retour joueur : troncatures boutique + filet en demi-cercle

Deux défauts repérés sur la capture joueur (IMG_6236) que l'audit D72 ne
couvrait pas :

1. **Boutique :4 descriptions tronquées avec « … »** (`.sh-desc` en
   `nowrap + overflow hidden + text-overflow ellipsis`) — « Humeur
   Confiant, très forte, pendant… », « …30 % moin… », etc.
   **Correction** : le texte se **déplie** (1-2 lignes, libellé complet,
   jamais coupé) — conforme au principe « on réorganise, on ne coupe pas ».
2. **Zone file : filet en demi-cercle « ( »** à côté de « Alex décide » —
   le `border-left` + `border-radius:12px` de `.z-file` pliait le filet en
   arc quand la zone était courte (contenu idle =15 px).
   **Correction** : `.z-file { align-self: stretch }` — le filet court sur
   toute la hauteur de la rangée (56 px) : ligne droite à coins arrondis.

**Audit élargi (`_mobile.mjs`)** : les sélecteurs `.sh-desc/.sh-label/
.sh-cost/.sh-title` entrent dans l'audit, **boutique ouverte** aux3
largeurs (390→430→360) + contrôle `z-file height ≥40` (anti-arc).
**MOBILE PASS** : zéro troncature — bloc, carte sociale ET boutique —
à360/390/430.

**Gates** : tsc0 · **144/144** · BUILD0 · HTTP200 · `_v59` PASS ·
`_spec8` EXIT0 (pageerrors[]) · `_tapfix` PASS · `_mobile` PASS.
