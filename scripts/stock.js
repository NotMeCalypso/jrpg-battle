/* ------------------------------------------------------------------ */
/*  Stock backdrops                                                     */
/*                                                                      */
/*  Flat, banded scenes in the spirit of 16-bit battle backgrounds,     */
/*  drawn as SVG at battle time: no image files to install. The horizon */
/*  sits high (about a fifth of the screen) so the back wall / sky is   */
/*  a narrow strip and every token, enemy or ally, stands on the ground.*/
/*  "plains" is the original CSS sky and grass and is handled in CSS.   */
/* ------------------------------------------------------------------ */

const W = 160;
const H = 90;
/* Where the back wall / sky ends and the standing floor begins, in the 160x90 scene.
   Tokens stand with their feet at roughly 26% of the screen height or lower, so keep this
   at 22 or less (24% of the height). Raise it for a bigger sky, lower it for more floor. */
const HORIZON = 20;
const GROUND = H - HORIZON; // depth of the floor
const K = HORIZON / 46; // how much the old (centred) sky has been squeezed

/** Small deterministic random numbers, so every scene always looks the same. */
function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

const n = (v) => Math.round(v * 100) / 100;
const rect = (x, y, w, h, fill, extra = "") => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}"${extra}/>`;
const circle = (cx, cy, r, fill, extra = "") => `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${fill}"${extra}/>`;
const ellipse = (cx, cy, rx, ry, fill, extra = "") => `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}"${extra}/>`;
const poly = (pts, fill, extra = "") => `<polygon points="${pts.map((p) => `${n(p[0])},${n(p[1])}`).join(" ")}" fill="${fill}"${extra}/>`;

/** Horizontal colour bands from y0 to y1, the banded look of old gradients. */
function bands(colors, y0, y1) {
  const step = (y1 - y0) / colors.length;
  return colors.map((c, i) => rect(0, y0 + step * i, W, step + 0.8, c)).join("");
}

/** A pine tree: trunk plus three tiers of leaves. */
function pine(x, base, h, leaf, trunk = "#4a3320", snow = null) {
  const w = h * 0.34;
  let out = rect(x - h * 0.04, base - h * 0.16, h * 0.08, h * 0.16, trunk);
  for (let i = 0; i < 3; i++) {
    const top = base - h + (h * 0.62 * i) / 3;
    const bottom = base - h * 0.16 - (h * 0.58 * (2 - i)) / 3;
    const half = w * (0.5 + i * 0.25);
    out += poly([[x, top], [x - half, bottom], [x + half, bottom]], leaf);
    if (snow) out += poly([[x, top], [x - half * 0.55, top + (bottom - top) * 0.55], [x + half * 0.55, top + (bottom - top) * 0.55]], snow);
  }
  return out;
}

function cloud(x, y, s, fill, shade) {
  return (
    rect(x, y, 16 * s, 3 * s, fill) + rect(x + 3 * s, y - 2 * s, 9 * s, 2.4 * s, fill) + rect(x + 1 * s, y + 3 * s, 14 * s, 1.2 * s, shade)
  );
}

