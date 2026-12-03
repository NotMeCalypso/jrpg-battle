/*  Fabula Ultima: shows the art of an Arcanum, big in the middle of the screen, when it is summoned and when it is
 *  dismissed. The GM turns it on in the module settings. Project FU keeps the Arcanum an Arcanist is merged with in
 *  the actor field `system.equipped.arcanum` (an item id, empty when nobody is merged), so a change of that field is
 *  a summon (empty -> id), a dismissal (id -> empty) or both (id -> another id). Every client sees the change and
 *  plays the effect itself, so everyone gets it at once.
 *  Older docs of Project FU put the field at `system.bonuses.equipped.arcanum`, so both paths are read, and the check
 *  does not depend on which fields an update lists (derived data counts too). The Arcanum item's own summoned flag is a
 *  second signal. `watchArcanum()` logs what the system really changes, to adjust this if it differs.
 *  Style "image": the art itself; style "tarot": a tarot card with the art as its face.
 */
import { MODULE_ID, setting, esc, route, t } from "./const.js";
import { isFabulaUltima } from "./commands.js";
import { mergedId, isArcanum, flagState, artOf } from "./arcanaData.js";

const SHOW_MS = { summon: 4200, dismiss: 3600 };

const seen = new Map(); // actor id -> the arcanum it was merged with
let queue = Promise.resolve();

const enabled = () => isFabulaUltima() && setting("arcanumEnabled");

/** Plays the effect. `info` is { name, img }; mode is "summon" or "dismiss". Resolves when it has gone. */
export function showArcanum(info, mode = "summon") {
  queue = queue.then(() => play(info, mode)).catch((err) => console.warn(`${MODULE_ID} | arcanum effect failed`, err));
  return queue;
}

function play({ name, img }, mode) {
  return new Promise((resolve) => {
    const style = setting("arcanumStyle") === "tarot" ? "tarot" : "image";
    const root = document.createElement("div");
    root.className = `jrpg-arc jrpg-arc-${style} jrpg-arc-${mode}`;
    root.style.setProperty("--arc-ms", `${SHOW_MS[mode]}ms`);
    const src = esc(route(img));
    const art = style === "tarot"
      ? `<div class="jrpg-tarot"><div class="jrpg-tarot-inner">
           <div class="jrpg-tarot-face">
             <span class="jrpg-tarot-star top">&#10022;</span>
             <div class="jrpg-tarot-art">${img ? `<img src="${src}" alt="">` : ""}</div>
             <div class="jrpg-tarot-title">${esc(name)}</div>
           </div>
           <div class="jrpg-tarot-back"><span>&#10022;</span></div>
         </div></div>`
      : `<div class="jrpg-arc-art">${img ? `<img src="${src}" alt="">` : ""}</div>`;
    root.innerHTML = `
      <div class="jrpg-arc-rays"></div>
      <div class="jrpg-arc-glow"></div>
      ${art}
      <div class="jrpg-arc-caption"><b>${esc(name)}</b><small>${esc(t(mode === "summon" ? "JRPGBATTLE.Arcanum.Summoned" : "JRPGBATTLE.Arcanum.Dismissed"))}</small></div>`;
    document.body.append(root);
    setTimeout(() => {
      root.remove();
      resolve();
    }, SHOW_MS[mode] + 150);
  });
}

const itemStates = new Map(); // item id -> last known flag state
const shownAt = new Map(); // item id -> when its effect last played (so two signals do not play it twice)
let watching = false;
const watchLog = (...args) => watching && console.log(`${MODULE_ID} | arcanum |`, ...args);

function announce(actor, id, mode) {
  const item = actor.items.get(id);
  if (!item) return;
  const last = shownAt.get(`${id}:${mode}`) ?? 0;
  if (Date.now() - last < 2000) return;
  shownAt.set(`${id}:${mode}`, Date.now());
  showArcanum({ name: item.name, img: artOf(item, actor) }, mode);
}

/** Compares who the actor is merged with now against what it was, and plays the effect for the difference. */
function check(actor) {
  if (!actor) return;
  const next = mergedId(actor);
  const prev = seen.get(actor.id) ?? "";
  if (prev === next) return;
  seen.set(actor.id, next);
  watchLog("merged Arcanum changed", actor.name, prev || "(none)", "->", next || "(none)");
  if (!enabled()) return;
  if (prev) announce(actor, prev, "dismiss");
  if (next) announce(actor, next, "summon");
}

function onItemUpdate(item) {
  const actor = item.parent;
  if (!actor || !isArcanum(item)) return;
  check(actor);
  const now = flagState(item);
  const before = itemStates.get(item.id);
  itemStates.set(item.id, now);
  watchLog("Arcanum item updated", actor.name, item.name, "state", before, "->", now);
  if (enabled() && before !== undefined && now !== undefined && before !== now) announce(actor, item.id, now ? "summon" : "dismiss");
}

/** GM: logs what Project FU changes when an Arcanum is summoned or dismissed (open the browser console, F12). */
export function watchArcanum(on = true) {
  watching = !!on;
  console.log(`${MODULE_ID} | arcanum | watching ${watching ? "ON: summon or dismiss an Arcanum now, then copy what is logged here" : "OFF"}`);
  const actor = canvas.tokens?.controlled[0]?.actor ?? game.user.character;
  if (watching && actor) {
    console.log(`${MODULE_ID} | arcanum | ${actor.name}: merged id`, mergedId(actor) || "(none)", "| system.equipped", actor.system?.equipped, "| system.bonuses.equipped", actor.system?.bonuses?.equipped);
    for (const item of actor.items.filter(isArcanum)) console.log(`${MODULE_ID} | arcanum | item`, item.name, item.id, "system.data", item.system?.data);
  }
}

/** GM: shows the effect for the selected token's merged Arcanum (or its first Arcanum), to try the settings out. */
export function previewArcanum(mode = "summon") {
  const actor = canvas.tokens?.controlled[0]?.actor ?? game.user.character;
  if (!actor) return ui.notifications.info(t("JRPGBATTLE.Arcanum.PreviewNeedsToken"));
  const merged = actor.system?.equipped?.arcanum;
  const item =
    actor.items.get(merged) ??
    actor.items.find((i) => i.type === "classFeature" && /arcanum/i.test(JSON.stringify([i.system?.featureType, i.system?.data?.type, i.name])));
  return showArcanum({ name: item?.name ?? actor.name, img: artOf(item, actor) }, mode);
}

export function initArcanum() {
  Hooks.on("updateActor", (actor, changes) => {
    watchLog("updateActor", actor.name, changes?.system ?? changes);
    check(actor);
  });
  Hooks.on("updateItem", (item) => onItemUpdate(item));
  Hooks.on("createItem", (item) => item.parent && isArcanum(item) && check(item.parent));
  Hooks.on("deleteItem", (item) => item.parent && isArcanum(item) && check(item.parent));
  Hooks.on("createChatMessage", (msg) => watching && console.log(`${MODULE_ID} | arcanum | chat message`, msg.speaker?.alias, Object.keys(msg.flags ?? {}), msg.flags));
  Hooks.once("ready", () => {
    for (const actor of game.actors) {
      seen.set(actor.id, mergedId(actor));
      for (const item of actor.items) if (isArcanum(item)) itemStates.set(item.id, flagState(item));
    }
  });
  Hooks.on("createActor", (actor) => seen.set(actor.id, mergedId(actor)));
}
