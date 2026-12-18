# Architecture technique

> Décision structurante : le jeu est un **moteur de simulation headless + une vue 3D**, 
> strictement découplés. Le contenu est des **données**, pas du code.

## 1. Stack retenue (voir `docs/05-DECISIONS.md` pour le pourquoi)

| Couche | Choix | État |
|---|---|---|
| Langage | **TypeScript strict** | retenu |
| Bundler / dev | **Vite** | retenu |
| Rendu 3D | **Three.js** (WebGL2, tree-shaken) | retenu |
| UI | **DOM/CSS natif** par-dessus le canvas (pas de framework) | retenu |
| Tests | **Vitest** (cœur de simulation uniquement, sans navigateur) | retenu |
| Sauvegarde | **IndexedDB** (API native, wrapper maison léger) | retenu |
| Hors ligne | **Service worker écrit à la main** + `manifest.webmanifest` | retenu |
| Contenu | **JSON** versionné dans `src/data/` | retenu |
| Backend | **aucun** | — |
| Budget | **0 €** (tout est open source / CC0) | — |

## 2. Structure du dépôt

```
SIMULATION-GAME/
├── README.md
├── docs/                      # Cadrage, recherche, décisions, roadmap
│   ├── 01-RECHERCHE-SIMS4.md
│   ├── 02-ETUDE-TECHNIQUE.md
│   ├── 03-ARCHITECTURE.md     # (ce document)
│   ├── 04-FEUILLE-DE-ROUTE.md
│   └── 05-DECISIONS.md
├── index.html                 # Point d'entrée unique (SPA)
├── public/
│   ├── manifest.webmanifest   # PWA (icônes, standalone)
│   ├── sw.js                  # Service worker (precache + fallback)
│   └── icons/                 # Icônes app (générées, licence propre)
├── src/
│   ├── main.ts                # Boot : détection qualité, écrans, montage
│   ├── app/                   # Orchestration : GameApp, boucle, transitions d'écrans
│   ├── sim/                   # ★ CŒUR PUR (aucun DOM, aucun Three.js)
│   │   ├── clock.ts           # Horloge de jeu, vitesses (pause/1/2/3), pas fixe
│   │   ├── needs.ts           # Décroissance des 8 besoins, seuils
│   │   ├── mood.ts            # Moodlets → émotion dominante
│   │   ├── traits.ts          # Effets des traits sur IA/humeur
│   │   ├── skills.ts          # Compétences 0–10, gains modulés par émotion
│   │   ├── relationships.ts   # Jauges amitié/romance, paliers
│   │   ├── autonomy.ts        # IA utilitaire (choix d'action)
│   │   ├── actions.ts         # Machine à états des actions (file d'attente)
│   │   ├── sim.ts             # Entité Sim (état, vie, émotions)
│   │   ├── household.ts       # Foyer, fonds, relations familiales
│   │   ├── world.ts           # Lots, objets, navigation (grille + A*)
│   │   ├── events.ts          # Événements/quotidien (factures, visites…)
│   │   └── state.ts           # GameState global + réducteur de commandes
│   ├── data/                  # Contenu JSON : objets, traits, aspirations, carrières…
│   ├── render/                # Vue Three.js (lectrice de l'état sim)
│   │   ├── renderer.ts        # Contexte, qualité, dirty flag, dispose
│   │   ├── lotView.ts         # Décor de lot, murs, mobilier
│   │   ├── simView.ts         # Avatars, animations (squelette), interpolation
│   │   └── camera.ts          # Orbite tactile (doigt unique/pinch/rotation 2 doigts)
│   ├── ui/                    # HUD, menus tactiles, CAS, construction, sauvegarde
│   ├── save/                  # IndexedDB, slots, autosave, export/import JSON
│   └── style/                 # Design system CSS (tokens, composants)
├── tests/                     # Vitest — scénarios de simulation
└── scripts/                   # Génération d'icônes, précache, etc.
```

## 3. Flux d'exécution

```
            ┌─────────────────────────────────────────────┐
            │                UI (DOM)                     │
            │  taps → Commandes {type, payload}           │
            └──────────────┬──────────────────────────────┘
                           ▼
   IA autonomie ──►  GameState.apply(command)   ◄── Horloge (pas fixe, ex. 1 tick = 1 min jeu)
                           │
            ┌──────────────▼──────────────────────────────┐
            │  ÉTAT PUR (JSON-serialisable)                │
            │  sims[], foyers, lots, relations, temps…     │
            └──────────────┬──────────────────────────────┘
                           ▼  (lecture seule, par frame ou dirty flag)
            ┌─────────────────────────────────────────────┐
            │  VUE 3D (Three.js) + HUD                     │
            └─────────────────────────────────────────────┘
                           │
              autosave (visibilitychange, events) → IndexedDB
```

