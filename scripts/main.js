import { MODULE_ID, setting, t } from "./const.js";
import { manager, startBattle, endBattle, victoryBattle, getSetup, saveSetup, getActive, followCombatant, addToBattle } from "./manager.js";
import { BackdropConfig, BattleSetup, AddCombatants } from "./apps.js";
import { SpriteManager, openSpriteConfig } from "./sprite-apps.js";
import { commandBlocker, isFabulaUltima } from "./commands.js";
import { initTargetSocket } from "./targets.js";
import { initArcanum, showArcanum, previewArcanum, watchArcanum } from "./arcanum.js";

function registerSettings() {
  const reg = (key, data) =>
    game.settings.register(MODULE_ID, key, {
      name: `JRPGBATTLE.Settings.${key}.Name`,
      hint: `JRPGBATTLE.Settings.${key}.Hint`,
      config: true,
      ...data
    });

  game.settings.register(MODULE_ID, "backdrops", { scope: "world", config: false, type: Array, default: [] });

  game.settings.registerMenu(MODULE_ID, "backdropMenu", {
    name: "JRPGBATTLE.Settings.backdropMenu.Name",
    label: "JRPGBATTLE.Settings.backdropMenu.Label",
    hint: "JRPGBATTLE.Settings.backdropMenu.Hint",
    icon: "fa-solid fa-image",
    type: BackdropConfig,
    restricted: true
  });

  game.settings.registerMenu(MODULE_ID, "spriteMenu", {
    name: "JRPGBATTLE.Settings.spriteMenu.Name",
    label: "JRPGBATTLE.Settings.spriteMenu.Label",
    hint: "JRPGBATTLE.Settings.spriteMenu.Hint",
    icon: "fa-solid fa-film",
    type: SpriteManager,
    restricted: false
  });

  reg("defaultLayout", {
    scope: "world", type: String, default: "ff",
    choices: { ff: "JRPGBATTLE.Layout.ff", dq: "JRPGBATTLE.Layout.dq", ff1: "JRPGBATTLE.Layout.ff1", grid: "JRPGBATTLE.Layout.grid", hex: "JRPGBATTLE.Layout.hex" }
  });
  reg("defaultTransition", {
    scope: "world", type: String, default: "random",
    choices: {
      random: "JRPGBATTLE.Transition.random", flash: "JRPGBATTLE.Transition.flash",
      swirl: "JRPGBATTLE.Transition.swirl", mosaic: "JRPGBATTLE.Transition.mosaic"
    }
  });
  reg("promptOnCombat", { scope: "world", type: Boolean, default: true });
  reg("showLowerUI", { scope: "world", type: Boolean, default: true });
  reg("showTurnOrder", { scope: "world", type: Boolean, default: true });
  reg("announceTurns", { scope: "world", type: Boolean, default: true });
  reg("followCombat", { scope: "world", type: Boolean, default: true });
  reg("autoAddToCombat", { scope: "world", type: Boolean, default: true });
  reg("cleanupTokens", { scope: "world", type: Boolean, default: true });
  reg("victorySound", { scope: "world", type: String, default: "", filePicker: "audio" });
  reg("pixelated", { scope: "world", type: Boolean, default: true });
  reg("scanlines", { scope: "world", type: Boolean, default: false });
  reg("mirrorParty", { scope: "world", type: Boolean, default: false });
  reg("themeColor", {
    scope: "world", type: String, default: "auto",
    choices: {
      auto: "JRPGBATTLE.Color.auto", blue: "JRPGBATTLE.Color.blue", black: "JRPGBATTLE.Color.black",
      red: "JRPGBATTLE.Color.red", green: "JRPGBATTLE.Color.green", gray: "JRPGBATTLE.Color.gray", purple: "JRPGBATTLE.Color.purple"
    },
    // changes the battle screen that is already open
    onChange: (value) => {
      const root = document.querySelector(".jrpg-root");
      if (!root) return;
      [...root.classList].filter((c) => c.startsWith("jrpg-color-")).forEach((c) => root.classList.remove(c));
      root.classList.add(`jrpg-color-${value}`);
    }
  });
  reg("tokenBounce", {
    scope: "world", type: Boolean, default: true,
    onChange: (on) => document.querySelector(".jrpg-root")?.classList.toggle("jrpg-no-bounce", !on)
  });
  // Final Fantasy 1 (NES) layout colours (personal settings; an open battle screen follows at once)
  const colorField = (initial) => (foundry.data.fields?.ColorField ? new foundry.data.fields.ColorField({ nullable: false, initial }) : String);
  const f1Var = (name) => (value) => document.querySelector(".jrpg-root")?.style.setProperty(name, String(value));
  reg("ff1FrameColor", { scope: "client", type: colorField("#f2b84a"), default: "#f2b84a", onChange: f1Var("--f1-frame") });
  reg("ff1PanelColor", { scope: "client", type: colorField("#000000"), default: "#000000", onChange: f1Var("--f1-panel") });

  // Tactical grid layout
  reg("gridCols", { scope: "world", type: Number, default: 8, range: { min: 3, max: 16, step: 1 } });
  reg("gridRows", { scope: "world", type: Number, default: 5, range: { min: 2, max: 10, step: 1 } });
  reg("gridSlotRatio", { scope: "world", type: Number, default: 1.78, range: { min: 1, max: 2.5, step: 0.02 } });
  const gridVar = (name) => (value) => document.querySelector(".jrpg-root")?.style.setProperty(name, String(value));
  reg("gridColor", {
    scope: "client",
    type: foundry.data.fields?.ColorField ? new foundry.data.fields.ColorField({ nullable: false, initial: "#ffffff" }) : String,
    default: "#ffffff",
    onChange: gridVar("--jrpg-grid-color")
  });
  reg("gridOpacity", {
    scope: "client", type: Number, default: 0.45, range: { min: 0.05, max: 1, step: 0.05 },
    onChange: gridVar("--jrpg-grid-opacity")
  });
  // Fabula Ultima: Arcanum summon and dismiss effect
  reg("arcanumEnabled", { scope: "world", type: Boolean, default: false });
  reg("arcanumStyle", {
    scope: "world", type: String, default: "image",
    choices: { image: "JRPGBATTLE.Arcanum.StyleImage", tarot: "JRPGBATTLE.Arcanum.StyleTarot" }
  });
  reg("showActions", { scope: "world", type: Boolean, default: true });
  reg("hideEnemyNames", { scope: "world", type: Boolean, default: false });
  reg("fontFamily", { scope: "world", type: String, default: '"Courier New", monospace' });
  reg("playMusic", { scope: "client", type: Boolean, default: true });

  // Command menu (needs Token Action HUD; for Fabula Ultima also Token Action HUD for Fabula Ultima)
  reg("commandMenu", { scope: "world", type: Boolean, default: true });
  reg("commandAutoOpen", { scope: "client", type: Boolean, default: true });
  reg("commandAfterAction", {
    scope: "client", type: String, default: "menu",
    choices: {
      menu: "JRPGBATTLE.Command.After.menu",
      stay: "JRPGBATTLE.Command.After.stay",
      close: "JRPGBATTLE.Command.After.close"
    }
  });
  reg("commandKeyboard", { scope: "client", type: Boolean, default: true });
  reg("hideActionHud", { scope: "client", type: Boolean, default: true });
  reg("hideFoundryUI", { scope: "client", type: Boolean, default: true });
  reg("chatUsesTargets", { scope: "client", type: Boolean, default: true });

  // Backdrop: "Current Scene" shows the live canvas under a dark veil
  reg("sceneBackdropDim", { scope: "world", type: Number, default: 0.35, range: { min: 0, max: 0.8, step: 0.05 } });
  reg("sceneBackdropFit", { scope: "world", type: Boolean, default: true });
  reg("sceneBackdropHideTokens", { scope: "world", type: Boolean, default: true });
  game.settings.register(MODULE_ID, "commandHintShown", { scope: "client", config: false, type: Boolean, default: false });
}

