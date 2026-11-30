import { MODULE_ID, setting, t, resolveBackdrop } from "./const.js";
import { BattleScreen } from "./screen.js";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ------------------------------------------------------------------ */
/*  Per-scene setup.                                                    */
/*  A roster entry is either                                            */
/*    { t: "token", id }          a token already on the scene          */
/*    { t: "actor", id, qty }     a world actor; a token is created     */
/* ------------------------------------------------------------------ */

function normalizeEntries(scene, list) {
  const out = [];
  for (const raw of list ?? []) {
    const e = typeof raw === "string" ? { t: "token", id: raw } : raw;
    if (!e?.id) continue;
    if (e.t === "token" && scene.tokens.has(e.id)) out.push({ t: "token", id: e.id });
    else if (e.t === "actor" && game.actors.has(e.id)) out.push({ t: "actor", id: e.id, qty: clamp(parseInt(e.qty) || 1, 1, 20) });
  }
  return out;
}

export function getSetup(scene) {
  const f = scene.getFlag(MODULE_ID, "setup") ?? {};
  return {
    party: normalizeEntries(scene, f.party),
    enemies: normalizeEntries(scene, f.enemies),
    backdropId: f.backdropId ?? "",
    layout: f.layout ?? setting("defaultLayout"),
    transition: f.transition ?? setting("defaultTransition"),
    gridCols: clamp(parseInt(f.gridCols) || setting("gridCols"), 3, 16),
    gridRows: clamp(parseInt(f.gridRows) || setting("gridRows"), 2, 10)
  };
}

export function saveSetup(scene, setup) {
  return scene.setFlag(MODULE_ID, "setup", {
    party: setup.party,
    enemies: setup.enemies,
    backdropId: setup.backdropId,
    layout: setup.layout,
    transition: setup.transition,
    gridCols: setup.gridCols,
    gridRows: setup.gridRows
  });
}

export function isAlly(token) {
  return !!(token.actor?.hasPlayerOwner || token.disposition === CONST.TOKEN_DISPOSITIONS.FRIENDLY);
}

/** Guess a roster from tokens already on the scene. */
export function autoRoster(scene) {
  const sort = (a, b) => a.y - b.y || a.x - b.x;
  const toks = [...scene.tokens].filter((tk) => !tk.getFlag(MODULE_ID, "temp"));
  const D = CONST.TOKEN_DISPOSITIONS;
  const party = toks
    .filter((tk) => tk.actor && (tk.actor.hasPlayerOwner || tk.disposition === D.FRIENDLY))
    .sort(sort);
  const ids = new Set(party.map((p) => p.id));
  const enemies = toks.filter((tk) => !ids.has(tk.id) && tk.disposition === D.HOSTILE).sort(sort);
  const entry = (tk) => ({ t: "token", id: tk.id });
  return { party: party.map(entry), enemies: enemies.map(entry) };
}

/* ------------------------------------------------------------------ */
/*  Token materialization: actor entries become real (invisible) tokens */
/*  so Foundry's combat tracker can use them.                           */
/* ------------------------------------------------------------------ */

async function purgeTemp(scene, keep = []) {
  const ids = scene.tokens.filter((tk) => tk.getFlag(MODULE_ID, "temp") && !keep.includes(tk.id)).map((tk) => tk.id);
  if (ids.length) await scene.deleteEmbeddedDocuments("Token", ids);
}

async function materialize(scene, entries, side, stage) {
  const plan = [];
  const grid = scene.grid?.size ?? 100;
  const rect = scene.dimensions?.sceneRect ?? { x: 0, y: 0 };

  for (const e of entries) {
    if (e.t === "token") {
      plan.push({ id: e.id });
      continue;
    }
    const actor = game.actors.get(e.id);
    if (!actor) continue;
    if (side === "party") {
      // reuse the PC's own token if it is already on the map
      const existing = scene.tokens.find((tk) => tk.actorId === actor.id && !tk.getFlag(MODULE_ID, "temp"));
      if (existing) {
        plan.push({ id: existing.id });
        continue;
      }
    }
    const qty = side === "party" ? 1 : clamp(e.qty ?? 1, 1, 20);
    for (let i = 0; i < qty; i++) {
      const doc = await actor.getTokenDocument({}, { parent: scene });
      const data = doc.toObject();
      delete data._id;
      data.x = rect.x + (stage.n % 10) * grid;
      data.y = rect.y + Math.floor(stage.n / 10) * grid;
      stage.n++;
      data.alpha = 0;
      data.hidden = false;
      data.locked = true;
      data.sight = { ...(data.sight ?? {}), enabled: false };
      foundry.utils.setProperty(data, `flags.${MODULE_ID}.temp`, true);
      plan.push({ data });
    }
  }

  const datas = plan.filter((p) => p.data).map((p) => p.data);
  const created = datas.length ? await scene.createEmbeddedDocuments("Token", datas) : [];
  let ci = 0;
  for (const p of plan) if (p.data) p.id = created[ci++]?.id;

  return {
    ids: [...new Set(plan.map((p) => p.id).filter(Boolean))],
    temp: created.map((c) => c.id)
  };
}

