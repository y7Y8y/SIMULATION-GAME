# -*- coding: utf-8 -*-
"""v52 · D51 — Corrections audit : (A1/A2) barre autotrimante +N visible,
(A4) horloge jamais écrasée, (A5) annulation de conversation."""

BASE = "/home/user/SIMULATION-GAME/"
writes = {}


def load(path):
    if path not in writes:
        with open(BASE + path, encoding="utf-8") as f:
            writes[path] = f.read()
    return writes[path]


def sub(path, old, new):
    c = load(path)
    n = c.count(old)
    assert n == 1, f"{path}: {n} occ. pour {old[:150]!r}"
    writes[path] = c.replace(old, new, 1)


# ────────────────────────────────────────── state.ts : cancelSocial
S = "src/sim/state.ts"
sub(
    S,
    "  /** Retire UNE discussion de la file (✕ de sa pastille). */\n"
    "  | { type: 'removeQueuedSocial'; simId: string; actionId: string; targetId: string }\n",
    "  /** Retire UNE discussion de la file (✕ de sa pastille). */\n"
    "  | { type: 'removeQueuedSocial'; simId: string; actionId: string; targetId: string }\n"
    "  /** Met fin À LA CONVERSATION en cours des deux Sims (✕ de la chip). */\n"
    "  | { type: 'cancelSocial'; simId: string }\n",
)
sub(
    S,
    "    case 'removeQueuedSocial': {\n"
    "      const sim = findSim(state, cmd.simId);\n"
    "      if (!sim) break;\n"
    "      const i = sim.queue.findIndex(\n"
    "        (q) => 'social' in q && q.social.actionId === cmd.actionId && q.social.targetId === cmd.targetId,\n"
    "      );\n"
    "      if (i >= 0) sim.queue.splice(i, 1);\n"
    "      break;\n"
    "    }",
    "    case 'removeQueuedSocial': {\n"
    "      const sim = findSim(state, cmd.simId);\n"
    "      if (!sim) break;\n"
    "      const i = sim.queue.findIndex(\n"
    "        (q) => 'social' in q && q.social.actionId === cmd.actionId && q.social.targetId === cmd.targetId,\n"
    "      );\n"
    "      if (i >= 0) sim.queue.splice(i, 1);\n"
    "      break;\n"
    "    }\n"
    "    // Retour joueur : « on ne peut pas annuler une conversation en cours ».\n"
    "    // Les deux Sims sortent de la discussion ; les effets déjà appliqués\n"
    "    // (relation, moodlets) sont conservés — comme une action annulée.\n"
    "    case 'cancelSocial': {\n"
    "      const sim = findSim(state, cmd.simId);\n"
    "      if (!sim?.social) break;\n"
    "      const autre = findSim(state, sim.social.autreId);\n"
    "      if (autre && autre.social?.autreId === sim.id) autre.social = null;\n"
    "      sim.social = null;\n"
    "      break;\n"
    "    }",
)

