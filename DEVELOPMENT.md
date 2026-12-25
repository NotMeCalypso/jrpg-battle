# JRPG Battle Screen: development notes

Archive of v0.14.1. Read this first when iterating on the module in a later session.

## Status (v0.14.1)
Working as of the latest iteration. Covers:
Token Action HUD command menu (confirmed working, including Fabula Ultima), on-screen Start/End turn buttons,
nine stock backdrops, and "Current Scene (darkened)" backdrop. All scripts pass `node --check`; `lang/en.json` is valid JSON.
Targets Foundry v14 (ApplicationV2). System agnostic; Fabula Ultima (`projectfu`) is detected, not required.

## File map
| File | Role |
|---|---|
| `module.json` | Manifest. Recommends `token-action-hud-core` and `token-action-hud-fu` (not hard dependencies). |
| `scripts/main.js` | Settings registration, hooks (`init`, `ready`, `canvasReady`, combat hooks), scene-control buttons, macro API. |
| `scripts/const.js` | `MODULE_ID`, helpers (`t`, `setting`, `esc`), backdrop registry (`builtInBackdrops`, `allBackdrops`, `resolveBackdrop`). |
| `scripts/manager.js` | Per-scene setup (roster, saved choices), `startBattle` / `endBattle` / `victoryBattle`, temp-token handling, `followCombatant`. |
| `scripts/screen.js` | `BattleScreen`: the overlay DOM, sprites, party and enemy lists, turn strip, banners, turn buttons, and the tactical grid (geometry, squares, path picking, blink animation). Largest file. |
| `scripts/commands.js` | `CommandMenu`: reads the Token Action HUD menu for the selected token and runs actions through it. Holds `isFabulaUltima`. |
| `scripts/actions.js` | Works out an action's name from a chat card (message flags, Item uuid, card heading, flavor) so the screen can announce it. |
| `scripts/sprites.js` | Animated sprites per actor and event (idle, prepare, attack, guard, cast, use item, hit, afflicted, crisis, victory, defeated), GIF or spritesheet, stored in `flags.jrpg-battle.sprites`. A sheet entry is `{frameW, frameH, cols, rows, sel: [frame indexes in play order], fps}`; `detectGrid()` finds the grid (empty gutters first, then square or common-size fallback). Older entries (`frames` + `row`) still play. |
| `scripts/sprite-apps.js` | Sprite setup windows: `SpriteManager` (module settings), per-actor config from the sheet header and the Actors directory menu. |
| `scripts/arcanaData.js` | Shared Arcanum helpers: `mergedId()`, `isArcanum()`, `flagState()`, `artOf()`. |
| `scripts/arcanum.js` | Fabula Ultima Arcanum effect: watches `system.equipped.arcanum` on actors (`updateActor`) and plays a summon or dismiss overlay (art or tarot card) on every client. |
| `scripts/targets.js` | Clearing targets: this client's (`clearOwnTargets`) and everyone's (`clearAllTargets`, GM, over the module socket, which `module.json` enables with `"socket": true`). |
| `scripts/turns.js` | Start/End turn logic. Fabula Ultima uses `combat.startTurn` / `endTurn`; other systems use standard combat. |
| `scripts/stock.js` | Stock backdrops drawn as SVG (160x90 scene, `HORIZON` constant). Add a backdrop by adding a key to `STOCK_KEYS` and a painter. |
| `scripts/transitions.js` | `playIn` / `playOut`: flash, mosaic, swirl, none. |
| `scripts/apps.js` | `BackdropConfig` and `BattleSetup` ApplicationV2 windows. |
| `styles/jrpg-battle.css` | All styling; `--jrpg-z` controls stacking. |
| `lang/en.json` | Strings under `JRPGBATTLE.*`. Add new languages here and in `module.json`. |

