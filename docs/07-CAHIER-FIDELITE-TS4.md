# Cahier de fidélité — The Sims 4 (jeu mobile tactile)

> Copié depuis la demande du13/12/2026. **Référence unique** pour tout le travail TS4 :
> on copie les systèmes et l'agencement, jamais les noms, icônes ou assets TS4 (F7).
> Ce qui n'est pas dans ce cahier se **demande** avant d'être construit.

---

##1. Objectif

Reproduire dans notre jeu le fonctionnement de The Sims 4, en adaptant chaque système à
l'usage tactile : un seul tap remplace le clic souris, les menus circulaires deviennent
des panneaux, pas de clic droit.

On ne change pas la scène 3D : les Sims restent sur le lot, la caméra reste comme elle est.
On construit par-dessus la base existante.

**Ordre imposé** : la première moitié = l'interface et les émotions (étapes1 à8 ci-dessous).
La seconde moitié = construction, créateur, carrières (voir section18).

---

##2. Besoins (la priorité absolue)

Sims 4 : **faim, vessie, hygiène, social, divertissement, énergie.**

- **Confort** et **Décor** sortent des besoins :
  - Confort devient une source d'humeur ;
  - Décor devient un moodlet d'environnement (déjà prévu, on le garde).
- Chaque besoin visible comme **barre avec le besoin écrit à côté** (pas de cercle
  énigmatique), **réparti sur2 colonnes ×3 lignes** :
  - colonne gauche : Faim, Vessie, Hygiène ;
  - colonne droite : Social, Divertissement, Énergie.
- Couleurs : vert = bien, jaune < 50, orange < 30, rouge < 15.
- Un Sim dont un besoin physique est bas (faim, vessie, hygiène, énergie) reçoit
  « **Mal à l'aise** », qui disparaît quand le besoin est rempli.
- Garde en haut du mode Besoins l'indice du type : « Faim · bientôt » / « Faim · urgent ».
- **Tap sur un besoin** → le Sim va remplir ce besoin auprès de l'objet le plus proche.
  Le remplissage doit être visible : la barre remonte, l'humeur change, le besoin
  n'est plus rouge.

**Migration** : les anciennes sauvegardes perdent les deux clés sans erreur.

---

##3. Humeur et émotions

### Les15 émotions

Sims 4 a15 émotions :
Furieux, Triste, Content, Déprimé, Motivé, Enjoué, Amoureux, Inspire, Euphorique,
Amusé, Nerveux, Tendu, Satisfait, Enthousiaste, Stressé.

- Chaque émotion a une couleur propre et une pastille sur le portrait du Sim ;
- Chaque émotion modifie les actions :
  - Furieux favorise la **colère** ;
  - Amoureux et Amusé favorisent la **drague** ;
  - Enjoué et Content favorisent le **plaisir** ;
  - Stressé et Nerveux rendent plus facile la **dépression** (à négocier) ;
  - Satisfait permet de mieux **résister au stress** ;
  - Euphorique et Inspire rendent plus forts tous les autres sentiments.
- Un Sim peut avoir **plusieurs émotions** : forte, faible, neutre.

### Intensité

Chaque émotion a une intensité : **faible, normale, forte**. L'intensité dépend du
nombre et de la force des moodlets en cours.

### Besoins qui donnent une humeur

- **Faim** : le Sim devient **Tendu** ;
- **Social** : le Sim devient **Triste** ;
- **Divertissement** : le Sim devient **Tendu** ;
- **Énergie** : le Sim devient **Déprimé**.

---

##4. Moodlets

Un moodlet = effet temporaire sur le Sim. **Un seul moodlet par émotion**, les plus forts
remplacent les faibles.

- **Durée** : courte, moyenne, longue, permanente ;
- **Puissance** : faible, normale, forte ;
- **Sources** : un objet, une action, un événement, un besoin, une personne.

Chaque moodlet a une **icône** qui donne au joueur le moyen de reconnaître sa source :

| Icône | Signification |
|---|---|
| Chaise | Être assis |
| Éclair | Niveau d'énergie |
| Fleur | Environnement (Décor) |
| Bulle | Interactions sociales |
| Livre | Compétence |
| Couteau | Repas |
| Lit | Sommeil |
| Nuage | Humeur du Sim |

Un moodlet a aussi **sa durée** (restante).

---

##5. Ce qu'un Sim ressent — comment le joueur lit son humeur

