import { setting, t, esc } from "./const.js";
import { turnAction, turnLabel } from "./turns.js";

/* ------------------------------------------------------------------ */
/*  Command menu                                                        */
/*                                                                      */
/*  A classic JRPG command window (Attack / Skill / Spell / Items ...)  */
/*  for whoever is acting. It does not know any game system itself: it  */
/*  reads the menu that Token Action HUD builds for the selected token  */
/*  and hands your choice back to Token Action HUD to run, so every     */
/*  action behaves exactly like the HUD's own button. Fabula Ultima is  */
/*  supported through "Token Action HUD for Fabula Ultima"; any other   */
/*  system with a Token Action HUD module works the same way.           */
/* ------------------------------------------------------------------ */

export const TAH_CORE = "token-action-hud-core";
export const TAH_FU = "token-action-hud-fu";
export const FU_SYSTEM = "projectfu";

const isActive = (id) => !!game.modules.get(id)?.active;
export const isFabulaUltima = () => game.system?.id === FU_SYSTEM;
export const hudManager = () => game.tokenActionHud?.hudManager ?? null;

/** Why the menu cannot be used right now (a key of JRPGBATTLE.Command.Blocked), or null. */
export function commandBlocker() {
  if (!setting("commandMenu")) return "Off";
  if (!isActive(TAH_CORE)) return "NoHud";
  if (isFabulaUltima() && !isActive(TAH_FU)) return "NoFuHud";
  if (!hudManager()) return "NotReady";
  return null;
}

/** HTML from the HUD (names, tooltips) reduced to plain text. */
export function plain(html) {
  if (html === null || html === undefined) return "";
  const doc = new DOMParser().parseFromString(String(html), "text/html");
  return (doc.body?.textContent ?? "").replace(/\s+/g, " ").trim();
}

/* ----------------------- reading the HUD's menu ----------------------- */

function actionRow(a) {
  return {
    kind: "action",
    id: a.id,
    name: plain(a.name) || plain(a.listName) || String(a.id),
    value: a.encodedValue ?? "",
    info: [a.info1, a.info2, a.info3].map((i) => plain(i?.text)).filter(Boolean).join(" "),
    help: plain(a.tooltip?.content ?? a.tooltip),
    on: /\bactive\b/.test(a.cssClass ?? "")
  };
}

/** One category flattened to a list of rows: actions, with sub-group names as headings. */
function flatten(group, depth) {
  const rows = [];
  for (const a of group.actions ?? []) if (a.selected !== false) rows.push(actionRow(a));
  const subs = [...(group.groups?.lists ?? []), ...(group.groups?.tabs ?? [])];
  for (const sub of subs) {
    const inner = flatten(sub, depth + 1);
    if (!inner.some((r) => r.kind === "action")) continue;
    rows.push({ kind: "head", name: plain(sub.name), depth });
    rows.push(...inner);
  }
  return rows;
}

/** The HUD's top-level groups as categories; groups with nothing to pick are left out. */
export function readMenu(hud) {
  const categories = [];
  for (const group of hud?.groups ?? []) {
    const rows = flatten(group, 0);
    if (!rows.some((r) => r.kind === "action")) continue;
    categories.push({ id: String(group.nestId ?? group.id), name: plain(group.name) || String(group.id), rows });
  }
  return categories;
}

/** The HUD built for this token, or null while it is still building. */
function builtFor(tokenId) {
  const hud = hudManager()?.hud;
  return hud && hud.tokenId === tokenId ? hud : null;
}

/** Resolves with the HUD for a token once Token Action HUD has built it (or null on timeout). */
export function whenHudReady(tokenId, timeout = 2500) {
  return new Promise((resolve) => {
    const now = builtFor(tokenId);
    if (now && !game.tokenActionHud?.isUpdating) return resolve(now);
    let done = false;
    let timer;
    let id;
    const finish = (hud) => {
      if (done) return;
      done = true;
      Hooks.off("tokenActionHudCoreHudUpdated", id);
      clearTimeout(timer);
      resolve(hud);
    };
    id = Hooks.on("tokenActionHudCoreHudUpdated", () => {
      const hud = builtFor(tokenId);
      if (hud) finish(hud);
    });
    timer = setTimeout(() => finish(builtFor(tokenId)), timeout);
  });
}

/* ----------------------------- who acts ----------------------------- */

/** May this user pick actions for this token at all? */
export function canCommand(token) {
  const actor = token?.actor;
  return !!actor && (game.user.isGM || actor.testUserPermission(game.user, "OWNER"));
}

