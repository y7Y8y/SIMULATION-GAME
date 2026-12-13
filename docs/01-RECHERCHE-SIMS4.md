# Étude fonctionnelle — The Sims 4 (référence)

> Document de recherche. Sources consultées le 13/12/2026 — voir §5.
> Principe IP : les Sims 4 sont une **référence fonctionnelle uniquement**. Aucun asset,
> texte, code, modèle, son ou nom protégé d'Electronic Arts n'est copié (cf. `docs/05-DECISIONS.md`).

## 1. Boucle de jeu et modes

Trois modes rythment l'expérience :

| Mode | Rôle |
|---|---|
| **CAS** (Create-A-Sim) | Création physique, tenues, traits, aspiration, foyer/famille |
| **Construction / Achat** | Construire les pièces, toit, murs, poser le mobilier, gérer le budget |
| **Jeu (Live)** | Diriger la vie des Sims : besoins, carrière, relations, quotidien |

Boucle typique : gérer les besoins → faire progresser compétences/carrière →
développer relations → personnaliser le logement → débloquer objectifs (aspiration)
→ recommencer, sur une échelle de temps compressée avec vitesses (pause, 1×, 2×, 3×…).

## 2. Systèmes du jeu de base

### 2.1 Besoins (8 barres)
6 besoins **décroissants** : Faim, Vessie, Énergie, Social, Divertissement, Hygiène.
2 besoins **contextuels** liés aux objets : Confort (assise/ lit), Environnement (décor de la pièce).
- Décroissance continue selon le temps de jeu et l'activité.
- Seuil vert / jaune / rouge ; rouge = malus d'humeur, comportements d'autonomie priorisés.
- **Seul la faim peut tuer** (mort de faim), très lente à provoquer ; d'autres morts viennent
  des émotions extrêmes et des accidents.

### 2.2 Émotions et moodlets
- États : Content, Confiant, Concentré, Dynamique, Inspiré, Joueux, Séducteur (positifs) ;
  En colère, Triste, Gêné, Tendu, Mal à l'aise, Ennuyé, Étourdi (négatifs) + état neutre « Bien ».