- Le joueur lit l'humueur du Sim sur :
  1. le **portrait** (couleur de l'émotion dominante + pastille) ;
  2. l'**icône d'humeur** à côté du portrait ;
  3. les **moodlets en cours**, chacun avec sa durée.
- **Exemple** : le Sim a « Faim » (jaune) et « Assis » (Content,2 h). Il est donc
  Content, faible. Le joueur voit : Content · faible.
- L'émotion affichée = l'émotion du moodlet le plus fort en cours.

---

##6. Actions

- **Toutes les actions sont dans un seul panneau**, rangées par catégories :
  Social, Plaisir, Besoin, Autonomie.
- L'**autonomie** s'affiche aussi, en bas, comme « le Sim ferait ça tout seul ».
- Quand on lance une action, la **file d'attente** s'ouvre : on voit les gestes
  en cours et on peut en annuler un.
- Après une action, le Sim peut enchaîner sur une **action suggérée**.
- Quand on lance une action, la **caméra se recentre automatiquement** sur le Sim.

---

##7. Social

- Les interactions sociales ouvrent un **panneau** (pas de menu circulaire) :
  - en haut : la cible, l'émotion de la cible, l'émotion du Sim ;
  - catégories : **Amical, Drôle, Méchant, Farces, Romantique** ;
  - le détail de chaque catégorie = **à définir** (une décision d'interface).
- **Romantique** débloque : embrasser, faire la cour, déclarer ses sentiments,
  faire une proposition, se fiancer, se marrier, faire des bébés.
- **Drôle** peut faire fuir la cible ou la rendre furieuse.
- **Méchant** peut semer la zizanie entre deux Sims, se disputer, faire des cris.
- **Déblocage** : il faut d'abord passer par les autres catégories avant de débloquer
  le contenu Romantique.
- Chaque interaction a une **icône**.

---

##8. Traits

- Chaque Sim a **8 à10 traits** au maximum.
- Le joueur choisit les traits dans le **créateur**, mais aussi plus tard :
  - à l'adolescence (12-13 ans) : le Sim acquiert **un trait supplémentaire** ;
  - à l'âge adulte : possibilité d'en gagner encore selon la vie vécue ;
  - certains traits s'obtiennent par des **actions répétées** ;
  - d'autres sont des **traits de récompense** (achetés avec des points d'aspiration).
- Exemples cités par le joueur : **Gourmand** (mange mieux, cuisine mieux),
  **Sombre** (favorise Triste), **Romantique** (favorise Dragueur),
  **Lecteur** (compétences lecture +), **Mélomane** (compétences musique +).
- Le joueur **peut changer** les traits, mais les Sims4 restreignent la liberté :
  il faut acheter les changements, certaines transformations sont **définitives**.
- Chaque trait a une **icône** et une **couleur**.

### Nos traits de départ (base mobile)

- **Dormeur** : l'énergie décroît moins vite (×0,85) ;
- **Paresseux** : besoins décroissent lentement (×0,90) ;
- **Sociable** : besoin social décroît plus vite (×1,35), humeur Contente+1
  après une interaction réussie ;
- **Actif** : humeur Dynamique permanente, seuil énergie bas (25) ;
- **Propre** : humeur saine à l'hygiène≥80, hygiène décroît ×1,15 ;
- **Gourmand** : humeur saine à la faim≥80, humeur Contente+1 après un repas.

---

##9. Besoins qui montent (à négocier)

- **La bouffe** monte vite en début de partie, puis devient plus lente (plafond doux).
- **La satiété** est **réduite** pour le jeu mobile (courte session) : un repas dure
  moins longtemps, on mange plus souvent.
- **La faim** peut monter au-delà de100 % (réserve) pendant un moment.
- **L'énergie** ne peut **jamais** dépasser100 %.

---

##10. L'environnement

- Le **Décor** ne dépend que des **meilleurs objets** présents dans la pièce :
  les objets médiocres ne pénalisent pas.
- Chaque bâtiment a un **niveau de Décor** (1 à5) : plus il y a de beaux objets,
  plus le bâtiment monte de niveau.
- À côté du bâtiment : l'**état du quartier** (propre, sale, calme, animé).

---

##11. Compétences

- Le joueur peut faire des **cours en ligne**, apprendre en lisant des livres,
  aller à l'école, à l'université.
- Quand un niveau est atteint, le jeu propose un **test de maîtrise** : il faut
  réussir une épreuve pour gagner un **badge de compétence**.

---

##12. Carrières

- Les carrières se font **par niveaux** : on monte en ayant de bonnes performances.
- Au début, la carrière est **ouverte à tous** (pas de condition).
- Plus tard : certaines carrières se débloquent par des **conditions**.
- La carrière est choisie **par le joueur** quand il est à la maison.
- On peut **planifier** des jours de congé.
- Les promotions sont annoncées par une **notification**.
- En tant que **parent**, on emmène les enfants à l'école.

---

##13. Familles

- Les enfants vont à l'école.
- Quand on adopte un enfant, une **nouvelle version du créateur** s'ouvre.
- Le foyer affiche la **météo du jour** et le **deuil en cours** s'il y a lieu.
- Les adultes **vieillissent** et finissent par partir (mourir de vieillesse).

---

##14. Point d'argent

- **Argent** : chaque action rapporte ou coûte.
- **Aspiration** : gagnée en remplissant les souhaits ; sert à acheter les traits
  de récompense.
- **Compétence** : gagnée en répétant des actions.
- **Relations** : gagnées en interagissant avec les autres Sims.

---

##15. Ce qu'on ne recopie PAS

- Les Sims **ne vieillissent pas** en temps réel (durées raccourcies au maximum) ;
- **Pas de monétisation** ;
- **Pas de mode en ligne** ;
- **Pas de raccourcis souris** (la base est tactile) ;
- **Pas de clic droit** ;
- On **n'invente pas** d'actions Sims qui n'existent pas dans Sims 4 (sauf ce qui
  est déjà dans la base mobile : téléphone, livraison, plantes).

