# Features

Current version: 0.8.1. Foundry VTT v13+. System agnostic, with Fabula Ultima support built in.

## Battle screen
- Retro 16-bit JRPG battle overlay drawn on top of the current scene (no scene switching).
- Final Fantasy and Dragon Quest layouts, with window and button colour choices (automatic, blue, black, red, green, dark gray, purple).
- Party and enemy lists with HP and MP (and IP in Fabula Ultima), status effect icons, targeting hands, and damage and healing numbers.
- Everyone sees the same screen; the GM starts and ends it.
- Foundry's own interface is hidden during battle (optional) and restored afterwards.
- Victory screen with fanfare and optional reward text.

## Setup
- Per-scene setup window: party list, enemy list (with quantities), backdrop, layout and transition, remembered for the scene.
- Add actors from a searchable Actors browser, by dragging from the sidebar, from selected tokens, all player characters, or auto-detect from tokens on the map.
- Temporary invisible tokens for actors without one, so the combat tracker works; cleaned up when the battle ends.

## Backdrops and presentation
- Custom backdrops with optional looping battle music and volume.
- Nine built-in backdrops: the default plus Forest, Desert, Mountains, Snowfield, Seaside, Cave, Dungeon and Night Meadow.
- "Current Scene" backdrop, darkened (adjustable) and fitted to the screen.
- Screen transitions: flash, mosaic, swirl or none.
- Pixel scaling, scanlines and font options.

## Combat integration
- Follows Foundry's combat tracker live: turn-order strip, round counter, "Name's turn" banner, active combatant steps forward.
- GM Start Battle button that starts the Foundry combat from the screen.
- Reinforcements join or leave the screen automatically.
- On-screen action names announced as they happen.
- Start Turn and End Turn buttons on party rows, in the command window and in the GM bar, for Fabula Ultima and standard Foundry combat.

## Command menu (Token Action HUD)
- JRPG-style command windows built from Token Action HUD's menu for the selected token; works with any system that has a Token Action HUD module, including Fabula Ultima.
- Opens by itself on a turn, or any time by right-click; mouse and keyboard control.
- Battle-screen targeting for actions and for chat card buttons.
- Macro API: `game.modules.get("jrpg-battle").api.openCommands()` and `api.commandStatus()`.

## Animated sprites
- Per-actor sprites for each event: idle, preparing, attack, guard, cast spell, use item, take damage, afflicted, crisis, victory and defeated.
- GIFs or spritesheets.
- Spritesheet frame picker: the sheet is shown with a grid; click, drag or shift-click to choose the frames and their play order.
- Automatic detection of frame size and sprites per row and per column, with all fields editable.
- Collapsible events in the sprite editor, plus Collapse all and Expand all.
- Set up from module settings, the actor sheet header, or the Actors directory context menu.
- Idle bounce can be switched off.

## Requirements
- Foundry VTT v13 or newer.
- Optional: Token Action HUD Core, and Token Action HUD for Fabula Ultima in Fabula Ultima games (needed for the command menu).
