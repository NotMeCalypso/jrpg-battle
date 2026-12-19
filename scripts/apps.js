import { MODULE_ID, t, esc, route, getBackdrops, allBackdrops, backdropKind } from "./const.js";
import { STOCK_KEYS, stockUrl } from "./stock.js";
import { getSetup, saveSetup, autoRoster, startBattle, endBattle, victoryBattle, getActive, addToBattle } from "./manager.js";

const { ApplicationV2 } = foundry.applications.api;

function openFilePicker(type, current, callback) {
  const FP = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
  new FP({ type, current: current || "", callback }).render({ force: true });
}

function toFragment(html) {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  return tpl.content;
}

/* ================================================================== */
/*  Backdrop configuration (opened from module settings)               */
/* ================================================================== */

function bdAdd() {
  this.items.push({ id: foundry.utils.randomID(), name: t("JRPGBATTLE.Backdrop.NewName"), kind: "image", image: "", music: "", volume: 0.5 });
  this.render();
}
function bdRemove(event, target) {
  this.items.splice(Number(target.dataset.index), 1);
  this.render();
}
function bdPickImage(event, target) {
  const i = Number(target.dataset.index);
  openFilePicker("image", this.items[i].image, (path) => {
    this.items[i].image = path;
    this.render();
  });
}
function bdPickMusic(event, target) {
  const i = Number(target.dataset.index);
  openFilePicker("audio", this.items[i].music, (path) => {
    this.items[i].music = path;
    this.render();
  });
}
async function bdSave() {
  const clean = this.items
    .filter((b) => b.name?.trim() || b.image)
    .map((b) => ({ ...b, name: b.name?.trim() || "Backdrop", volume: Number(b.volume) || 0.5 }));
  await game.settings.set(MODULE_ID, "backdrops", clean);
  ui.notifications.info(t("JRPGBATTLE.Backdrop.Saved"));
  this.close();
}

