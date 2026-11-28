import { MODULE_ID, setting, t, esc, route, backdropKind } from "./const.js";
import { playIn, playOut } from "./transitions.js";
import { CommandMenu, canCommand, isFabulaUltima } from "./commands.js";
import { actionInfo, eventFor, itemTypeByName, isDamageCard } from "./actions.js";
import { SpriteAnimator, isAfflicted } from "./sprites.js";
import { stockUrl } from "./stock.js";
import { turnAction, performTurn, turnLabel } from "./turns.js";

const VIDEO = /\.(webm|mp4|m4v|ogv)$/i;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function el(tag, cls = "", html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}

/** Read a token bar (bar1 / bar2) in a system-agnostic way. */
function readBar(token, name) {
  try {
    const b = token.getBarAttribute(name);
    if (!b) return null;
    if (b.type === "bar") return { value: Number(b.value) || 0, max: Number(b.max) || 0 };
    if (b.type === "value") return { value: Number(b.value) || 0, max: 0 };
  } catch (e) {
    /* ignore */
  }
  return null;
}

/** How long an action card waits before its sprite plays, to see whether the unit lost HP (it was a hit, not an attack). */
const ACTION_DELAY = 350;

const BAR_FOR = { hp: "bar1", mp: "bar2" };

/**
 * A character's HP / MP / IP (Inventory Points, the item slots) as { value, max }, or null.
 * Fabula Ultima keeps these on the actor (system.resources), which is more reliable than whatever
 * the token bars happen to point at, so they are read from there; other systems use the token bars
 * (HP = bar 1, MP = bar 2) and have no IP.
 */
function readStat(token, key) {
  const bar = BAR_FOR[key] ? readBar(token, BAR_FOR[key]) : null;
  if (isFabulaUltima()) {
    const r = token.actor?.system?.resources?.[key];
    const value = Number(r?.value);
    if (r && typeof r === "object" && Number.isFinite(value)) {
      const max = Number(r.max);
      return { value, max: Number.isFinite(max) && max > 0 ? max : bar?.max ?? 0 };
    }
  }
  return bar;
}

/* ------------------------------------------------------------------ */
/*  Slot layouts (positions are % of the 16:9 stage, sizes are cqh)    */
/* ------------------------------------------------------------------ */

function enemySlots(layout, n) {
  const dq = layout === "dq";
  const region = dq ? { x: 14, y: 13, w: 72, h: 42 } : { x: 4, y: 9, w: 46, h: 56 };
  let rows, cols;
  if (dq) {
    rows = n <= 4 ? 1 : 2;
    cols = Math.ceil(n / rows);
  } else {
    cols = n <= 3 ? 1 : n <= 6 ? 2 : 3;
    rows = Math.ceil(n / cols);
  }
  const size = Math.min(((region.w / cols) * 16) / 9, region.h / rows) * 0.92;
  const cap = dq ? 36 : 34;
  const out = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const inRow = row < rows - 1 ? cols : n - (rows - 1) * cols;
    const stagger = !dq && row % 2 ? 2.5 : 0;
    out.push({
      x: region.x + region.w * ((col + 0.5 + (cols - inRow) / 2) / cols) + stagger,
      y: region.y + region.h * ((row + 0.5) / rows),
      size: Math.min(size, cap)
    });
  }
  return out;
}

function allySlots(n) {
  const spacing = Math.min(15, 54 / Math.max(n, 1));
  const size = Math.min(18, spacing * 1.25);
  return Array.from({ length: n }, (_, i) => ({
    x: 79 + (i - (n - 1) / 2) * 2.2,
    y: 38 + (i - (n - 1) / 2) * spacing,
    size
  }));
}

/** Dragon Quest layout with the lower windows off: party sprites line the bottom. */
function bottomSlots(n) {
  const spacing = Math.min(15, 72 / Math.max(n, 1));
  const size = Math.min(16, spacing * (16 / 9) * 0.9);
  return Array.from({ length: n }, (_, i) => ({
    x: 50 + (i - (n - 1) / 2) * spacing,
    y: 82,
    size
  }));
}

/* ------------------------------------------------------------------ */

export class BattleScreen {
  constructor(scene, data) {
    this.scene = scene;
    this.data = data;
    this.entries = new Map(); // tokenId -> { side, unit, row }
    this.hp = new Map();
    this.hooks = [];
    this.music = null;
    this.victoryShown = false;
    this._sync = foundry.utils.debounce(() => this.sync(), 60);
  }

  /* ----------------------------- lifecycle ----------------------------- */

  async open({ instant = false } = {}) {
    this.build();
    document.body.append(this.root);
    document.body.classList.toggle("jrpg-hide-ui", !!setting("hideFoundryUI"));
    this.fit();
    this.observe();
    this.registerHooks();
    this.sync(true);
    await playIn(this.root, instant ? "none" : this.data.transition);
    if (this.data.state === "victory") {
      this.showVictory({ silent: instant });
    } else {
      this.startMusic();
      if (!instant) this.showIntro();
    }
  }

  async close({ instant = false } = {}) {
    this.setTokensHidden(false);
    this.command?.destroy();
    this.command = null;
    this.unregisterHooks();
    this.stopMusic();
    this.disconnect();
    if (this.root) {
      if (!instant) await playOut(this.root, this.data.transition);
      this.root.remove();
    }
    document.body.classList.remove("jrpg-hide-ui");
    this.fitCanvas(false);
  }

