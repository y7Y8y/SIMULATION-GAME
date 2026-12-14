# Feuille de route

> Chaque milestone produit un **jeu plus complet** du même projet — jamais une démo jetable.
> Critères d'acceptation vérifiables (tests auto et/ou checklist appareil).
> Détail des systèmes : `docs/01-RECHERCHE-SIMS4.md` §4 (priorisation).

## M0 — Fondations ✅
- Documentation de cadrage complète (recherche, technique, architecture, décisions, route).
- Squelette projet : Vite + TypeScript strict + Three.js + Vitest.
- Cœur de simulation amorcé : horloge (vitesses), décroissance des besoins, humeur de base — **avec tests unitaires**.
- Vue 3D minimale mais réelle : lot avec sol, éclairage, avatar placeholder, caméra orbitale tactile.
- PWA : manifest + service worker + build `dist/` fonctionnel offline.
- **Acceptance** : `npm ci && npm run typecheck && npm test && npm run build` verts ; preview offline OK. ✅

## M0.5 — Direction artistique & UX paysage ✅
- Palette, ciel/brume, terrain texturé, maison + décor (arbres, rocher, banc, fleurs…), cycle jour/nuit.
- HUD paysage (portrait, 8 besoins, heure, vitesses), caméra orbitale tactile, toasts d'aide.
- **Acceptance** : typecheck + tests + build verts ; retours visuels de l'utilisateur validés (captures).

## M1 — Le lot jouable (walking sim) ✅
- Pathfinding A* sur grille (0,5 u, sans coupe d'angle), murs de maison + meubles bloquants,
  **porte ouvrable** et coupe du toit/murs automatique quand le Sim est à l'intérieur.
- Objets interactifs (lit, frigo, douche, WC, TV, canapé, banc…) : tap → feuille d'actions,
  le Sim **y va, exécute l'action** (durée + effet réel sur les besoins), file d'attente annulable.
- Tap au sol = déplacement + annulation des actions ; sauvegarde **IndexedDB (autosave)** :
  visibilitychange/pagehide + toutes les 30 s → relance = reprise exacte.
- **Acceptance** : typecheck + **60 tests** + build verts ; parcours complet testé en unit
  (frigo → marche → repas → faim remonte ; file d'attente ; annulation ; sommeil ; roundtrip JSON).
  Reste côté utilisateur : checklist appareil ci-dessous. *Reporté plus tard : 3 slots de
  sauvegarde + export/import JSON (l'autosave unique couvre le besoin M1).*

## M2 — Autonomie et vie
- IA utilitaire complète : autonomie basse/moyenne/haute, choix d'objets, variété.
- Émotions + moodlets (sources : objets, activités, traits), émotion dominante visible.
- Traits (3 par Sim) avec effets mesurables sur l'IA et les gains.
- Multitâche basique (conversation + action).
- **Acceptance** : un Sim laisse-t-on jouer gère seul ses besoins et varie ses journées ; tests d'autonomie (scénarios de 24 h simulées) verts.

## M3 — Création des personnages (CAS) et foyers
- CAS : corps, visage, coiffure, couleurs, tenues (assets CC0), 3 traits + aspiration + bonus.
- Foyers/familles : création de ménage, liens familiaux, déménagement, fonds de départ.
- Écrans tactiles aboutis (bottom sheets, aperçu 3D du Sim).
- **Acceptance** : créer un foyer de 4 personnages distincts, partir d'un terrain vierge ou existant ; persistance de la création.

## M4 — Compétences, carrières, économie
- Compétences (10 niveaux, gains selon émotion), carrières « trou-trou » avec 10 niveaux,
  tâches quotidiennes, humeur idéale, promotion/licenciement, salaires.
- Aspirations (4 jalons) + points de satisfaction + boutique de récompenses ; whims (3).
- Factures, achats, ventes ; budget du foyer.
- **Acceptance** : boucle complète besoin→compétence→promotion→argent→meubles ; tests de progression carrière.

## M5 — Relations et voisinage
- Relations amitié/romance (paliers, dégradation), familles, conversations (interactions classées par type), conflits.
- Voisinage : NPCs autonomes avec emplois/quotidien, déplacements entre lots, visites.
- **Acceptance** : une relation évolue correctement sur 2 semaines simulées ; les voisins vivent sans intervention.

## M6 — Construction et achat
- Outils : murs, pièces, portes/fenêtres, toit, sols ; catalogue d'objets (placement, rotation, vente), budget intégré.
- Édition tactile ergonomique (grille, aimantation, undo/redo).
- **Acceptance** : construire et aménager une maison jouable du début à la fin sur téléphone.

## M7 — Monde, événements, progression longue
- Quartiers : plusieurs lots (résidentiels + communautaires), déplacements, lieux visitables.
- Événements : factures, visiteurs, opportunités, anniversaires ; étapes de vie et vieillissement,
  mort (règles documentées), succession du foyer.
- **Acceptance** : partie longue stable (des semaines de jeu simulées), sauvegarde versionnée + migration.

## M8 — Profondeur et système « extensions » (itératif, par lots)
Priorité aux systèmes à meilleur rapport jouabilité/effort, dans l'ordre :
saisons/météo → appartements/festivals → carrières actives → réputation → animaux →
vie lycée/université → fantômes/au-delà… (liste complète : `docs/01` §3).
Chaque lot d'extension : spec courte → implémentation → tests → doc mise à jour.

## M9 — Polish, optimisation, livraison iPhone
- Optimisation mesurée (draw calls ≤ 150, 30 FPS stables, thermique), qualité auto.
- UI/UX finale (design system complet, animations, onboarding), sons (CC0).
- Checklists : installation PWA, offline complet, interruptions/veille, export sauvegarde.
- **Acceptance finale** : le jeu se joue sur l'iPhone 14 Pro réel de l'utilisateur, hors ligne,
  installé sur l'écran d'accueil — **testé par l'utilisateur** (nous ne le déclarons jamais sans lui).

## Checklist de test appareil (valider chaque milestone sur iPhone réel)

> Aucune milestone n'est déclarée « jouable sur iPhone » sans cette checklist remplie
> par l'utilisateur sur son appareil (règle du projet : ne jamais prétendre avoir testé).

1. Ouvrir l'URL dans Safari → le jeu démarre, HUD visible,3D fluide.
2. Partager → « Sur l'écran d'accueil » → l'icône apparaît, le nom est correct.
3. Lancer depuis l'icône → mode plein écran (standalone), pas d'onglet Safari.
4. Couper le réseau (mode avion) → le jeu démarre toujours (service worker).
5. Basculer vers une autre app puis revenir → reprise propre, pas de temps rattrapé.
6. Verrouiller l'écran 5 min, déverrouiller → état cohérent, pas de surchauffe.
7. 10 min de jeu → la main reste fraîche, batterie raisonnable, pas de crash WebGL.
8. (M1+) Quitter et relancer → la sauvegarde est reprise à l'identique.
9. (M1+) Exporter la sauvegarde en fichier, réimporter → état restauré.

## Règles de conduite
- Une milestone = un incrément **jouable et testé** ; rien n'est annoncé « terminé » sans preuve (tests verts ou checklist remplie).
- La doc (`README`, `docs/`) est mise à jour dans la même livraison que le code.
- Décisions réversibles prises en autonomie ; arbitrages majeurs documentés dans `docs/05-DECISIONS.md`.
- Jamais de régression : les tests existants restent verts, les fonctionnalités validées sont protégées.