export class BackdropConfig extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "jrpg-battle-backdrops",
    classes: ["jrpg-app"],
    tag: "div",
    window: { title: "JRPGBATTLE.Backdrop.Title", icon: "fa-solid fa-image", resizable: true },
    position: { width: 640, height: "auto" },
    actions: { add: bdAdd, remove: bdRemove, pickImage: bdPickImage, pickMusic: bdPickMusic, save: bdSave }
  };

  constructor(options = {}) {
    super(options);
    this.items = getBackdrops();
  }

  async _renderHTML() {
    const rows = this.items
      .map((b, i) => {
        const kind = backdropKind(b);
        const stock = b.stock ?? "plains";
        const bg = kind === "stock" ? `stock:${stock}` : kind;
        const opt = (value, label) => `<option value="${esc(value)}"${bg === value ? " selected" : ""}>${esc(label)}</option>`;
        const choices = [
          opt("image", t("JRPGBATTLE.Backdrop.KindImage")),
          ...STOCK_KEYS.map((k) => opt(`stock:${k}`, t(`JRPGBATTLE.Backdrop.Stock.${k}`))),
          opt("scene", t("JRPGBATTLE.Backdrop.Scene"))
        ].join("");
        const dim = Number(b.dim ?? 0.35);
        const swatch =
          kind === "stock"
            ? stock === "plains"
              ? `<div class="jrpg-bd-swatch jrpg-backdrop-default"></div>`
              : `<div class="jrpg-bd-swatch" style="${esc(`background-image:${stockUrl(stock)}`)}"></div>`
            : "";
        const imageLines =
          kind === "image"
            ? `<div class="jrpg-bd-line">
          <label>${esc(t("JRPGBATTLE.Backdrop.Image"))}</label>
          <input type="text" data-f="image" value="${esc(b.image)}">
          <button type="button" data-action="pickImage" data-index="${i}"><i class="fa-solid fa-file-import"></i></button>
        </div>
        ${b.image ? `<img class="jrpg-bd-preview" src="${esc(route(b.image))}">` : ""}`
            : "";
        const dimLine =
          kind === "scene"
            ? `<div class="jrpg-bd-line">
          <label>${esc(t("JRPGBATTLE.Backdrop.Dim"))}</label>
          <input type="range" data-f="dim" min="0" max="0.8" step="0.05" value="${dim}">
          <output>${dim.toFixed(2)}</output>
        </div>
        <p class="notes">${esc(t("JRPGBATTLE.Backdrop.SceneHint"))}</p>`
            : "";
        return `
      <div class="jrpg-bd-row" data-index="${i}">
        <div class="jrpg-bd-line">
          <input type="text" data-f="name" value="${esc(b.name)}" placeholder="${esc(t("JRPGBATTLE.Backdrop.Name"))}">
          <button type="button" data-action="remove" data-index="${i}" title="${esc(t("JRPGBATTLE.Backdrop.Remove"))}"><i class="fa-solid fa-trash"></i></button>
        </div>
        <div class="jrpg-bd-line">
          <label>${esc(t("JRPGBATTLE.Backdrop.Background"))}</label>
          <select data-f="bg">${choices}</select>
        </div>
        ${imageLines}
        ${dimLine}
        ${swatch}
        <div class="jrpg-bd-line">
          <label>${esc(t("JRPGBATTLE.Backdrop.Music"))}</label>
          <input type="text" data-f="music" value="${esc(b.music)}">
          <button type="button" data-action="pickMusic" data-index="${i}"><i class="fa-solid fa-music"></i></button>
        </div>
        <div class="jrpg-bd-line">
          <label>${esc(t("JRPGBATTLE.Backdrop.Volume"))}</label>
          <input type="range" data-f="volume" min="0" max="1" step="0.05" value="${Number(b.volume ?? 0.5)}">
          <output>${Number(b.volume ?? 0.5).toFixed(2)}</output>
        </div>
      </div>`;
      })
      .join("");
    return toFragment(`
      <div class="jrpg-bd-config">
        <p class="notes">${esc(t("JRPGBATTLE.Backdrop.Hint"))}</p>
        ${rows || `<p class="notes">${esc(t("JRPGBATTLE.Backdrop.Empty"))}</p>`}
        <footer class="jrpg-footer">
          <button type="button" data-action="add"><i class="fa-solid fa-plus"></i> ${esc(t("JRPGBATTLE.Backdrop.Add"))}</button>
          <button type="button" class="bright" data-action="save"><i class="fa-solid fa-floppy-disk"></i> ${esc(t("JRPGBATTLE.Backdrop.Save"))}</button>
        </footer>
      </div>`);
  }

  _replaceHTML(result, content) {
    content.replaceChildren(result);
  }

  _onRender() {
    this.element.querySelectorAll("[data-f]").forEach((input) => {
      input.addEventListener("input", (ev) => {
        const row = ev.target.closest(".jrpg-bd-row");
        const item = this.items[Number(row.dataset.index)];
        const f = ev.target.dataset.f;
        if (f === "bg") {
          const [kind, stock] = String(ev.target.value).split(":");
          item.kind = kind;
          if (stock) item.stock = stock;
          return this.render();
        }
        const numeric = f === "volume" || f === "dim";
        item[f] = numeric ? Number(ev.target.value) : ev.target.value;
        if (numeric) row.querySelector(`[data-f="${f}"] + output`).textContent = Number(ev.target.value).toFixed(2);
      });
    });
  }
}

/* ================================================================== */
/*  Battle setup (per scene)                                           */
/* ================================================================== */

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const VIDEO = /\.(webm|mp4|m4v|ogv)$/i;

/** The backdrop picker: the ones you made first, then the built-in stock scenes and the current scene. */
function backdropOptions(list, selected) {
  const mine = new Set(getBackdrops().map((b) => b.id));
  const option = (b) => `<option value="${esc(b.id)}"${b.id === selected ? " selected" : ""}>${esc(b.name)}</option>`;
  const group = (label, items) => (items.length ? `<optgroup label="${esc(label)}">${items.map(option).join("")}</optgroup>` : "");
  return group(t("JRPGBATTLE.Backdrop.GroupCustom"), list.filter((b) => mine.has(b.id))) + group(t("JRPGBATTLE.Backdrop.GroupBuiltIn"), list.filter((b) => !mine.has(b.id)));
}

function selectedTokenIds() {
  return (canvas.tokens?.controlled ?? []).map((tk) => tk.document.id);
}

/** Add selected canvas tokens to a list. */
function addTo(listName) {
  const ids = selectedTokenIds();
  if (!ids.length) return ui.notifications.warn(t("JRPGBATTLE.Warn.NoSelection"));
  const other = listName === "party" ? "enemies" : "party";
  this.setup[other] = this.setup[other].filter((e) => !(e.t === "token" && ids.includes(e.id)));
  for (const id of ids) this.addEntry(listName, { t: "token", id }, false);
  this.render();
}
const addParty = function () { addTo.call(this, "party"); };
const addEnemies = function () { addTo.call(this, "enemies"); };

