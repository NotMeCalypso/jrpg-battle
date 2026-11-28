import { STOCK_KEYS } from "./stock.js";

export const MODULE_ID = "jrpg-battle";
export const DEFAULT_BACKDROP_ID = "__default";
export const SCENE_BACKDROP_ID = "__scene";

/** Localize helper. */
export const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

/** Module setting shortcut. */
export const setting = (key) => game.settings.get(MODULE_ID, key);

/** Minimal HTML escaping for strings we put into innerHTML. */
export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** Turn a Foundry data path into a URL the browser can load. */
export const route = (src) => {
  if (!src) return "";
  if (/^(https?:)?\/\//.test(src) || src.startsWith("data:")) return src;
  return foundry.utils.getRoute(src);
};

export function getBackdrops() {
  const v = setting("backdrops");
  return Array.isArray(v) ? foundry.utils.deepClone(v) : [];
}

/** What a backdrop shows: a custom "image", a drawn "stock" scene, or the live "scene" (dimmed). */
export function backdropKind(b) {
  return b?.kind ?? (b?.image ? "image" : "stock");
}

/** The built-in default, the original sky and grass. Kept under its old id for existing saved setups. */
export function builtInBackdrop() {
  return { id: DEFAULT_BACKDROP_ID, name: t("JRPGBATTLE.Backdrop.BuiltIn"), kind: "stock", stock: "plains", image: "", music: "", volume: 0.5 };
}

/** Everything that needs no setup: the stock scenes and the current scene. */
export function builtInBackdrops() {
  const stock = STOCK_KEYS.filter((k) => k !== "plains").map((key) => ({
    id: `__stock_${key}`,
    name: t(`JRPGBATTLE.Backdrop.Stock.${key}`),
    kind: "stock",
    stock: key,
    image: "",
    music: "",
    volume: 0.5
  }));
  const scene = {
    id: SCENE_BACKDROP_ID,
    name: t("JRPGBATTLE.Backdrop.Scene"),
    kind: "scene",
    dim: setting("sceneBackdropDim"),
    image: "",
    music: "",
    volume: 0.5
  };
  return [builtInBackdrop(), ...stock, scene];
}

/** All backdrops available to pick from: the ones you made, then the built-in ones. */
export function allBackdrops() {
  return [...getBackdrops(), ...builtInBackdrops()];
}

/** A backdrop with its kind, stock scene and dim amount filled in, ready to be stored and drawn. */
export function normalizeBackdrop(b) {
  const kind = backdropKind(b);
  const dim = Number(b.dim ?? setting("sceneBackdropDim"));
  return {
    ...b,
    kind,
    stock: b.stock ?? "plains",
    dim: Math.min(0.85, Math.max(0, Number.isFinite(dim) ? dim : 0.35))
  };
}

export function resolveBackdrop(id) {
  const custom = getBackdrops();
  const found = custom.find((b) => b.id === id) ?? builtInBackdrops().find((b) => b.id === id);
  return normalizeBackdrop(found ?? custom[0] ?? builtInBackdrop());
}