- Les **moodlets** (buffs) sont des effets datés/pondérés : source (activité, objet, trait,
  autre Sim), émotion, intensité, durée. L'émotion dominante = somme des points d'émotion
  (au-delà d'un seuil, passage en intensité « Très »).
- Une émotive donnée **booste certaines compétences** (Concentré → mental ; Inspiré → créatif ;
  Confiant → charisme…) et débloque des interactions spéciales.
- Les traits rendent certaines émotions plus probables (ex. Créatif → Inspiré).

### 2.3 Traits de personnalité
- **3 traits** par adulte à la création (2 ados, 1 enfant) + 1 **trait bonus** lié à l'aspiration.
- Catégories : émotionnels, hobby, style de vie, sociaux… ; incompatibilités (ex. Gai vs Triste).
- Effets : comportements autonomes probables, réactions émotionnelles, succès social,
  déclenchement de whims, pénalités si besoin non satisfait (ex. Créatif frustré sans création).
- **Traits de récompense** achetés avec points de satisfaction ou gagnés (aspiration achevée,
  carrière au sommet). Certains sont très puissants (Vessie d'acier, Jamais fatigué…).
- À terme : certains traits peuvent évoluer par le comportement (mécanique avancée).

### 2.4 Aspirations (objectifs de vie)
- 14 catégories (Argent, Famille, Popularité, Créativité, Connaissance, Nature, Lieu…) +
  aspirations enfantines.
- **4 jalons** chacune, avec objectifs multiples ; compléter un jalon → points de satisfaction.
- Aspiration achevée → **trait de récompense** ; l'aspiration peut être changée à tout moment.
- Les points de satisfaction alimentent la **boutique de récompenses**.

### 2.5 Whims (envies)
- Jusqu'à **3 envies** simultanées, générées selon humeur, traits, carrière, actions récentes.
- Realiser une envie → points de satisfaction ; on peut en ignorer/supprimer certaines.

### 2.6 Compétences
- **10 niveaux**, 12+ compétences de base (Cuisine, Peinture, Programmation, Fitness, Logique,
  Charisme, Écriture, Musique, Handyman, Jardinage, Mécanique, Mixologie…).
- Progression par pratique ; **l'émotion adéquate accélère** l'apprentissage.
- Niveaux élevés → interactions débloquées, promotions, revenus (peintures, livres, logiciels).
- Compétences enfantines/adolescentes qui préparent les compétences adultes.

### 2.7 Carrières
- **10 carrières du jeu de base**, chacune avec **10 niveaux** et **2 branches** finales.
- Structure : horaires, **tâches quotidiennes** (2–3), **humeur idéale**, performance,
  congés, promotion / licenciement.
- Types : « trou-trou » (le Sim y va seul, journée simulée) vs **carrière active** (extensions :
  Médecin, Détective, Scientifique — on joue la journée).
- Revenus hebdomadaires ; la performance dépend de compétences + humeur + tâches.

### 2.8 Relations
- Deux jauges **indépendantes par paire** : Amitié et Romance (−100 à +100).
- Paliers : Connaissance → Bonne connaissance → Ami → Meilleur ami ; Romance : Séducteur →
  Amoureux → Partenaire → Fiancé → Marié.
- Interactions classées : amicales, romantiques, méchantes, taquines — avec taux de succès
  modulés par émotions, traits et niveau de relation.
- Jalosie, rancune, dégradation dans le temps, liens de famille (parents/enfants/siblings),
  conflits et réconciliations.

### 2.9 Étapes de vie, temps, événements
- Étapes : Bébé → Tout-petit → Enfant → Ado → Jeune adulte → Adulte → Aîné → Mort.
- Vieillissement configurable ; anniversaires ; **morts** variées (faim, émotion extrême,
  accidents, vieillesse).
- Événements du monde : factures, visiteurs, appels, opportunités, festivals (extensions).

### 2.10 Économie du foyer
- Fonds du foyer, achats (meubles, terrain), factures régulières, ventes (œuvres, produits),
  salaires. Budget = contrainte structurelle de la construction.

### 2.11 Construction / Achat
- Grille, murs, portes, fenêtres, étages, toits, pièces ; mobilier et objets **interactifs**
  (chaque objet expose des actions : cuisiner, dormir, jouer, télévision…), niveaux de qualité,
  styles déco ; outils de copie/rotation/pipette.

### 2.12 Monde et autonomie
- Quartiers (mondes), lots résidentiels et communautaires, déplacements entre lieux.
- **Autonomie** (niveaux libre/enhaut) : les Sims non contrôlés choisissent eux-mêmes leurs
  actions, priorisant les besoins urgents, modulés par traits et humeurs.
- **Multitâche** : parler en cuisinant, lire aux toilettes, etc. (signature Sims 4).
- Les foyers non contrôlés vivent leur vie (carrière, relations, déménagements).

## 3. Apports des extensions (systèmes à étudier / intégrer progressivement)

| Extension (date) | Systèmes apportés | Intérêt pour notre jeu |
|---|---|---|
| **Get to Work** (03/2015) | Carrières actives (Médecin, Détective, Scientifique), commerce de détail, aliens | Jouer la journée de travail |
| **Get Together** (12/2015) | Clubs (groupes + règles), cafés, DJ/danse | Vie sociale de groupe |
| **City Living** (11/2016) | Appartements, penthouses, festivals, carrières Civique/Médias/Critique, chant | Urbanisme, lieux communautaires |
| **Cats & Dogs** (11/2017) | Animaux de compagnie, clinique vétérinaire | Foyer avec animaux |
| **Seasons** (06/2018) | Saisons, météo, fêtes personnalisables, jardinage saisonnier | Cycle du temps mondial |
| **Get Famous** (11/2018) | Notoriété/réputation, carrière Acteur, production média | Progression sociale |
| **Island Living** (06/2019) | Île, océan, conservation, emplois saisonniers | Environnement naturel |
| **Discover University** (11/2019) | Université, diplômes, dortoirs, organisations | Progression éducative |
| **Eco Lifestyle** (06/2020) | Empreinte écologique, plans d'action de quartier, fabrication | Économie locale |
| **Snowy Escape** (11/2020) | Sports d'hiver, montagne, modes de vie, sentiments | Styles de vie |
| **Cottage Living** (07/2021) | Ferme, animaux de ferme, errands, village | Vie rurale |
| **High School Years** (07/2022) | Lycée actif, promo, activités parascolaires | Vie ado |
| **Growing Together** (03/2023) | Jalons familiaux, dynamiques, compatibilité sociale, crise du milieu de vie | Profondeur familiale |
| **Horse Ranch** (07/2023) | Chevaux, ranch, nectar | Animaux/ferme |
| **For Rent** (12/2023) | Locations résidentielles, propriétaires, locataires | Immobilier |
| **Lovestruck** (07/2024) | Application de rencontres, dynamiques romantiques, frontières | Romance moderne |
| **Life & Death** (10/2024) | Funérailles, listes de souhaits, fantômes, carrière de la Mort | Cycle de vie complet |
| **Businesses & Hobbies** (03/2025) | Petites entreprises, tatouage, poterie | Économie de loisirs |
| **Enchanted by Nature** (07/2025) | Fées, apothicaire, affections | Fantaisie |
| **Adventure Awaits** (10/2025) | Séjours, lieux personnalisés, activités de plein air | Voyages |
| **Royalty & Legacy** (2026, selon source) | Dynasties, carrière noble, décrets, duels | Jeu de lignée |

*Vérifié le 13/12/2026 via Wikipedia + guides communautaires (§5). Les Game Packs et
Stuff Packs (plusieurs dizaines) ajoutent surtout du contenu : meubles, tenues, quelques
mécaniques (quartiers secrets, carrières partielles). À inventoriér quand on integrera du contenu.*

## 4. Ce que nous retenons pour notre jeu (priorisation)

**Priorité 1 — socle du jeu de base (indispensable) :**
besoins · émotions/moodlets · traits · aspirations + whims · compétences · carrières (trou-trou
d'abord) · relations (amitié/romance/famille) · autonomie · construction/achat · économie ·
étapes de vie · CAS complet · horloge/vitesses · sauvegarde.

**Priorité 2 — enrichissements du jeu de base :**
multitâche, vie du voisinage (NPC autonomes), événements/visites, déplacements entre lots,
quartiers communautaires.

**Priorité 3 — systèmes « extensions » (itératif, après le socle) :**
saisons/météo (Seasons), appartements/festivals (City Living), carrières actives (Get to Work),
fêtes/événements personnalisés, réputation (Get Famous), animaux, vie lycée/uni, etc.

Chaque système documenté ici sera re-détecté dans la spec de la milestone concernée avant
implémentation (règle : ne jamais supposer une fonctionnalité, la vérifier).

## 5. Sources

### Le Sims 4 (systèmes et extensions)
1. Wikipédia — *The Sims 4* (mécaniques générales, émotions, multitâche, carrières) : en.wikipedia.org/wiki/The_Sims_4
2. Wikipédia — *The Sims 4 expansion packs* (tableau des extensions et apports) : en.wikipedia.org/wiki/The_Sims_4_expansion_packs
3. The Sims Wiki (Fandom) — *Trait*, *Aspiration* (traits, jalons, points de satisfaction) : sims.fandom.com
4. IGN — *The Sims 4 Guide : Traits* ; manuals.plus — *Game Manual* (besoins, émotions, compétences, carrières)
5. Carl's Sims 4 Guide — tutoriels débutant (besoins, whims, économie) : carls-sims-4-guide.com
6. TheGamer / EarlyGuides — listes de traits et guide de progression (vérification croisée)
7. Polygon / GameSpot / Escapist — guides extensions (contenu confirmé par au moins2 sources)

### Projets open source étudiés (inspirations d'architecture, aucun code repris)
- **jc61990/OpenSims** (GitHub) — Sims 1 en navigateur : boucle besoins + autonomie + build, TypeScript.
- **guille-sgarcia/hearth** (GitHub) — vie de quartier continue, TypeScript + Three.js + glTF, sauvegarde versionée (licence PolyForm NC : **à ne pas copier**, étude seule).
- **aldifirmansyah/life-sim** (GitHub) — Three.js, NPC scheduling, LOD, overlay de perf.
- **anthonythomps17-byte/Sim_game** (GitHub) — Sims-like tactile PWA (Babylon.js) : **séparation stricte sim/vue**, contenu JSON, utility AI, IndexedDB — le plus proche de notre architecture cible.
- **affannajiy/lifesim** (GitHub) — moteur déterministe headless + contenu data-driven + sauvegardes validées.

> Aucun de ces dépôts n'est importé comme dépendance : ils servent d'état de l'art et de
> validation des choix d'architecture (voir `docs/03` et `docs/05` D2).
