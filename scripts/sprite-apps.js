import { t, esc, route } from "./const.js";
import { EVENTS, LOOPING, ONE_SHOT, newSprite, getSprites, setSprites, usable, createSprite, imageSize, detectGrid } from "./sprites.js";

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

const NUMERIC = new Set(["frameW", "frameH", "cols", "rows", "fps", "duration"]);
/** Grid fields that depend on each other (and on the size of the image). */
const GRID = new Set(["frameW", "frameH", "cols", "rows"]);
const round2 = (n) => Math.round(n * 100) / 100;

/* ================================================================== */
/*  Sprite editor for one actor                                         */
/* ================================================================== */

function spPick(event, target) {
  const ev = target.dataset.ev;
  openFilePicker("imagevideo", this.cfg[ev]?.src, async (path) => {
    this.cfg[ev].src = path;
    if (this.cfg[ev].type === "sheet") await this.autoDetect(ev, true);
    this.render();
  });
}
async function spDetect(event, target) {
  const ev = target.dataset.ev;
  await this.autoDetect(ev, true, true);
  await this.render();
  this.preview(ev);
}
function spToggle(event, target) {
  const ev = target.dataset.ev;
  if (this.collapsed.has(ev)) this.collapsed.delete(ev);
  else this.collapsed.add(ev);
  this.applyCollapse();
}
function spCollapseAll() {
  this.collapsed = new Set(EVENTS);
  this.applyCollapse();
}
function spExpandAll() {
  this.collapsed = new Set();
  this.applyCollapse();
}
async function spSelAll(event, target) {
  const ev = target.dataset.ev;
  const c = this.cfg[ev];
  c.sel = Array.from({ length: c.cols * c.rows }, (_, i) => i);
  await this.render();
  this.preview(ev);
}
async function spSelNone(event, target) {
  const ev = target.dataset.ev;
  this.cfg[ev].sel = [];
  await this.render();
  this.preview(ev);
}
async function spPreview(event, target) {
  await this.preview(target.dataset.ev);
}
async function spSave() {
  const out = {};
  for (const ev of EVENTS) {
    const c = this.cfg[ev];
    if (!c?.src) continue;
    const entry = { type: c.type, src: c.src };
    if (c.type === "sheet") {
      entry.frameW = Number(c.frameW) || 64;
      entry.frameH = Number(c.frameH) || 64;
      entry.cols = Math.max(1, Math.floor(Number(c.cols) || 1));
      entry.rows = Math.max(1, Math.floor(Number(c.rows) || 1));
      entry.fps = Number(c.fps) || 8;
      const total = entry.cols * entry.rows;
      entry.sel = (c.sel ?? []).map(Number).filter((i, n, a) => Number.isInteger(i) && i >= 0 && i < total && a.indexOf(i) === n);
      if (!entry.sel.length) {
        entry.sel = Array.from({ length: total }, (_, i) => i);
        ui.notifications.warn(t("JRPGBATTLE.Sprites.NoneSelected", { event: t(`JRPGBATTLE.Sprites.Event.${ev}`) }));
      }
    }
    if (ONE_SHOT.has(ev) && Number(c.duration) > 0) entry.duration = Number(c.duration);
    out[ev] = entry;
  }
  await setSprites(this.actor, out);
  ui.notifications.info(t("JRPGBATTLE.Sprites.Saved", { name: this.actor.name }));
  this.close();
}

