/* ------------------------------------------------------------------ */
/*  Action names                                                        */
/*                                                                      */
/*  Works out what a chat card is about ("Sword", "Guard", "Heal"...)   */
/*  so the battle screen can announce it like a JRPG does. The module   */
/*  has no system knowledge, so it tries, in order:                     */
/*   1. an item stored in the message's flags (what most systems do),   */
/*   2. an Item uuid in the flags,                                      */
/*   3. a heading in the card's HTML,                                   */
/*   4. the message's flavor text.                                      */
/*  The name is the one on the character sheet.                         */
/* ------------------------------------------------------------------ */

const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const plain = (html) => {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(String(html), "text/html");
  return clean(doc.body?.textContent);
};
const MAX = 48; // anything longer is a sentence, not an action name

const ITEM_UUID = /(^|\.)Item\.[A-Za-z0-9]{16}$/;

/** Looks through a message's flags for a serialised item or an Item uuid. Returns { name, type } or null. */
function fromFlags(value, itemTypes, actorTypes, depth = 0, seen = new Set()) {
  if (!value || typeof value !== "object" || depth > 5 || seen.has(value)) return null;
  seen.add(value);

  if (typeof value.name === "string" && clean(value.name) && typeof value.type === "string" && (value.system || value.img)) {
    const ok = itemTypes.size ? itemTypes.has(value.type) : !actorTypes.has(value.type);
    if (ok) return { name: clean(value.name), type: value.type };
  }

  for (const v of Object.values(value)) {
    if (typeof v === "string" && ITEM_UUID.test(v)) {
      try {
        const doc = globalThis.fromUuidSync?.(v, { strict: false });
        if (doc?.documentName === "Item" && clean(doc.name)) return { name: clean(doc.name), type: doc.type };
      } catch (e) {
        /* unresolvable (a compendium or a deleted item): keep looking */
      }
    }
  }
  for (const v of Object.values(value)) {
    const found = fromFlags(v, itemTypes, actorTypes, depth + 1, seen);
    if (found) return found;
  }
  return null;
}

const HEADINGS = ["[data-item-name]", ".item-name", ".chat-card .title", "header h1", "header h2", "header h3", "h1", "h2", "h3", "h4"];

function fromHtml(html) {
  if (!html) return null;
  const doc = new DOMParser().parseFromString(String(html), "text/html");
  for (const sel of HEADINGS) {
    const node = doc.querySelector(sel);
    const text = clean(node?.dataset?.itemName ?? node?.textContent);
    if (text && text.length <= MAX) return text;
  }
  return null;
}

/** What a chat message shows: { name, type } (type is the item type when it is known), or null for plain chat. */
export function actionInfo(message) {
  if (!message) return null;
  const itemTypes = new Set(game.documentTypes?.Item ?? []);
  const actorTypes = new Set(game.documentTypes?.Actor ?? []);

  let found = null;
  try {
    found = fromFlags(message.flags, itemTypes, actorTypes);
  } catch (e) {
    /* ignore */
  }
  let name = found?.name ?? null;
  const hasRolls = (message.rolls?.length ?? 0) > 0;
  if (!name) name = fromHtml(message.content);
  if (!name && (hasRolls || message.flavor)) {
    const f = plain(message.flavor);
    if (f && f.length <= MAX) name = f;
  }
  if (!name || name.length > MAX) return null;
  return { name, type: found?.type ?? null };
}

/** The name of what a chat message shows, or null if it is plain chat. */
export function actionName(message) {
  return actionInfo(message)?.name ?? null;
}

const GUARD = /\b(guard|defend|defen[cs]e|block|parry|brace)\b/i;
const CAST = /spell|magic|cast|ritual/i;
const NONE = /consum|loot|potion|treasure|inventory/i;
const MAGIC_CARD = /magic\s*check|\bspell\b|\bcasts?\b/i;

/**
 * Which sprite event an action is: "guard", "cast" (a spell or ritual), "item" (a consumable or other
 * item) or "attack" (everything else that is used).
 */
export function eventFor(info) {
  if (!info) return null;
  if (GUARD.test(info.name)) return "guard";
  if (info.type && CAST.test(info.type)) return "cast";
  if (info.type && NONE.test(info.type)) return "item";
  // the type was not found anywhere: a card that talks about a magic check or a spell is a spell
  if (!info.type && info.text && MAGIC_CARD.test(info.text)) return "cast";
  return "attack";
}

const DAMAGE_CARD = /damage\s+(applied|taken)|\b(takes?|took|suffers?|receives?)\b[^.<]{0,40}\bdamage\b|\bapplied\b[^.<]{0,30}\bdamage\b|\bHP\b[^.<]{0,15}\b(lost|reduced)\b|\b(loses?|lost)\b[^.<]{0,30}\b(HP|Hit Points?)\b/i;

/** A chat card that reports damage being applied to someone (not the attack that caused it). */
export function isDamageCard(message) {
  const text = `${message?.flavor ?? ""} ${message?.content ?? ""}`.replace(/<[^>]*>/g, " ");
  return DAMAGE_CARD.test(text);
}

/** The type of the item on an actor's sheet with this name (used when the chat card does not say). */
export function itemTypeByName(actor, name) {
  const n = String(name ?? "").trim().toLowerCase();
  if (!actor || !n) return null;
  return actor.items?.find((i) => i.name.trim().toLowerCase() === n)?.type ?? null;
}
