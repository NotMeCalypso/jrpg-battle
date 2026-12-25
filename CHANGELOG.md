# Changelog

## 0.14.1
- Fixed the package: the manifest version and download link now match the release.

## 0.14.0
- New layout: Final Fantasy 1 style. Black screen with framed panels (frame and panel colours are settings), the backdrop only as a stripe along the top of the frames, enemies on the left (up to 9 small or 4 medium tokens, mixable), up to 5 party sprites on the right, a status box per character, the enemy names and the command window underneath.

## 0.13.1
- Targets: only the GM and the player whose turn it is can choose targets on the battle screen. Targets are cleared for everyone at the start of every turn, and the GM bar has a new Clear targets button that clears everyone's targets.
- Fixed: the "Name's turn" banner was not shown when the turn changed (a regression from 0.9.0).
- Foundry VTT v14 is now the supported version.

## 0.13.0
- Command menu for Fabula Ultima player characters: Fight, Item, Special, then one list per class, Effects, Utility (always last). Skills, spells, Arcana and other class abilities are grouped by class, including classes the character has no levels in. Arcana are listed under their class and merge or dismiss when chosen.
- NPCs and other systems keep the previous order (Fight, Skill, Item, Arcana, Special, Effects, Utility).

## 0.12.3
- Command menu: categories are now in a fixed order (Fight, Skill, Item, Arcana when present, Special, Effects, Utility last) and Attack, Items, Action and Effect are renamed Fight, Item, Special and Effects.

## 0.12.2
- Fabula Ultima: characters with an Arcanum on their sheet get an Arcana list in the command menu. Choosing an Arcanum merges with it (or dismisses it if it is already merged) and sends its card to the chat; the Arcanum effect plays when it is enabled.

## 0.12.1
- Arcanum effect: detection made more robust. It now compares the Arcanist's merged Arcanum on every actor and item update (both documented field paths, including derived data) instead of looking for one changed field, and also reacts to the Arcanum item's own summoned flag. Added `api.watchArcanum()` to log what the system changes.

## 0.12.0
- Fabula Ultima: optional Arcanum effect. When an Arcanist is merged with an Arcanum, its art appears dramatically in the middle of every screen, and again when it is dismissed. The GM turns it on in the settings and chooses between the art itself and a tarot card with the art as its face.

## 0.11.0
- New layout: Tactical Hex Grid with flat-top hexes. Columns are stacks of hexes side by side, rows are the hexes stacked in each column, odd columns sit half a hex lower. Colour, opacity, token placement, movement and adding combatants work as in the square grid.

## 0.10.0
- GM can add combatants to a battle that is already running: new Add button in the GM bar opens a window with the selected map tokens, every actor (with a quantity for enemies) and the map tokens that are not in the battle, each with Party and Enemy buttons.
- In the Tactical Grid layout, units already on the grid keep their squares when combatants join; newcomers take free squares.

## 0.9.0
- New layout: Tactical Grid, available in every game system. A grid of equal rectangles fills the space between the scenery and the status windows, with adjustable columns, rows, square shape, grid colour and opacity.
- Tokens stand centred in their squares, near the bottom line, and may overlap the square above.
- Movement: the GM can move any unit at any time, players move their own character on its turn. Click Move, click each square to pass through, then Confirm; the token blinks from square to square on every screen.

## 0.8.1
- Ready for GitHub: manifest, download, bugs and readme links in `module.json`, an install-from-manifest section in the README, a features document, and a release workflow that builds the installable zip.

## 0.8.0
- Sprite editor: each event can be collapsed with the arrow beside its name (the collapsed row still shows the file and the number of frames picked), plus Collapse all / Expand all buttons.

## 0.7.0
- Spritesheet frame picker: the sheet is shown with a grid over it; click, drag or shift-click to choose which frames play, in the order picked.
- Choosing a spritesheet detects frame width/height and sprites per row and per column automatically, and picks the frames that are not empty. All fields remain editable and stay linked to the image size; "Auto-detect" re-runs it.
- Sheets saved by older versions (frames + start row) are converted to a frame selection when opened.

## 0.6.0
- New sprite states: Afflicted (loops while a negative status is on), Crisis (loops at half HP or less), Use item (consumables), and Victory (loops for surviving party members when the battle is won).
- State priority: defeated, victory, one-time action or hit, afflicted, crisis, preparing, idle.

## 0.5.0
- Animated sprites: per-actor sprites for each event (idle, preparing action, attack, guard, cast spell, take damage, defeated), as GIFs or spritesheets. Set up from module settings, the actor sheet header, or the Actors directory right-click menu.
- Units with animated sprites have the idle bounce turned off.

## 0.4.0
- Author set to NotMe.
- GM Start Battle button starts the Foundry combat from the battle screen.
- Foundry's own interface is hidden during battle (personal setting to turn off).
- Party rows show HP, MP and, in Fabula Ultima, IP, in both layouts.
- Window and button colour setting.
- Action names announced on screen (new `scripts/actions.js`).
- Bouncing idle tokens (setting), status effect icons, Current Scene backdrop fits the screen.
- Click any token to target it (Shift adds, Ctrl selects); chat buttons can use battle screen targets.

## 0.3.0
- Start/End turn buttons on party rows, in the command window footer and a GM End Turn button (Fabula Ultima and standard combat).
- "Current Scene (darkened)" backdrop with adjustable dim strength and optional token-art hiding.
- Eight new built-in stock backdrops: Forest, Desert, Mountains, Snowfield, Seaside, Cave, Dungeon, Night Meadow.

## 0.2.0
- Command menu driven by Token Action HUD, with Fabula Ultima detection.

## 0.1.x
- Original system-agnostic battle screen: backdrops, transitions, initiative-aware turn strip, victory screen, macro API.
