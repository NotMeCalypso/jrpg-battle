import { MODULE_ID, route } from "./const.js";

/* ------------------------------------------------------------------ */
/*  Animated sprites                                                    */
/*                                                                      */
/*  Each actor can have a sprite per event, stored in the actor's       */
/*  flags (flags.jrpg-battle.sprites):                                  */
/*    { attack: { type: "gif",   src, duration },                       */
/*      hit:    { type: "sheet", src, frameW, frameH, cols, rows,       */
/*                sel: [frame indexes in play order], fps, duration } } */
/*  (older sheets with frames + row and no sel still play.)             */
/*  Events without a sprite simply keep showing the token art (or the   */
/*  idle sprite).                                                       */
/* ------------------------------------------------------------------ */

/** Event keys in the order they are listed in the editor. */
export const EVENTS = ["idle", "prepare", "afflicted", "crisis", "attack", "guard", "cast", "item", "hit", "dead", "victory"];
/** Events that are a loop for as long as the state lasts... */
export const LOOPING = new Set(["idle", "prepare", "afflicted", "crisis", "victory"]);
/** ...and the ones that play once and then go back to the loop ("dead" also plays once but then stays). */
export const ONE_SHOT = new Set(["attack", "guard", "cast", "item", "hit"]);

/** Status effects that count as being afflicted (Fabula Ultima's six, plus the usual ones of other systems). */
const NEGATIVE = new RegExp(
  "^(slow(ed)?|dazed|weak(ened)?|shaken|enraged|poison(ed)?|blind(ed)?|deaf(ened)?|charmed|confus(ed|ion)|frightened|fear(ed)?" +
    "|paralyz(ed)?|paralysed|stun(ned)?|sleep(ing)?|asleep|silenc(ed)?|petrif(ied)?|restrained|bleed(ing)?|burn(ing)?|curse(d)?|diseased|frozen|exhaust(ed|ion))$",
  "i"
);

/** Does the actor have a negative status effect? */
export function isAfflicted(actor) {
  try {
    return [...(actor?.statuses ?? [])].some((id) => NEGATIVE.test(String(id)));
  } catch (err) {
    return false;
  }
}

export const newSprite = (type = "sheet") =>
  type === "gif"
    ? { type, src: "", duration: "" }
    : { type, src: "", frameW: 64, frameH: 64, cols: 1, rows: 1, sel: [], fps: 8, duration: "" };

/** The sprite settings of an actor ({} when there are none). */
export function getSprites(actor) {
  try {
    const v = actor?.getFlag?.(MODULE_ID, "sprites");
    return v && typeof v === "object" ? v : {};
  } catch (err) {
    return {};
  }
}

/** Replace an actor's sprite settings. */
export async function setSprites(actor, sprites) {
  await actor.unsetFlag(MODULE_ID, "sprites");
  if (Object.keys(sprites ?? {}).length) await actor.setFlag(MODULE_ID, "sprites", sprites);
}

/** A sprite entry that has everything it needs to be shown. */
export function usable(cfg) {
  if (!cfg || !cfg.src) return false;
  if (cfg.type === "gif") return true;
  return cfg.type === "sheet" && Number(cfg.frameW) > 0 && Number(cfg.frameH) > 0;
}

const num = (v, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

/* ----------------------------- loading ----------------------------- */

const images = new Map();
/** The loaded image (cached). Resolves null if it cannot be loaded. `fresh` forces a reload. */
function loadImage(src, fresh = false) {
  if (fresh) images.delete(src);
  if (!images.has(src)) {
    images.set(
      src,
      new Promise((resolve) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => resolve(null);
        const url = route(src);
        i.src = fresh ? `${url}${url.includes("?") ? "&" : "?"}r=${Date.now()}` : url;
      })
    );
  }
  return images.get(src);
}

/** Natural size of an image, cached. Resolves null if it cannot be loaded. */
export async function imageSize(src, fresh = false) {
  const i = await loadImage(src, fresh);
  return i ? { w: i.naturalWidth, h: i.naturalHeight } : null;
}

