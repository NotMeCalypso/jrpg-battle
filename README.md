# JRPG Battle Screen (Foundry VTT v14, system agnostic)

A retro 16-bit battle screen drawn as an overlay on top of the current scene. No scene switching.

## Install
**From Foundry:** *Add-on Modules → Install Module*, paste this Manifest URL at the bottom and click Install:

`https://github.com/NotMeCalypso/jrpg-battle/releases/latest/download/module.json`

**Manually:** download `jrpg-battle-vX.Y.Z.zip` from the [latest release](https://github.com/NotMeCalypso/jrpg-battle/releases/latest) and unzip it into a new folder named `Data/modules/jrpg-battle/` (the files go directly inside that folder).

Then restart Foundry and enable the module in your world.

## Set up (once)
**Settings → Module Settings → JRPG Battle Screen → Configure Backdrops.**
Add as many backdrops as you like: name, image (16:9 works best), optional looping battle music and volume.
Also in Module Settings: **Show Lower Windows** (turn off if another module draws the enemy list / party status; sprite positions are kept), add-to-combat and token cleanup toggles, default layout, default transition, victory fanfare, pixel scaling, scanlines, font.

## Per scene
1. Open the **Token controls** toolbar and click the dragon icon (**JRPG Battle Setup**).
2. Build the **Party** and **Enemies** lists any of these ways:
   * pick from the **Actors** browser at the bottom (search, filter PCs / NPCs, `+ Party` / `+ Enemy`);
   * drag actors from the sidebar Actors directory onto a list;
   * select tokens already on the map and click **Add selected tokens**;
   * **Add all player characters**, or **Auto-detect** from tokens already on the map.
   Enemy actors have a quantity box (adding the same enemy again raises it). List order is the slot order.
3. Pick a backdrop, layout and transition, then **Save**. These are remembered for that scene.

### Tokens and combat
Foundry's combat tracker only works with tokens, so actors you add from the list get a **temporary invisible, locked token**
parked in the top-left corner of the scene when the battle starts. A PC who already has a token on the map uses that token instead.
Participants are added to the combat tracker automatically (you still roll initiative and start combat yourself).
Temporary tokens are deleted when the battle ends. Both behaviours can be switched off in settings.

The command menu lists its categories in a fixed order. For a **Fabula Ultima player character** it is: **Fight**, **Item**, **Special**, then one list per class, then **Effects**, and **Utility**, which is always last. Every skill, spell, Arcanum and other class ability is filed under its class, even a class the character has no levels in (a Chimerist's monster spells appear under *Chimerist*, for example); choosing one uses it. Classes the character has come first, in the order of their class items, then the other classes alphabetically, then Heroic Skills and Other. When a class has more than one kind of ability (skills, spells, features) they are shown under small headings. Token Action HUD's *Attack*, *Items*, *Action* and *Effect* groups are shown as Fight, Item, Special and Effects. For NPCs and other systems the order is Fight, Skill, Item, Arcana (when present), Special, Effects, Utility; any other group Token Action HUD offers goes just before Utility.

## Targets
Clicking a token on the battle screen targets it (Shift adds, clicking a target again clears it). **Only the GM and the player whose turn it is can choose targets**; anyone else who clicks gets a short reminder, so one player's target never gets in the way of another player's action. Everybody's targets are cleared at the start of every turn (and when a battle screen opens). The GM bar has a **Clear targets** button that clears everyone's targets at once.

## Fabula Ultima: Arcana in the command menu
In a Fabula Ultima game, the Arcana of a character that has them are listed under their class (*Arcanist*) in the command menu. Choosing an Arcanum there merges with it and sends its card to the chat, as the system does when you use it; choosing the Arcanum that is already merged dismisses it and sends its card again. Choosing a different one swaps. The merged Arcanum is shown as *Dismiss*; right-click an Arcanum to open its sheet. (Token Action HUD's own Arcanum action only posts the card; it does not change which Arcanum is merged.) This works with or without the optional Arcanum effect below, which plays whenever the merged Arcanum changes.

## Fabula Ultima: Arcanum effect (optional)
In a Fabula Ultima (Project FU) game the GM can turn on **Fabula Ultima: Arcanum Summon Effect** in the module settings. When an Arcanist merges with an Arcanum, the Arcanum's art appears dramatically in the middle of every player's screen, and it appears again when the Arcanum is dismissed (or swapped for another). It is off by default and works whether or not a battle screen is open.
* **Arcanum Effect Style** chooses how the art is shown: *the art itself* (it bursts in with light rays and dissolves away on dismissal) or *a tarot card with the art as its face* (the card arrives face down and flips over; on dismissal it flips back and vanishes).
* The art is the Arcanum item's image (the Arcanist's portrait is used if the item only has the default icon). The effect plays whenever the Arcanist's merged Arcanum changes (the module reads the actor's equipped Arcanum, whichever of the two field paths Project FU uses, and also the Arcanum item's own summoned flag).
* If nothing appears: make sure the setting is switched on (it is off by default, and it is a GM setting), then try the preview below to check the effect itself. If the preview works but a real summon does not, select the Arcanist's token, run `game.modules.get("jrpg-battle").api.watchArcanum()`, open the browser console (F12), summon or dismiss the Arcanum, and look at what is logged; that shows what Project FU changes. `watchArcanum(false)` switches the logging off.
* To try it, select an Arcanist's token and run `game.modules.get("jrpg-battle").api.previewArcanum()` (or `previewArcanum("dismiss")`) in the console or a macro. `api.showArcanum({ name, img }, "summon")` shows any art you give it.

## Final Fantasy 1 style layout
Pick **Final Fantasy 1 style** as the layout (in the setup window, or as the default layout in the module settings) for the look of the NES game: a black screen with framed panels, and the backdrop reduced to a stripe along the top of the frames.
* **Left frame:** the enemies. Small tokens take a 4-unit square and medium tokens a 6-unit square of a 12-unit grid, so up to **9 small or 4 medium** tokens fit, and the two sizes can be mixed (for example 2 medium and 4 small). If there are more than that, everything shrinks a step so all of them fit. A token counts as medium when it is 1.5 squares or larger; to force a size, set the token's flag, for example `token.setFlag("jrpg-battle", "size", "medium")` (or `"small"`).
* **Right frame:** the party's sprites, one under the other against the right edge, room for **5** (more are squeezed in).
* **Right of the frames:** one box per character with name, HP and MP. **Under the frames:** the enemy names on the left and the command window beside it.
* **Colours:** *FF1 Layout: Frame Colour* and *FF1 Layout: Panel Colour* are personal module settings (they also change a battle screen that is already open). The screen itself stays black.
* The backdrop shows as a stripe, so a band across the middle of the image (around the horizon) is what you see; the "Current Scene" backdrop cannot be used in this layout and the default backdrop is shown instead. The status windows are always shown in this layout.

## Tactical grid layout
Pick **Tactical Grid** (or **Tactical Hex Grid**, see below) as the layout (in the setup window, or as the default layout in the module settings). It works in any game system, Fabula Ultima or not.
* A grid is drawn on the backdrop in the space between the scenery and the status windows. Every square has the same shape (set under *Grid Square Shape*; 1.78 matches the 16:9 screen) and the grid is made as large as fits, limited by whichever of height or width runs out first.
* Choose how many columns and rows in the setup window (defaults in the module settings: 8 x 5). The grid colour and opacity are personal settings (*Grid Colour*, *Grid Opacity*) and change an open battle screen straight away.
* Tokens are sized to stand in their square, centred and close to its bottom line; they may overlap the square above. Enemies start on the left and the party on the right, spread over the rows.
* **Moving:** the GM can move any unit at any time; a player can move their own character on its turn. Click **Move** (top left of the screen), then click each square the token passes through, in order (numbers show the path). **Confirm** (or Enter) finishes the move and the token blinks from square to square along the path on every screen. **Undo** (or Backspace) removes the last square and **Cancel** (or Escape) drops the move. The GM can click another token to switch who is moving before picking any squares. A move has to end on a free square; there are no distance or direction limits.
* A new battle puts everyone back in their starting squares.

### Hex grid version
Pick **Tactical Hex Grid** for the same thing on flat-top hexes. **Columns** is the number of stacks of hexes side by side and **Rows** is how many hexes are stacked on top of each other in each column; every second column sits half a hex lower. The hexes are regular and as large as fit between the scenery and the status windows, so a hex grid needs more columns than a square one for the same width (try 14 x 5). Colour, opacity, tokens, moving, adding combatants and everything else work exactly as in the square grid; you click a hex instead of a square.

## Run a battle
* Click **Start Battle** in the setup window, use the lightning-bolt toolbar button, or answer *Yes* when Foundry
  asks if you want the battle screen as you begin combat.
* Everyone sees the same screen. HP/MP come from each token's **bar 1 / bar 2**, so any system works.
* **Initiative aware.** The screen follows Foundry's combat tracker live: a turn-order strip on the right edge
  (starting with whoever is acting, round counter, initiative numbers for the GM only, hidden combatants hidden from players),
  a "Name's turn" / "Round N" banner when the tracker advances, and the active combatant steps forward.
  Click a portrait in the strip to target that token (Ctrl-click to select it). Rolling initiative, reordering, defeating or skipping
  combatants in the tracker all update the screen. Combatants added to or removed from the tracker mid-battle
  (reinforcements) join or leave the screen automatically.
* Combat turns highlight the active combatant. Targeted tokens, enemies and party members alike, get a pointing hand. Damage and healing numbers
  pop up automatically. Defeated enemies dissolve, defeated allies fall over.
* The GM bar has a **Start Battle** button (before Command) while the combat has not started: it starts the Foundry combat (round 1), creating the combat first with everyone on screen if there is none, so turns can begin without opening the combat tracker. It disappears once the combat is running.
* While the battle screen is open, Foundry's own interface (scene controls, scene navigation, macro hotbar, player list, pause banner) is hidden; the right-hand sidebar stays. It all returns when the battle ends. Personal setting *Hide Foundry Interface During Battle* turns this off.
* Party rows show HP, MP and, in Fabula Ultima, IP (Inventory Points, the item slots), in both the classic and Dragon Quest layouts. In Fabula Ultima the values are read from the character's own resources; other systems use the token's first two bars (HP, MP) and have no IP.
* Window and button colours can be changed in the module settings (*Window and Button Colour*): automatic (classic blue / Dragon Quest black, blue buttons), blue, black, red, green, dark gray or purple. It applies to a battle screen that is already open.
* What characters and NPCs do is announced at the top of the screen by name, as the enemy names are ("Sword", "Unarmed Strike", "Guard", "Heal"...). The name is read from the chat card the system creates, so it is the name on the character sheet. Setting *Show Actions on Screen*.
* Tokens bob while idle; the setting *Bouncing Tokens* turns that off (hit shakes, turn steps and defeat effects stay).
* With the *Current Scene* backdrop, the canvas is panned and zoomed so the scene's image fills the whole screen (and put back afterwards). Setting *Fit Scene to Screen*.
* **Animated sprites.** Each actor can have a sprite per event: idle, preparing action (their turn), attack, guard, cast spell, take damage and defeated, each as a GIF or a spritesheet. Set them up under module settings > *Animated Sprites*, from the *Battle Sprites* button in an actor sheet's header, or the Actors directory's right-click menu. When you choose a spritesheet its grid is detected automatically (frame width and height, sprites per row and per column) and every frame that has something in it is picked. All of those fields stay editable, and *Auto-detect* runs the detection again. The sheet is shown with a grid over it: click a frame to pick or drop it, drag across frames to pick several, or shift-click for a range; frames play in the order they were picked (shown as numbers on the frames), so you can choose exactly the frames you want, in any order, plus the frames per second. Attack, guard, cast and take damage play once and return to idle; defeated plays once and stays on its last frame. An action counts as Guard if it is named Guard, Defend, Block or similar, as a spell if its item type is a spell, as an item if it is a consumable, and as an attack otherwise. Extra states: *Afflicted* loops while the character has a negative status (Slow, Dazed, Weak, Shaken, Enraged, Poisoned and similar), *Crisis* loops at half HP or less, *Use item* plays for consumables, and *Victory* loops for the party members left standing when the battle is won. When several apply the order is: defeated, victory, a one-time action or hit, afflicted, crisis, preparing, idle. Each event in the editor can be collapsed with the arrow beside its name (or all at once with *Collapse all*), so long sheets do not get in the way. Events without a sprite keep the token image. A unit with animated sprites has the idle bounce turned off.
* Status effects (conditions, buffs, timed effects) show as small icons under each sprite and after the name in the party list; hover one for its name. Defeated tokens hide them.
* Click any token (enemy or party member, yourself included) to target it; Shift-click adds more targets, and clicking a target again clears it. Players and the GM can all target anyone. Ctrl-click selects a token you own. Double-click opens an owned actor sheet.
* **Add** (GM bar) adds combatants to the battle while it is running. The window offers the tokens selected on the map, every actor (with a quantity for enemies; actors get a temporary invisible token, as in the setup) and the map tokens that are not in the battle, each with **+ Party** and **+ Enemy** buttons. They are added to the screen and, unless switched off, to the combat tracker. In the Tactical Grid layout the units already on the grid stay where they are and the newcomers take free squares. `game.modules.get("jrpg-battle").api.addToBattle(entries, "party" | "enemies")` does the same from a macro.
* **Victory!** (top-right, GM only) shows the victory screen and fanfare with optional reward text.
  **Continue** (or **End Battle**) plays the transition out and returns to the map.

## Command menu (Token Action HUD)
Pick what a character does from the actions the game system offers, in the battle screen's own windows (Attack, Skill, Spell, Items...). The module has no system knowledge of its own: it shows the menu that **Token Action HUD** builds for the selected token and hands your choice back to Token Action HUD to run, so every action behaves exactly like that HUD's own button.

**Fabula Ultima:** the module detects it. Install and enable both **Token Action HUD Core** and **Token Action HUD for Fabula Ultima** and the menu appears. If either is missing in a Fabula Ultima game, the GM gets a one-time reminder. Other systems work the same way as long as they have a Token Action HUD module. These are optional (recommended), so the battle screen still works without them in any system.

How it works at the table:
- **Opens by itself** on a character's turn for their player, and on an NPC's turn for the GM. The GM also gets it for a character whose player is not connected.
- **Open it any time** by right-clicking a sprite, a party row or a turn portrait of a character you control (the GM can right-click anyone). The GM's **Command** button opens it for whoever's turn it is.
- **Mouse or keyboard:** click, or Up/Down to move the pointer, Enter or Right to pick, Escape, Backspace or Left to go back. Right-clicking an action does what Token Action HUD's right-click does (usually opening the item).
- The first list is the HUD's categories; picking one lists its actions, with the HUD's sub-groups as headings, costs on the right and a description at the bottom as you move over an action. A dot marks active toggles.
- **Targets:** click tokens on the battle screen to target them (enemies or party members, so heals and buffs work too); the window shows the current target at the bottom and actions use it. Pick targets first, then the action. Buttons on chat cards (apply damage, apply an effect...) also act on those targets: many systems apply them to the *selected* token, which is the acting character while the menu is open, so the module swaps in your targets for the moment of the click (personal setting *Chat Buttons Use Battle Screen Targets*).
- Final Fantasy layout: the window takes the enemy list's place at the bottom left. Dragon Quest layout: top left.
- The menu follows Token Action HUD's layout. Use that module's layout editor to rename, reorder or hide categories and actions.
- Token Action HUD's own bar is hidden while the battle screen is open (a personal setting).

Settings: turn the menu on or off (world), open on my turn, what to do after an action (back to the first list, stay, or close), keyboard controls, and hiding Token Action HUD's bar (all personal).

Macros: `game.modules.get("jrpg-battle").api.openCommands()` opens it for whoever's turn it is, or pass a token id. `api.commandStatus()` returns `null` when the menu is usable, otherwise why not.

## Turns on the battle screen
You can start and end turns without opening the combat tab.
- **Party rows:** a small button beside a character's name shows what they can do right now: **Start** (their turn can begin), **End** (their turn is running, highlighted) or, in Fabula Ultima, a dashed **Out of turn** when it is the other side's turn (it asks for confirmation). Nothing shows when there is nothing to do, and players only see buttons for characters they own.
- **Command window:** open it for any character (right-click, or the GM's **Command** button) and its footer carries the same button, so NPCs are started and ended there too. Starting a turn opens the menu for that character by itself.
- **GM bar:** an **End Turn** button appears while a turn is running.
- **Fabula Ultima** (recognised by its combat, which has no initiative order): the side whose turn it is picks anyone with turns left; the turn is started and ended through the system's own `startTurn` and `endTurn`, so players' requests reach the GM the way the combat tab's do, and defeated combatants ask first.
- **Other systems** use standard Foundry combat: the GM can make anyone current, and whoever's turn it is can end it.

## Backdrops
Pick one when you start a battle (Set Up Battle) or define your own with a name, music and volume (module settings, Backdrops).
- **Built-in, nothing to install:** Plains (the original sky and grass), Forest, Desert, Mountains, Snowfield, Seaside, Cave, Dungeon and Night Meadow, drawn in flat banded colours with a high horizon (about a fifth of the screen), so the back wall or sky is a narrow strip and every token stands on the ground. The horizon is the `HORIZON` constant at the top of `scripts/stock.js`.
- **Current Scene (darkened):** shows the scene's own map behind the battle under a dark veil. The veil's strength is a setting (0 to 0.8, default 0.35) and each backdrop of your own that uses it can set its own. Token artwork is hidden while it is up so characters aren't shown twice; turn that off in the module settings if you prefer. Everything returns when the battle ends.
- Your own backdrops can now use any of these: choose **Custom image**, a stock scene or **Current Scene** in the Background dropdown (existing backdrops keep working unchanged).

## Macro API
```js
const api = game.modules.get("jrpg-battle").api;
api.start({ layout: "dq", transition: "swirl" });
api.victory("Gained 450 XP\nFound 120 gold");
api.end();
api.openSetup();
```

Built-in backdrop ids for `api.start({ backdropId })`: `__default` (plains), `__stock_forest`, `__stock_desert`, `__stock_mountains`, `__stock_snow`, `__stock_seaside`, `__stock_cave`, `__stock_dungeon`, `__stock_night`, and `__scene` (the current scene, darkened).

## Troubleshooting
* Overlay sits above/below Foundry's UI wrongly: change `--jrpg-z` at the top of `styles/jrpg-battle.css`.
* No HP showing: make sure the token has a bar 1 attribute configured.