async function addToCombat(scene, tokenIds) {
  const Combat = getDocumentClass("Combat");
  let combat = game.combat?.scene?.id === scene.id ? game.combat : null;
  if (!combat) combat = await Combat.create({ scene: scene.id, active: true });
  const have = new Set(combat.combatants.map((c) => c.tokenId));
  const data = tokenIds
    .filter((id) => !have.has(id))
    .map((id) => ({ tokenId: id, sceneId: scene.id, actorId: scene.tokens.get(id)?.actorId }));
  if (data.length) await combat.createEmbeddedDocuments("Combatant", data);
}

/* ------------------------------------------------------------------ */
/*  Start / victory / end. State lives in a scene flag so that every    */
/*  client (and late joiners) renders the same thing.                   */
/* ------------------------------------------------------------------ */

export function getActive(scene = canvas.scene) {
  return scene?.getFlag(MODULE_ID, "active") ?? null;
}

export async function startBattle(opts = {}) {
  if (!game.user.isGM) return false;
  const scene = canvas.scene;
  if (!scene) return false;

  const setup = getSetup(scene);
  let { party = setup.party, enemies = setup.enemies } = opts;
  if (!party.length && !enemies.length) ({ party, enemies } = autoRoster(scene));
  if (!enemies.length) {
    if (!opts.silent) ui.notifications.warn(t("JRPGBATTLE.Warn.NoEnemies"));
    return false;
  }

  if (getActive(scene)) await scene.unsetFlag(MODULE_ID, "active");
  if (setting("cleanupTokens")) await purgeTemp(scene);

  const stage = { n: 0 };
  const p = await materialize(scene, party, "party", stage);
  const e = await materialize(scene, enemies, "enemies", stage);
  const enemyIds = e.ids.filter((id) => !p.ids.includes(id));

  if (setting("autoAddToCombat")) {
    try {
      await addToCombat(scene, [...p.ids, ...enemyIds]);
    } catch (err) {
      console.warn(`${MODULE_ID} | could not add combatants`, err);
    }
  }

  const backdropId = opts.backdropId ?? setup.backdropId;
  const layout = opts.layout ?? setup.layout;
  let transition = opts.transition ?? setup.transition;
  if (transition === "random") transition = ["flash", "swirl", "mosaic"][Math.floor(Math.random() * 3)];

  const gridCols = clamp(parseInt(opts.gridCols) || setup.gridCols, 3, 16);
  const gridRows = clamp(parseInt(opts.gridRows) || setup.gridRows, 2, 10);
  if (layout === "grid" || layout === "hex") {
    // every battle starts with the units in their starting squares
    const reset = [...p.ids, ...enemyIds]
      .filter((id) => scene.tokens.get(id)?.getFlag(MODULE_ID, "cell"))
      .map((id) => ({ _id: id, [`flags.${MODULE_ID}.-=cell`]: null, [`flags.${MODULE_ID}.-=move`]: null }));
    if (reset.length) await scene.updateEmbeddedDocuments("Token", reset);
  }

  await scene.setFlag(MODULE_ID, "active", {
    startedAt: Date.now(),
    state: "battle",
    layout,
    gridCols,
    gridRows,
    transition,
    backdrop: resolveBackdrop(backdropId),
    party: p.ids,
    enemies: enemyIds,
    temp: [...p.temp, ...e.temp]
  });
  return true;
}

export async function endBattle() {
  if (!game.user.isGM) return;
  const scene = canvas.scene;
  const active = getActive(scene);
  if (!active) return;
  await scene.unsetFlag(MODULE_ID, "active");
  if (setting("cleanupTokens") && active.temp?.length) {
    // wait until the outro transition is done so sprites don't vanish mid-effect
    setTimeout(() => {
      const ids = active.temp.filter((id) => scene.tokens.has(id));
      if (ids.length) scene.deleteEmbeddedDocuments("Token", ids).catch(() => {});
    }, 2600);
  }
}

/**
 * Keep the battle screen in step with the Foundry combat tracker: a combatant added
 * mid-fight (reinforcements) appears on screen, one removed disappears.
 * Runs on the active GM only; changes are written to the scene flag so every client updates.
 */
let followChain = Promise.resolve();
/**
 * GM: adds combatants to the battle that is running. Entries are the same as in the setup
 * ({ t: "token", id } or { t: "actor", id, qty }); `side` is "party" or "enemies".
 * Returns the ids of the tokens that joined.
 */
