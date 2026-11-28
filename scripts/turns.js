import { t, esc } from "./const.js";

/* ------------------------------------------------------------------ */
/*  Turn controls                                                       */
/*                                                                      */
/*  What the "Start" and "End" buttons on the battle screen do, so a    */
/*  turn can be run without opening the combat tab.                     */
/*                                                                      */
/*  Fabula Ultima has no initiative order: the two sides alternate, the */
/*  side whose turn it is picks anyone who still has a turn left, and   */
/*  that combatant starts and ends their own turn. Its combat document  */
/*  has startTurn / endTurn for this, which also take care of players   */
/*  asking the GM through the system's own socket. Standard Foundry     */
/*  combat has an order and a current combatant instead: the GM makes   */
/*  someone current, and whoever's turn it is can end it.               */
/* ------------------------------------------------------------------ */

/** Fabula Ultima's combat is recognised by its methods, not by the system id. */
export const usesTurnPicking = (combat) => typeof combat?.startTurn === "function" && typeof combat?.endTurn === "function";

/**
 * The turn button a combatant gets right now, or null for none.
 *  - start: begin this combatant's turn
 *  - end:   finish this combatant's turn
 *  - ooo:   (Fabula Ultima) begin a turn although it is the other side's turn, after a confirmation
 * @returns {{kind: "start"|"end"|"ooo"} | null}
 */
export function turnAction(combat, combatant) {
  if (!combat?.started || !combatant || !combatant.isOwner) return null;
  const current = combat.combatant;

  if (usesTurnPicking(combat)) {
    if (combat.isTurnStarted) return current?.id === combatant.id ? { kind: "end" } : null;
    const left = Number((combat.countTurnsLeft?.() ?? {})[combatant.id] ?? 0);
    if (left <= 0) return null;
    return combat.getCurrentTurn?.() === combatant.faction ? { kind: "start" } : { kind: "ooo" };
  }

  if (current?.id === combatant.id) return { kind: "end" };
  return game.user.isGM ? { kind: "start" } : null;
}

const confirm = (title, content) => foundry.applications.api.DialogV2.confirm({ window: { title }, content: `<p>${esc(content)}</p>`, rejectClose: false });

/** Performs a turn button. Resolves to true if something was done. */
export async function performTurn(combat, combatant, kind) {
  if (!combat || !combatant) return false;

  if (kind === "end") {
    if (usesTurnPicking(combat)) await combat.endTurn(combatant);
    else await combat.nextTurn();
    return true;
  }

  if (kind === "ooo" && !(await confirm(t("JRPGBATTLE.Turn.OooTitle"), t("JRPGBATTLE.Turn.OooBody", { name: combatant.name })))) return false;
  if (combatant.isDefeated && !(await confirm(t("JRPGBATTLE.Turn.DefeatedTitle"), t("JRPGBATTLE.Turn.DefeatedBody", { name: combatant.name })))) return false;

  if (usesTurnPicking(combat)) await combat.startTurn(combatant);
  else await combat.update({ turn: combat.turns.findIndex((c) => c.id === combatant.id) });
  return true;
}

/** The label for a turn button; short ones fit inside a party row. */
export function turnLabel(kind, short = false) {
  const key = { start: "Start", end: "End", ooo: "Ooo" }[kind];
  return key ? t(`JRPGBATTLE.Turn.${key}${short ? "Short" : ""}`) : "";
}
