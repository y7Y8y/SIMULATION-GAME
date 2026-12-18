# Audit comparatif — nos traits vs Sims 4

> **Règle de l'étape4 (cahier §18) : constat seul, AUCUN effet changé.**
> Ce document liste les écarts ; toute correction est une décision future
> du joueur, pas une modification cachée.
> Sources : docs/01 §2.3 (recherche) ; carls-sims-4-guide.com/traits,
> sims.fandom.com/wiki/Trait_(The_Sims_4), thegamer.com (vérification13/12).

## 1. Nos8 traits de création (base)

| Notre trait | Cat. Simology | Notre effet (inchangé) | Équivalent TS4 le plus proche | Effet TS4 | Écart |
|---|---|---|---|---|---|
| **Actif** | mode de vie | énergie décroît ×1,12 ; humeur Dynamique+1 | **Active** | tends Energized ; Tense si >1 jour sans exercice ; conflict Lazy | TS4 = humeur + pénalité d'inactivité ; nous = décroissance d'énergie plus rapide |
| **Nerveux** | émotionnel | vessie décroît ×1,15 ; seuil vessie65 ; Tendu+1 | *aucun direct* (Neurotic = TS2/TS3, absent de TS4) ; le plus proche : Gloomy / Hot-Headed (tendance émotion négative) | tendance Sad / Angry aléatoire | **Invention maison** : le volet « vessie » n'a pas d'équivalent TS4 |
| **Sociable** | social | social décroît ×1,35 ; Joueux+1 | **Loner** (l'inverse) / **Outgoing** | Loner : Happy seul, pas de moodlet social bas ; Outgoing : interactions de groupe | Effet maison par décroissance (TS4 n'a pas de trait « Social » de base équivalent) |
| **Gourmand** | loisir | seuil faim58 ; biais encas×1,4 ; bonus manger/encas ; Content+1 | **Glutton** | réaction négative plus forte à la faim, savoure tout, mange avarié | TS4 = réaction à la qualité/faim ; nous = préférence encas + faim anticipée |
| **Créatif** | loisir | humeur Inspiré+2 permanente | **Creative** | tends Inspired ; partage d'idées créatives ; skills plus rapides triste | TS4 = tendance + compétences ; nous = moodlet permanent seul |
| **Paresseux** | mode de vie | biais asseoir×1,4 ; bonus asseoir ; Content+1 | **Lazy** | moodlets TV/sieste/confort, Tense aux corvées, sieste sur chaise | TS4 = moodlets variés ; nous = préférence « s'asseoir » (pas de moodlet TV sieste) |
| **Propre** | mode de vie | seuil hygiène67 ; bonus douche ; Content+1 | **Neat** | Happy à nettoyer, Cleaning Frenzy, Uncomfortable (+3) si sale | **Système de saleté absent** chez nous : l'équivalent direct (réaction à la saleté) est impossible à mimer |
| **Dormeur** | mode de vie | énergie décroît ×0,85 ; biais sieste×1,4 ; bonus dormir/sieste ; Content+1 | *aucun direct* (pas de trait Sleepy en TS4) ; le plus proche : **Lazy** (sieste) | — | **Invention maison** (rôle « économie d'énergie ») |

## 2. Traits de récompense (boutique étape3)

| Notre trait | Prix | Effet | Équivalent TS4 | Prix TS4 | Écart |
|---|---|---|---|---|---|
| Sans urgence | 2000 | vessie ×0,7 | **Steel Bladder** | 2000 | conforme (mesure idem) |
| Autonome | 2000 | social ×0,7 | **Independent** | 2000 | conforme (social décroît plus lentement) |
| Immaculé | 3000 | hygiène ×0,65 | **Antiseptic** | 3000 | conforme (hygiène beaucoup plus lente) |

Retirés en étape3 (inventions de l'ancienne boutique, cahier §2) :
**Esprit zen**, **Étoile montante** — pas d'équivalent TS4, supprimés du catalogue.

## 3. Traits TS4 de base absents chez nous (et pourquoi)

- **Pas encore de système** : Slob/Neat (saleté des objets), Ambitious
  (carrière), Perfectionist/Genius/Geek (compétences), Family-Oriented
  (famille), Romantic (social romantique —5 catégories = étape7),
  Kleptomaniac/Mean/Evil/Good/Jealous (moralité + interactions),
  Music Lover/Childish/Loves Outdoors (loisirs sans système dédié).
- **Émotions sans trait** : Cheerful, Gloomy, Goofball, Hot-Headed,
  Self-Assured — nos émotions existent (étape7 en comparera la liste),
  mais aucun trait ne les déclenche en TS4-style.

## 4. Conclusions (sans rien changer)

1. **Nos8 effets sont mesurables et stables** (décroissance, seuils,
   biais, humeur) — cohérents avec la mécanique TS4 « les traits
   modulent besoins/humeur » (docs/01 §2.3).
2. **4 écarts notables** : Nerveux et Dormeur = inventions maison ;
   Sociable = inversion du rôle TS4 Loner ; Propre sans saleté.
3. **Les3 récompenses sont alignées prix + rôle** sur TS4 (étape3).
4. Rien à corriger dans le code à ce stade — les écarts ci-dessus sont
   **à valider ou infirmer par le joueur** avant toute retouche (cahier :
   « sans changer les effets »).
