/*  Helpers shared by the Arcanum effect and the command menu (Fabula Ultima). Project FU keeps the Arcanum an Arcanist
 *  is merged with in the actor's equipment slot `system.equipped.arcanum` (an item id, empty when nobody is merged);
 *  its documentation also lists it as `system.bonuses.equipped.arcanum`, so both are read.
 */
const DEFAULT_ICON = /icons\/svg\//;

/** The id of the Arcanum an actor is merged with, or "". */
export const mergedId = (actor) => actor?.system?.equipped?.arcanum || actor?.system?.bonuses?.equipped?.arcanum || "";

/** Does this item look like an Arcanum (a class feature with merge / dismiss data)? */
export const isArcanum = (item) => {
  if (item?.type !== "classFeature") return false;
  const sys = item.system ?? {};
  const kind = `${sys.featureType ?? ""} ${sys.data?.type ?? ""}`;
  return /arcan/i.test(kind) || !!(sys.data && typeof sys.data === "object" && ("merge" in sys.data || "dismiss" in sys.data));
};

/** A flag on the Arcanum item itself that says it is summoned, for versions that keep the state there. */
export const flagState = (item) => {
  for (const holder of [item.system?.data, item.system]) {
    for (const key of ["active", "summoned", "merged", "equipped", "isActive", "isSummoned"]) {
      if (typeof holder?.[key] === "boolean") return holder[key];
    }
  }
  return undefined;
};

/** The art of an Arcanum item: its own image, or else the actor's. */
export function artOf(item, actor) {
  const own = item?.img && !DEFAULT_ICON.test(item.img) ? item.img : "";
  return own || actor?.img || item?.img || "";
}