function openSetup() {
  if (!canvas.scene) return;
  new BattleSetup().render({ force: true });
}

Hooks.once("init", () => {
  registerSettings();
  game.modules.get(MODULE_ID).api = {
    start: startBattle,
    end: endBattle,
    victory: victoryBattle,
    openSetup,
    /** Fabula Ultima: plays the Arcanum effect. info = { name, img }, mode = "summon" | "dismiss". */
    showArcanum,
    /** GM: tries the Arcanum effect on the selected token's Arcanum. */
    previewArcanum,
    /** GM: logs what the system changes on an Arcanum summon or dismissal (watchArcanum(false) stops). */
    watchArcanum,
    /** GM: opens the window to add combatants to the battle that is running. */
    openAddCombatants: () => (game.user.isGM && canvas.scene ? new AddCombatants().render({ force: true }) : null),
    /** GM: adds entries ({ t: "token", id } or { t: "actor", id, qty }) to the running battle; side is "party" or "enemies". */
    addToBattle,
    openBackdrops: () => new BackdropConfig().render({ force: true }),
    getSetup: () => getSetup(canvas.scene),
    saveSetup: (setup) => saveSetup(canvas.scene, setup),
    isActive: () => !!getActive(),
    /** Opens the command menu for a token id (default: whoever's turn it is). */
    openCommands: (tokenId) => manager.screen?.command?.open(tokenId ?? game.combat?.combatant?.tokenId),
    /** null when the command menu can be used, otherwise why not ("Off", "NoHud", "NoFuHud", "NotReady"). */
    commandStatus: () => commandBlocker()
  };
});

// In a Fabula Ultima game without the Token Action HUD pair, tell the GM once what unlocks the command menu.
Hooks.once("ready", () => {
  initTargetSocket();
  if (!game.user.isGM || !isFabulaUltima() || setting("commandHintShown")) return;
  const blocker = commandBlocker();
  if (blocker !== "NoHud" && blocker !== "NoFuHud") return;
  ui.notifications.info(t("JRPGBATTLE.Command.FuHint"), { permanent: true });
  game.settings.set(MODULE_ID, "commandHintShown", true);
});