function addActor(event, target) {
  this.addEntry(target.dataset.list, { t: "actor", id: target.dataset.id, qty: 1 });
}
function addPCs() {
  const have = new Set(this.setup.party.filter((e) => e.t === "actor").map((e) => e.id));
  const onMap = new Set([...canvas.scene.tokens].map((tk) => tk.actorId));
  let added = 0;
  for (const a of game.actors) {
    if (!a.hasPlayerOwner || have.has(a.id)) continue;
    // skip actors whose token is already on this scene and already listed
    if (onMap.has(a.id) && this.setup.party.some((e) => e.t === "token" && canvas.scene.tokens.get(e.id)?.actorId === a.id)) continue;
    this.setup.party.push({ t: "actor", id: a.id, qty: 1 });
    added++;
  }
  if (!added) ui.notifications.info(t("JRPGBATTLE.Setup.NoMorePCs"));
  this.render();
}

function move(event, target) {
  const list = this.setup[target.dataset.list];
  const i = Number(target.dataset.index);
  const j = i + Number(target.dataset.dir);
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  this.render();
}
function drop(event, target) {
  this.setup[target.dataset.list].splice(Number(target.dataset.index), 1);
  this.render();
}
function auto() {
  const r = autoRoster(canvas.scene);
  this.setup.party = r.party;
  this.setup.enemies = r.enemies;
  this.render();
}
async function save() {
  await saveSetup(canvas.scene, this.setup);
  ui.notifications.info(t("JRPGBATTLE.Setup.Saved"));
}
async function start() {
  await saveSetup(canvas.scene, this.setup);
  const ok = await startBattle({ ...this.setup });
  if (ok) this.close();
}
async function end() {
  await endBattle();
  this.render();
}
async function victory() {
  await victoryBattle();
  this.render();
}

