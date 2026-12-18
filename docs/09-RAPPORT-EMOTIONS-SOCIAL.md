# Rapport étape7 — Émotions & Social (constat seul, **rien n'est corrigé**)

> Cahier §18 étape7 : « comparer… lister les effets absents » — **sans rien
> corriger**. État du code au13/12/2026 (après les étapes1-6, commit
> `cbd7528`). Sources : docs/07 §« Les15 émotions » + §« Besoins qui
> donnent une humeur » ; `src/sim/mood.ts`, `src/sim/relations.ts`.

## 1. Émotions : les nôtres (14) vs les15 du cahier

**Les nôtres** (`EMOTION_LABELS`) : Bien, Content, Confiant, Concentré,
Dynamique, Inspiré, Joueux, Séducteur, En colère, Triste, Gêné, Tendu,
Mal à l'aise, Ennuyé.

**Les15 du cahier** : Furieux, Triste, Content, Déprimé, Motivé, Enjoué,
Amoureux, Inspire, Euphorique, Aamusé, Nerveux, Tendu, Satisfait,
Enthousiaste, Stressé.

| Émotion du cahier | Chez nous | Statut |
|---|---|---|
| Furieux | En colère | **Proche** (libellé différent) |
| Triste | Triste | **Conforme** |
| Content | Content | **Conforme** |
| Tendu | Tendu | **Conforme** |
| Inspire | Inspiré | **Conforme** |
| Enjoué | Joueux | **Proche** (même rôle : plaisir) |
| Amoureux | Séducteur | **Proche** (même rôle : drague) |
| Déprimé | — | **Absent** (pas d'émotion « Déprimé ») |
| Motivé | — | **Absent** |
| Euphorique | — | **Absent** |
| Aamusé | — | **Absent** |
| Nerveux | — | **Absent comme émotion** (existe comme TRAIT, étape4) |
| Satisfait | — | **Absent** (le plus proche : Bien/Content) |
| Enthousiaste | — | **Absent** |
| Stressé | — | **Absent** (Tendu en tient lieu partiellement) |
| — | Bien, Concentré, Dynamique, Gêné, Mal à l'aise, Ennuyé | **En trop** vs la liste du cahier (présents dans le jeu) |

### Effets des émotions du cahier — état d'implémentation

| Règle du cahier | État |
|---|---|
| Furieux favorise la colère | **Partiel** : `socialDelta` ×1.3 sur les interactions négatives si l'acteur est en colère/tendu — pas de « favorise la colère » en autonomie |
| Amoureux et Amusé favorisent la drague | **Absent** : aucun bonus de romance selon l'émotion (`mR` ne bouge que pour le trait Sociable) |
| Enjoué et Content favorisent le plaisir | **Absent** : aucun gain de divertissement modulé par l'émotion |
| Stressé et Nerveux rendent la dépression plus facile | **Absent** (système de dépression « à négocier » non construit) |
| Satisfait résiste au stress | **Absent** |
| Euphorique et Inspire renforcent tous les autres sentiments | **Absent** (Inspiré existe, mais sans amplification des autres moodlets) |
| Plusieurs émotions : forte, faible, neutre | **Partiel** : les moodlets coexistent et se pondèrent (`dominantEmotion`), l'affichage ne montre que l'émotion dominante |
| Intensité faible, normale, forte | **Présent et plus fin** : intensité1-5 (1 faible …5 fort) |
| Pastille de couleur sur le portrait | **Présent** : `EMOTION_COLORS` + pastille du plumbob + pastilles du foyer (étape6) |

### Besoins qui donnent une humeur (cahier §« Besoins… »)

| Besoin bas → humeur (cahier) | État chez nous |
|---|---|
| Faim → Tendu | **Absent** (Faim <15 donne « Mal à l'aise » — voir ci-dessous) |
| Social → Triste | **Absent** (aucun moodlet de social bas) |
| Divertissement → Tendu | **Absent** (aucun moodlet de divertissement bas) |
| Énergie → Déprimé | **Absent** (Énergie <15 donne « Mal à l'aise ») |
| (étape1) besoin **physique** <15 → Mal à l'aise, disparaît en sortant du rouge | **Conforme** (`needsMoodlet`, sévérité <10→4 sinon3) |

## 2. Social : nos interactions/catégories vs Sims 4

**Catégories**

| TS4 (cahier §étape7) | Chez nous | Statut |
|---|---|---|
| Amical | Amical | **Conforme** |
| Drôle | Drôle | **Conforme** |
| Méchant | Méchant | **Conforme** |
| Romantique | Romantique | **Conforme** |
| **Farces** | — | **Absent** (4e catégorie manquante) |

**Interactions** (nous :5 ; TS4 : des dizaines par catégorie)

| Catégorie | Nos interactions | Manques notables vs TS4 |
|---|---|---|
| Amical | Discuter, Complimenter | Raconter une blague, confidences, faire connaissance, louer… |
| Drôle | Plaisanter | Farces/taquineries, danser ridicule, imiter… |
| Romantique | Câliner | Flirter, déclarer sa flamme, embrasser, demandir en mariage… |
| Méchant | Se disputer | Insulter, moquer, répandre des rumeurs, provoquer… |
| Farces | *(aucune)* | **Toute la catégorie** |

**Déblocage**

| TS4 | Chez nous |
|---|---|
| Interactions débloquées par paliers de relation (ami, meilleur ami, ennemi, romance…) + certains traits/humeurs | **Présent mais minimal** : `actionDebloquee` — Complimenter exige d'être « connaissance » ; Câliner exige amité≥30 ou romance≥30 ; les3 autres toujours ouverts. Aucun déblocage par humeur ou trait. |

**Modulation existante (conforme à l'esprit TS4)** : `socialDelta` —
humeur et traits de l'ACTEUR (positifs ×1.2 sur l'amitié, colère/tendu
×1.3 sur la méchanceté, Sociable ×1.4) et de la CIBLE (mauvaise humeur
×0.7, bonne ×1.15, Nerveux s'irrite des méchancetés ×1.3) ; les
interactions laissent un moodlet aux deux participants.

## 3. Conclusion (rien n'a été corrigé — rapport de constat)

1. **Émotions** :6 des15 du cahier sont représentées (3 conformes,
   3 proches), **9 absentes** ; **6 effets listés par le cahier ne sont
   pas branchés** (drague, plaisir, dépression, résistance au stress,
   amplification, humeurs « Faim/Énergie → Tendu/Déprimé »).
2. **Social** :4 catégories sur5 (**Farces manquant**),5 interactions
   (vs dizaines TS4), déblocage fonctionnel mais réduit à2 paliers.
3. Aucune ligne de code n'a été modifiée pour ce rapport (cahier §18
   étape7) ; toute correction relève d'une décision future du joueur.
