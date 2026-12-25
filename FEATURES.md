# Features

Current version: 0.14.1. Foundry VTT v14. System agnostic, with Fabula Ultima support built in.

## Battle screen
- Retro 16-bit JRPG battle overlay drawn on top of the current scene (no scene switching).
- Final Fantasy, Dragon Quest, Final Fantasy 1 (NES) style, Tactical Grid and Tactical Hex Grid layouts, with window and button colour choices (automatic, blue, black, red, green, dark gray, purple).
- Party and enemy lists with HP and MP (and IP in Fabula Ultima), status effect icons, targeting hands, and damage and healing numbers.
- Everyone sees the same screen; the GM starts and ends it.
- Foundry's own interface is hidden during battle (optional) and restored afterwards.
- Victory screen with fanfare and optional reward text.

## Setup
- Per-scene setup window: party list, enemy list (with quantities), backdrop, layout and transition, remembered for the scene.
- Add actors from a searchable Actors browser, by dragging from the sidebar, from selected tokens, all player characters, or auto-detect from tokens on the map.
- Temporary invisible tokens for actors without one, so the combat tracker works; cleaned up when the battle ends.

## Final Fantasy 1 style layout
- Black screen with framed panels; frame and panel colours are settings. The backdrop is only a stripe along the top of the frames.
- Left frame: enemies by size, up to 9 small or 4 medium tokens, mixable (everything shrinks a step if there are more). Right frame: up to 5 party sprites.
- A status box per character on the right (name, HP, MP); enemy names and the command window underneath.

## Tactical grid
- Third layout, available in every game system: a grid of equal rectangles between the scenery and the status windows.
- Columns and rows set per scene; square shape (default), grid colour and grid opacity are settings.
- Tokens are sized to stand centred in their square, near its bottom line, overlapping the square above if tall.
- Movement: the GM moves any unit at any time; players move their own character on its turn. Click Move, click each square to pass through, then Confirm; the token blinks from square to square on every screen. Undo and Cancel (also Backspace and Escape). No distance or direction rules.

- Hex version: regular flat-top hexes; columns are stacks of hexes, rows are the hexes in a stack, odd stacks sit half a hex lower. Same colour, opacity, placement, movement and reinforcement rules as the square grid.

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
- GM Add button: add combatants to a running battle (selected map tokens, any actor with a quantity, or map tokens not yet in it) as party or enemies; also available to macros through `api.addToBattle`.
- On-screen action names announced as they happen.
- Start Turn and End Turn buttons on party rows, in the command window and in the GM bar, for Fabula Ultima and standard Foundry combat.

## Targets
- Only the GM and the player whose turn it is can choose targets on the battle screen.
- Targets are cleared for everyone at the start of every turn; the GM has a Clear targets button that clears everyone's at once.

## Command menu (Token Action HUD)
- JRPG-style command windows built from Token Action HUD's menu for the selected token; works with any system that has a Token Action HUD module, including Fabula Ultima.
- Fabula Ultima player characters: Fight, Item, Special, one list per class (skills, spells, Arcana and other class abilities, including classes without levels), Effects, Utility (always last).
- NPCs and other systems: Fight, Skill, Item, Arcana (when present), Special, Effects, Utility (always last).
- Opens by itself on a turn, or any time by right-click; mouse and keyboard control.
- Battle-screen targeting for actions and for chat card buttons.
- Macro API: `game.modules.get("jrpg-battle").api.openCommands()` and `api.commandStatus()`.

- Fabula Ultima: Arcana are listed under their class; choosing one merges or dismisses it (setting the actor's merged Arcanum) and sends its card to the chat.

## Animated sprites
- Per-actor sprites for each event: idle, preparing, attack, guard, cast spell, use item, take damage, afflicted, crisis, victory and defeated.
- GIFs or spritesheets.
- Spritesheet frame picker: the sheet is shown with a grid; click, drag or shift-click to choose the frames and their play order.
- Automatic detection of frame size and sprites per row and per column, with all fields editable.
- Collapsible events in the sprite editor, plus Collapse all and Expand all.
- Set up from module settings, the actor sheet header, or the Actors directory context menu.
- Idle bounce can be switched off.

## Fabula Ultima Arcanum effect (optional, GM setting)
- When an Arcanist merges with an Arcanum (summon) and when it is dismissed, the Arcanum's art appears in the middle of every player's screen.
- Two styles: the art itself, or a tarot card with the art as its face (flips face up on summon, flips back on dismissal).
- Off by default; Fabula Ultima (Project FU) only; works with or without a battle screen. Macro API: `api.previewArcanum()`, `api.showArcanum({ name, img }, mode)` and `api.watchArcanum()` (logs what the system changes, for troubleshooting).

## Requirements
- Foundry VTT v14.
- Optional: Token Action HUD Core, and Token Action HUD for Fabula Ultima in Fabula Ultima games (needed for the command menu).
