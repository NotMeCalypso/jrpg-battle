# Changelog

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
