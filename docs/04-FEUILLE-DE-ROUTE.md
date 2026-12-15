# Roadmap — Jeu de vie

> **Source : la roadmap détaillée du joueur (v42)** — elle remplace l'ancienne
> feuille M0→M9 (l'historique des décisions reste dans `docs/05-DECISIONS.md`).
> Étudiée et complétée : ce qui vient de la recherche TS4 ou du chantier en cours
> est marqué **[Ajout]**. Chaque étape livre un **feeling jouable**, pas juste du code.
> On ajoute des idées au fil de l'eau dans la dernière section.

## Version de travail — état au v42

- **M0** fondations (Three.js, Vite, TypeScript, tests) ✅
- **M1** lot jouable : pathfinding, actions, sauvegarde ✅
- **M1.5** le Sim vit : ombres, plumbob, retours visuels ✅
- **M2** autonomie, traits, émotions, moodlets ✅
- **Refonte UI É1→É6 + retours #1→#3** ✅ (v38→v41 : visage piloté émotion,
  anneaux de besoins, pastille d'actions, temps en un bouton, file + « +N »,
  traits tronqués, cartes compactes)
- **Foyer de 2 Sims** (v42) : autonomie par Sim, verrou d'objet, bascule de suivi ✅
- Tests **97/97**, build vert, PWA `sim-v42`.

---

## 1. Ce qu'on a retenu de Sims 4

Points relevés dans la recherche (`docs/01`), avec ce qu'on en fait :

- **Huit étapes de vie** : bébé, nourrisson, bambin, enfant, ado, jeune adulte,
  adulte, senior. Les actions possibles changent à chaque âge. On les prévoit
  **dès maintenant dans les données** (F2).
- **Émotions** : elles influencent les actions que le Sim choisit et la façon dont
  il les fait, et se propagent aux Sims autour. Déjà là côté simulation, à rendre
  visible par le visage.
- **Aspirations et souhaits** : une aspiration à vie donne un trait de récompense.
  Les souhaits dépendent de l'humeur et des traits, et rapportent des points de
  satisfaction à dépenser en récompenses. Les joueurs reprochent aux aspirations
  de Sims 4 d'être devenues des listes à cocher : on fera des objectifs liés à la
  personnalité.
- **Multitâche** : un Sim peut faire plusieurs choses à la fois (parler en mangeant).
- **Relations** : deux axes, amitié et romance, qui débloquent de nouvelles interactions.
- **Compétences** : une vingtaine pour ados et plus, quelques-unes réservées aux
  enfants. Elles débloquent des actions et servent aux promotions.
- **Carrières** : emploi à temps plein, actif, freelance ou à temps partiel.
  L'argent paie factures, nourriture et objets.
- **Construction par pièces** : on pose une pièce et on l'étire. Achat et
  construction sont fusionnés dans un seul mode.
- **Quartiers peuplés** : des foyers déjà installés, des lots publics, un quartier
  vierge pour construire librement.
- **Galerie, collections, vie et mort** : contenu partagé, objets à collectionner,
  vieillissement, fantômes.
- **Manques connus** : pas de mémoire des événements, hobbies faibles, généalogie
  absente. Ce sont des occasions de faire mieux.

## 2. Ce qui est fait

Voir « Version de travail » ci-dessus (M0 → v42).

---

## 3. Fondations transversales (à poser tôt)

Ces chantiers évitent de réécrire la simulation et la sauvegarde plus tard.

### F1 · Modèle Household
- Tout passe par un foyer : argent, maison, Sims, relations avec les voisins.
  Le foyer du joueur est un `Household` parmi d'autres.
- Champs : `id`, nom de famille, fonds, lot, membres, statut (joué ou simulé en léger).
- Version de sauvegarde (`serialize.ts`) **avec migration**, pour ne jamais perdre
  une partie. **[Ajout]** sauvegarde **multi-slot** (3 emplacements) + export/import
  JSON (repiqué du M1, reporté jusqu'ici).
- **Fin quand** : la partie actuelle (sauvegarde v1 existante sur l'iPhone du
  joueur) se charge et est migrée sans perte, testée par un test de migration.

### F2 · Âge dans SimState
- Champ `lifeStage` (8 valeurs, défaut `adulte`) et date de naissance en minutes
  de jeu (`naissanceMinutes`).
- **[Ajout]** granularité : les **8 étapes existent dans la donnée** ; le
  comportement (actions, besoins, école) sera branché étape par étape dans R7 —
  rien à réécrire plus tard.
- **Fin quand** : aucun comportement ne change encore, mais la donnée existe et
  est sauvegardée (migrée pour les vieilles parties).

### F3 · Contenu piloté par les données
- Objets, actions, traits, aspirations, carrières, vêtements décrits dans des
  fichiers de données (tableaux typés), pas dans le code.
- Objectif : ajouter un meuble ou une action en une dizaine de lignes.

### F4 · Budget de performance
- Cible : **30 images/s sur iPhone**, mesuré à chaque jalon (appels de dessin,
  triangles, mémoire).
- **[Ajout]** mesure **thermique et batterie** sur l'appareil réel (checklist
  appareil) :10 min de jeu → main fraîche, batterie raisonnable.