**Règles absolues**
1. `src/sim/**` n'importe ni DOM ni Three.js (vérifié par revue + tests Node).
2. Toute mutation d'état passe par `GameState.apply(commande)` — jamais de mutation dispersée.
3. La vue ne modifie jamais l'état ; elle émet des commandes.
4. La sauvegarde sérialise l'état pur uniquement (jamais la scène 3D).

## 4. Boucle temporelle

- **Simulation à pas fixe** : accumulateur, 1 tick = 1 minute de jeu (configurable).
  Vitesses : pause ×0, ×1, ×2, ×3 (au-delà : ticks groupés avec garde-fou).
- **Rendu** : `requestAnimationFrame`, **dirty flag** (redessiner seulement si l'état visible
  a bougé ou caméra/anim en mouvement), cible 30 FPS (réglable), interpolation entre ticks
  pour fluidité.
- **Pause** sur `visibilitychange` (page cachée) → sauvegarde puis arrêt complet de la boucle.
- **Anti-catch-up** : au retour, on ne rejoue pas le temps réel écoulé.

## 5. Modèle de données (ébauche)

```ts
Sim       { id, nom, age(J), traits[], aspiration, competences{skill:lvl},
            besoins{8×0..100}, moodlets[{emo, intensité, fin(J)}], émotionDominante,
            relation:{autreSimId:{amitié, romance}}, carrière?, position, actionCourante }
Foyer     { id, simIds[], fonds, lotId, relationsFamiliales }
Lot       { id, grille(murs/sols), objets[{typeId, pos, état}], type(résidentiel/communautaire) }
GameState  { version, jour, minutesDeJour, vitesse, sims, foyers, lots, événementsPlanifiés, rng }
```

- **RNG seedé** (tirages reproductibles, tests déterministes) ; `Math.random()` interdit
  dans le cœur.
- **Version de sauvegarde + migrations** ; chargement = validation champ par champ
  (une sauvegarde corrompue ne casse pas le jeu, elle est refusée proprement).

## 6. IA d'autonomie (utility AI)

À chaque tick, pour chaque Sim sans joueur ou libre de ses actions :
1. Collecter les **actions disponibles** : objets du lot qui exposent des affordances
   (`dormir`, `manger`, `se divertir`…) + interactions sociales + actions propres aux traits.
2. Scorer : `gain_besoin × urgence(besoin) × modulateur_traits/humeur × modulateur_relation / (1 + distance)`.
3. Prendre les **N meilleures** (file d'attente de 2–3), avec variété (anti-boucle).
4. L'action consomme/débloque des ressources via commandes → l'état change → la vue anime.

Référence de conception validée par l'état de l'art des projets open source du domaine
(voir `docs/01` §5 et `docs/05`).

## 7. Rendu 3D : règles de budget (appliquées dès la M1)

- `setPixelRatio(min(DPR, 1.5))` sur mobile, pas d'antialias, 1 lumière + ombre discrète.
- Décor statique **fusionné** (merge), répétitions **instancées** (InstancedMesh), LOD simple.
- Budget **≤ 150 draw calls** visible dans un overlay debug (`renderer.info`).
- Textures : ≤ 1024 px, formats compresseurs si dispo ; assets **GLB/glTF**.
- `dispose()` systématique au changement de zone ; zéro allocation dans la boucle
  (vecteurs/tables réutilisés).
- Niveaux de qualité (détection boot) : Basse (DPR 1, ombres off) / Moyenne / Haute.

## 8. Design system UI (exigence « pas un tableau de bord »)

- Tokens CSS : palette restreinte (neutres + 1 accent + sémantique), échelle typographique,
  espacements, rayons, ombres — tout le jeu passe par ces tokens.
- Composants tactiles : cibles ≥ 44 px, gestes (tap, long-press, pincement, rotation),
  transitions d'écrans courtes (200–300 ms), animations CSS only.
- Navigation : HUD minimal en jeu (portrait Sim, besoins, horloge, actions), panneaux qui
  glissent (bottom sheet) plutôt que fenêtres empilées.
- Thème sombre/clair cohérent avec l'ambiance du jeu ; accessibilité : contrastes AA,
  `prefers-reduced-motion` respecté.

## 9. PWA

- `manifest.webmanifest` : `display: standalone`, `start_url: ./`, icônes 192/512,
  `background_color`/`theme_color` alignés sur le splash.
- `sw.js` : précache du shell (HTML/CSS/JS/ICÔNES) à la version, `cache-first` pour assets
  hashés, réseau d'abord avec fallback pour le reste, **page offline de secours**,
  message de mise à jour géré côté app.
- Test offline : mode avion après1re visite → le jeu doit démarrer.