export class BattleSetup extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "jrpg-battle-setup",
    classes: ["jrpg-app"],
    tag: "div",
    window: { title: "JRPGBATTLE.Setup.Title", icon: "fa-solid fa-dragon", resizable: true },
    position: { width: 600, height: "auto" },
    actions: { addParty, addEnemies, addActor, addPCs, move, drop, auto, save, start, end, victory }
  };

  constructor(options = {}) {
    super(options);
    this.setup = getSetup(canvas.scene);
    this.filter = { text: "", mode: "all" };
  }

  /** Add an entry. Actors already in the list bump their quantity (enemies) or are ignored (party). */
  addEntry(listName, entry, render = true) {
    const arr = this.setup[listName];
    if (!arr) return;
    if (entry.t === "token") {
      if (arr.some((e) => e.t === "token" && e.id === entry.id)) return;
      arr.push(entry);
    } else {
      const existing = arr.find((e) => e.t === "actor" && e.id === entry.id);
      if (existing) {
        if (listName === "enemies") existing.qty = clamp((existing.qty ?? 1) + 1, 1, 20);
      } else arr.push({ t: "actor", id: entry.id, qty: 1 });
    }
    if (render) this.render();
  }

  /** Name / image / source for a roster entry. */
  entryInfo(e) {
    if (e.t === "token") {
      const tok = canvas.scene.tokens.get(e.id);
      if (!tok) return null;
      const src = VIDEO.test(tok.texture?.src ?? "") ? tok.actor?.img : tok.texture?.src;
      return { name: tok.name, img: src, kind: "token" };
    }
    const a = game.actors.get(e.id);
    if (!a) return null;
    const proto = a.prototypeToken?.texture?.src;
    return { name: a.name, img: proto && !VIDEO.test(proto) ? proto : a.img, kind: "actor" };
  }

  entryRow(list, e, index, length) {
    const info = this.entryInfo(e);
    if (!info) return "";
    const qty =
      list === "enemies" && e.t === "actor"
        ? `<input type="number" class="jrpg-qty" min="1" max="20" value="${e.qty ?? 1}" data-list="${list}" data-index="${index}" title="${esc(t("JRPGBATTLE.Setup.Qty"))}">`
        : "";
    const badge =
      info.kind === "token"
        ? `<i class="fa-solid fa-location-dot" title="${esc(t("JRPGBATTLE.Setup.OnMap"))}"></i>`
        : `<i class="fa-solid fa-user-plus" title="${esc(t("JRPGBATTLE.Setup.NewToken"))}"></i>`;
    return `
      <li class="jrpg-tok">
        ${info.img ? `<img src="${esc(route(info.img))}">` : `<span class="jrpg-tok-ph"></span>`}
        <span class="jrpg-tok-name">${esc(info.name)}</span>
        ${qty}
        <span class="jrpg-tok-badge">${badge}</span>
        <a data-action="move" data-list="${list}" data-index="${index}" data-dir="-1" class="${index === 0 ? "disabled" : ""}"><i class="fa-solid fa-chevron-up"></i></a>
        <a data-action="move" data-list="${list}" data-index="${index}" data-dir="1" class="${index === length - 1 ? "disabled" : ""}"><i class="fa-solid fa-chevron-down"></i></a>
        <a data-action="drop" data-list="${list}" data-index="${index}"><i class="fa-solid fa-xmark"></i></a>
      </li>`;
  }

  async _renderHTML() {
    const s = this.setup;
    const opt = (value, label, current) => `<option value="${esc(value)}" ${value === current ? "selected" : ""}>${esc(label)}</option>`;
    const backdrops = allBackdrops();
    const selectedBackdrop = backdrops.some((b) => b.id === s.backdropId) ? s.backdropId : backdrops[0].id;
    s.backdropId = selectedBackdrop;
    const active = getActive();

    const list = (key, label, addTokens, extra = "") => `
      <section class="jrpg-list" data-list="${key}">
        <header><h3>${esc(t(label))} <small>(${s[key].length})</small></h3>
          <div class="jrpg-list-actions">${extra}
            <button type="button" data-action="${addTokens}"><i class="fa-solid fa-arrow-pointer"></i> ${esc(t("JRPGBATTLE.Setup.AddSelected"))}</button>
          </div>
        </header>
        <ol>${s[key].map((e, i) => this.entryRow(key, e, i, s[key].length)).join("") || `<li class="notes">${esc(t("JRPGBATTLE.Setup.Empty"))}</li>`}</ol>
      </section>`;

    const actors = game.actors.contents
      .filter((a) => a.visible)
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 500);
    const actorRows = actors
      .map((a) => {
        const proto = a.prototypeToken?.texture?.src;
        const img = proto && !VIDEO.test(proto) ? proto : a.img;
        return `
        <li class="jrpg-actor" data-name="${esc(a.name.toLowerCase())}" data-pc="${a.hasPlayerOwner ? 1 : 0}">
          ${img ? `<img src="${esc(route(img))}">` : `<span class="jrpg-tok-ph"></span>`}
          <span class="jrpg-tok-name">${esc(a.name)}</span>
          <button type="button" data-action="addActor" data-list="party" data-id="${a.id}">${esc(t("JRPGBATTLE.Setup.ToParty"))}</button>
          <button type="button" data-action="addActor" data-list="enemies" data-id="${a.id}">${esc(t("JRPGBATTLE.Setup.ToEnemies"))}</button>
        </li>`;
      })
      .join("");

    return toFragment(`
      <div class="jrpg-setup">
        <div class="jrpg-opts">
          <label>${esc(t("JRPGBATTLE.Setup.Backdrop"))}
            <select data-field="backdropId">${backdropOptions(backdrops, selectedBackdrop)}</select></label>
          <label>${esc(t("JRPGBATTLE.Setup.Layout"))}
            <select data-field="layout">${opt("ff", t("JRPGBATTLE.Layout.ff"), s.layout)}${opt("dq", t("JRPGBATTLE.Layout.dq"), s.layout)}${opt("ff1", t("JRPGBATTLE.Layout.ff1"), s.layout)}${opt("grid", t("JRPGBATTLE.Layout.grid"), s.layout)}${opt("hex", t("JRPGBATTLE.Layout.hex"), s.layout)}</select></label>
          <label class="jrpg-gridopts"${s.layout === "grid" || s.layout === "hex" ? "" : " hidden"}>${esc(t("JRPGBATTLE.Setup.Grid"))}
            <span class="jrpg-gridnums">
              <input type="number" data-num="gridCols" min="3" max="16" step="1" value="${esc(s.gridCols)}"> ${esc(t("JRPGBATTLE.Setup.GridCols"))}
              <input type="number" data-num="gridRows" min="2" max="10" step="1" value="${esc(s.gridRows)}"> ${esc(t("JRPGBATTLE.Setup.GridRows"))}
            </span>
            <small class="notes">${esc(t("JRPGBATTLE.Setup.GridHexHint"))}</small></label>
          <label>${esc(t("JRPGBATTLE.Setup.Transition"))}
            <select data-field="transition">${["random", "flash", "swirl", "mosaic"].map((k) => opt(k, t(`JRPGBATTLE.Transition.${k}`), s.transition)).join("")}</select></label>
        </div>

        ${list("party", "JRPGBATTLE.Setup.Party", "addParty", `<button type="button" data-action="addPCs"><i class="fa-solid fa-users"></i> ${esc(t("JRPGBATTLE.Setup.AddPCs"))}</button>`)}
        ${list("enemies", "JRPGBATTLE.Setup.Enemies", "addEnemies")}

        <section class="jrpg-browser">
          <header><h3>${esc(t("JRPGBATTLE.Setup.Browser"))}</h3>
            <div class="jrpg-list-actions">
              <input type="search" data-browser-text value="${esc(this.filter.text)}" placeholder="${esc(t("JRPGBATTLE.Setup.Filter"))}">
              <select data-browser-mode>
                ${opt("all", t("JRPGBATTLE.Setup.FilterAll"), this.filter.mode)}
                ${opt("pc", t("JRPGBATTLE.Setup.FilterPC"), this.filter.mode)}
                ${opt("npc", t("JRPGBATTLE.Setup.FilterNPC"), this.filter.mode)}
              </select>
            </div>
          </header>
          <p class="notes">${esc(t("JRPGBATTLE.Setup.DropHint"))}</p>
          <ul class="jrpg-actor-list">${actorRows || `<li class="notes">${esc(t("JRPGBATTLE.Setup.NoActors"))}</li>`}</ul>
        </section>

        <footer class="jrpg-footer">
          <button type="button" data-action="auto"><i class="fa-solid fa-wand-magic-sparkles"></i> ${esc(t("JRPGBATTLE.Setup.Auto"))}</button>
          <button type="button" data-action="save"><i class="fa-solid fa-floppy-disk"></i> ${esc(t("JRPGBATTLE.Setup.Save"))}</button>
          ${
            active
              ? `<button type="button" data-action="victory"><i class="fa-solid fa-trophy"></i> ${esc(t("JRPGBATTLE.Screen.VictoryBtn"))}</button>
                 <button type="button" data-action="end"><i class="fa-solid fa-stop"></i> ${esc(t("JRPGBATTLE.Setup.End"))}</button>`
              : `<button type="button" class="bright" data-action="start"><i class="fa-solid fa-play"></i> ${esc(t("JRPGBATTLE.Setup.Start"))}</button>`
          }
        </footer>
      </div>`);
  }

  _replaceHTML(result, content) {
    content.replaceChildren(result);
  }

  _onRender() {
    const root = this.element;

    root.querySelectorAll("select[data-field]").forEach((sel) =>
      sel.addEventListener("change", (ev) => {
        this.setup[ev.target.dataset.field] = ev.target.value;
        if (ev.target.dataset.field === "layout") root.querySelector(".jrpg-gridopts")?.toggleAttribute("hidden", ev.target.value !== "grid" && ev.target.value !== "hex");
      })
    );

    root.querySelectorAll("input[data-num]").forEach((input) =>
      input.addEventListener("change", (ev) => {
        const f = ev.target.dataset.num;
        const [lo, hi] = f === "gridCols" ? [3, 16] : [2, 10];
        this.setup[f] = clamp(parseInt(ev.target.value) || lo, lo, hi);
        ev.target.value = this.setup[f];
      })
    );

    root.querySelectorAll(".jrpg-qty").forEach((input) =>
      input.addEventListener("change", (ev) => {
        const entry = this.setup[ev.target.dataset.list][Number(ev.target.dataset.index)];
        if (!entry) return;
        entry.qty = clamp(parseInt(ev.target.value) || 1, 1, 20);
        ev.target.value = entry.qty;
      })
    );

    // actor browser filtering (DOM only, so typing never loses focus)
    const text = root.querySelector("[data-browser-text]");
    const mode = root.querySelector("[data-browser-mode]");
    const apply = () => {
      this.filter.text = text.value;
      this.filter.mode = mode.value;
      const q = text.value.trim().toLowerCase();
      root.querySelectorAll(".jrpg-actor").forEach((li) => {
        const okText = !q || li.dataset.name.includes(q);
        const okMode = mode.value === "all" || (mode.value === "pc") === (li.dataset.pc === "1");
        li.hidden = !(okText && okMode);
      });
    };
    text.addEventListener("input", apply);
    mode.addEventListener("change", apply);
    apply();

    // drag actors / tokens from the sidebar or canvas onto a list
    root.querySelectorAll(".jrpg-list[data-list]").forEach((sec) => {
      sec.addEventListener("dragover", (ev) => {
        ev.preventDefault();
        sec.classList.add("drag");
      });
      sec.addEventListener("dragleave", () => sec.classList.remove("drag"));
      sec.addEventListener("drop", (ev) => {
        ev.preventDefault();
        sec.classList.remove("drag");
        this.onDropData(ev, sec.dataset.list);
      });
    });
  }

  async onDropData(ev, listName) {
    let data;
    try {
      data = JSON.parse(ev.dataTransfer.getData("text/plain"));
    } catch (e) {
      return;
    }
    if (!data?.uuid) return;
    const doc = await fromUuid(data.uuid);
    if (!doc) return;
    if (doc.documentName === "Actor") {
      if (doc.pack) return ui.notifications.warn(t("JRPGBATTLE.Warn.Compendium"));
      this.addEntry(listName, { t: "actor", id: doc.id });
    } else if (doc.documentName === "Token" && doc.parent?.id === canvas.scene.id) {
      this.addEntry(listName, { t: "token", id: doc.id });
    }
  }
}