const gcd = (a, b) => (b ? gcd(b, a % b) : a);

/** Runs of occupied entries in a 0/1 array, merging gaps of one pixel. */
function runs(arr, from = 0, to = arr.length) {
  const out = [];
  let start = -1;
  let gap = 0;
  for (let i = from; i < to; i++) {
    if (arr[i]) {
      if (start < 0) start = i;
      gap = 0;
    } else if (start >= 0 && ++gap > 1) {
      out.push([start, i - gap]);
      start = -1;
    }
  }
  if (start >= 0) out.push([start, to - 1 - gap]);
  return out;
}

/**
 * Works out the grid of a spritesheet: { frameW, frameH, cols, rows, sel, method }.
 * First it looks for the empty gutters between the sprites (transparent pixels, or the background colour
 * of the top-left corner); if the sheet has none it falls back to square frames or the greatest common size.
 * `sel` holds the cells that actually have something in them (or all cells when that cannot be told).
 * Resolves null when the image cannot be loaded.
 */
export async function detectGrid(src, fresh = false) {
  const img = await loadImage(src, fresh);
  if (!img) return null;
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  let data = null;
  let isEmpty = null;
  if (w * h <= 16e6) {
    try {
      const cv = document.createElement("canvas");
      cv.width = w;
      cv.height = h;
      const ctx = cv.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);
      data = ctx.getImageData(0, 0, w, h).data;
    } catch (err) {
      data = null;
    }
  }
  if (data) {
    if (data[3] > 250) {
      const [br, bg, bb] = [data[0], data[1], data[2]];
      isEmpty = (i) => Math.abs(data[i] - br) + Math.abs(data[i + 1] - bg) + Math.abs(data[i + 2] - bb) <= 24;
    } else isEmpty = (i) => data[i + 3] <= 8;
  }

  let grid = null;
  if (isEmpty) {
    const colOcc = new Uint8Array(w);
    const rowOcc = new Uint8Array(h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!isEmpty((y * w + x) * 4)) {
          colOcc[x] = 1;
          rowOcc[y] = 1;
        }
      }
    }
    const bands = runs(rowOcc);
    if (bands.length) {
      // sprites per row: the most common count over the rows of sprites
      const counts = new Map();
      for (const [y0, y1] of bands) {
        const co = new Uint8Array(w);
        for (let y = y0; y <= y1; y++) for (let x = 0; x < w; x++) if (!isEmpty((y * w + x) * 4)) co[x] = 1;
        const n = runs(co).length;
        counts.set(n, (counts.get(n) ?? 0) + 1);
      }
      let cols = 1;
      let best = 0;
      for (const [n, k] of counts) if (k > best || (k === best && n > cols)) [cols, best] = [n, k];
      const rows = bands.length;
      if (w % cols === 0 && h % rows === 0) {
        const fw = w / cols;
        const fh = h / rows;
        // every cell border has to fall on an empty line, or a sprite would be cut in two
        let ok = true;
        for (let k = 1; k < cols && ok; k++) ok = !colOcc[k * fw] && !colOcc[k * fw - 1];
        for (let k = 1; k < rows && ok; k++) ok = !rowOcc[k * fh] && !rowOcc[k * fh - 1];
        if (ok) grid = { frameW: fw, frameH: fh, cols, rows, method: "gutters" };
      }
    }
  }

  if (!grid) {
    let fw;
    let fh;
    if (w >= h && w % h === 0) fw = fh = h;
    else if (h > w && h % w === 0) fw = fh = w;
    else {
      let g = gcd(w, h);
      while (g > 128 && g % 2 === 0) g /= 2;
      fw = fh = g >= 8 ? g : Math.min(w, h);
      if (w % fw || h % fh) {
        fw = w;
        fh = h;
      }
    }
    grid = { frameW: fw, frameH: fh, cols: Math.max(1, Math.round(w / fw)), rows: Math.max(1, Math.round(h / fh)), method: "size" };
  }

  // cells with something in them
  let sel = Array.from({ length: grid.cols * grid.rows }, (_, i) => i);
  if (isEmpty) {
    const filled = sel.filter((i) => {
      const x0 = (i % grid.cols) * grid.frameW;
      const y0 = Math.floor(i / grid.cols) * grid.frameH;
      for (let y = y0; y < y0 + grid.frameH; y++) {
        for (let x = x0; x < x0 + grid.frameW; x++) if (!isEmpty((y * w + x) * 4)) return true;
      }
      return false;
    });
    if (filled.length) sel = filled;
  }
  return { ...grid, sel };
}

