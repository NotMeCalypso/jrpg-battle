/**
 * Retro screen transitions. All effects are DOM/CSS based, so there is no
 * dependency on the PIXI canvas.
 *
 * root  = .jrpg-root (the overlay). It starts with class "jrpg-pending":
 *         transparent background, stage hidden, so the map is still visible
 *         while the transition covers the screen.
 * types = "flash" | "mosaic" | "swirl" | "none"
 */

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const done = (anim) => anim.finished.catch(() => {});

function buildBlocks(fx, cols = 22) {
  fx.replaceChildren();
  const w = fx.clientWidth || window.innerWidth;
  const h = fx.clientHeight || window.innerHeight;
  const size = w / cols;
  const rows = Math.ceil(h / size);
  fx.classList.add("has-blocks");
  fx.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  fx.style.gridTemplateRows = `repeat(${rows}, ${size}px)`;
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const el = document.createElement("div");
      el.className = "jrpg-block";
      fx.append(el);
      cells.push({ el, r, c, rank: 0 });
    }
  }
  return { cells, cols, rows };
}

function clearFx(fx) {
  fx.replaceChildren();
  fx.classList.remove("has-blocks");
  fx.style.gridTemplateColumns = "";
  fx.style.gridTemplateRows = "";
  fx.style.background = "";
}

/** Assign each block a 0..1 rank that decides when it animates. */
function rank(blocks, mode, inward) {
  const cx = (blocks.cols - 1) / 2;
  const cy = (blocks.rows - 1) / 2;
  const keyed = blocks.cells.map((cell) => {
    let k;
    if (mode === "random") k = Math.random();
    else {
      // distance + angle gives a spiral-ish wavefront
      const dx = cell.c - cx;
      const dy = cell.r - cy;
      const angle = (Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI);
      k = Math.hypot(dx, dy) + angle * 5;
    }
    return { cell, k };
  });
  keyed.sort((a, b) => (inward ? b.k - a.k : a.k - b.k));
  keyed.forEach((o, i) => (o.cell.rank = i / Math.max(1, keyed.length - 1)));
}

async function sweep(blocks, to, duration) {
  const anims = blocks.cells.map((c) =>
    c.el.animate([{ opacity: 1 - to }, { opacity: to }], {
      duration: 100,
      delay: c.rank * duration,
      fill: "forwards",
      easing: "steps(2, end)"
    })
  );
  await Promise.all(anims.map(done));
}

async function flash(fx) {
  fx.style.background = "#fff";
  await done(fx.animate([{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], { duration: 170, iterations: 4, easing: "steps(2, end)" }));
  fx.style.background = "";
}

/** Cover the screen with blocks, run `mid`, then uncover. */
async function blockTransition(fx, mode, mid) {
  const blocks = buildBlocks(fx);
  rank(blocks, mode, true); // cover: outside -> centre
  await sweep(blocks, 1, 650);
  mid?.();
  await wait(120);
  rank(blocks, mode, false); // reveal: centre -> outside
  await sweep(blocks, 0, 650);
  clearFx(fx);
}

export async function playIn(root, type) {
  const fx = root.querySelector(".jrpg-fx");
  if (!type || type === "none") {
    root.classList.remove("jrpg-pending");
    return;
  }
  if (type === "swirl") {
    root.classList.remove("jrpg-pending");
    await done(
      root.animate(
        [
          { transform: "rotate(900deg) scale(0.01)", filter: "brightness(3)" },
          { transform: "none", filter: "none" }
        ],
        { duration: 1300, easing: "steps(18, end)" }
      )
    );
    return;
  }
  if (type === "flash") await flash(fx);
  await blockTransition(fx, type === "mosaic" ? "random" : "spiral", () => root.classList.remove("jrpg-pending"));
}

export async function playOut(root, type) {
  const fx = root.querySelector(".jrpg-fx");
  if (!type || type === "none") return;
  if (type === "swirl") {
    await done(
      root.animate(
        [
          { transform: "none", filter: "none" },
          { transform: "rotate(-900deg) scale(0.01)", filter: "brightness(3)" }
        ],
        { duration: 1000, easing: "steps(14, end)", fill: "forwards" }
      )
    );
    return;
  }
  await blockTransition(fx, type === "mosaic" ? "random" : "spiral", () => root.classList.add("jrpg-pending"));
}