initArcanum();

Hooks.on("canvasReady", () => manager.sync({ instant: true }));
Hooks.on("canvasTearDown", () => manager.teardown());
Hooks.on("updateScene", (scene, changes) => {
  if (scene.id === canvas.scene?.id && changes.flags?.[MODULE_ID]) manager.sync();
});

// Scene controls (token toolbar, GM only)
Hooks.on("getSceneControlButtons", (controls) => {
  if (!game.user.isGM) return;
  const tokens = controls.tokens;
  if (!tokens) return;
  tokens.tools.jrpgSetup = {
    name: "jrpgSetup",
    title: "JRPGBATTLE.Controls.Setup",
    icon: "fa-solid fa-dragon",
    order: 90,
    button: true,
    onChange: () => openSetup()
  };
  tokens.tools.jrpgToggle = {
    name: "jrpgToggle",
    title: "JRPGBATTLE.Controls.Toggle",
    icon: "fa-solid fa-bolt",
    order: 91,
    button: true,
    onChange: async () => {
      if (getActive()) return victoryOrEnd();
      const ok = await startBattle();
      if (ok === false) openSetup();
    }
  };
});

async function victoryOrEnd() {
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: t("JRPGBATTLE.Prompt.EndTitle"), icon: "fa-solid fa-dragon" },
    content: `<p>${t("JRPGBATTLE.Prompt.End")}</p>`,
    buttons: [
      { action: "victory", label: t("JRPGBATTLE.Screen.VictoryBtn"), icon: "fa-solid fa-trophy", default: true },
      { action: "end", label: t("JRPGBATTLE.Prompt.EndBtn"), icon: "fa-solid fa-person-running" },
      { action: "keep", label: t("JRPGBATTLE.Prompt.Keep"), icon: "fa-solid fa-xmark" }
    ],
    rejectClose: false
  });
  if (choice === "victory") await victoryBattle();
  else if (choice === "end") await endBattle();
}

// Offer to start the battle screen when combat begins
Hooks.on("combatStart", async (combat) => {
  if (!game.user.isGM || !setting("promptOnCombat")) return;
  const scene = combat.scene;
  if (!scene || scene.id !== canvas.scene?.id || getActive(scene)) return;
  const yes = await foundry.applications.api.DialogV2.confirm({
    window: { title: t("JRPGBATTLE.Prompt.StartTitle"), icon: "fa-solid fa-dragon" },
    content: `<p>${t("JRPGBATTLE.Prompt.Start")}</p>`,
    rejectClose: false
  });
  if (!yes) return;
  const ok = await startBattle({ silent: true });
  if (ok === false) openSetup();
});

// Offer to wrap up when combat ends
Hooks.on("deleteCombat", async (combat) => {
  if (!game.user.isGM) return;
  const scene = combat.scene;
  if (!scene || scene.id !== canvas.scene?.id || !getActive(scene)) return;
  await victoryOrEnd();
});

// Reinforcements: combatants added to / removed from the tracker mid-battle
Hooks.on("createCombatant", (combatant) => followCombatant(combatant, false));
Hooks.on("deleteCombatant", (combatant) => followCombatant(combatant, true));

/* ----------------------- animated sprite editor ----------------------- */
// Opened from the module settings (Animated Sprites), from a button in the actor sheet's header
// and from the Actors directory's right-click menu.

Hooks.on("getHeaderControlsApplicationV2", (app, controls) => {
  const actor = app.document;
  if (actor?.documentName !== "Actor" || !actor.isOwner) return;
  controls.push({
    icon: "fa-solid fa-film",
    label: "JRPGBATTLE.Sprites.OpenSheet",
    action: "jrpgBattleSprites",
    onClick: () => openSpriteConfig(actor)
  });
});
Hooks.on("getActorSheetHeaderButtons", (sheet, buttons) => {
  const actor = sheet.actor ?? sheet.document;
  if (!actor?.isOwner) return;
  buttons.unshift({
    label: game.i18n.localize("JRPGBATTLE.Sprites.OpenSheet"),
    class: "jrpg-battle-sprites",
    icon: "fa-solid fa-film",
    onclick: () => openSpriteConfig(actor)
  });
});
const directoryEntry = (options) => {
  options.push({
    name: "JRPGBATTLE.Sprites.OpenSheet",
    icon: '<i class="fa-solid fa-film"></i>',
    condition: (li) => !!game.actors.get(li?.dataset?.entryId ?? li?.dataset?.documentId ?? li?.data?.("documentId"))?.isOwner,
    callback: (li) => openSpriteConfig(game.actors.get(li?.dataset?.entryId ?? li?.dataset?.documentId ?? li?.data?.("documentId")))
  });
};
Hooks.on("getActorContextOptions", (app, options) => directoryEntry(options));
Hooks.on("getActorDirectoryEntryContext", (app, options) => directoryEntry(options));