/* ----------------------------- players ----------------------------- */

/**
 * Builds the element for one sprite entry.
 * Returns { node, durationMs, start(loop), stop() }; start() begins the animation (a GIF just runs
 * by itself), and for a spritesheet it either loops or plays once and holds the last frame.
 * `bust` reloads a GIF so that it starts from its first frame again.
 */
export async function createSprite(cfg, { bust = false } = {}) {
  if (cfg.type === "gif") {
    const img = document.createElement("img");
    const url = route(cfg.src);
    img.src = bust ? `${url}${url.includes("?") ? "&" : "?"}r=${Date.now()}` : url;
    img.draggable = false;
    return { node: img, durationMs: num(cfg.duration, 1000), start() {}, stop() {} };
  }

  const fw = num(cfg.frameW, 1);
  const fh = num(cfg.frameH, 1);
  const size = await imageSize(cfg.src);
  const W = size?.w ?? fw * num(cfg.cols ?? cfg.frames, 1);
  const H = size?.h ?? fh * num(cfg.rows, 1);
  const nx = Math.max(1, W / fw); // frames across and down (can be fractional when the sheet has a margin)
  const ny = Math.max(1, H / fh);
  const cols = Math.max(1, Math.floor(num(cfg.cols, Math.round(nx))));
  const rows = Math.max(1, Math.floor(num(cfg.rows, Math.round(ny))));
  const fps = num(cfg.fps, 8);

  // the frames to play, in order: the picked ones, or (older sheets) a run of frames from a start row
  let seq = Array.isArray(cfg.sel) ? cfg.sel.map(Number).filter((i) => Number.isInteger(i) && i >= 0 && i < cols * rows) : [];
  if (!seq.length) {
    const first = Math.max(0, Math.floor(Number(cfg.row) || 0)) * cols;
    const n = Math.max(1, Math.min(Math.floor(num(cfg.frames, cols)), cols * rows - first));
    seq = Array.from({ length: n }, (_, i) => first + i);
  }
  const frames = seq.length;

  const node = document.createElement("div");
  node.className = "jrpg-sheet";
  node.style.backgroundImage = `url(${JSON.stringify(route(cfg.src))})`;
  node.style.backgroundSize = `${nx * 100}% ${ny * 100}%`;
  // keep the frame's proportions inside the unit's square
  node.style.width = `calc(var(--size, 100%) * ${Math.min(1, fw / fh).toFixed(4)})`;
  node.style.height = `calc(var(--size, 100%) * ${Math.min(1, fh / fw).toFixed(4)})`;

  const show = (i) => {
    const idx = seq[i];
    const c = idx % cols;
    const r = Math.floor(idx / cols);
    node.style.backgroundPosition = `${nx > 1 ? (c / (nx - 1)) * 100 : 0}% ${ny > 1 ? (r / (ny - 1)) * 100 : 0}%`;
  };
  show(0);

  let timer = null;
  const stop = () => {
    clearInterval(timer);
    timer = null;
  };
  const start = (loop) => {
    stop();
    let i = 0;
    show(0);
    if (frames < 2) return;
    timer = setInterval(() => {
      // a sprite whose unit was rebuilt or removed stops by itself
      if (!node.isConnected) return stop();
      i++;
      if (i >= frames) {
        if (!loop) return stop();
        i = 0;
      }
      show(i);
    }, 1000 / fps);
  };
  return { node, durationMs: Math.round((frames / fps) * 1000), start, stop };
}