---

##16. Ce qu'on adapte uniquement au tactile

- **Menus circulaires** Sims 4 → **panneaux** avec icônes (tap = choisir) ;
- **Glisser** un objet → **tap sur l'emplacement** ;
- **Clic droit** → **tap long** ou panneau d'options ;
- **Raccourcis clavier** → **boutons** ;
- Chaque section aura **son équivalent tactile** : pas de système retiré
  parce qu'il demande un geste souris.

---

##17. Ce qu'on garde

- **La base mobile existante** : déplacement tactile, téléphone, file d'attente,
  caméra, interactions, quartier, économie, notifications, gestes, temps ;
- **Le mode construction** : le joueur place les pièces et les objets ;
- **La pause** : on peut suspendre le temps.

---

##17 bis. Décisions déjà validées (ne pas rediscuter)

1. **6 besoins** : Confort et Décor sortent (→ moodlets) ;
2. Besoins affichés en **barres libellées,2 colonnes ×3 lignes** ;
3. **Tap sur un besoin** → le Sim va le remplir ;
4. **4 boutons de vitesse** : Pause, ×1, ×2, ×3 ;
5. **Relations symétriques** (A aime B ⇔ B aime A) ;
6. **1 seul lot au départ** ; le quartier vivant = amélioration plus tard
   (uniquement les voisinages visibles depuis le lot) ;
7. Les icônes sont **les nôtres** (F7) ; les **couleurs d'humeur** suivent
   celles de Sims 4 ;
8. On copie les **systèmes et l'agencement**, pas les raccourcis ni le clic droit ;
9. École, lycée actif et université sont **voulus** (R7 puis R9, après le noyau).

---

##18. Ordre d'exécution (ordre du joueur)

### Première moitié : interface et émotions (à commencer maintenant)

**Étape1 — Interface des besoins**
- Besoins : faim, vessie, hygiène, social, divertissement, énergie (Confort et Décor sortent).
- Barres libellées,2 colonnes ×3 lignes, couleurs vert/jaune/orange/rouge.
- « Mal à l'aise » si un besoin physique est bas.
- Indice « Faim · bientôt / urgent » conservé.
- Tap sur un besoin → le Sim va le remplir.
- **Migration des sauvegardes.**

**Étape2 — Souhaits :3 maximum**
- Suppression du quatrième souhait et du mode « souhaits ».
- Les souhaits s'affichent dans le bloc du bas, près du portrait :
  icône + texte court + points à côté.
- Tap sur un souhait → son détail et un bouton « Passer ».

**Étape3 — Récompenses : Potions et Traits**
- Suppression de la boutique actuelle (plante, réverbère, banc, esprit zen,
  étoile montante).
- Nouvelle boutique en **2 catégories : Potions et Traits**.
- Potions : changer d'humeur, retirer un moodlet.
- Traits de récompense : nom, effet, prix.
- **Avant de coder : proposer une liste de récompenses à valider.**
- Le joueur veut **un panneau Aspirations minimal** : points totaux + bouton cadeau
  pour ouvrir la boutique.

**Étape4 — Simology**
- Les traits **quittent la carte du Sim**.
- Tap sur le nom du Sim → panneau **Simology** : traits avec catégorie
  (émotionnel, loisir, mode de vie, social), âge, aspiration (vide).
- Les traits de notre base existante sont à **auditer en comparaison** des Sims 4
  (liste des écarts, sans changer les effets).

**Étape5 — Temps**
- Les4 boutons de vitesse : pause, vitesse1, vitesse2, vitesse3, à droite de l'heure.
- Le bouton actif est **surligné**.

**Étape6 — Foyer**
- Un portrait par membre du foyer (visage + pastille d'humeur), à côté du Sim actif.
- Tap sur un portrait = changer de Sim.
- Suppression du compteur « il y a2 Sims ».

**Étape7 — Rapport (sans code)**
- Émotions : comparer les nôtres aux15 émotions du cahier, lister les effets absents.
- Social : comparer nos interactions et catégories aux catégories Sims 4
  (Amical, Drôle, Méchant, Farces, Romantique) et au déblocage.

### Seconde moitié (plus tard)

1. Les émotions : les15 émotions, avec intensités.
2. Le social : les5 catégories d'interaction et leur contenu.
3. Les traits et les aspirations.
4. Les compétences et les carrières.
5. La construction (pièces, objets, décoration).
6. Le créateur de personnage (apparence, traits, aspirations).
7. Les étapes de vie.
8. Les objectifs et les événements.

---

##19. Validation

Chaque étape se valide avec :
1. une **comparaison image cible / cahier** ;
2. une **session de jeu de10 minutes**.
