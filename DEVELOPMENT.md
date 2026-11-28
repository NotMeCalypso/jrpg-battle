# JRPG Battle Screen: development notes

Archive of v0.8.1. Read this first when iterating on the module in a later session.

## Status (v0.8.1)
Working as of the latest iteration. Covers:
Token Action HUD command menu (confirmed working, including Fabula Ultima), on-screen Start/End turn buttons,
nine stock backdrops, and "Current Scene (darkened)" backdrop. All scripts pass `node --check`; `lang/en.json` is valid JSON.
Targets Foundry v13+ (ApplicationV2). System agnostic; Fabula Ultima (`projectfu`) is detected, not required.

## File map
| File | Role |
|---|---|
| `module.json` | Manifest. Recommends `token-action-hud-core` and `token-action-hud-fu` (not hard dependencies). |
| `scripts/main.js` | Settings registration, hooks (`init`, `ready`, `canvasReady`, combat hooks), scene-control buttons, macro API. |
| `scripts/const.js` | `MODULE_ID`, helpers (`t`, `setting`, `esc`), backdrop registry (`builtInBackdrops`, `allBackdrops`, `resolveBackdrop`). |
| `scripts/manager.js` | Per-scene setup (roster, saved choices), `startBattle` / `endBattle` / `victoryBattle`, temp-token handling, `followCombatant`. |
| `scripts/screen.js` | `BattleScreen`: the overlay DOM, sprites, party and enemy lists, turn strip, banners, turn buttons. Largest file. |
| `scripts/commands.js` | `CommandMenu`: reads the Token Action HUD menu for the selected token and runs actions through it. Holds `isFabulaUltima`. |
| `scripts/actions.js` | Works out an action's name from a chat card (message flags, Item uuid, card heading, flavor) so the screen can announce it. |
| `scripts/sprites.js` | Animated sprites per actor and event (idle, prepare, attack, guard, cast, use item, hit, afflicted, crisis, victory, defeated), GIF or spritesheet, stored in `flags.jrpg-battle.sprites`. A sheet entry is `{frameW, frameH, cols, rows, sel: [frame indexes in play order], fps}`; `detectGrid()` finds the grid (empty gutters first, then square or common-size fallback). Older entries (`frames` + `row`) still play. |
| `scripts/sprite-apps.js` | Sprite setup windows: `SpriteManager` (module settings), per-actor config from the sheet header and the Actors directory menu. |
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
