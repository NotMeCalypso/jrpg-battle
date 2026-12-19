/*  Targets. Foundry keeps each user's targets on that user's own client, so to clear everybody's the GM asks every
 *  client over the module socket and each one clears its own. Targets are also cleared on every client at the start
 *  of each turn (see BattleScreen.sync), so a leftover target never leaks into the next player's action.
 */
import { MODULE_ID } from "./const.js";

const CHANNEL = `module.${MODULE_ID}`;

/** Clears this user's targets (and tells the other clients, so the target marks disappear for them too). */
export function clearOwnTargets() {
  try {
    if (!game.user.targets?.size) return;
    game.user.updateTokenTargets([]);
    game.user.broadcastActivity({ targets: [] });
  } catch (err) {
    console.warn(`${MODULE_ID} | could not clear targets`, err);
  }
}

/** GM: clears everybody's targets. */
export function clearAllTargets() {
  if (!game.user.isGM) return;
  game.socket.emit(CHANNEL, { type: "clearTargets" });
  clearOwnTargets();
}

export function initTargetSocket() {
  game.socket.on(CHANNEL, (data) => {
    if (data?.type === "clearTargets") clearOwnTargets();
  });
}