## Design decisions worth keeping
- No system knowledge in the module: actions come from Token Action HUD, so any system with a TAH module works.
- Overlay, not scene switching. Combat tracker needs tokens, hence temporary invisible locked tokens for list-added actors.
- Fabula Ultima has no initiative order, so turns are "pick anyone on the acting side with turns left".
- Tactical grid (layout `grid`): geometry from `gridGeometry()`; each token's square is saved in `flags.jrpg-battle.cell` and a played move in `flags.jrpg-battle.move` (`{id, path}`), written by the token's owner or the GM, so no socket is needed. Every client animates a new `move.id` on `updateToken`. Unmoved tokens get default squares from `computeCells()`. Starting a battle clears the saved squares.
- Grid geometries (`rectGeometry`, `hexGeometry` in `screen.js`) each offer `box`, `unit`, `center(c, r)`, `feetY(c, r)` and `at(x, y)`; everything else (placement, path picking, blink animation) goes through them. The hex layers are SVG in stage units (1600 x 900); layout `hex` shares all the `grid` code paths via `isGridLayout()`.
- Adding combatants mid-battle: `addToBattle()` in `manager.js` materializes the entries, writes the side lists into the `active` flag first and then adds them to the combat, so `followCombatant` finds them already placed. The UI is `AddCombatants` in `apps.js`, opened from the GM bar through `api.openAddCombatants`.
- FF1 layout (layout `ff1`, treated as `ff` for the shared code paths): all boxes are the `FF1` constants in `screen.js` (% of the 16:9 stage). `ff1EnemySlots()` first-fit packs tokens on a 12-unit grid (medium 6, small 4; steps down to 4/3 then 3/2), by rows and then by columns, and centres the result; `ff1AllySlots()` stacks the party. The frames are `.jrpg-f1-panels` (under the backdrop stripe) and `.jrpg-f1-borders` (over it); the party list, enemy list and command window are placed with inline styles. Colours come from `--f1-frame` and `--f1-panel`.
- Targeting: `BattleScreen.canTarget()` gates clicks (GM or the owner of the active token); `sync()` clears this client's targets whenever the active token changes. `announce()` keeps its own `_announcedId` because `sync()` updates `_activeId` first.
- Class grouping (Fabula Ultima characters only): `regroupByClass()` in `commands.js` resolves each HUD action row to its item (`itemOfRow`: the row id, or the tail of its encoded value), files skills, spells and class features by `item.system.class.value` (class features without one by `CLASS_BY_FEATURE`), and builds one category per class (`group: "class"`). This assumes Token Action HUD's action id is the item id; rows that cannot be resolved stay in their original group. Owned classes come first.
- Menu order and names: `arrangeMenu()` in `commands.js` (`CAT_ORDER`, `CAT_KEYS`; names under `JRPGBATTLE.Command.Cat`). Groups are matched by Token Action HUD id or English name; unknown groups sit before Utility.
- Arcana command: `CommandMenu.withArcana()` appends an Arcana category (rows of kind `arcana`) for Fabula Ultima actors with Arcanum items; `toggleArcana()` writes `system.equipped.arcanum`, checks it stuck, then posts the item's card with `item.roll()` (plain card as fallback).
- Arcanum effect: `mergedId()` in `arcanum.js` reads the merged Arcanum from `system.equipped.arcanum` or `system.bonuses.equipped.arcanum`, and `check()` compares it on every actor/item update; `flagState()` is a second signal from the Arcanum item. The real field in a given Project FU version has not been confirmed in play: use `api.watchArcanum()` to see what changes and adjust `mergedId()`/`flagState()`. Effects are queued so a swap plays dismiss then summon.
- Backdrop ids: `__default`, `__stock_<key>`, `__scene`. Existing custom backdrops stay valid.

## Ideas not yet done
- Hard-coded English in a few places should be moved to `lang/en.json` if any remain.
- Additional languages (add a file under `lang/` and list it in `module.json`).
- More stock backdrops or per-backdrop palette overrides.

## Releasing
1. Bump `version` in `module.json` and the version in its `download` URL (they must match), and add a `CHANGELOG.md` entry and any `FEATURES.md` changes.
2. Commit and push to `main`.
3. Tag the commit `vX.Y.Z` (for example `git tag v0.8.1 && git push origin v0.8.1`). The workflow in `.github/workflows/release.yml` checks the tag against `module.json`, builds `jrpg-battle-vX.Y.Z.zip` (module files at the zip root, as Foundry's installer expects) and attaches it and `module.json` to a GitHub release.
4. Foundry's manifest URL (`releases/latest/download/module.json`) then serves the new version.

## Before publishing a release
The tag, `version` and the version in the `download` URL in `module.json` must all agree (the workflow stops otherwise), and the release must have `module.json` and the zip attached: Foundry's manifest link points at `releases/latest/download/module.json`.