- Règle : toute étape qui dépasse le budget est corrigée avant de continuer.

### F5 · Menu tactile unique
- Tap sur un objet, un Sim ou le sol : une feuille en bas avec les actions
  disponibles (déjà amorcée par `showObjectSheet`).
- Même composant pour toutes les interactions, y compris sociales
  (**[Ajout]** : les interactions sociales de R1 passeront par cette même feuille ;
  le tap sol « Aller ici » reste un marqueur, pas une feuille — choix assumé).

### F6 · Résumé « pendant ton absence »
- À l'ouverture : ce qui s'est passé, besoins critiques, souhaits atteints,
  nouvelles du quartier.
- Nécessite un **journal d'événements** léger dans l'état (**[Ajout]** : même
  journal que la mémoire de R2 — un seul système, deux usages).

### F7 · Identité propre
- Garder un nom, un style visuel et des sons à nous. On reproduit les mécaniques,
  pas les noms, assets ou marques. À valider avec un juriste avant toute publication.
- **[Ajout]** : inventer le nom de la devise en R4 (jamais « § » ni « Simflouz »).

**[Ajout] · Ordre conseillé** : F1+F2 (schéma de sauvegarge, maintenant) → R1 →
F3/F5 au fil de R1 → R2 (+ journal F6) → R3 → R4 → … (F4 mesuré à chaque étape,
F7 permanent).

---

## 4. R1 · Social vivant

**Objectif** : deux Sims qui se parlent, s'apprécient ou se disputent, et qu'on a
envie de suivre.

- Menu social au tap sur un Sim : discuter, plaisanter, complimenter, câliner,
  se disputer.
- Relations : amitié et romance, deux jauges de −100 à 100 entre chaque paire,
  avec paliers (inconnu, connaissance, ami, ami proche, ennemi, partenaire).
- Bulles de conversation avec icônes (pas de texte), déclenchées par l'interaction.
- Les traits changent l'issue : un Sim sociable réussit plus souvent un
  compliment, un grincheux provoque plus de disputes.
- Les émotions se communiquent : un Sim joyeux améliore l'humeur de l'autre.
- Multitâche : parler en mangeant, regarder la télé en discutant.
- Données : `relationships` dans l'état, nouvelles `Command` (`socialInteract`),
  actions sociales dans `objects.ts`/données, extension de `autonomy.ts` pour que
  les Sims s'abordent seuls.
- Tests : invariants de relation (bornes, symétrie), pas de deux interactions en
  conflit sur un même Sim.
- **Fin quand** : sur24 h de jeu simulées, les deux colocataires ont interagi
  seuls et leur relation a évolué de façon cohérente.

## 5. R2 · Souhaits, émotions et histoires

**Objectif** : donner des buts et des surprises.

- Souhaits :3 à4 actifs, générés selon traits, humeur, objets présents et
  relations. Réalisés, ils donnent des points de satisfaction.
- Récompenses : une boutique de traits et d'objets contre points.
- Aspirations : un objectif de vie choisi à la création, avec une trame de jalons
  liée à la personnalité, pas à une checklist.
- Visage et actions selon l'émotion : concentré, inspiré, joueux, gêné, en colère,
  avec des animations propres.
- Mémoire : les événements marquants (première dispute, premier baiser, promotion)
  sont notés et visibles dans une fiche.
- Événements surprises : un par jour de jeu en moyenne (visite, panne, petit
  incendie, cadeau, rumeur).
- **Fin quand** : un joueur nouveau peut se fixer un but en30 secondes et voir un
  événement inattendu en moins de10 minutes.

## 6. R3 · Créer son Sim

**Objectif** : se reconnaître dans ses personnages.