/* ================================================================== */
/*  Add combatants to a battle that is already running (GM)            */
/* ================================================================== */

async function addNow(entries, side) {
  const ids = await addToBattle(entries, side);
  if (ids.length) {
    const names = ids.map((id) => canvas.scene.tokens.get(id)?.name).filter(Boolean).join(", ");
    ui.notifications.info(t("JRPGBATTLE.Add.Added", { names, side: t(side === "party" ? "JRPGBATTLE.Add.ToParty" : "JRPGBATTLE.Add.ToEnemies") }));
  } else if (getActive()) ui.notifications.info(t("JRPGBATTLE.Add.AlreadyIn"));
  return ids;
}
async function addActorTo(event, target) {
  const side = target.dataset.side;
  const qty = side === "enemies" ? clamp(parseInt(this.qty) || 1, 1, 20) : 1;
  await addNow([{ t: "actor", id: target.dataset.id, qty }], side);
  this.render();
}
async function addTokenTo(event, target) {
  await addNow([{ t: "token", id: target.dataset.id }], target.dataset.side);
  this.render();
}
async function addSelectedTo(event, target) {
  const entries = canvas.tokens.controlled.map((tk) => ({ t: "token", id: tk.id }));
  if (!entries.length) return ui.notifications.info(t("JRPGBATTLE.Add.NoneSelected"));
  await addNow(entries, target.dataset.side);
  this.render();
}