export class SpriteConfig extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    classes: ["jrpg-app"],
    tag: "div",
    window: { title: "JRPGBATTLE.Sprites.Title", icon: "fa-solid fa-film", resizable: true },
    position: { width: 660, height: 720 },
    actions: { pick: spPick, preview: spPreview, save: spSave, detect: spDetect, selAll: spSelAll, selNone: spSelNone, toggle: spToggle, collapseAll: spCollapseAll, expandAll: spExpandAll }
  };

  constructor(actor, options = {}) {
    super({ id: `jrpg-battle-sprites-${actor.id}`, ...options });
    this.actor = actor;
    this.cfg = foundry.utils.deepClone(getSprites(actor));
    this.dims = {};
    this.collapsed = new Set();
  }

  get title() {
    return `${t("JRPGBATTLE.Sprites.Title")}: ${this.actor.name}`;
  }

  row(ev) {
    const c = this.cfg[ev];
    const type = c?.type ?? "none";
    const label = esc(t(`JRPGBATTLE.Sprites.Event.${ev}`));
    const hint = esc(t(`JRPGBATTLE.Sprites.EventHint.${ev}`));
    const num = (f, min = 1, step = 1) =>
      `<input type="number" data-f="${f}" min="${min}" step="${step}" value="${esc(c[f] ?? "")}">`;
    let body = "";
    if (c) {
      body += `<div class="jrpg-sp-line">
          <input type="text" data-f="src" value="${esc(c.src)}" placeholder="${esc(t("JRPGBATTLE.Sprites.Path"))}">
          <button type="button" data-action="pick" data-ev="${ev}" title="${esc(t("JRPGBATTLE.Sprites.Browse"))}"><i class="fa-solid fa-folder-open"></i></button>
          <button type="button" data-action="preview" data-ev="${ev}" title="${esc(t("JRPGBATTLE.Sprites.Preview"))}"><i class="fa-solid fa-play"></i></button>
        </div>`;
      if (type === "sheet") {
        body += `<div class="jrpg-sp-line jrpg-sp-nums">
          <label>${esc(t("JRPGBATTLE.Sprites.FrameW"))} ${num("frameW", 1, "any")}</label>
          <label>${esc(t("JRPGBATTLE.Sprites.FrameH"))} ${num("frameH", 1, "any")}</label>
          <label>${esc(t("JRPGBATTLE.Sprites.Cols"))} ${num("cols")}</label>
          <label>${esc(t("JRPGBATTLE.Sprites.Rows"))} ${num("rows")}</label>
          <label>${esc(t("JRPGBATTLE.Sprites.Fps"))} ${num("fps", 1, 0.5)}</label>
        </div>`;
        body += this.picker(ev, c);
      }
      if (ONE_SHOT.has(ev)) {
        body += `<div class="jrpg-sp-line jrpg-sp-nums">
          <label>${esc(t("JRPGBATTLE.Sprites.Duration"))} ${num("duration", 0, 50)}</label>
          <span class="notes">${esc(t("JRPGBATTLE.Sprites.DurationHint"))}</span>
        </div>`;
      }
    }
    const done = usable(c);
    let summary = "";
    if (c?.src) {
      const file = decodeURIComponent(String(c.src).split("/").pop().split("?")[0]);
      const frames = type === "sheet" && Array.isArray(c.sel) && c.sel.length ? `, ${t("JRPGBATTLE.Sprites.FramesShort", { n: c.sel.length })}` : "";
      summary = `${file}${frames}`;
    }
    const closed = this.collapsed.has(ev);
    return `<section class="jrpg-sp-row${closed ? " collapsed" : ""}" data-ev="${ev}">
        <header>
          <button type="button" class="jrpg-sp-toggle" data-action="toggle" data-ev="${ev}" title="${esc(t("JRPGBATTLE.Sprites.Toggle"))}"><i class="fa-solid fa-chevron-${closed ? "right" : "down"}"></i></button>
          <h4>${label}${done ? ' <i class="fa-solid fa-circle-check"></i>' : ""}</h4>
          <span class="notes jrpg-sp-sum">${esc(summary)}</span>
          <select data-f="type">
            <option value="none"${type === "none" ? " selected" : ""}>${esc(t("JRPGBATTLE.Sprites.TypeNone"))}</option>
            <option value="gif"${type === "gif" ? " selected" : ""}>${esc(t("JRPGBATTLE.Sprites.TypeGif"))}</option>
            <option value="sheet"${type === "sheet" ? " selected" : ""}>${esc(t("JRPGBATTLE.Sprites.TypeSheet"))}</option>
          </select>
        </header>
        <div class="jrpg-sp-body">
          <p class="notes">${hint}</p>
          ${body}
        </div>
      </section>`;
  }

  /** Shows or hides each event's settings according to this.collapsed (no rebuild, so nothing reloads). */
  applyCollapse() {
    this.element.querySelectorAll(".jrpg-sp-row").forEach((section) => {
      const closed = this.collapsed.has(section.dataset.ev);
      section.classList.toggle("collapsed", closed);
      const icon = section.querySelector(".jrpg-sp-toggle i");
      if (icon) icon.className = `fa-solid fa-chevron-${closed ? "right" : "down"}`;
    });
  }

  /** Reads each sheet's size and fills in the grid of sheets saved by older versions. */
  async prepare() {
    for (const ev of EVENTS) {
      const c = this.cfg[ev];
      if (c?.type !== "sheet" || !c.src) continue;
      if (!(c.src in this.dims)) this.dims[c.src] = await imageSize(c.src);
      const size = this.dims[c.src];
      if (!size || (c.cols && c.rows)) continue;
      c.frameW = Number(c.frameW) || 64;
      c.frameH = Number(c.frameH) || 64;
      c.cols = Math.max(1, Math.round(size.w / c.frameW));
      c.rows = Math.max(1, Math.round(size.h / c.frameH));
      if (!Array.isArray(c.sel) || !c.sel.length) {
        const first = Math.max(0, Math.floor(Number(c.row) || 0)) * c.cols;
        const n = Math.max(1, Math.min(Math.floor(Number(c.frames) || c.cols), c.cols * c.rows - first));
        c.sel = Array.from({ length: n }, (_, i) => first + i);
      }
    }
  }

  /** Detects the grid of a sheet and selects every frame that has something in it. */
  async autoDetect(ev, fresh = false, notify = false) {
    const c = this.cfg[ev];
    if (!c?.src) return;
    const grid = await detectGrid(c.src, fresh);
    this.dims[c.src] = grid ? await imageSize(c.src) : null;
    if (!grid) {
      ui.notifications.warn(t("JRPGBATTLE.Sprites.ImageFailed"));
      return;
    }
    Object.assign(c, { frameW: grid.frameW, frameH: grid.frameH, cols: grid.cols, rows: grid.rows, sel: grid.sel });
    if (notify) {
      ui.notifications.info(t("JRPGBATTLE.Sprites.Detected", { cols: grid.cols, rows: grid.rows, w: round2(grid.frameW), h: round2(grid.frameH) }));
    }
  }

  /** After one of the grid fields was edited, brings the others in line with the image size. */
  relink(ev, field) {
    const c = this.cfg[ev];
    const size = this.dims[c.src];
    c.frameW = Math.max(1, Number(c.frameW) || 1);
    c.frameH = Math.max(1, Number(c.frameH) || 1);
    c.cols = Math.max(1, Math.floor(Number(c.cols) || 1));
    c.rows = Math.max(1, Math.floor(Number(c.rows) || 1));
    if (size) {
      if (field === "frameW") c.cols = Math.max(1, Math.floor(size.w / c.frameW + 1e-6));
      if (field === "frameH") c.rows = Math.max(1, Math.floor(size.h / c.frameH + 1e-6));
      if (field === "cols") c.frameW = round2(size.w / c.cols);
      if (field === "rows") c.frameH = round2(size.h / c.rows);
    }
    const total = c.cols * c.rows;
    c.sel = (c.sel ?? []).filter((i) => i < total);
  }

  /** The sheet with a clickable grid over it: click, drag or shift-click to pick the frames, in the order they play. */
  picker(ev, c) {
    const size = this.dims[c.src];
    if (!size) return `<p class="notes">${esc(t("JRPGBATTLE.Sprites.ImageFailed"))}</p>`;
    const total = c.cols * c.rows;
    const order = new Map((c.sel ?? []).map((i, n) => [Number(i), n + 1]));
    const cells =
      total <= 2500
        ? Array.from({ length: total }, (_, i) => `<div class="jrpg-sp-cell${order.has(i) ? " on" : ""}" data-i="${i}"><b>${order.get(i) ?? ""}</b></div>`).join("")
        : "";
    const gw = ((c.cols * c.frameW) / size.w) * 100;
    const gh = ((c.rows * c.frameH) / size.h) * 100;
    return `<div class="jrpg-sp-picker">
        <div class="jrpg-sp-line">
          <button type="button" data-action="detect" data-ev="${ev}"><i class="fa-solid fa-wand-magic-sparkles"></i> ${esc(t("JRPGBATTLE.Sprites.Detect"))}</button>
          <button type="button" data-action="selAll" data-ev="${ev}">${esc(t("JRPGBATTLE.Sprites.SelectAll"))}</button>
          <button type="button" data-action="selNone" data-ev="${ev}">${esc(t("JRPGBATTLE.Sprites.SelectNone"))}</button>
          <span class="notes jrpg-sp-count">${esc(t("JRPGBATTLE.Sprites.Picked", { n: order.size, total }))}</span>
        </div>
        <p class="notes">${esc(t("JRPGBATTLE.Sprites.PickHint"))}</p>
        <div class="jrpg-sp-sheetwrap" style="width: min(100%, ${size.w * 4}px)">
          <img src="${esc(route(c.src))}" alt="" draggable="false">
          <div class="jrpg-sp-grid" data-ev="${ev}" style="width: ${gw}%; height: ${gh}%; grid-template-columns: repeat(${c.cols}, 1fr); grid-template-rows: repeat(${c.rows}, 1fr)">${cells}</div>
        </div>
      </div>`;
  }

  /** Picks or drops one frame of the sheet and refreshes the grid without rebuilding the window. */
  setCell(ev, i, on) {
    const c = this.cfg[ev];
    const sel = (c.sel ??= []);
    const at = sel.indexOf(i);
    if (on && at < 0) sel.push(i);
    else if (!on && at >= 0) sel.splice(at, 1);
    else return;
    const section = this.element.querySelector(`.jrpg-sp-row[data-ev="${ev}"]`);
    if (!section) return;
    section.querySelectorAll(".jrpg-sp-cell").forEach((cell) => {
      const n = sel.indexOf(Number(cell.dataset.i)) + 1;
      cell.classList.toggle("on", n > 0);
      cell.firstElementChild.textContent = n || "";
    });
    const count = section.querySelector(".jrpg-sp-count");
    if (count) count.textContent = t("JRPGBATTLE.Sprites.Picked", { n: sel.length, total: c.cols * c.rows });
    clearTimeout(this._pv);
    this._pv = setTimeout(() => this.preview(ev), 200);
  }

  async _renderHTML() {
    await this.prepare();
    return toFragment(`
      <div class="jrpg-sp-config">
        <div class="jrpg-sp-top">
          <div class="jrpg-sp-preview" id="jrpg-sp-preview" style="--size: 112px"><span class="notes">${esc(t("JRPGBATTLE.Sprites.PreviewEmpty"))}</span></div>
          <div class="jrpg-sp-hintbox">
            <p class="notes">${esc(t("JRPGBATTLE.Sprites.Hint"))}</p>
            <div class="jrpg-sp-line">
              <button type="button" data-action="collapseAll"><i class="fa-solid fa-compress"></i> ${esc(t("JRPGBATTLE.Sprites.CollapseAll"))}</button>
              <button type="button" data-action="expandAll"><i class="fa-solid fa-expand"></i> ${esc(t("JRPGBATTLE.Sprites.ExpandAll"))}</button>
            </div>
          </div>
        </div>
        ${EVENTS.map((ev) => this.row(ev)).join("")}
        <footer class="jrpg-footer">
          <button type="button" class="bright" data-action="save"><i class="fa-solid fa-floppy-disk"></i> ${esc(t("JRPGBATTLE.Sprites.Save"))}</button>
        </footer>
      </div>`);
  }

  _replaceHTML(result, content) {
    const scroll = content.querySelector(".jrpg-sp-config")?.scrollTop ?? 0;
    content.replaceChildren(result);
    const box = content.querySelector(".jrpg-sp-config");
    if (box) box.scrollTop = scroll;
  }

  /** Shows an event's sprite in the preview box. */
  async preview(ev) {
    const c = this.cfg[ev];
    const box = this.element.querySelector("#jrpg-sp-preview");
    if (!box) return;
    this._previewSprite?.stop();
    if (!usable(c)) {
      box.innerHTML = `<span class="notes">${esc(t("JRPGBATTLE.Sprites.PreviewEmpty"))}</span>`;
      return;
    }
    const sprite = await createSprite(c, { bust: true });
    box.replaceChildren(sprite.node);
    sprite.start(LOOPING.has(ev));
    this._previewSprite = sprite;
  }

  _onClose() {
    this._previewSprite?.stop();
    clearTimeout(this._pv);
    if (this._up) window.removeEventListener("pointerup", this._up);
  }

  _onRender() {
    this.element.querySelectorAll(".jrpg-sp-row").forEach((section) => {
      const ev = section.dataset.ev;
      section.querySelectorAll("[data-f]").forEach((input) => {
        input.addEventListener("change", async (e) => {
          const f = e.target.dataset.f;
          if (f === "type") {
            const type = e.target.value;
            if (type === "none") delete this.cfg[ev];
            else {
              this.cfg[ev] = { ...newSprite(type), ...(this.cfg[ev] ?? {}), type };
              if (type === "sheet" && this.cfg[ev].src) await this.autoDetect(ev);
            }
            return this.render();
          }
          const c = this.cfg[ev];
          c[f] = NUMERIC.has(f) && e.target.value !== "" ? Number(e.target.value) : e.target.value;
          if (f === "src") {
            if (c.type === "sheet") await this.autoDetect(ev, true);
            return this.render();
          }
          if (c.type === "sheet" && GRID.has(f)) {
            this.relink(ev, f);
            await this.render();
            this.preview(ev);
          }
        });
      });
    });

    // frame picking: click, drag over frames, or shift-click for a range
    this.element.querySelectorAll(".jrpg-sp-grid").forEach((grid) => {
      const ev = grid.dataset.ev;
      grid.addEventListener("pointerdown", (e) => {
        const cell = e.target.closest(".jrpg-sp-cell");
        if (!cell || e.button !== 0) return;
        e.preventDefault();
        const i = Number(cell.dataset.i);
        const sel = this.cfg[ev].sel ?? [];
        if (e.shiftKey && this._last?.ev === ev) {
          const [a, b] = [Math.min(this._last.i, i), Math.max(this._last.i, i)];
          for (let k = a; k <= b; k++) this.setCell(ev, k, true);
          this._paint = null;
        } else {
          this._paint = { ev, on: !sel.includes(i) };
          this.setCell(ev, i, this._paint.on);
        }
        this._last = { ev, i };
      });
      grid.addEventListener("pointerover", (e) => {
        if (this._paint?.ev !== ev) return;
        const cell = e.target.closest(".jrpg-sp-cell");
        if (cell) this.setCell(ev, Number(cell.dataset.i), this._paint.on);
      });
    });
    if (!this._up) {
      this._up = () => (this._paint = null);
      window.addEventListener("pointerup", this._up);
    }
  }
}