- Création simplifiée au tactile : visage (forme, yeux, nez, bouche), corps,
  cheveux, couleurs, vêtements.
- Personnalité : choix de traits (3 maximum), aspiration, voix et démarche.
- Création d'un foyer de1 à4 Sims avec liens familiaux.
- Modification d'un Sim existant (apparence, vêtements) sans toucher au nom ni
  aux traits hérités.
- Réutilise le visage SVG piloté par l'émotion pour les portraits.
- Budget : un Sim = peu de polygones ; variantes par paramètres, pas par modèles.
- **Fin quand** : on crée un foyer complet en moins de3 minutes sur iPhone.

## 7. R4 · Compétences, carrières, argent

**Objectif** : progresser et gérer un budget.

- Compétences : démarrer avec une dizaine (cuisine, forme, logique, charisme,
  jeu vidéo, bricolage, jardinage, musique, peinture, écriture). Niveaux de1 à10
  qui débloquent des actions. **[Ajout]** quelques-unes réservées aux enfants
  (école, dessin) comme dans la référence.
- Carrières : plusieurs types (temps plein, freelance, temps partiel). Départ au
  travail avec disparition du Sim, performance selon humeur et besoins, promotions
  selon compétences. **[Ajout]** carrière **active** en option (accompagner le Sim
  sur son lieu de travail — extension Get to Work, priorité basse).
- Argent : revenus, factures (eau, électricité), prix des objets, devise propre
  au jeu (**[Ajout]** : nom à inventer — F7).
- Économie du foyer : endettement possible, saisie du mobilier ou de la maison en
  cas d'impayés.
- **Fin quand** : un foyer peut vivre de son salaire, s'améliorer par promotion,
  ou s'endetter.

## 8. R5 · Construire et décorer

**Objectif** : exprimer son style, facilement au doigt.

- Construction par pièces prédéfinies qu'on agrandit sur une grille, plus portes,
  fenêtres, murs.
- Catalogue de meubles avec rotation, placement sur grille, annuler et rétablir.
- Qualité des objets et décor : ils influencent l'humeur (déjà amorcé par
  `decorMoodlet`).
- Prix : tout est acheté avec l'argent du foyer.
- Recalcul du `NavGrid` après chaque modification, sans freezer.
- Étages : à voir après le premier jalon (coût de rendu et de navigation).
- **Fin quand** : on construit et meuble une petite maison en10 minutes, et les
  Sims s'y déplacent correctement.

## 9. R6 · Quartier et foyers autonomes

**Objectif** : un monde qui vit sans nous.

- Carte du quartier : lots de tailles et de valeurs différentes (chic, moyen, modeste).
- Foyers voisins simulés en léger : une mise à jour par heure de jeu (travail,
  maison, sorties, argent, relations), sans3D ni pathfinding.
- Classes sociales : le revenu fixe le lot, le style et les habitudes. On déménage
  en s'enrichissant, on peut perdre sa maison en s'endettant.
- Choix du lot de départ selon le budget.
- Le journal du quartier alimente le résumé « pendant ton absence » (F6).
- Un quartier vierge pour construire librement, comme le mode sandbox de Sims 4.
- **[Ajout]** appartements en immeuble (lots partagés, voisins au-dessus/en
  dessous — City Living) après les lots unifamiliaux.
- **Fin quand** : on laisse tourner7 jours de jeu et les voisins ont évolué de
  façon crédible (couples, déménagements, promotions).

## 10. R7 · Vie qui avance, école

**Objectif** : des générations.

- Étapes de vie complètes : **les8 de la section1** (bébé → senior), avec
  anniversaires. Les actions changent à chaque étape (donnée déjà en place : F2).
- Bébés et enfants : besoins et actions propres, soins par les parents.
- **[Ajout]** fonder une famille : couple formé (R1) → grossesse/naissance ou
  adoption → le nouveau-né rejoint le foyer (champs Household prêts : F1).
- École primaire et collège hors écran : bus le matin, retour l'après-midi,
  devoirs à la maison, notes de A à F selon humeur et compétences, résumé au retour.
- Vieillesse, mort, fantômes éventuels, héritage et arbre généalogique
  (un manque de Sims 4).
- **Fin quand** : une famille traverse trois générations sans bug de sauvegarde
  ni de simulation.

## 11. R8 · Monde social

**Objectif** : sortir de la maison.