  async update(data) {
    const prev = this.data;
    this.data = data;
    const same = (a, b) => JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
    if (!same(prev.party, data.party) || !same(prev.enemies, data.enemies)) this.rebuild(prev);
    if (data.state === "victory") this.showVictory();
  }

  /** Re-lay-out the stage after the roster changed (reinforcements, removed combatants). */
  rebuild(prev) {
    const before = new Set(this.entries.keys());
    this.entries.clear();
    this.stage.replaceChildren(...this.buildContent());
    this.sync(true);
    this.fit();
    if (this.victoryShown) this.renderVictory();
    const joined = [...this.entries].filter(([id]) => !before.has(id));
    for (const [id, info] of joined) {
      for (const n of [info.unit, info.row]) {
        if (!n) continue;
        n.classList.remove("instant");
        n.classList.add("entering");
      }
    }
    const names = joined
      .filter(([, info]) => info.side === "enemy")
      .map(([id]) => this.scene.tokens.get(id)?.name)
      .filter(Boolean);
    if (names.length && this.data.state !== "victory") this.showMessage(t("JRPGBATTLE.Screen.Joined", { names: names.join(", ") }), 2600);
  }

  /* ------------------------------ building ------------------------------ */

  build() {
    const d = this.data;
    const layout = d.layout === "dq" ? "dq" : "ff";
    const lower = !!setting("showLowerUI");
    const root = el("div", `jrpg-root jrpg-pending jrpg-layout-${layout} jrpg-theme-${layout} jrpg-color-${setting("themeColor")}${setting("tokenBounce") ? "" : " jrpg-no-bounce"}`);
    if (!lower) root.classList.add("jrpg-no-lower");
    if (setting("pixelated")) root.classList.add("jrpg-pixel");
    if (setting("scanlines")) root.classList.add("jrpg-scanlines");
    if (setting("mirrorParty")) root.classList.add("jrpg-mirror");
    root.style.setProperty("--jrpg-font", setting("fontFamily") || "monospace");

    const stage = el("div", "jrpg-stage");
    this.stage = stage;
    stage.append(...this.buildContent());
    const fx = el("div", "jrpg-fx");
    root.append(stage, fx);

    root.addEventListener("click", (ev) => this.onClick(ev));
    root.addEventListener("dblclick", (ev) => this.onDblClick(ev));
    root.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      this.onContext(ev);
    });

    this.root = root;
    this.applyBackdropMode(root);
  }

  /**
   * The "current scene" backdrop: the stage turns see-through and the overlay darkens the canvas
   * underneath. Token artwork is drawn by the canvas, so it is hidden too (optionally), or the
   * characters would appear twice, once as a token and once as a sprite.
   */
  applyBackdropMode(root = this.root) {
    const bd = this.data.backdrop;
    const scene = backdropKind(bd) === "scene";
    root.classList.toggle("jrpg-scene-bd", scene);
    if (scene) root.style.setProperty("--jrpg-dim", String(clamp(Number(bd.dim ?? 0.35), 0, 0.85)));
    else root.style.removeProperty("--jrpg-dim");
    this.setTokensHidden(scene && !!setting("sceneBackdropHideTokens"));
    this.fitCanvas(scene && !!setting("sceneBackdropFit"));
  }

  /**
   * Pans and zooms the canvas so the scene's image fills the whole screen (cover, so a different
   * aspect ratio crops rather than leaves bars), for the "Current Scene" backdrop. The view the
   * player had is put back when the battle ends. It is re-fitted if the window is resized or
   * something else (a turn pan, a click) moves the canvas.
   */
  fitCanvas(on) {
    try {
      if (!globalThis.canvas?.ready) return;
      if (!on) {
        if (this._fitHook !== undefined) Hooks.off("canvasPan", this._fitHook);
        this._fitHook = undefined;
        if (this._fitResize) window.removeEventListener("resize", this._fitResize);
        this._fitResize = null;
        clearTimeout(this._fitTimer);
        if (this._savedView) canvas.pan(this._savedView);
        this._savedView = null;
        return;
      }
      this._savedView ??= { x: canvas.stage.pivot.x, y: canvas.stage.pivot.y, scale: canvas.stage.scale.x };
      const apply = () => {
        const r = canvas.dimensions?.sceneRect;
        if (!r?.width || !r?.height) return;
        const { width, height } = canvas.app.screen;
        const target = { x: r.x + r.width / 2, y: r.y + r.height / 2, scale: Math.max(width / r.width, height / r.height) };
        const cur = canvas.stage;
        const off = Math.abs(cur.pivot.x - target.x) > 1 || Math.abs(cur.pivot.y - target.y) > 1;
        if (off || Math.abs(cur.scale.x - target.scale) > 0.002) canvas.pan(target);
      };
      apply();
      const later = () => {
        clearTimeout(this._fitTimer);
        this._fitTimer = setTimeout(apply, 150);
      };
      this._fitHook ??= Hooks.on("canvasPan", later);
      if (!this._fitResize) {
        this._fitResize = later;
        window.addEventListener("resize", later);
      }
    } catch (err) {
      console.warn(`${MODULE_ID} | could not fit the canvas to the screen`, err);
    }
  }

  setTokensHidden(hidden) {
    const apply = (on) => {
      try {
        if (canvas?.tokens) canvas.tokens.renderable = !on;
        for (const tk of canvas?.tokens?.placeables ?? []) if (tk.mesh) tk.mesh.renderable = !on;
      } catch (err) {
        console.warn(`${MODULE_ID} | could not ${on ? "hide" : "show"} the scene's tokens`, err);
      }
    };
    if (hidden) {
      apply(true);
      // tokens that appear or refresh during the battle are hidden as well
      this._tokenHook ??= Hooks.on("refreshToken", (tk) => {
        if (tk.mesh) tk.mesh.renderable = false;
      });
    } else if (this._tokensWereHidden) {
      apply(false);
    }
    if (!hidden && this._tokenHook !== undefined) {
      Hooks.off("refreshToken", this._tokenHook);
      this._tokenHook = undefined;
    }
    this._tokensWereHidden = hidden;
  }

  /** Backdrop, sprites, windows. Rebuilt whenever the roster changes. */
  buildContent() {
    const d = this.data;
    const layout = d.layout === "dq" ? "dq" : "ff";
    const lower = !!setting("showLowerUI");
    const bd = el("div", "jrpg-backdrop");
    const kind = backdropKind(d.backdrop);
    const img = d.backdrop?.image;
    const stock = kind === "stock" ? stockUrl(d.backdrop?.stock) : null;
    if (kind === "image" && img) bd.style.backgroundImage = `url(${JSON.stringify(route(img))})`;
    else if (stock) bd.style.backgroundImage = stock;
    else bd.classList.add("jrpg-backdrop-default");

    const field = el("div", "jrpg-field");
    const ui = el("div", "jrpg-ui");

    const party = d.party.map((id) => this.scene.tokens.get(id)).filter(Boolean);
    const enemies = d.enemies.map((id) => this.scene.tokens.get(id)).filter(Boolean);

    // enemies
    const eSlots = enemySlots(layout, enemies.length);
    enemies.forEach((tok, i) => {
      const unit = this.makeUnit(tok, "enemy", eSlots[i], i);
      field.append(unit);
      this.entries.set(tok.id, { side: "enemy", unit, row: null });
    });

    // party sprites (FF layout; DQ shows status boxes instead, unless the lower UI is off)
    const aSlots = layout === "ff" ? allySlots(party.length) : bottomSlots(party.length);
    if (layout === "ff" || !lower) {
      party.forEach((tok, i) => {
        const unit = this.makeUnit(tok, "ally", aSlots[i], i);
        field.append(unit);
        this.entries.set(tok.id, { side: "ally", unit, row: null });
      });
    }

    this.message = el("div", "jrpg-window jrpg-message");
    ui.append(this.message);

    if (lower) {
      // enemy name list
      this.enemyList = el("div", "jrpg-window jrpg-enemy-list");

      // party status
      this.partyList = el("div", `jrpg-party-list${layout === "ff" ? " jrpg-window" : ""}`);
      this.partyList.style.setProperty("--rows", Math.min(Math.max(party.length, 1), 4));
      party.forEach((tok) => {
        const row = this.makeRow(tok);
        this.partyList.append(row);
        const existing = this.entries.get(tok.id);
        if (existing) existing.row = row;
        else this.entries.set(tok.id, { side: "ally", unit: null, row });
      });
      ui.append(this.enemyList, this.partyList);
    }

    // victory layer
    this.victory = el("div", "jrpg-victory");

    // GM controls
    if (game.user.isGM) {
      this.gm = el("div", "jrpg-gm");
      this.gm.innerHTML = `
        <button type="button" class="jrpg-btn" data-act="startcombat" hidden><i class="fa-solid fa-play"></i> ${esc(t("JRPGBATTLE.Screen.StartCombatBtn"))}</button>
        <button type="button" class="jrpg-btn" data-act="command"><i class="fa-solid fa-hand-pointer"></i> ${esc(t("JRPGBATTLE.Screen.CommandBtn"))}</button>
        <button type="button" class="jrpg-btn" data-act="endturn" hidden><i class="fa-solid fa-flag-checkered"></i> ${esc(t("JRPGBATTLE.Turn.End"))}</button>
        <button type="button" class="jrpg-btn" data-act="victory"><i class="fa-solid fa-trophy"></i> ${esc(t("JRPGBATTLE.Screen.VictoryBtn"))}</button>
        <button type="button" class="jrpg-btn" data-act="end"><i class="fa-solid fa-person-running"></i> ${esc(t("JRPGBATTLE.Screen.EndBtn"))}</button>`;
      this.gmTurnBtn = this.gm.querySelector('[data-act="endturn"]');
      this.gmStartBtn = this.gm.querySelector('[data-act="startcombat"]');
      ui.append(this.gm);
    }

    // turn order strip (driven by the Foundry combat tracker)
    this.turns = el("div", "jrpg-turns");
    ui.append(this.turns);
    this._turnsHTML = null;

    // command menu (Token Action HUD); keeps its state across roster rebuilds
    if (!this.command) this.command = new CommandMenu(this);
    ui.append(this.command.mount());

    this.field = field;
    return [bd, field, ui, this.victory];
  }

  makeUnit(token, side, slot, index) {
    const unit = el("div", `jrpg-unit jrpg-${side}`);
    unit.dataset.token = token.id;
    unit.style.left = `${slot.x}%`;
    unit.style.top = `${slot.y}%`;
    const f = clamp(Math.max(token.width ?? 1, token.height ?? 1), 0.5, 3) ** 0.85;
    unit.style.setProperty("--size", `${(slot.size * f).toFixed(2)}cqh`);
    unit.style.setProperty("--delay", `${((index * 0.37) % 1).toFixed(2)}s`);
    unit.style.zIndex = Math.round(slot.y * 10);

    const spr = el("div", "jrpg-sprite");
    const src = token.texture?.src || token.actor?.img;
    if (src && VIDEO.test(src)) {
      const v = document.createElement("video");
      v.src = route(src);
      v.autoplay = v.loop = v.muted = true;
      v.playsInline = true;
      spr.append(v);
    } else if (src) {
      const i = document.createElement("img");
      i.src = route(src);
      i.draggable = false;
      spr.append(i);
    }
    const hand = el("div", "jrpg-hand", "☛");
    unit.append(spr, hand, el("div", "jrpg-status"));
    unit._anim = new SpriteAnimator(token, spr, unit);
    return unit;
  }

  makeRow(token) {
    const row = el("div", "jrpg-row");
    row.dataset.token = token.id;
    const src = token.texture?.src && !VIDEO.test(token.texture.src) ? token.texture.src : token.actor?.img;
    row.innerHTML = `
      <span class="jrpg-hand">▶</span>
      <span class="jrpg-portrait">${src ? `<img draggable="false" src="${esc(route(src))}">` : ""}</span>
      <span class="jrpg-name"><span class="jrpg-nm"></span><span class="jrpg-status"></span><button type="button" class="jrpg-turnbtn" data-act="turn" data-token="${esc(token.id)}" hidden></button></span>
      <span class="jrpg-hp"><b></b><i></i><em></em></span>
      <span class="jrpg-mp"></span>
      <span class="jrpg-ip"></span>`;
    row.querySelector(".jrpg-nm").textContent = token.name;
    return row;
  }

  /* ------------------------------- layout ------------------------------- */

  /** Fit a 16:9 stage into the space not covered by the sidebar / hotbar. */
  fit() {
    if (!this.stage) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let right = 0;
    let bottom = 0;
    const sb = document.getElementById("sidebar");
    if (sb) {
      const r = sb.getBoundingClientRect();
      if (r.width > 0 && r.left > vw * 0.4 && r.left < vw) right = vw - r.left;
    }
    const hb = document.getElementById("hotbar");
    if (hb) {
      const r = hb.getBoundingClientRect();
      if (r.height > 0 && r.top > vh * 0.6) bottom = vh - r.top;
    }
    const w = Math.max(100, vw - right);
    const h = Math.max(100, vh - bottom);
    const sw = Math.min(w, (h * 16) / 9);
    const sh = (sw * 9) / 16;
    Object.assign(this.stage.style, {
      width: `${sw}px`,
      height: `${sh}px`,
      left: `${(w - sw) / 2}px`,
      top: `${(h - sh) / 2}px`
    });
  }

  observe() {
    this._onResize = () => this.fit();
    window.addEventListener("resize", this._onResize);
    try {
      this._ro = new ResizeObserver(() => this.fit());
      for (const sel of ["#sidebar", "#hotbar"]) {
        const n = document.querySelector(sel);
        if (n) this._ro.observe(n);
      }
    } catch (e) {
      /* ignore */
    }
  }

  disconnect() {
    if (this._onResize) window.removeEventListener("resize", this._onResize);
    this._ro?.disconnect();
  }

  /* -------------------------------- hooks -------------------------------- */

  registerHooks() {
    const names = [
      "updateToken", "deleteToken", "updateActor",
      "createActiveEffect", "updateActiveEffect", "deleteActiveEffect",
      "createCombat", "updateCombat", "deleteCombat", "createCombatant", "updateCombatant", "deleteCombatant",
      "targetToken"
    ];
    for (const n of names) this.hooks.push([n, Hooks.on(n, () => this._sync())]);
    this.hooks.push(["createChatMessage", Hooks.on("createChatMessage", (m) => this.onChatMessage(m))]);
    this._chatClick = (ev) => this.onChatClick(ev);
    document.addEventListener("click", this._chatClick, true);
  }

  /**
   * What a character just did (a chat card from an item, skill, spell, guard...): its sprite plays
   * the matching animation and its name is announced at the top of the screen.
   */
  onChatMessage(msg) {
    if (this.data?.state === "victory" || msg.visible === false) return;
    const speaker = msg.speaker ?? {};
    let id = speaker.token && this.entries.has(speaker.token) ? speaker.token : null;
    if (!id && speaker.actor) id = [...this.entries.keys()].find((k) => this.scene.tokens.get(k)?.actorId === speaker.actor) ?? null;
    const token = id ? this.scene.tokens.get(id) : null;
    if (!token || (token.hidden && !game.user.isGM)) return;
    const info = actionInfo(msg);
    if (!info) return;
    const now = Date.now();
    const entry = this.entries.get(id);

    // The card that applies damage is often posted under the target's name and still carries the
    // attacker's item, which must not make the target attack. Damage is detected the same way as the
    // flash and shake (HP going down), and that is the only thing that makes a unit play "take damage".
    // So the action sprite waits a moment, and is dropped if the unit lost HP around that time.
    const damageCard = isDamageCard(msg);
    // a roll and its damage card usually carry the same name; handle it once
    const repeat = this._lastAction?.name === info.name && this._lastAction.id === id && now - this._lastAction.at < 2000;
    this._lastAction = { name: info.name, id, at: now };

    // the card does not always say what kind of item it is: ask the character's sheet
    const full = { ...info, type: info.type ?? itemTypeByName(token.actor, info.name), text: msg.content };
    const event = eventFor(full);
    if (event && !damageCard && !repeat) {
      setTimeout(() => {
        const e = this.entries.get(id);
        const justHit = !!e?.hitAt && e.hitAt >= now - 2500;
        // visible with the browser console's "Verbose" level on
        console.debug(`${MODULE_ID} | action`, { name: full.name, itemType: full.type, event, played: !justHit, lostHp: justHit });
        if (!justHit) e?.unit?._anim?.play(event);
      }, ACTION_DELAY);
    } else {
      console.debug(`${MODULE_ID} | action`, { name: full.name, itemType: full.type, event, played: false, damageCard, repeat });
    }

    // the announcement is shown once per name, whoever the card is posted under
    const bannerRepeat = this._lastBanner?.name === info.name && now - this._lastBanner.at < 2000;
    if (setting("showActions") && !damageCard && !bannerRepeat) {
      this._lastBanner = { name: info.name, at: now };
      this.showMessage(info.name, 2200);
    }
  }

  /**
   * Chat card buttons (apply damage, apply effect, heal...) in many systems act on the *selected*
   * tokens. The command menu has to keep the acting character selected, so those buttons would
   * hit the attacker. While one is being clicked, the selection the system reads is swapped for
   * the tokens targeted on this screen. It runs before the button's own handler and is undone a
   * moment later; nothing is actually selected or deselected.
   */
  onChatClick(ev) {
    if (!setting("chatUsesTargets")) return;
    const el = ev.target;
    if (!el?.closest?.(".chat-message") || !el.closest("button, a, [data-action]")) return;
    const targets = [...(game.user.targets ?? [])];
    const layer = globalThis.canvas?.tokens;
    if (!targets.length || !layer) return;
    clearTimeout(this._chatSwap);
    Object.defineProperty(layer, "controlled", { configurable: true, get: () => targets });
    this._chatSwap = setTimeout(() => delete layer.controlled, 600);
  }

  unregisterHooks() {
    if (this._chatClick) document.removeEventListener("click", this._chatClick, true);
    this._chatClick = null;
    if (this._chatSwap) {
      clearTimeout(this._chatSwap);
      delete globalThis.canvas?.tokens?.controlled;
    }
    for (const [n, id] of this.hooks) Hooks.off(n, id);
    this.hooks = [];
  }

  /* ------------------------------- syncing ------------------------------- */

  isDefeated(token) {
    const c = game.combat?.combatants?.find((x) => x.tokenId === token.id);
    if (c?.isDefeated) return true;
    const dead = CONFIG.specialStatusEffects?.DEFEATED;
    if (dead && token.actor?.statuses?.has(dead)) return true;
    const hp = readStat(token, "hp");
    return !!(hp && hp.max > 0 && hp.value <= 0);
  }

  sync(initial = false) {
    if (!this.root) return;
    const combat = game.combat;
    const combatHere = !!combat && (combat.scene?.id ?? this.scene.id) === this.scene.id;
    const inCombat = combatHere && combat.started;
    const activeId = inCombat ? combat.combatant?.tokenId ?? null : null;
    const hideNames = setting("hideEnemyNames") && !game.user.isGM;
    this._turnCombat = inCombat ? combat : null;

    const groups = new Map();
    let enemiesTotal = 0;
    let enemiesDown = 0;

    for (const [id, info] of this.entries) {
      const token = this.scene.tokens.get(id);
      const nodes = [info.unit, info.row].filter(Boolean);
      if (!token) {
        nodes.forEach((n) => n.classList.add("is-gone"));
        continue;
      }
      const hidden = !!token.hidden;
      const visible = !hidden || game.user.isGM;
      const defeated = this.isDefeated(token);
      const hp = readStat(token, "hp");
      const mp = readStat(token, "mp");
      const targeted = !!token.object?.targeted?.size;

      for (const n of nodes) {
        n.classList.toggle("is-gone", !visible);
        n.classList.toggle("is-secret", hidden && visible);
        n.classList.toggle("is-defeated", defeated);
        n.classList.toggle("is-active", activeId === id);
        n.classList.toggle("is-targeted", targeted);
        if (initial) n.classList.add("instant");
      }

      this.setStatus(info, token);
      info.unit?._anim?.setState({
        dead: defeated,
        victory: this.victoryShown && info.side === "ally",
        afflicted: !defeated && isAfflicted(token.actor),
        // Fabula Ultima's "Crisis": at half HP or less (the game also marks it with a status)
        crisis: !defeated && ((hp?.max > 0 && hp.value <= hp.max / 2) || !!token.actor?.statuses?.has?.("crisis")),
        active: activeId === id
      });

      // damage / healing numbers
      const cur = hp?.value;
      const prev = this.hp.get(id);
      if (!initial && cur !== undefined && prev !== undefined && cur !== prev) this.pop(info, cur - prev);
      this.hp.set(id, cur);

      if (info.side === "enemy") {
        enemiesTotal++;
        if (defeated) enemiesDown++;
        else if (visible) {
          const name = hideNames ? "???" : token.name;
          groups.set(name, (groups.get(name) ?? 0) + 1);
        }
      }

      if (info.row) this.updateRow(info.row, hp, mp, defeated, token);
    }

    // enemy list window
    if (this.enemyList) {
      this.enemyList.innerHTML = [...groups]
        .map(([n, c]) => `<div>${esc(n)}${c > 1 ? ` <small>×${c}</small>` : ""}</div>`)
        .join("");
    }

    this.gm?.querySelector('[data-act="victory"]')?.classList.toggle("pulse", enemiesTotal > 0 && enemiesDown === enemiesTotal);

    this._groups = groups;

    this.updateTurns(combatHere ? combat : null, activeId);
    this.announce(inCombat ? combat : null, activeId, initial);
    this.updateGmTurn();
    this.command?.onTurn(activeId);
    this.command?.refreshTarget();
  }

  /** The status effect icons (conditions, buffs, timed effects) a token currently shows, as HTML. */
  statusHtml(token) {
    const actor = token.actor;
    if (!actor) return "";
    const dead = CONFIG.specialStatusEffects?.DEFEATED;
    const effects = actor.temporaryEffects ?? [...actor.effects].filter((e) => !e.disabled);
    const seen = new Set();
    let html = "";
    for (const e of effects) {
      if (e.disabled || e.isSuppressed) continue;
      if (dead && e.statuses?.has?.(dead)) continue;
      const src = e.img ?? e.icon;
      if (!src) continue;
      const name = e.name ?? e.label ?? "";
      const key = `${src}|${name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      html += `<img draggable="false" src="${esc(route(src))}" title="${esc(name)}" alt="">`;
    }
    return html;
  }

  /** Puts a token's status icons on its sprite and its party row (only touching the DOM when they change). */
  setStatus(info, token) {
    const html = this.statusHtml(token);
    for (const n of [info.unit, info.row]) {
      const box = n?.querySelector(".jrpg-status");
      if (box && box._html !== html) {
        box.innerHTML = html;
        box._html = html;
      }
    }
  }

  /** Turn order strip: starts at the current combatant, like an ATB queue. */
  updateTurns(combat, activeId) {
    if (!this.turns) return;
    if (!combat || !setting("showTurnOrder")) {
      if (this._turnsHTML !== "") this.turns.innerHTML = "";
      this._turnsHTML = "";
      return;
    }
    const isGM = game.user.isGM;
    const hideNames = setting("hideEnemyNames") && !isGM;
    let turns = [...combat.turns];
    if (combat.started && combat.turn > 0) turns = turns.slice(combat.turn).concat(turns.slice(0, combat.turn));

    const items = [];
    for (const c of turns) {
      const info = this.entries.get(c.tokenId);
      const token = this.scene.tokens.get(c.tokenId);
      if (!info || !token) continue;
      if (!isGM && (c.hidden || token.hidden) && !c.isOwner) continue;
      const mystery = hideNames && info.side === "enemy";
      const src = token.texture?.src && !VIDEO.test(token.texture.src) ? token.texture.src : token.actor?.img;
      const cls = [
        "jrpg-turn", info.side,
        c.tokenId === activeId ? "active" : "",
        this.isDefeated(token) ? "ko" : ""
      ].join(" ").trim();
      const init = isGM && c.initiative !== null && c.initiative !== undefined ? `<b>${esc(Math.round(c.initiative * 100) / 100)}</b>` : "";
      items.push(
        `<div class="${cls}" data-token="${esc(token.id)}" title="${esc(mystery ? "???" : token.name)}">` +
          (src && !mystery ? `<img draggable="false" src="${esc(route(src))}">` : `<span class="q">?</span>`) +
          init + `</div>`
      );
      if (items.length >= 9) break;
    }
    const round = combat.started ? `<div class="jrpg-round">${esc(t("JRPGBATTLE.Screen.Round", { n: combat.round }))}</div>` : "";
    const html = items.length ? round + items.join("") : "";
    if (html !== this._turnsHTML) {
      this._turnsHTML = html;
      this.turns.innerHTML = html;
    }
  }

  /** "Name's turn" / "Round N" banners when the tracker advances. */
  announce(combat, activeId, initial) {
    const round = combat?.round ?? null;
    if (initial || !setting("announceTurns")) {
      this._activeId = activeId;
      this._round = round;
      return;
    }
    const turnChanged = activeId && activeId !== this._activeId;
    const roundChanged = round !== null && this._round !== null && round !== this._round;
    this._activeId = activeId;
    this._round = round;
    if (this.data.state === "victory" || (!turnChanged && !roundChanged)) return;
    const token = activeId ? this.scene.tokens.get(activeId) : null;
    if (token && (!token.hidden || game.user.isGM)) {
      const enemy = this.entries.get(activeId)?.side === "enemy";
      const name = enemy && setting("hideEnemyNames") && !game.user.isGM ? "???" : token.name;
      const text = t("JRPGBATTLE.Screen.Turn", { name });
      this.showMessage(roundChanged ? `${t("JRPGBATTLE.Screen.Round", { n: round })} · ${text}` : text, 1800);
    } else if (roundChanged) {
      this.showMessage(t("JRPGBATTLE.Screen.Round", { n: round }), 1800);
    }
  }

  updateRow(row, hp, mp, defeated, token) {
    row.querySelector(".jrpg-nm").textContent = token.name;
    this.updateTurnButton(row.querySelector(".jrpg-turnbtn"), token);
    const b = row.querySelector(".jrpg-hp b");
    const sep = row.querySelector(".jrpg-hp i");
    const m = row.querySelector(".jrpg-hp em");
    b.textContent = hp ? hp.value : "";
    sep.textContent = hp?.max ? "/" : "";
    m.textContent = hp?.max ? hp.max : "";
    row.querySelector(".jrpg-mp").textContent = mp ? `${mp.value}${mp.max ? `/${mp.max}` : ""}` : "";
    const ip = readStat(token, "ip");
    row.querySelector(".jrpg-ip").textContent = ip ? `${ip.value}${ip.max ? `/${ip.max}` : ""}` : "";
    row.classList.toggle("has-ip", !!ip);
    const pct = hp?.max ? clamp(hp.value / hp.max, 0, 1) : 1;
    row.style.setProperty("--p", pct);
    row.classList.toggle("is-low", !defeated && hp?.max > 0 && pct <= 0.25);
    row.classList.toggle("is-ko", defeated);
  }

  pop(info, delta) {
    const host = info.unit ?? info.row;
    if (!host || !delta) return;
    const p = el("div", `jrpg-pop ${delta < 0 ? "dmg" : "heal"}`);
    p.textContent = Math.abs(Math.round(delta * 100) / 100);
    host.append(p);
    p.addEventListener("animationend", () => p.remove());
    if (delta < 0) {
      info.hitAt = Date.now();
      info.unit?._anim?.play("hit");
      host.classList.add("is-hit");
      setTimeout(() => host.classList.remove("is-hit"), 450);
    }
  }

  /* ------------------------------ messages ------------------------------ */

  showIntro() {
    const names = [...(this._groups ?? [])].map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join(", ");
    if (!names) return;
    this.showMessage(t("JRPGBATTLE.Screen.Appeared", { names }), 3200);
  }

  showMessage(text, ms = 2500) {
    this.message.textContent = text;
    this.message.classList.add("show");
    clearTimeout(this._msgTimer);
    this._msgTimer = setTimeout(() => this.message.classList.remove("show"), ms);
  }

  /* ------------------------------- victory ------------------------------- */

  showVictory({ silent = false } = {}) {
    if (this.victoryShown) {
      this.renderVictory();
      return;
    }
    this.victoryShown = true;
    this.stopMusic();
    this.root.classList.add("is-victory");
    this._sync(); // party members switch to their victory sprite
    this.renderVictory();
    if (!silent) this.playFanfare();
  }

  renderVictory() {
    const letters = [...t("JRPGBATTLE.Screen.Victory")]
      .map((c, i) => `<span style="--i:${i}">${c === " " ? "&nbsp;" : esc(c)}</span>`)
      .join("");
    const rewards = (this.data.rewards ?? "").trim();
    this.victory.innerHTML = `
      <h1>${letters}</h1>
      ${rewards ? `<div class="jrpg-window jrpg-rewards"></div>` : ""}
      ${game.user.isGM ? `<button type="button" class="jrpg-btn" data-act="end"><i class="fa-solid fa-forward"></i> ${esc(t("JRPGBATTLE.Screen.Continue"))}</button>` : ""}`;
    const box = this.victory.querySelector(".jrpg-rewards");
    if (box) box.textContent = rewards;
  }

  async playFanfare() {
    const src = setting("victorySound");
    if (!src || !setting("playMusic")) return;
    try {
      this.fanfare = await foundry.audio.AudioHelper.play({ src, volume: this.volume(0.8), loop: false, autoplay: true }, false);
    } catch (e) {
      console.warn(`${MODULE_ID} | could not play victory sound`, e);
    }
  }

  /* -------------------------------- music -------------------------------- */

  volume(base = 0.5) {
    let v = base;
    try {
      v *= foundry.audio.AudioHelper.inputToVolume(game.settings.get("core", "globalAmbientVolume"));
    } catch (e) {
      /* ignore */
    }
    return v;
  }

  async startMusic() {
    const { music, volume } = this.data.backdrop ?? {};
    if (!music || !setting("playMusic")) return;
    try {
      this.music = await foundry.audio.AudioHelper.play({ src: music, volume: this.volume(volume ?? 0.5), loop: true, autoplay: true }, false);
    } catch (e) {
      console.warn(`${MODULE_ID} | could not play battle music`, e);
    }
  }

  stopMusic() {
    for (const key of ["music", "fanfare"]) {
      const s = this[key];
      if (!s) continue;
      this[key] = null;
      try {
        s.fade(0, { duration: 700 }).then(() => s.stop()).catch(() => s.stop());
      } catch (e) {
        try { s.stop(); } catch (e2) { /* ignore */ }
      }
    }
  }

  /* ------------------------------ interaction ------------------------------ */

  onClick(ev) {
    const btn = ev.target.closest("[data-act]");
    if (btn) {
      const api = game.modules.get(MODULE_ID)?.api;
      if (btn.dataset.act === "victory") api?.victory();
      if (btn.dataset.act === "end") api?.end();
      if (btn.dataset.act === "startcombat") this.startCombat();
      if (btn.dataset.act === "command") this.openActiveCommand();
      if (btn.dataset.act === "turn") this.doTurn(btn.dataset.token);
      if (btn.dataset.act === "endturn") this.endCurrentTurn();
      return;
    }
    const node = ev.target.closest("[data-token]");
    if (!node) return;
    const id = node.dataset.token;
    const info = this.entries.get(id);
    const obj = this.scene.tokens.get(id)?.object;
    if (!info || !obj) return;
    // Ctrl / Cmd + click selects a token you own (what a plain click on a party member used to do).
    if ((ev.ctrlKey || ev.metaKey) && obj.isOwner) return void obj.control({ releaseOthers: !ev.shiftKey });
    // A plain click targets, whichever side the token is on, so buffs, heals and attacks can go to anyone
    // (including yourself). Shift adds to the current targets; clicking a target again clears it.
    obj.setTarget(!obj.targeted.has(game.user), { releaseOthers: !ev.shiftKey });
  }

  /** Right-click a sprite, status row or turn portrait to open the command menu for it. */
  onContext(ev) {
    if (ev.target.closest(".jrpg-cmd")) return;
    const node = ev.target.closest("[data-token]");
    if (!node) return;
    if (canCommand(this.scene.tokens.get(node.dataset.token))) this.command?.open(node.dataset.token);
  }

  /** The combatant of a token in the running combat, or undefined. */
  combatantFor(tokenId) {
    return this._turnCombat?.combatants.find((c) => c.tokenId === tokenId);
  }

  /** Shows, labels or hides one turn button according to what that character can do right now. */
  updateTurnButton(btn, token) {
    if (!btn) return;
    const action = turnAction(this._turnCombat, this.combatantFor(token.id));
    btn.hidden = !action;
    btn.dataset.turn = action?.kind ?? "";
    btn.textContent = action ? turnLabel(action.kind, true) : "";
    btn.classList.toggle("is-end", action?.kind === "end");
    btn.classList.toggle("is-ooo", action?.kind === "ooo");
  }

  /**
   * Starts the combat (round 1) for this battle. The battle screen adds the combatants when it opens
   * but the Foundry combat itself still has to be started before turns work. If there is no combat
   * yet, one is made with everyone on the screen.
   */
  async startCombat() {
    if (!game.user.isGM) return;
    let combat = game.combat?.scene?.id === this.scene.id ? game.combat : null;
    if (!combat) {
      combat = await getDocumentClass("Combat").create({ scene: this.scene.id, active: true });
      const data = [...this.entries.keys()]
        .filter((id) => this.scene.tokens.get(id))
        .map((id) => ({ tokenId: id, sceneId: this.scene.id, actorId: this.scene.tokens.get(id).actorId }));
      if (data.length) await combat.createEmbeddedDocuments("Combatant", data);
    }
    if (!combat.started) await combat.startCombat();
  }

  /** The GM bar's End Turn button appears while a turn is running. */
  updateGmTurn() {
    if (this.gmStartBtn) {
      const combat = game.combat;
      const here = !!combat && (combat.scene?.id ?? this.scene.id) === this.scene.id;
      this.gmStartBtn.hidden = here && combat.started;
    }
    const btn = this.gmTurnBtn;
    if (!btn) return;
    const current = this._turnCombat?.combatant;
    btn.hidden = turnAction(this._turnCombat, current)?.kind !== "end";
  }

  /** Starts or ends a character's turn, whichever button it currently has. */
  async doTurn(tokenId) {
    const combatant = this.combatantFor(tokenId);
    const action = turnAction(this._turnCombat, combatant);
    if (!action) return false;
    return performTurn(this._turnCombat, combatant, action.kind);
  }

  endCurrentTurn() {
    const current = this._turnCombat?.combatant;
    return current ? this.doTurn(current.tokenId) : undefined;
  }

  /** Opens the command menu for whoever's turn it is (GM button, API, macros). */
  openActiveCommand() {
    const id = game.combat?.combatant?.tokenId;
    if (!id || !this.entries.has(id)) return ui.notifications.info(t("JRPGBATTLE.Command.NoActive"));
    return this.command?.open(id);
  }

  onDblClick(ev) {
    if (ev.target.closest("[data-act], .jrpg-cmd")) return;
    const node = ev.target.closest("[data-token]");
    if (!node) return;
    const actor = this.scene.tokens.get(node.dataset.token)?.actor;
    if (actor?.isOwner) actor.sheet?.render(true);
  }
}