/**
 * Should the menu open by itself for this token's turn? Players get it for their own characters;
 * the GM gets it for everyone else (NPCs, and characters whose player is not connected).
 */
export function shouldActFor(token) {
  const actor = token?.actor;
  if (!actor) return false;
  if (game.user.isGM) return !game.users.some((u) => u.active && !u.isGM && actor.testUserPermission(u, "OWNER"));
  return actor.testUserPermission(game.user, "OWNER");
}

/* ------------------------------ the window ------------------------------ */

export class CommandMenu {
  constructor(screen) {
    this.screen = screen;
    this.el = null;
    this.isOpen = false;
    this.loading = false;
    this.categories = [];
    this.state = { tokenId: null, view: "categories", catId: null, cursor: 0 };
    this.lastActive = undefined;
    this._hook = null;
    this._key = null;
  }

  /** The window element; created once and moved into each rebuilt stage. */
  mount() {
    if (!this.el) this.build();
    document.body.classList.toggle("jrpg-hide-tah", !!setting("hideActionHud") && !commandBlocker());
    return this.el;
  }

  build() {
    const el = document.createElement("div");
    el.className = "jrpg-window jrpg-cmd";
    el.addEventListener("click", (ev) => this.onClick(ev));
    el.addEventListener("contextmenu", (ev) => this.onContext(ev));
    el.addEventListener("mouseover", (ev) => this.onOver(ev));
    this.el = el;
    this._hook = Hooks.on("tokenActionHudCoreHudUpdated", () => this.onHudUpdated());
    this._key = (ev) => this.onKey(ev);
    document.addEventListener("keydown", this._key, true);
  }

  destroy() {
    if (this._hook !== null) Hooks.off("tokenActionHudCoreHudUpdated", this._hook);
    if (this._key) document.removeEventListener("keydown", this._key, true);
    this._hook = this._key = null;
    this.isOpen = false;
    this.el?.remove();
    document.body.classList.remove("jrpg-hide-tah");
    this.screen.root?.classList.remove("cmd-open");
  }

  /* ------------------------------- opening ------------------------------- */

  /** Called on every battle sync with the combatant whose turn it is. */
  onTurn(activeId) {
    if (activeId === this.lastActive) return;
    this.lastActive = activeId;
    if (this.screen.data?.state === "victory") return this.close();
    if (!activeId || !setting("commandAutoOpen")) {
      if (!activeId) this.close();
      return;
    }
    const token = this.screen.scene.tokens.get(activeId);
    if (shouldActFor(token)) this.open(activeId, { auto: true });
    else this.close();
  }

  /** Opens the menu for a token; resolves true once it is showing the token's actions. */
  async open(tokenId, { auto = false } = {}) {
    const blocker = commandBlocker();
    if (blocker) {
      if (!auto) ui.notifications.info(t(`JRPGBATTLE.Command.Blocked.${blocker}`));
      return false;
    }
    const token = this.screen.scene.tokens.get(tokenId);
    if (!canCommand(token)) {
      if (!auto) ui.notifications.warn(t("JRPGBATTLE.Command.NotYours"));
      return false;
    }

    this.state = { tokenId, view: "categories", catId: null, cursor: 0 };
    this.categories = [];
    this.loading = true;
    this.isOpen = true;
    this.render();

    // Token Action HUD builds its menu for the controlled token. With several tokens selected it builds
    // one combined menu instead, so the acting token must be the only one selected.
    const obj = token.object;
    const alone = (globalThis.canvas?.tokens?.controlled?.length ?? 1) === 1;
    if (obj && (!obj.controlled || !alone)) obj.control({ releaseOthers: true });
    else if (!builtFor(tokenId)) game.tokenActionHud?.update?.();

    const hud = await whenHudReady(tokenId);
    if (!this.isOpen || this.state.tokenId !== tokenId) return false;
    this.loading = false;
    this.setHud(hud);
    return true;
  }

  close() {
    if (!this.isOpen && !this.el?.classList.contains("open")) return;
    this.isOpen = false;
    this.loading = false;
    this.render();
  }

  setHud(hud) {
    this.categories = readMenu(hud);
    const cat = this.currentCategory();
    if (this.state.view === "items" && !cat) this.state.view = "categories";
    this.state.cursor = this.clampCursor(this.state.cursor);
    this.render();
  }