/* ================================================================== */
/*  Sprite manager (module settings): every actor in one list           */
/* ================================================================== */

function mgConfigure(event, target) {
  const actor = game.actors.get(target.dataset.id);
  if (actor) new SpriteConfig(actor).render({ force: true });
}

export class SpriteManager extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "jrpg-battle-sprite-manager",
    classes: ["jrpg-app"],
    tag: "div",
    window: { title: "JRPGBATTLE.Sprites.ManagerTitle", icon: "fa-solid fa-film", resizable: true },
    position: { width: 520, height: 640 },
    actions: { configure: mgConfigure }
  };

  async _renderHTML() {
    const actors = game.actors.contents.filter((a) => a.isOwner).sort((a, b) => a.name.localeCompare(b.name));
    const rows = actors
      .map((a) => {
        const n = EVENTS.filter((ev) => usable(getSprites(a)[ev])).length;
        return `<div class="jrpg-sp-actor" data-name="${esc(a.name.toLowerCase())}">
          <img src="${esc(a.img)}" alt="" draggable="false">
          <span class="nm">${esc(a.name)}</span>
          <span class="notes">${n ? esc(t("JRPGBATTLE.Sprites.Count", { n, total: EVENTS.length })) : ""}</span>
          <button type="button" data-action="configure" data-id="${a.id}"><i class="fa-solid fa-pen"></i> ${esc(t("JRPGBATTLE.Sprites.Configure"))}</button>
        </div>`;
      })
      .join("");
    return toFragment(`
      <div class="jrpg-sp-manager">
        <p class="notes">${esc(t("JRPGBATTLE.Sprites.ManagerHint"))}</p>
        <input type="search" class="jrpg-sp-search" placeholder="${esc(t("JRPGBATTLE.Sprites.Search"))}">
        <div class="jrpg-sp-actors">${rows || `<p class="notes">${esc(t("JRPGBATTLE.Sprites.NoActors"))}</p>`}</div>
      </div>`);
  }

  _replaceHTML(result, content) {
    content.replaceChildren(result);
  }

  _onRender() {
    const search = this.element.querySelector(".jrpg-sp-search");
    search?.addEventListener("input", () => {
      const q = search.value.trim().toLowerCase();
      this.element.querySelectorAll(".jrpg-sp-actor").forEach((row) => {
        row.hidden = !!q && !row.dataset.name.includes(q);
      });
    });
  }
}

/** Open the editor for an actor (used by the sheet button, the directory menu and the API). */
export function openSpriteConfig(actor) {
  if (actor) new SpriteConfig(actor).render({ force: true });
}