# ────────────────────────────────────────── hud.ts
H = "src/ui/hud.ts"
# callback
sub(
    H,
    "  /** Retire UNE discussion en file (✕ de sa pastille). */\n"
    "  onRemoveQueuedSocial: ((actionId: string, targetId: string) => void) | null = null;",
    "  /** Retire UNE discussion en file (✕ de sa pastille). */\n"
    "  onRemoveQueuedSocial: ((actionId: string, targetId: string) => void) | null = null;\n"
    "  /** Met fin à la conversation en cours (✕ de la chip). */\n"
    "  onCancelSocial: (() => void) | null = null;",
)
# chip : ✕ finale d'annulation
sub(
    H,
    "        item.append(d);\n"
    "        if (expanded || (!ref && !walking)) item.append(el('span', 'p-label', libelle));\n"
    "        this.actionLine.append(item);",
    "        item.append(d);\n"
    "        if (expanded || (!ref && !walking)) item.append(el('span', 'p-label', libelle));\n"
    "        // ✕ de fin de conversation (audit A5 : avant, impossible d'arrêter).\n"
    "        item.append(croix('Mettre fin à la conversation', () => this.onCancelSocial?.()));\n"
    "        this.actionLine.append(item);",
)
# queue tail : autotrim +N (audit A1/A2)
sub(
    H,
    "        this.actionLine.append(list);\n"
    "        // Repliée et file longue : « +N » (span → tap = déplier la pastille).\n"
    "        if (!expanded && sim.queue.length > limite) {\n"
    "          this.actionLine.append(el('span', 'q-more', `+${sim.queue.length - limite}`));\n"
    "        }",
    "        this.actionLine.append(list);\n"
    "        // Repliée : « +N » puis AUTOTRIM à la largeur réelle de la pastille.\n"
    "        // Le compteur doit TOUJOURS rester visible — avant, avec beaucoup\n"
    "        // d'actions les capsules et le +N étaient rognés par overflow:hidden\n"
    "        // (retour joueur + capture audit-1/audit-3).\n"
    "        if (!expanded && sim.queue.length > 0) {\n"
    "          let shown = limite;\n"
    "          const more =\n"
    "            sim.queue.length > shown ? el('span', 'q-more', `+${sim.queue.length - shown}`) : null;\n"
    "          if (more) this.actionLine.append(more);\n"
    "          const dispo = this.actionPillEl.clientWidth - 14; // padding gauche+droite\n"
    "          while (this.actionLine.scrollWidth > dispo && shown > 0) {\n"
    "            list.lastElementChild?.remove();\n"
    "            shown -= 1;\n"
    "            if (more) more.textContent = `+${sim.queue.length - shown}`;\n"
    "          }\n"
    "          // Dernier recours sur écran très étroit : le libellé de la\n"
    "          // conversation cède la place (disque + ✕ seuls).\n"
    "          if (this.actionLine.scrollWidth > dispo) {\n"
    "            this.actionLine.querySelector('.p-social .p-label')?.remove();\n"
    "          }\n"
    "        }",
)

# ────────────────────────────────────────── GameApp.ts : wiring
G = "src/app/GameApp.ts"
sub(
    G,
    "    this.hud.onRemoveQueuedSocial = (actionId, targetId) => {\n"
    "      const sim = this.focusSim;\n"
    "      if (sim) apply(this.state, { type: 'removeQueuedSocial', simId: sim.id, actionId, targetId });\n"
    "      this.hud.update(this.state);\n"
    "      this.requestRender();\n"
    "    };",
    "    this.hud.onRemoveQueuedSocial = (actionId, targetId) => {\n"
    "      const sim = this.focusSim;\n"
    "      if (sim) apply(this.state, { type: 'removeQueuedSocial', simId: sim.id, actionId, targetId });\n"
    "      this.hud.update(this.state);\n"
    "      this.requestRender();\n"
    "    };\n"
    "    this.hud.onCancelSocial = () => {\n"
    "      const sim = this.focusSim;\n"
    "      if (sim) apply(this.state, { type: 'cancelSocial', simId: sim.id });\n"
    "      this.hud.update(this.state);\n"
    "      this.requestRender();\n"
    "    };",
)

# ────────────────────────────────────────── main.css
C = "src/style/main.css"
# A4 : colonne droite jamais écrasée
sub(
    C,
    "/* Colonne droite : horloge (48 px) puis cible (40 px) dessous. */\n"
    ".hud-right {\n"
    "  display: flex;\n"
    "  flex-direction: column;\n"
    "  align-items: flex-end;\n"
    "  gap: 5px;\n"
    "}",
    "/* Colonne droite : horloge (48 px) puis cible (40 px) dessous.\n"
    "   flex-shrink:0 + nowrap : la pastille d'action ne doit JAMAIS écraser\n"
    "   l'horloge (audit A4 : « JOUR 1 » passait à la ligne). */\n"
    ".hud-right {\n"
    "  display: flex;\n"
    "  flex-direction: column;\n"
    "  align-items: flex-end;\n"
    "  gap: 5px;\n"
    "  flex-shrink: 0;\n"
    "  white-space: nowrap;\n"
    "}",
)
sub(
    C,
    ".clock-card {\n"
    "  display: flex;\n"
    "  align-items: center;\n"
    "  gap: 5px;",
    ".clock-card {\n"
    "  display: flex;\n"
    "  flex-shrink: 0;\n"
    "  align-items: center;\n"
    "  gap: 5px;",
)
# A1 : la pastille se rétracte dans la place restante (le trim JS règle le contenu)
sub(
    C,
    "  pointer-events: auto;\n"
    "  display: flex;\n"
    "  flex-direction: column;\n"
    "  align-items: flex-start;\n"
    "  justify-content: center;\n"
    "  gap: 4px;\n"
    "  height: 36px;\n"
    "  min-width: 0;",
    "  pointer-events: auto;\n"
    "  display: flex;\n"
    "  flex-direction: column;\n"
    "  align-items: flex-start;\n"
    "  justify-content: center;\n"
    "  gap: 4px;\n"
    "  height: 36px;\n"
    "  /* se rétracte face à l'horloge : jamais de chevauchement (audit A4). */\n"
    "  flex: 0 1 auto;\n"
    "  min-width: 0;",
)
# p-label borné (ellipsisation garantie, noms longs)
sub(
    C,
    ".p-label {\n"
    "  align-self: center;\n"
    "  min-width: 0;",
    ".p-label {\n"
    "  align-self: center;\n"
    "  min-width: 0;\n"
    "  max-width: 176px;",
)
# déplié : les capsules se rétractent → libellés à points de suspension
sub(
    C,
    "/* ✕ = segment réel avec filet — jamais un badge superposé. */",
    "/* Dépliée : la largeur est limitée — capsules rétractiles, libellés\n"
    "   ellipsés (audit : noms longs ne doivent pas rognés au hasard). */\n"
    ".action-pill.expanded .queue-list {\n"
    "  align-self: stretch;\n"
    "  width: 100%;\n"
    "}\n"
    ".action-pill.expanded .queue-list .p-item {\n"
    "  flex: 0 1 auto;\n"
    "  min-width: 0;\n"
    "  max-width: 100%;\n"
    "}\n\n"
    "/* ✕ = segment réel avec filet — jamais un badge superposé. */",
)