/* ----------------------------- animator ----------------------------- */

/**
 * Drives the sprite of one unit on the battle screen.
 * The base state (idle / preparing / dead) comes from the battle; events (attack, guard, cast, hit)
 * play once on top of it and then it goes back to the base.
 */
export class SpriteAnimator {
  constructor(token, spriteEl, unitEl) {
    this.token = token;
    this.spr = spriteEl;
    this.unit = unitEl;
    this.original = [...spriteEl.childNodes];
    this.state = { dead: false, victory: false, afflicted: false, crisis: false, active: false };
    this.shot = null;
    this.sig = "";
    this.gen = 0;
    this.current = null;
  }

  sprites() {
    return getSprites(this.token?.actor);
  }

  /**
   * What the unit is doing right now: { dead, victory, afflicted, crisis, active (it is their turn) }.
   * The sprite shown follows that order of importance.
   */
  setState(state) {
    const dead = !!state.dead;
    if (dead && !this.state.dead) this.endShot(false);
    this.state = { dead, victory: !!state.victory, afflicted: !!state.afflicted, crisis: !!state.crisis, active: !!state.active };
    this.refresh();
  }

  /** Play a one-shot event (attack, guard, cast, hit) if the actor has a sprite for it. */
  play(event) {
    if (this.state.dead || !ONE_SHOT.has(event)) return;
    if (this.shot?.key === "hit" && event !== "hit") return; // being hit wins over anything that arrives meanwhile
    if (!usable(this.sprites()[event])) return;
    clearTimeout(this.shotTimer);
    this.shot = { key: event, started: Date.now() };
    this.refresh();
  }

  endShot(refresh = true) {
    clearTimeout(this.shotTimer);
    this.shot = null;
    if (refresh) this.refresh();
  }

  /** Which sprite should be showing right now (null = the token art). */
  resolve(sprites) {
    const st = this.state;
    if (st.dead) return usable(sprites.dead) ? "dead" : null;
    if (st.victory && usable(sprites.victory)) return "victory";
    if (this.shot && usable(sprites[this.shot.key])) return this.shot.key;
    if (st.afflicted && usable(sprites.afflicted)) return "afflicted";
    if (st.crisis && usable(sprites.crisis)) return "crisis";
    if (st.active && usable(sprites.prepare)) return "prepare";
    return usable(sprites.idle) ? "idle" : null;
  }

  async refresh() {
    const sprites = this.sprites();
    const key = this.resolve(sprites);
    const cfg = key ? sprites[key] : null;
    this.unit?.classList.toggle("has-anim", EVENTS.some((k) => usable(sprites[k])));
    this.unit?.classList.toggle("has-dead-sprite", usable(sprites.dead));
    // a new one-shot of the same event counts as new (it restarts), a repeated sync does not
    const sig = key ? `${key}|${JSON.stringify(cfg)}|${this.shot?.key === key ? this.shot.started : ""}` : "";
    if (sig === this.sig) return;
    this.sig = sig;
    const gen = ++this.gen;
    this.current?.stop();
    this.current = null;

    if (!key) {
      this.spr.replaceChildren(...this.original);
      return;
    }
    const sprite = await createSprite(cfg, { bust: !LOOPING.has(key) });
    if (gen !== this.gen) return sprite.stop(); // something newer was asked for meanwhile
    this.current = sprite;
    this.spr.replaceChildren(sprite.node);
    sprite.start(LOOPING.has(key));

    if (this.shot?.key === key) {
      const ms = num(cfg.duration, sprite.durationMs);
      this.shotTimer = setTimeout(() => this.endShot(), ms);
    }
    if (key === "dead") this.unit?.style.setProperty("--dead-delay", `${sprite.durationMs + 300}ms`);
  }
}