  /** Token Action HUD rebuilt (an action was used, stats changed...): refresh in place. */
  onHudUpdated() {
    if (!this.isOpen || !this.state.tokenId) return;
    const hud = builtFor(this.state.tokenId);
    if (hud) this.setHud(hud);
  }

  /* ---------------------------- navigation ---------------------------- */

  currentCategory() {
    return this.categories.find((c) => c.id === this.state.catId) ?? null;
  }

  rows() {
    if (this.state.view === "items") return this.currentCategory()?.rows ?? [];
    return this.categories.map((c) => ({ kind: "cat", id: c.id, name: c.name }));
  }

  selectable(rows = this.rows()) {
    return rows.map((r, i) => (r.kind === "head" ? -1 : i)).filter((i) => i >= 0);
  }

  clampCursor(i) {
    const list = this.selectable();
    if (!list.length) return 0;
    return list.includes(i) ? i : list[0];
  }

  move(delta) {
    const list = this.selectable();
    if (!list.length) return;
    const at = list.indexOf(this.state.cursor);
    const next = list[(at + delta + list.length) % list.length];
    this.setCursor(next);
  }

  setCursor(i) {
    this.state.cursor = i;
    const rows = this.rows();
    this.el?.querySelectorAll?.("[data-i]").forEach((n) => n.classList.toggle("is-cursor", Number(n.dataset.i) === i));
    const help = this.el?.querySelector?.(".jrpg-cmd-help");
    if (help) help.textContent = rows[i]?.help ?? "";
    this.el?.querySelector?.(".is-cursor")?.scrollIntoView?.({ block: "nearest" });
  }

  enterCategory(id) {
    this.state.view = "items";
    this.state.catId = id;
    this.state.cursor = this.clampCursor(0);
    this.render();
  }

  back() {
    if (this.state.view === "items") {
      const index = this.categories.findIndex((c) => c.id === this.state.catId);
      this.state.view = "categories";
      this.state.cursor = Math.max(0, index);
      this.render();
    } else this.close();
  }

  /** Enter / the pointer key: open the category or use the action under the cursor. */
  activate() {
    const rows = this.rows();
    const row = rows[this.state.cursor];
    if (!row) return;
    if (row.kind === "cat") this.enterCategory(row.id);
    else if (row.kind === "action") this.el?.querySelector?.(`[data-i="${this.state.cursor}"]`)?.click?.();
  }

  /* ------------------------------ using one ------------------------------ */

  /** Hands the clicked button to Token Action HUD, which runs it through the system's own handler. */
  run(event) {
    const hm = hudManager();
    if (!hm) return;
    hm.handleHudEvent("clickAction", event);
    const after = setting("commandAfterAction");
    if (after === "close") this.close();
    else if (after === "menu") {
      this.state.view = "categories";
      this.state.cursor = Math.max(0, this.categories.findIndex((c) => c.id === this.state.catId));
      this.render();
    }
  }

  /* ------------------------------- events ------------------------------- */

  onClick(ev) {
    const cmd = ev.target.closest("[data-cmd]")?.dataset.cmd;
    if (cmd === "close") return this.close();
    if (cmd === "turn") return this.screen.doTurn(this.state.tokenId);
    if (cmd === "back") return this.back();
    const cat = ev.target.closest("[data-cat]");
    if (cat) return this.enterCategory(cat.dataset.cat);
    if (ev.target.closest('[data-part="actionButton"]')) this.run(ev);
  }

  /** Right-click on an action behaves like Token Action HUD's own right-click (usually: open the item). */
  onContext(ev) {
    ev.preventDefault();
    ev.stopPropagation();
    if (ev.target.closest('[data-part="actionButton"]')) hudManager()?.handleHudEvent("clickAction", ev);
  }

  onOver(ev) {
    const row = ev.target.closest("[data-i]");
    if (row) this.setCursor(Number(row.dataset.i));
  }

  onKey(ev) {
    if (!this.isOpen || !setting("commandKeyboard")) return;
    if (ev.ctrlKey || ev.altKey || ev.metaKey) return;
    const focus = document.activeElement;
    // Leave typing and dialogs alone; only react when nothing else has the focus.
    if (focus && focus !== document.body && !this.screen.root?.contains(focus)) return;
    if (ev.target?.closest?.("input, textarea, select, [contenteditable='true']")) return;

    switch (ev.key) {
      case "ArrowDown": this.move(1); break;
      case "ArrowUp": this.move(-1); break;
      case "Enter":
      case "ArrowRight": this.activate(); break;
      case "Escape":
      case "Backspace":
      case "ArrowLeft": this.back(); break;
      default: return;
    }
    ev.preventDefault();
    ev.stopPropagation();
  }

