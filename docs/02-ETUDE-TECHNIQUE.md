# Étude technique — Simulation 3D en PWA sur iPhone 14 Pro

> Sources consultées le 13/12/2026 — voir §7. Objectif : établir ce qui est **réellement
> faisable** sur l'appareil cible, et les contraintes d'architecture qui en découlent.

## 1. Appareil cible : iPhone 14 Pro

| Caractéristique | Valeur | Conséquence jeu |
|---|---|---|
| SoC | A16 Bionic (CPU 6 cœurs, GPU 5 cœurs) | Suffisant pour une 3D mobile stylisée à 30–60 FPS si budget respecté |
| RAM | 6 Go | Marge correcte ; l'onglet WebKit reste le vrai goulot (voir §4) |
| Écran | 6,1" — 1179×2556 px, **DPR 3×** | **Ne jamais rendre à 3×** : plafonner le pixel ratio à 1.5–2 |
| OS | iOS 16 en sortie, évolue (iOS 18/26…) | WebGL2 dispo depuis iOS 15, WASM depuis iOS 11, PWA solide |
| Contraintes thermiques | Throttling GPU après usage prolongé | Cible **30 FPS** en gameplay, pause/veille propre, pas de chaîne de post-traitement lourde |

## 2. PWA sur iOS : ce qui marche, ce qui ne marche pas

### Fonctionne
- **Installation** via Partager → « Sur l'écran d'accueil » (pas de `beforeinstallprompt`,
  pas d'invite automatique → afficher nos propres instructions d'installation).
- Mode **standalone** (app plein écran, icône, splash). *Contexte UE/DMA 2024 : menacé puis
  annulé par Apple ; l'utilisateur est en Côte d'Ivoire → hors UE, risque nul.*
- **Service Worker + Cache API + IndexedDB + WebGL2 + WASM + Web Workers.**
- Depuis iOS 26 : tout site ajouté à l'accueil s'ouvre en app web par défaut.
- **Quota de stockage** : depuis Safari 17, jusqu'à **60 % du disque par origine** (et non
  50 Mo — chiffre obsolète). `navigator.storage.persist()` est accordé plus volontiers aux
  apps écran d'accueil.
- **Règle des 7 jours** (ITP) : ne s'applique **pas** aux apps écran d'accueil utilisées
  régulièrement (compteur de jours propre). À ne pas prendre à la lettre mais l'idée
  « les données peuvent disparaitre » reste un design requirement : voir §5.

### Ne fonctionne pas
- **Background Sync / Periodic Sync / Background Fetch** → toute sauvegarde doit se faire
  à l'ouverture, au retour au premier plan (`visibilitychange`/`pagehide`) et manuellement.
- Notifications push fiables (existe iOS 16.4+ **uniquement** app installée, sans intérêt jeu
  solo hors ligne).
- File Handling, Share Target, protocol handlers.
- Garantie de persistance : en cas de pression disque, iOS peut purger (LRU) → **export manuel
  de la sauvegarde obligatoire** (fichier JSON via partage iOS).

### Décisions PWA qui en découlent
1. Service worker **écrit à la main** (précache shell + assets versionnés, fallback offline) —
   zéro dépendance, contrôle total des stratégies de cache.
2. Sauvegardes **IndexedDB**, autosave sur `visibilitychange` + `pagehide`, **3 slots**,
   export/import JSON fichier.