export class AddCombatants extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "jrpg-battle-add",
    classes: ["jrpg-app"],
    tag: "div",
    window: { title: "JRPGBATTLE.Add.Title", icon: "fa-solid fa-user-plus", resizable: true },
    position: { width: 460, height: 560 },
    actions: { addActorTo, addTokenTo, addSelectedTo }
  };

  constructor(options = {}) {
    super(options);
    this.filter = { text: "", mode: "all" };
    this.qty = 1;
  }

  async _renderHTML() {
    const active = getActive();
    if (!active || active.state !== "battle") return toFragment(`<div class="jrpg-setup"><p class="notes">${esc(t("JRPGBATTLE.Add.NoBattle"))}</p></div>`);
    const opt = (value, label, current) => `<option value="${esc(value)}" ${value === current ? "selected" : ""}>${esc(label)}</option>`;
    const both = (kind, id) => `
      <button type="button" data-action="${kind}" data-side="party" data-id="${esc(id)}">${esc(t("JRPGBATTLE.Setup.ToParty"))}</button>
      <button type="button" data-action="${kind}" data-side="enemies" data-id="${esc(id)}">${esc(t("JRPGBATTLE.Setup.ToEnemies"))}</button>`;

    const actors = game.actors.contents
      .filter((a) => a.visible)
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 500)
      .map((a) => {
        const proto = a.prototypeToken?.texture?.src;
        const img = proto && !VIDEO.test(proto) ? proto : a.img;
        return `<li class="jrpg-actor" data-name="${esc(a.name.toLowerCase())}" data-pc="${a.hasPlayerOwner ? 1 : 0}">
          ${img ? `<img src="${esc(route(img))}">` : `<span class="jrpg-tok-ph"></span>`}
          <span class="jrpg-tok-name">${esc(a.name)}</span>${both("addActorTo", a.id)}</li>`;
      })
      .join("");

    const there = new Set([...(active.party ?? []), ...(active.enemies ?? [])]);
    const tokens = canvas.scene.tokens.contents
      .filter((tk) => !there.has(tk.id) && !tk.getFlag(MODULE_ID, "temp"))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((tk) => {
        const src = tk.texture?.src && !VIDEO.test(tk.texture.src) ? tk.texture.src : tk.actor?.img;
        return `<li class="jrpg-actor">
          ${src ? `<img src="${esc(route(src))}">` : `<span class="jrpg-tok-ph"></span>`}
          <span class="jrpg-tok-name">${esc(tk.name)}</span>${both("addTokenTo", tk.id)}</li>`;
      })
      .join("");

    return toFragment(`
      <div class="jrpg-setup">
        <p class="notes">${esc(t("JRPGBATTLE.Add.Hint"))}</p>
        <section class="jrpg-browser">
          <header><h3>${esc(t("JRPGBATTLE.Add.SelectedTitle"))}</h3>
            <div class="jrpg-list-actions">
              <button type="button" data-action="addSelectedTo" data-side="party"><i class="fa-solid fa-arrow-pointer"></i> ${esc(t("JRPGBATTLE.Setup.ToParty"))}</button>
              <button type="button" data-action="addSelectedTo" data-side="enemies"><i class="fa-solid fa-arrow-pointer"></i> ${esc(t("JRPGBATTLE.Setup.ToEnemies"))}</button>
            </div>
          </header>
        </section>
        <section class="jrpg-browser">
          <header><h3>${esc(t("JRPGBATTLE.Add.Actors"))}</h3>
            <div class="jrpg-list-actions">
              <label title="${esc(t("JRPGBATTLE.Setup.Qty"))}">${esc(t("JRPGBATTLE.Add.Qty"))} <input type="number" class="jrpg-addqty" min="1" max="20" value="${esc(this.qty)}" style="width:3.5em"></label>
              <input type="search" data-browser-text value="${esc(this.filter.text)}" placeholder="${esc(t("JRPGBATTLE.Setup.Filter"))}">
              <select data-browser-mode>
                ${opt("all", t("JRPGBATTLE.Setup.FilterAll"), this.filter.mode)}
                ${opt("pc", t("JRPGBATTLE.Setup.FilterPC"), this.filter.mode)}
                ${opt("npc", t("JRPGBATTLE.Setup.FilterNPC"), this.filter.mode)}
              </select>
            </div>
          </header>
          <ul class="jrpg-actor-list">${actors}</ul>
        </section>
        <section class="jrpg-browser">
          <header><h3>${esc(t("JRPGBATTLE.Add.Tokens"))}</h3></header>
          <ul class="jrpg-actor-list">${tokens || `<li class="notes">${esc(t("JRPGBATTLE.Add.NoTokens"))}</li>`}</ul>
        </section>
      </div>`);
  }

  _replaceHTML(result, content) {
    content.replaceChildren(result);
  }

  _onRender() {
    const root = this.element;
    const apply = () => {
      const text = this.filter.text.trim().toLowerCase();
      root.querySelectorAll(".jrpg-actor[data-name]").forEach((li) => {
        const okText = !text || li.dataset.name.includes(text);
        const okMode = this.filter.mode === "all" || (this.filter.mode === "pc") === (li.dataset.pc === "1");
        li.hidden = !(okText && okMode);
      });
    };
    root.querySelector("[data-browser-text]")?.addEventListener("input", (ev) => {
      this.filter.text = ev.target.value;
      apply();
    });
    root.querySelector("[data-browser-mode]")?.addEventListener("change", (ev) => {
      this.filter.mode = ev.target.value;
      apply();
    });
    root.querySelector(".jrpg-addqty")?.addEventListener("change", (ev) => {
      this.qty = clamp(parseInt(ev.target.value) || 1, 1, 20);
      ev.target.value = this.qty;
    });
    apply();
  }
}