export async function addToBattle(entries, side) {
  if (!game.user.isGM) return [];
  const scene = canvas.scene;
  const active = getActive(scene);
  if (!active || active.state !== "battle") {
    ui.notifications.warn(t("JRPGBATTLE.Add.NoBattle"));
    return [];
  }
  const made = await materialize(scene, entries, side === "party" ? "party" : "enemies", { n: 0 });
  const party = [...(active.party ?? [])];
  const enemies = [...(active.enemies ?? [])];
  const there = new Set([...party, ...enemies]);
  const fresh = made.ids.filter((id) => !there.has(id));
  (side === "party" ? party : enemies).push(...fresh);
  if (!fresh.length) return [];
  // the side is set here, before the combat tracker hears about them, so they land where the GM chose
  await scene.setFlag(MODULE_ID, "active", { party, enemies, temp: [...(active.temp ?? []), ...made.temp] });
  if (setting("autoAddToCombat")) {
    try {
      await addToCombat(scene, fresh);
    } catch (err) {
      console.warn(`${MODULE_ID} | could not add combatants`, err);
    }
  }
  return fresh;
}

export function followCombatant(combatant, removed = false) {
  if (!game.users.activeGM?.isSelf || !setting("followCombat")) return;
  followChain = followChain
    .then(async () => {
      const scene = canvas.scene;
      const active = getActive(scene);
      if (!active || active.state !== "battle") return;
      const combat = combatant.parent ?? combatant.combat;
      if (combat?.scene && combat.scene.id !== scene.id) return;
      const id = combatant.tokenId;
      if (!id) return;
      let party = [...(active.party ?? [])];
      let enemies = [...(active.enemies ?? [])];
      const had = party.includes(id) || enemies.includes(id);
      if (removed) {
        if (!had) return;
        party = party.filter((x) => x !== id);
        enemies = enemies.filter((x) => x !== id);
      } else {
        if (had) return;
        const tok = scene.tokens.get(id);
        if (!tok) return;
        (isAlly(tok) ? party : enemies).push(id);
      }
      if (!enemies.length && !removed) return;
      await scene.setFlag(MODULE_ID, "active", { party, enemies });
    })
    .catch((e) => console.warn(`${MODULE_ID} | follow combat failed`, e));
}

export async function victoryBattle(rewards) {
  if (!game.user.isGM) return;
  const scene = canvas.scene;
  const active = getActive(scene);
  if (!active || active.state === "victory") return;
  if (rewards === undefined) {
    const result = await foundry.applications.api.DialogV2.prompt({
      window: { title: t("JRPGBATTLE.Prompt.RewardsTitle"), icon: "fa-solid fa-trophy" },
      content: `<p>${t("JRPGBATTLE.Prompt.Rewards")}</p><textarea name="rewards" rows="5" style="width:100%" placeholder="Gained 450 XP&#10;Found 120 gold&#10;Goblin Ear x3"></textarea>`,
      ok: { label: t("JRPGBATTLE.Prompt.Go"), callback: (event, button) => button.form.elements.rewards.value },
      rejectClose: false
    });
    if (result === undefined || result === null) return;
    rewards = result;
  }
  await scene.setFlag(MODULE_ID, "active", { state: "victory", rewards });
}

/* ------------------------------------------------------------------ */
/*  Local reconcile: make this client's overlay match the scene flag    */
/* ------------------------------------------------------------------ */

class Manager {
  constructor() {
    this.screen = null;
    this.queue = Promise.resolve();
  }

  sync({ instant = false } = {}) {
    this.queue = this.queue.then(() => this._sync(instant)).catch((e) => console.error(`${MODULE_ID} |`, e));
    return this.queue;
  }

  async _sync(instant) {
    const scene = canvas.scene;
    const data = getActive(scene);

    if (this.screen && (!scene || this.screen.scene !== scene)) {
      const old = this.screen;
      this.screen = null;
      await old.close({ instant: true });
    }
    if (!data) {
      if (this.screen) {
        const old = this.screen;
        this.screen = null;
        await old.close({ instant });
      }
      return;
    }
    if (this.screen && this.screen.data.startedAt !== data.startedAt) {
      const old = this.screen;
      this.screen = null;
      await old.close({ instant: true });
    }
    if (!this.screen) {
      this.screen = new BattleScreen(scene, data);
      await this.screen.open({ instant });
      return;
    }
    await this.screen.update(data);
  }

  async teardown() {
    this.queue = this.queue.then(async () => {
      if (!this.screen) return;
      const old = this.screen;
      this.screen = null;
      await old.close({ instant: true });
    });
    return this.queue;
  }
}

export const manager = new Manager();