const SCENES = {
  forest() {
    const r = rng(11);
    let out = bands(["#8ed0e6", "#a3dbeb", "#b9e5f0", "#cfeef4", "#e2f5f4"], 0, HORIZON);
    out += cloud(14, 5, 0.7, "#ffffff", "#d9eef2") + cloud(104, 7, 0.8, "#ffffff", "#d9eef2");
    for (let x = -6; x < 170; x += 8) out += pine(x + r() * 3, HORIZON + 1, (17 + r() * 8) * 0.6, "#2f7a52");
    out += bands(["#3f9a4a", "#3b9046", "#368640", "#317c3b", "#2c7236", "#276831"], HORIZON - 1.6, H + 1.6);
    for (let i = 0; i < 120; i++) {
      const x = r() * W;
      const y = HORIZON + 4 + r() * (GROUND - 6);
      out += rect(x, y, 1.6, 0.8, r() > 0.5 ? "#56b25c" : "#245f2d");
    }
    out += pine(7, H + 4, 62, "#1f5a39", "#33231a") + pine(153, H + 4, 58, "#1d5435", "#33231a");
    for (let i = 0; i < 9; i++) out += circle(24 + r() * 112, HORIZON + 12 + r() * (GROUND - 18), 0.8, i % 2 ? "#ffe46a" : "#ff8fb4");
    return out;
  },

  desert() {
    const r = rng(23);
    let out = bands(["#f3965a", "#f6a665", "#f8b772", "#fac985", "#fcdb9c", "#fdebb8"], 0, HORIZON);
    out += circle(116, 9, 7, "#fff0b8", ' opacity=".45"') + circle(116, 9, 4.6, "#fff7d2");
    // far pyramids and dunes
    out += poly([[24, HORIZON], [38, HORIZON - 18 * K], [52, HORIZON]], "#dba15e") + poly([[38, HORIZON - 18 * K], [52, HORIZON], [43, HORIZON]], "#c98f4d");
    out += poly([[56, HORIZON], [63, HORIZON - 8 * K], [70, HORIZON]], "#d99c5a");
    out += ellipse(30, HORIZON + 2, 52, 4, "#e6b576") + ellipse(128, HORIZON + 1.5, 58, 3.5, "#e0ae6c");
    out += bands(["#ebc185", "#e7b97b", "#e2b172", "#dda869", "#d89f60", "#d39758"], HORIZON, H);
    for (let i = 0; i < 18; i++) {
      const x = r() * W;
      const y = HORIZON + 6 + r() * (GROUND - 12);
      out += ellipse(x, y, 8 + r() * 14, 1.1 + r() * 1.2, "#f2cf98", ' opacity=".7"');
    }
    // cacti
    const cactus = (x, base, s) =>
      rect(x, base - 18 * s, 3 * s, 18 * s, "#3f8f4a") + rect(x - 4 * s, base - 12 * s, 4 * s, 2.4 * s, "#3f8f4a") + rect(x - 4 * s, base - 16 * s, 2.4 * s, 5 * s, "#3f8f4a") +
      rect(x + 3 * s, base - 9 * s, 4 * s, 2.4 * s, "#3f8f4a") + rect(x + 5 * s, base - 13 * s, 2.4 * s, 5 * s, "#3f8f4a") + rect(x + 1.2 * s, base - 18 * s, 0.7 * s, 18 * s, "#57ad5e");
    out += cactus(9, 84, 1.5) + cactus(147, 80, 1.2);
    return out;
  },

  mountains() {
    const M = 0.45; // mountain height squeeze
    const my = (y) => HORIZON - (46 - y) * M;
    let out = bands(["#5a8fe0", "#76a6ea", "#95bdf0", "#b5d2f4", "#d0e3f7"], 0, HORIZON);
    out += cloud(10, 4, 0.7, "#ffffff", "#dbe7f8") + cloud(112, 6, 0.65, "#ffffff", "#dbe7f8") + cloud(60, 9, 0.45, "#ffffff", "#dbe7f8");
    const far = [[14, 24], [24, 33], [40, 12], [58, 35], [76, 19], [94, 38], [114, 11], [134, 34], [150, 22]].map(([x, y]) => [x, my(y)]);
    out += poly([[-4, HORIZON + 1], ...far, [166, HORIZON + 1]], "#7d92ba");
    for (const [x, y0] of [[40, 12], [114, 11], [14, 24], [76, 19], [150, 22]]) {
      const y = my(y0);
      out += poly([[x, y], [x - 4, y + 3.6], [x - 1.5, y + 3], [x, y + 4], [x + 1.8, y + 2.9], [x + 4, y + 3.6]], "#f4f8ff");
    }
    const near = [[-4, 48], [10, 36], [28, 44], [46, 31], [64, 45], [92, 33], [112, 46], [132, 36], [148, 44], [166, 34], [166, 48]].map(([x, y]) => [x, my(y)]);
    out += poly(near, "#566a90");
    out += bands(["#7f8c6b", "#788560", "#717e59", "#6a7752", "#63704b", "#5c6944"], HORIZON, H);
    const r = rng(5);
    for (let i = 0; i < 20; i++) {
      const x = r() * W;
      const y = HORIZON + 6 + r() * (GROUND - 14);
      out += ellipse(x, y, 2 + r() * 3.5, 1 + r() * 1.4, r() > 0.5 ? "#8d96a0" : "#707a85");
    }
    out += ellipse(10, 86, 14, 8, "#59606b") + ellipse(150, 84, 16, 9, "#505763");
    return out;
  },

  snow() {
    const r = rng(41);
    let out = bands(["#bfe0f2", "#cde8f6", "#dcf0fa", "#eaf7fd"], 0, HORIZON);
    out += ellipse(36, HORIZON + 1.5, 46, 5, "#f1f8fc") + ellipse(124, HORIZON + 1, 52, 6, "#e8f3fa") + ellipse(84, HORIZON + 2.5, 40, 3.5, "#f7fbfe");
    for (let x = 2; x < 160; x += 11) out += pine(x + r() * 4, HORIZON + 3, (14 + r() * 9) * 0.6, "#2d6b6e", "#3a2a22", "#f4fafc");
    out += bands(["#f3f9fc", "#ebf4f9", "#e2eef6", "#d9e8f2", "#cfe0ee", "#c6d9ea"], HORIZON + 1, H);
    for (let i = 0; i < 16; i++) out += ellipse(r() * W, HORIZON + 6 + r() * (GROUND - 12), 9 + r() * 12, 1.2 + r() * 1.4, "#ffffff", ' opacity=".8"');
    out += pine(8, H + 5, 60, "#245a60", "#33231a", "#f4fafc") + pine(152, H + 5, 56, "#245a60", "#33231a", "#f4fafc");
    for (let i = 0; i < 60; i++) out += rect(r() * W, r() * (H - 10), 0.9, 0.9, "#ffffff", ' opacity=".9"');
    return out;
  },

  seaside() {
    const r = rng(59);
    const SEA = 8; // where the sky meets the water
    const SHORE = HORIZON; // where the water meets the sand
    let out = bands(["#58a6f2", "#7bb9f5", "#9fcbf8", "#c3ddfa"], 0, SEA);
    out += circle(24, 4, 4.5, "#fff7d6", ' opacity=".5"') + circle(24, 4, 3, "#fffbe8");
    out += cloud(70, 3, 0.6, "#ffffff", "#dcebfb") + cloud(122, 5, 0.5, "#ffffff", "#dcebfb");
    out += bands(["#2878d6", "#2d82df", "#338ce7", "#3a96ee", "#46a1f1", "#58adf3"], SEA, SHORE);
    for (let i = 0; i < 14; i++) out += rect(r() * W, SEA + 1.5 + r() * (SHORE - SEA - 4), 3 + r() * 5, 0.8, "#ffffff", ' opacity=".7"');
    out += rect(0, SHORE - 2, W, 2.2, "#eaf6ff") + rect(0, SHORE - 0.6, W, 1, "#ffffff");
    out += bands(["#f3e1aa", "#eed99f", "#e8d094", "#e2c789", "#dcbf7f"], SHORE, H);
    for (let i = 0; i < 70; i++) out += rect(r() * W, SHORE + 3 + r() * (GROUND - 8), 1.2, 0.7, r() > 0.5 ? "#fbefc8" : "#cfb273");
    // palm tree
    out += poly([[142, 90], [145, 90], [148, 52], [145.5, 52]], "#7a5530");
    for (const [dx, dy] of [[-16, 6], [-10, -2], [0, -5], [10, -2], [17, 7], [-6, 10], [8, 11]]) {
      const x = 147;
      const y = 51;
      out += poly([[x, y], [x + dx * 0.55, y + dy - 4], [x + dx, y + dy], [x + dx * 0.55, y + dy + 1.6]], dx % 2 ? "#2f9a4f" : "#3cae5c");
    }
    out += ellipse(16, 86, 10, 4, "#8d7a62") + ellipse(22, 84, 6, 3, "#a08c72");
    return out;
  },

  cave() {
    const r = rng(77);
    let out = bands(["#171121", "#1d1529", "#241b32", "#2b213a"], 0, HORIZON);
    for (let i = 0; i < 6; i++) out += ellipse(r() * W, 3 + r() * 14, 12 + r() * 16, 3 + r() * 4, "#2e2440", ' opacity=".8"');
    out += bands(["#3a2f46", "#41364e", "#483d56", "#4f445e", "#564b65"], HORIZON, H);
    for (let i = 0; i < 45; i++) out += rect(r() * W, HORIZON + 3 + r() * (GROUND - 8), 2 + r() * 4, 0.9, r() > 0.5 ? "#5e5470" : "#352b40");
    // stalactites (kept inside the back wall)
    let x = -2;
    while (x < W + 4) {
      const w = 5 + r() * 8;
      out += poly([[x, 0], [x + w, 0], [x + w * 0.5, 4 + r() * 10]], "#100b18");
      x += w * 0.8;
    }
    // stalagmites
    x = 4;
    while (x < W) {
      const w = 4 + r() * 6;
      const base = 90;
      if (r() > 0.55) out += poly([[x, base], [x + w, base], [x + w * 0.5, base - 6 - r() * 12]], "#2a2034");
      x += w + 6 + r() * 14;
    }
    // glowing crystals
    for (const [cx, cy, s] of [[30, 60, 1], [128, 52, 1.3]]) {
      out += circle(cx, cy - 4 * s, 16 * s, "#5ad8ff", ' opacity=".12"') + circle(cx, cy - 4 * s, 9 * s, "#5ad8ff", ' opacity=".16"');
      out += poly([[cx - 3 * s, cy], [cx - 1.5 * s, cy - 11 * s], [cx, cy]], "#6ee3ff") + poly([[cx, cy], [cx + 1.6 * s, cy - 15 * s], [cx + 3.4 * s, cy]], "#9aefff") + poly([[cx + 3.4 * s, cy], [cx + 5 * s, cy - 8 * s], [cx + 6.6 * s, cy]], "#52c6e8");
    }
    return out;
  },

  dungeon() {
    const r = rng(91);
    const BH = 5; // brick height
    const BW = 9; // brick width
    // brick wall, one course at a time so every row is offset
    let out = rect(0, 0, W, HORIZON, "#4a4e5d");
    for (let row = 0; row * BH < HORIZON + BH; row++) {
      const y = row * BH;
      const off = row % 2 ? BW / 2 : 0;
      out += rect(0, y + BH - 0.7, W, 0.7, "#2f323d");
      for (let x = -off; x < W; x += BW) out += rect(x + BW - 0.6, y, 0.6, BH, "#2f323d");
      for (let i = 0; i < 3; i++) out += rect(r() * W, y + 0.5 + r() * (BH - 2.5), 2 + r() * 3, 0.8, r() > 0.5 ? "#575b6b" : "#43475a");
    }
    out += rect(0, 0, W, 5, "#000", ' opacity=".35"') + rect(0, 5, W, 5, "#000", ' opacity=".2"') + rect(0, 10, W, 5, "#000", ' opacity=".08"');
    // doorway
    out += `<path d="M66 ${HORIZON} V12 Q66 5 80 5 Q94 5 94 12 V${HORIZON} Z" fill="#12121a"/>` + `<path d="M62 ${HORIZON} V12 Q62 2 80 2 Q98 2 98 12 V${HORIZON} H94 V12 Q94 5 80 5 Q66 5 66 12 V${HORIZON} Z" fill="#6a6e7e"/>`;
    // torches
    for (const tx of [30, 130]) {
      out += circle(tx, 9, 10, "#ff9a3a", ' opacity=".14"') + circle(tx, 9, 5.5, "#ffb24a", ' opacity=".2"');
      out += rect(tx - 1, 11, 2, 5, "#2a2a30") + rect(tx - 2.2, 10.2, 4.4, 1.4, "#3b3b44");
      out += poly([[tx - 1.8, 10.2], [tx, 3.5], [tx + 1.8, 10.2]], "#ff8a1e") + poly([[tx - 0.9, 10.2], [tx, 6], [tx + 0.9, 10.2]], "#ffe27a");
    }
    // flagstone floor
    out += bands(["#6e7282", "#686c7c", "#626676", "#5c6070", "#565a69"], HORIZON, H);
    const rows = [HORIZON, 27, 35, 45, 57, 72, 90];
    for (let i = 0; i < rows.length - 1; i++) {
      const y = rows[i];
      const h = rows[i + 1] - y;
      const w = 12 + i * 6;
      out += rect(0, y, W, 0.8, "#2f323d");
      for (let x = (i % 2 ? w / 2 : 0); x < W; x += w) out += rect(x, y, 0.7, h, "#2f323d");
    }
    out += rect(0, HORIZON, W, 4, "#000", ' opacity=".25"');
    return out;
  },

  night() {
    const r = rng(113);
    let out = bands(["#060a28", "#0b1136", "#111a46", "#182256", "#202b66", "#293476"], 0, HORIZON);
    for (let i = 0; i < 40; i++) {
      const s = r() > 0.85 ? 1 : 0.55;
      out += rect(r() * W, r() * (HORIZON - 2), s, s, r() > 0.7 ? "#ffe9a8" : "#ffffff", ` opacity="${n(0.5 + r() * 0.5)}"`);
    }
    out += circle(118, 8, 8, "#f4f1d0", ' opacity=".1"') + circle(118, 8, 5, "#f6f3d8");
    out += circle(116.2, 6.4, 0.9, "#dedbb8") + circle(119.6, 9.6, 0.7, "#dedbb8") + circle(119.2, 5.6, 0.5, "#dedbb8");
    out += ellipse(30, HORIZON + 2, 56, 5, "#17224f") + ellipse(128, HORIZON + 2.5, 60, 5.5, "#141e48");
    for (let x = -4; x < 168; x += 10) out += pine(x + r() * 4, HORIZON + 2, (12 + r() * 9) * 0.6, "#0a1030", "#05081c");
    out += bands(["#1e3c4b", "#193442", "#152d3a", "#112632", "#0e202b"], HORIZON, H);
    for (let i = 0; i < 70; i++) out += rect(r() * W, HORIZON + 4 + r() * (GROUND - 10), 1.5, 0.8, r() > 0.5 ? "#2a5566" : "#0c1c26");
    for (let i = 0; i < 9; i++) {
      const x = 14 + r() * 132;
      const y = 30 + r() * 50;
      out += circle(x, y, 2.2, "#ffe46a", ' opacity=".18"') + circle(x, y, 0.7, "#fff3a0");
    }
    out += pine(8, H + 5, 60, "#070c24", "#05081c") + pine(152, H + 5, 54, "#070c24", "#05081c");
    return out;
  }
};

/** Keys of the stock backdrops, in menu order. "plains" is the original CSS scene. */
export const STOCK_KEYS = ["plains", "forest", "desert", "mountains", "snow", "seaside", "cave", "dungeon", "night"];

/** The full SVG markup of a stock scene (null for "plains", which is drawn by CSS). */
export function stockSvg(key) {
  const scene = SCENES[key];
  if (!scene) return null;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges">${scene()}</svg>`;
}

/** A CSS `url(...)` value for a stock scene, or null for "plains". */
export function stockUrl(key) {
  const svg = stockSvg(key);
  return svg ? `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")` : null;
}