  /* ------------------------------ rendering ------------------------------ */

  targetsLabel() {
    const hide = setting("hideEnemyNames") && !game.user.isGM;
    const names = [...(game.user.targets ?? [])].map((tk) => (hide && this.screen.entries?.get(tk.id)?.side === "enemy" ? "???" : tk.name ?? tk.document?.name ?? "?"));
    return names.length ? t("JRPGBATTLE.Command.Target", { names: names.join(", ") }) : t("JRPGBATTLE.Command.NoTarget");
  }

  /** The Start / End Turn button this character has right now, or null. */
  currentTurnAction() {
    const combat = this.screen._turnCombat;
    return combat && this.state.tokenId ? turnAction(combat, this.screen.combatantFor?.(this.state.tokenId)) : null;
  }

  /** The window's footer: the current target, and the character's turn button. */
  footHtml() {
    const action = this.currentTurnAction();
    const turn = action ? `<button type="button" class="jrpg-cmd-turn is-${action.kind}" data-cmd="turn">${esc(turnLabel(action.kind))}</button>` : "";
    return `<span class="jrpg-cmd-target">${esc(this.targetsLabel())}</span>${turn}`;
  }

  /** Called on every battle update (targets, turns), so the footer stays current without a full re-render. */
  refreshTarget() {
    const foot = this.el?.querySelector?.(".jrpg-cmd-foot");
    if (foot && this.isOpen) foot.innerHTML = this.footHtml();
  }

  render() {
    const el = this.el;
    if (!el) return;
    el.classList.toggle("open", this.isOpen);
    this.screen.root?.classList.toggle("cmd-open", this.isOpen);
    if (!this.isOpen) {
      el.innerHTML = "";
      return;
    }

    const token = this.screen.scene.tokens.get(this.state.tokenId);
    const cat = this.state.view === "items" ? this.currentCategory() : null;
    const rows = this.rows();
    const who = esc(token?.name ?? "");

    let body;
    if (this.loading) body = `<div class="jrpg-cmd-empty">…</div>`;
    else if (!rows.length) body = `<div class="jrpg-cmd-empty">${esc(t("JRPGBATTLE.Command.Empty"))}</div>`;
    else {
      body = rows
        .map((r, i) => {
          const cursor = i === this.state.cursor ? " is-cursor" : "";
          if (r.kind === "head") return `<div class="jrpg-cmd-head" style="--d:${r.depth}">${esc(r.name)}</div>`;
          if (r.kind === "cat") {
            return `<button type="button" class="jrpg-cmd-item${cursor}" data-cat="${esc(r.id)}" data-i="${i}">` +
              `<span class="jrpg-cmd-hand">▶</span><span class="jrpg-cmd-name">${esc(r.name)}</span><span class="jrpg-cmd-info">›</span></button>`;
          }
          // The attributes below are what Token Action HUD reads to find and run the action.
          return `<button type="button" class="jrpg-cmd-item tah-action-button${cursor}${r.on ? " is-on" : ""}" ` +
            `data-part="actionButton" data-action-id="${esc(r.id)}" value="${esc(r.value)}" data-i="${i}">` +
            `<span class="jrpg-cmd-hand">▶</span><span class="jrpg-cmd-name">${esc(r.name)}</span><span class="jrpg-cmd-info">${esc(r.info)}</span></button>`;
        })
        .join("");
    }

    const crumb = cat ? ` <span class="jrpg-cmd-crumb">▸ ${esc(cat.name)}</span>` : "";
    const back = cat ? `<button type="button" class="jrpg-cmd-x" data-cmd="back" aria-label="${esc(t("JRPGBATTLE.Command.Back"))}">◀</button>` : "";
    el.innerHTML =
      `<div class="jrpg-cmd-title"><span class="jrpg-cmd-who">${who}${crumb}</span>${back}` +
      `<button type="button" class="jrpg-cmd-x" data-cmd="close" aria-label="${esc(t("JRPGBATTLE.Command.Close"))}">✕</button></div>` +
      `<div class="jrpg-cmd-list">${body}</div>` +
      `<div class="jrpg-cmd-help">${esc(rows[this.state.cursor]?.help ?? "")}</div>` +
      `<div class="jrpg-cmd-foot">${this.footHtml()}</div>`;
    el.querySelector(".is-cursor")?.scrollIntoView?.({ block: "nearest" });
  }
}