3. `navigator.storage.persist()` appelé au démarrage + message clair si refusé.
4. Instructions d'installation intégrées au menu (pas d'invite système possible).
5. Mise à jour : `registration.update()` au retour au premier plan + bandeau « nouvelle
   version » (le SW en attente ne s'applique jamais tout seul proprement sur iOS).

## 3. WebGL / Three.js sur mobile : budget de performance

Ordres de grandeur issus de retours d'expérience mesurés (sources §7) :

| Indicateur | Cible mobile | Au-delà |
|---|---|---|
| Draw calls / frame | **< 100–150** (idéal < 50) | jank CPU, le GPU attend |
| Triangles | < 1–2 M | saturations vertex |
| Pixel ratio | **min(DPR, 1.5–2)** | 3× = ×9 de fill rate |
| Antialiasing | **désactivé** sur mobile (DPR élevé compense) | coût MSAA inutile |
| Textures | **KTX2/Basis** (ASTC natif iOS), ≤ 1024–2048 px | une texture 4K = ~64 Mo VRAM décompressée → crash Safari |
| Ombres réelles | 1 lumière, map 512–1024, ou ombres « blob » | re-rendu complet de la scène |
| Post-traitement | **aucun** sur mobile (bloom demi-résolution max) | +1 ou +2 passes plein écran |
| Allocation dans la boucle | **interdite** (vectors réutilisés, pools) | garbage collector = pics de frame time |
| Fuite mémoire | `dispose()` systématique geometry/material/texture | **WebGL Context Lost** = crash forcé par iOS |

**Stratégie anti-chaleur :** boucle de rendu avec **dirty flag** (ne rien redessiner si rien
ne bouge), simulation à pas fixe **découplée** du rendu, cible 30 FPS configurable,
`requestAnimationFrame` annulé quand la page est cachée, niveaux de qualité détectés au boot
(DPR, cordées GPU, benchmark rapide) → bascule qualité haute/moyenne/basse.

## 4. Mémoire et chargement des environnements

- iOS limite la mémoire d'un onglet WebKit (ordre de grandeur ~1–1,5 Go) : un chargement
  unique de tout le jeu est **impossible** → architecture **par zones** :
  un lot/voisinage chargé à la fois, déchargement explicite (`dispose`) à la transition.
- Taille d'installation : viser **shell + lot de départ < 15 Mo** (réseau), le reste
  (voisinages supplémentaires, sons) en cache à la demande.
- Format d'assets : **glTF/GLB** (standard Three.js, streaming, binaires), compression
  géométrie (draco/meshopt à évaluer), textures KTX2.
- Streaming : charger par morceaux (puzzles de lots), LOD + instancing pour le décor.

## 5. Sauvegardes, interruptions, veille

- État de jeu = **snapshot versionné** (JSON) en IndexedDB, avec **migrations** et validation.
- Interruptions iOS fréquentes (appels, bascule d'app, verrouillage) :
  - pause auto sur `visibilitychange` → état figé + sauvegarde ;
  - reprise sans perte ; le temps réel écoulé **ne doit pas** être rattrapé en boucle
    (éviter le « catch-up » de simulation qui surchauffe le téléphone au réveil) ;
  - pire cas : l'iOS tue l'onglet → l'autosave doit être suffisamment récente (1×/30 s
    en jeu + à chaque événement de sauvegarde critique).
- Tests obligatoires : bascule d'app pendant une action, verrouillage 5 min, redémarrage.

## 6. Contraintes de conception qui en découlent (résumé)

1. **Cœur de simulation pur et headless** (TypeScript sans DOM/Three) : testable en Node,
   tourne à des milliers de minutes de jeu/seconde dans les tests, découplé du rendu.
2. **Contenu data-driven** (JSON) : objets, traits, aspirations, carrières, interactions —
   ajouter du contenu ne demande pas de code moteur.
3. **Vue = lecteur** de l'état : commandes (UI + IA) → mutations d'état → la vue se
   redessine. Jamais l'inverse.
4. **Budget perf mesuré** : `renderer.info` (draw calls, triangles, textures) affiché dans
   un overlay debug, seuils documentés, tests sur l'appareil réel uniquement
   (l'émulation ne simule pas le GPU).
5. **Aucun backend** : 100 % local, hors ligne, 0 €.
6. **Honnêteté de test** : toute validation « sur iPhone » exigera un test réel de l'utilisateur ;
   nous ne pouvons pas l'effectuer nous-mêmes → chaque milestone livre une **checklist de
   test appareil**.

## 7. Sources

1. PWA iOS limits 2026 — magicbell.com/blog/pwa-ios-limitations-safari-support-complete-guide
2. iOS PWA Limitations 2026 — tappwa.com/blog/ios-pwa-limitations-2026
3. Progressive web apps on iPhone in 2026 (folklore vs vrai) — synthetixis.com/writing/pwa-ios-2026
4. firt.dev/notes/pwa-ios (tableaux compatibilité Safari/iOS)
5. WebKit — Updates to Storage Policy (quota 60 %, persistance, éviction) — webkit.org/blog/14403
6. PWA FAQ / Myths Debunked — progressivewebapps.com
7. Three.js performance mobile : metadesignsolutions.com/blog/threejs-performance-optimization-best-practices ; simplified.media/guides/webgl-threejs ; hontran.dev/blog/three-js-performance-optimization ; dev.to (dirty flag, draw calls) ; locomotive.ca WebGL mobile tips ; threejsroadmap.com
8. iPhone 14 Pro : fiches techniques Apple / benchmarks publics (A16, 6 Go, 1179×2556)