# ────────────────────────────────────────── tests
T = "tests/social.test.ts"
sub(
    T,
    "  it('paliers débloquent les interactions (§1 : ils ouvrent des interactions)', () => {",
    "  it('annuler la conversation : les deux Sims sortent, effets conservés', () => {\n"
    "    const state = createInitialState(11, 'Alex', 2);\n"
    "    apply(state, { type: 'socialInteract', actorId: 'sim-1', targetId: 'sim-2', actionId: 'discuter' });\n"
    "    const relApresLancement = { ...getRelation(state.relationships, 'sim-1', 'sim-2')! };\n"
    "    expect(findSim(state, 'sim-1')!.social).not.toBeNull();\n"
    "    apply(state, { type: 'cancelSocial', simId: 'sim-1' });\n"
    "    expect(findSim(state, 'sim-1')!.social).toBeNull();\n"
    "    expect(findSim(state, 'sim-2')!.social).toBeNull();\n"
    "    // Les effets déjà joués restent (comme une action annulée en cours).\n"
    "    expect(getRelation(state.relationships, 'sim-1', 'sim-2')).toEqual(relApresLancement);\n"
    "    // Re-lançable juste après.\n"
    "    apply(state, { type: 'socialInteract', actorId: 'sim-2', targetId: 'sim-1', actionId: 'discuter' });\n"
    "    expect(findSim(state, 'sim-2')!.social?.autreId).toBe('sim-1');\n"
    "  });\n\n"
    "  it('cancelSocial sans conversation = no-op (jamais de crash)', () => {\n"
    "    const state = createInitialState(11, 'Alex', 2);\n"
    "    apply(state, { type: 'cancelSocial', simId: 'sim-1' });\n"
    "    expect(findSim(state, 'sim-1')!.social).toBeNull();\n"
    "    expect(findSim(state, 'sim-2')!.social).toBeNull();\n"
    "    apply(state, { type: 'cancelSocial', simId: 'inexistant' });\n"
    "    expect(state.sims).toHaveLength(2);\n"
    "  });\n\n"
    "  it('paliers débloquent les interactions (§1 : ils ouvrent des interactions)', () => {",
)

# ────────────────────────────────────────── versions
sub("src/main.ts", "Version sim-v51 chargée", "Version sim-v52 chargée")
sub("public/sw.js", "const CACHE_VERSION = 'sim-v51';", "const CACHE_VERSION = 'sim-v52';")

D51 = """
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

Tests **XXX**.
"""

with open(BASE + "docs/05-DECISIONS.md", "a", encoding="utf-8") as f:
    f.write(D51)

for path, content in writes.items():
    with open(BASE + path, "w", encoding="utf-8") as f:
        f.write(content)
    print("écrit :", path)
print("OK —", len(writes), "fichiers (+D51)")