- Lieux publics visitables : parc, café, salle de sport, bibliothèque, voisins.
- Visites chez les voisins, invitations, fêtes avec invités.
- Rumeurs, jalousies, amitiés qui se nouent hors de ton foyer.
- Événements imprévus plus riches : mariage, déménagement, naissance dans le quartier.
- Météo et saisons (pluie, neige), avec impact sur humeur, jardinage et vêtements.
- **[Ajout]** réputation légère (popularité de0 à100 visible, débloque
  interactions — Get Famous, version simple).
- **Fin quand** : une journée type contient au moins une sortie intéressante sans
  aller chercher le contenu à la main.

## 12. R9 · Lycée et université

**Objectif** : de grandes étapes de vie.

- Lycée : clubs, bal de fin d'année, premier amour, objectif de notes.
- Université : campus, résidence, cours, examens, associations, diplôme qui ouvre
  des carrières.
- Prêts étudiants et budget serré.
- Demande un second lieu complet : **à faire après R6 et R8**.
- **Fin quand** : un Sim peut partir à l'université, en revenir diplômé et obtenir
  une carrière correspondante.

## 13. R10 · Contenu, polish, sortie

- Contenu : plus de meubles, vêtements, coiffures, métiers, via le format de
  données F3.
- Sons et musique originaux.
- Optimisation iPhone : niveaux de détail, instanciation, atlas de textures,
  ombres allégées.
- Accessibilité : daltonisme, taille de texte, réduction des animations.
- Tutoriel de2 minutes, paramètres, sauvegarde cloud ou export (**[Ajout]** :
  export/import JSON + multi-slot de F1).
- Galerie de partage (foyers, maisons) si on veut du contenu communautaire.
- **Fin quand** :30 images/s tenues sur les iPhone ciblés pendant1 h de jeu continu.

---

## 14. Règles à chaque étape

- Une étape = un commit, `typecheck`, tests et build verts, puis capture sur iPhone.
- On ne touche jamais à `step()`/`apply()` sans test qui couvre le changement.
- Tout champ affiché a sa signature dans le cache de `Hud.update`.
- Toute nouvelle donnée sauvegardée a une migration.
- Pas d'étape suivante tant que le budget de performance n'est pas tenu.
- **[Ajout]** checklist QC/UX (positions, texte, états, densité) avant **chaque**
  gate ; boucle de captures permanente ; la doc part dans la même livraison que
  le code ; jamais de régression (les tests validés restent verts).
- **[Ajout]** règle plateforme : le jeu reste une **PWA iPhone hors ligne**
  installée — voir la checklist appareil en fin de fichier.

## 15. Idées au fil de l'eau

À rempliner au fur et à mesure.

- Animaux de compagnie.
- Hobbies et collections (insectes, cristaux, tableaux).
- Jardinage et cuisine avancée.
- Photo des Sims et album de souvenirs.
- Mode « histoire » : un scénario de10 minutes pour démarrer.
- Cheats de développement (argent, besoins) pour tester vite.
- **[Ajout]** santé légère : rhume, infirmerie, accidents du travail.
- **[Ajout]** jouer les foyers voisins en rotation (comme Sims 4).
- **[Ajout]** vie nocturne : sorties, bars, musique du quartier.
- **[Ajout]** panne de la maison, trou dans le mur, petit désordre à réparer.

---

## Checklist appareil iPhone (à valider par le joueur, chaque jalon)

> Aucune étape n'est déclarée « jouable sur iPhone » sans cette checklist remplie
> par le joueur sur son appareil (règle du projet : ne jamais prétendre avoir testé).

1. Ouvrir l'URL dans Safari → le jeu démarre, HUD visible,3D fluide.
2. Partager → « Sur l'écran d'accueil » → l'icône apparaît, le nom est correct.
3. Lancer depuis l'icône → mode plein écran (standalone), pas d'onglet Safari.
4. Couper le réseau (mode avion) → le jeu démarre toujours (service worker).
5. Basculer vers une autre app puis revenir → reprise propre, pas de temps rattrapé.
6. Verrouiller l'écran5 min, déverrouiller → état cohérent, pas de surchauffe.
7.10 min de jeu → la main reste fraîche, batterie raisonnable, pas de crash WebGL.
8. Quitter et relancer → la sauvegarde est reprise à l'identique.
9. Exporter la sauvegarde en fichier, réimporter → état restauré.
10. **[Ajout]** sauvegarde d'une version antérieure (migration) → partie ouverte
    sans perte (testé aussi en automatique : F1).
