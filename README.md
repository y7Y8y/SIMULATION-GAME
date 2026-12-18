# SIMULATION-GAME — Simulation de vie 3D (PWA iPhone)

Un jeu de **simulation de vie 3D** inspiré de l'expérience des Sims 4, conçu pour être
installé sur l'écran d'accueil d'un **iPhone 14 Pro**, jouable **hors ligne**, sans
serveur, à **budget 0 €**, pour un usage strictement personnel.

> Référence fonctionnelle : The Sims 4 — **aucun asset, code ou contenu protégé
> d'Electronic Arts n'est copié** (voir `docs/05-DECISIONS.md` D5).

## Statut

| Jalon | État |
|---|---|
| M0 — Fondations (docs, squelette, tests, PWA) | ✅ livré |
| M0.5 — Direction artistique & UX paysage (décor, personnage animé, HUD, tap-aller) | ✅ livré |
| M1 — Objets interactifs, actions, sauvegarde IndexedDB | ⬜ à venir |
| M2+ — voir feuille de route | ⬜ |

**Orientation** : le jeu cible le **paysage** (manifest `landscape`), comme les grands
jeux de simulation sur mobile ; le portrait reste jouable.

## Documentation

| Document | Contenu |
|---|---|
| [docs/01-RECHERCHE-SIMS4.md](docs/01-RECHERCHE-SIMS4.md) | Étude des systèmes des Sims 4 (base + extensions), priorisation |
| [docs/02-ETUDE-TECHNIQUE.md](docs/02-ETUDE-TECHNIQUE.md) | Faisabilité iPhone 14 Pro / PWA / WebGL, contraintes réelles |
| [docs/03-ARCHITECTURE.md](docs/03-ARCHITECTURE.md) | Architecture (cœur pur + vue 3D, données, boucle, budgets) |
| [docs/04-FEUILLE-DE-ROUTE.md](docs/04-FEUILLE-DE-ROUTE.md) | Roadmap M0→M9 avec critères d'acceptation |
| [docs/05-DECISIONS.md](docs/05-DECISIONS.md) | Journal des décisions (stack, licence, perf, PWA) |

## Développement

```bash
npm install        # dépendances
npm run dev        # serveur de développement
npm run typecheck  # TypeScript strict
npm test           # tests du cœur de simulation (Vitest)
npm run build      # build de production (dist/)
npm run preview    # sert dist/ (PWA + service worker actifs)
```

## Installation sur iPhone

1. `npm run build` puis servir `dist/` (ou GitHub Pages).
2. Sur Safari iPhone : ouvrir l'URL → Partager → **Sur l'écran d'accueil**.
3. Le jeu fonctionne ensuite **hors ligne** (service worker).

## Principes

- **Cœur de simulation pur** (testé, découplé du rendu) + **vue Three.js** l'état.
- Contenu **data-driven** (JSON), UI tactile **mobile-first**, design soigné.
- Aucune fonctionnalité annoncée sans preuve de test ; la validation iPhone finale
  se fait **sur l'appareil réel de l'utilisateur**.
