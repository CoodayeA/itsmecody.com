// The dirt under the field: click it and a beagle digs there. Five things are buried.
(() => {
  const section = document.getElementById("dig");
  const canvas = document.getElementById("dig-canvas");
  if (!section || !canvas) return;
  const ctx = canvas.getContext("2d");
  const soil = document.createElement("canvas"); // painted once, then dug away
  const sg = soil.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const slots = [...section.querySelectorAll("[data-find]")];
  const count = section.querySelector("[data-count-found]");
  const digAll = section.querySelector("[data-dig-all]");

  const COLORS = {
    S: "#c9d3d6", D: "#22303a", g: "#7be07a", y: "#ffd24a", k: "#5a6b74",
    P: "#2b2f55", Y: "#ffd60a", T: "#2dd4bf", M: "#ff4f95",
    W: "#fffdf7", s: "#c9c2ae", R: "#e8553f", B: "#cd843e",
  };
  const ART = {
    rack: ["SSSSSSSSSSSS", "SDgDDDDDDDDS", "SSSSSSSSSSSS", "SDgDDDDDDDDS", "SSSSSSSSSSSS", "SDyDDDDDDDDS", "SSSSSSSSSSSS", ".kk......kk."],
    badge: ["....RR....", "...R..R...", "..R....R..", ".WWWWWWWW.", ".WBBBWWWW.", ".WBBBWkkW.", ".WBBBWWWW.", ".WWWWWkkW.", ".WWWWWWWW."],
    phone: [".kkkkkk.", "kPPPPPPk", "kPYYPPPk", "kPPYYPPk", "kPPPPPPk", "kPTPPMPk", "kTTTMMMk", "kPPPPPPk", ".kkkkkk."],
    homelab: ["SSSSSSSSSSSS", "SDDDDDDDDDDS", "SDggDgggDDDS", "SDDDDDDDDDDS", "SDgDggDDDDDS", "SDDDDDDDDDDS", "SSSSSSSSSSSS", ".....kk.....", "...kkkkkk..."],
    letter: ["WWWWWWWWWWWW", "WsWWWWWWWWsW", "WWsWWWWWWsWW", "WWWsWWWWsWWW", "WWWWsRRsWWWW", "WWWWWRRWWWWW", "WWWWWWWWWWWW", "WWWWWWWWWWWW"],
  };
  // where each find sits, as a share of the patch: [wide screens, phones]
  const PLACES = {
    rack: [[0.2, 0.66], [0.24, 0.3]],
    badge: [[0.38, 0.4], [0.78, 0.42]],
    phone: [[0.56, 0.72], [0.26, 0.6]],
    homelab: [[0.74, 0.4], [0.74, 0.72]],
    letter: [[0.88, 0.76], [0.34, 0.86]],
  };

  const hash = (i) => {
    let x = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
    x ^= x >>> 13;
    return ((Math.imul(x, 0xc2b2ae35) ^ (x >>> 16)) >>> 0) / 4294967296;
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const shade = (hex, k) => `rgb(${[1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).join()})`;

  let W = 0, H = 0, C = 5, cols = 0, rows = 0, dpr = 1, time = 0;
  let dug = new Uint8Array(0);
  let pal, finds = [], crumbs = [], barks = [];
  const { SPRITE_W, SPRITE_H } = Beagle;
  const dog = { x: 0, y: 0, tx: 0, ty: 0, vx: 0, vy: 0, face: 1, stride: 0, wag: 0, head: 0 }; // x, y is its middle
  let queue = [];

  slots.forEach((slot) => {
    const art = ART[slot.dataset.find];
    const w = art[0].length, h = art.length;
    const cells = art.flatMap((row, r) => [...row].map((ch, c) => (ch === "." ? "" : `<path fill="${COLORS[ch]}" d="M${c} ${r}h1v1h-1z"/>`)));
    slot.querySelector(".art").innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="${w * 5}" height="${h * 5}" shape-rendering="crispEdges" aria-hidden="true">${cells.join("")}</svg>`;
  });

  function readPalette() {
    const dark = document.documentElement.dataset.theme !== "light";
    const css = getComputedStyle(document.documentElement);
    pal = {
      field: css.getPropertyValue("--field").trim(),
      soil: dark ? ["#5d4029", "#4e3523", "#40291c"] : ["#a06a3c", "#8a5731", "#724528"],
      hole: dark ? "#20150f" : "#46291a",
      stone: dark ? "#7d7366" : "#c2b299",
      root: dark ? "#7a5a3a" : "#c9975f",
      dog: { K: dark ? "#4a423e" : "#2e2926", T: "#cd843e", W: "#fffdf7", E: "#864c22", N: "#141210", O: "#141210", F: "#965e2c" },
      text: "#ffffff",
    };
  }

  // ---------- soil ----------
  const block = (c, r, color) => {
    sg.fillStyle = color;
    sg.fillRect(c * C, r * C, C, C);
  };
  const hollow = (c, r) => block(c, r, shade(pal.hole, 0.88 + hash(r * 977 + c) * 0.24));

  function paintSoil() {
    soil.width = canvas.width;
    soil.height = canvas.height;
    sg.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        if (dug[r * cols + c]) {
          hollow(c, r);
          continue;
        }
        const layer = clamp(Math.floor((r / rows) * 3 + Math.sin(c * 0.05) * 0.18 + hash(r * 4099 + c) * 0.25 - 0.1), 0, 2);
        block(c, r, shade(pal.soil[layer], 0.95 + hash(r * 31 + c * 7) * 0.1));
      }
    // stones, then the ragged underside of the grass
    for (let i = 0; i < (cols * rows) / 260; i++) {
      const c0 = Math.floor(hash(i * 3 + 1) * cols), r0 = 8 + Math.floor(hash(i * 3 + 2) * (rows - 8)), w = 1 + Math.floor(hash(i * 3 + 3) * 4);
      for (let c = c0; c < c0 + w; c++)
        for (let r = r0; r < r0 + Math.ceil(w / 2); r++) if (c < cols && r < rows && !dug[r * cols + c]) block(c, r, shade(pal.stone, r === r0 ? 1 : 0.8));
    }
    for (let c = 0; c < cols; c++) {
      const depth = 2 + Math.round(1.5 * Math.sin(c * 0.09) + hash(c + 50) * 3);
      for (let r = 0; r < depth; r++) block(c, r, pal.field);
      if (hash(c + 900) < 0.12) for (let r = depth; r < depth + 3 + hash(c) * 7; r++) if (!dug[r * cols + c]) block(c + (r % 3 === 0 ? 1 : 0), r, pal.root);
    }
  }

  function carve(x, y, rx, ry) {
    const c0 = x / C, r0 = y / C;
    let fresh = 0;
    for (let r = Math.max(5, Math.floor(r0 - ry)); r <= Math.min(rows - 1, r0 + ry); r++)
      for (let c = Math.max(0, Math.floor(c0 - rx)); c <= Math.min(cols - 1, c0 + rx); c++) {
        const i = r * cols + c;
        if (dug[i] || Math.hypot((c - c0) / rx, (r - r0) / ry) > 0.9 + hash(i) * 0.14) continue;
        dug[i] = 1;
        hollow(c, r);
        if (fresh++ % 5 === 0 && !reduced && crumbs.length < 160)
          crumbs.push({ x: c * C, y: r * C, vx: -dog.face * (30 + Math.random() * 130), vy: -60 - Math.random() * 130, life: 0.7, color: pal.soil[Math.floor(Math.random() * 3)] });
      }
    return fresh;
  }

  // ---------- finds ----------
  function setCount() {
    const n = finds.filter((f) => f.found).length;
    if (count) count.textContent = n;
    if (digAll) digAll.hidden = n === finds.length;
  }
  function reveal(f) {
    if (f.found) return;
    f.found = true;
    carve(f.x, f.y, 10, 8);
    f.slot.classList.add("found");
    const hadFocus = f.slot.contains(document.activeElement);
    f.slot.querySelector(".unknown").hidden = true;
    if (hadFocus) f.slot.focus({ preventScroll: true });
    if (!reduced) barks.push({ x: f.x, y: f.y - 7 * C, text: ["sniff!", "got one", "woof!"][Math.floor(Math.random() * 3)], life: 1.6 });
    setCount();
  }
  const near = (f) => Math.hypot((dog.x - f.x) / 1.4, dog.y - f.y) < 13 * C;

  function sendTo(x, y) {
    dog.tx = clamp(x, (SPRITE_W / 2) * C, W - (SPRITE_W / 2) * C);
    dog.ty = clamp(y, (SPRITE_H / 2 + 3) * C, H - (SPRITE_H / 2 + 1) * C);
    if (!reduced) return start();
    // no animation: dig the whole tunnel at once
    const steps = Math.ceil(Math.hypot(dog.tx - dog.x, dog.ty - dog.y) / (4 * C)) || 1;
    const sx = dog.x, sy = dog.y;
    dog.face = dog.tx < dog.x ? -1 : 1;
    for (let i = 1; i <= steps; i++) {
      dog.x = sx + ((dog.tx - sx) * i) / steps;
      dog.y = sy + ((dog.ty - sy) * i) / steps;
      carve(dog.x, dog.y, 14, 9);
      finds.forEach((f) => near(f) && reveal(f));
    }
    draw(0);
  }
  // stand beside the find, on whichever side has room, so it stays in view
  const sendToFind = (f) => sendTo(f.x + (dog.x < f.x ? -1 : 1) * 16 * C, f.y);

  function next() {
    queue = queue.filter((f) => !f.found);
    if (queue.length) sendToFind(queue[0]);
  }

  // ---------- frame ----------
  function update(dt) {
    time += dt;
    const dx = dog.tx - dog.x, dy = dog.ty - dog.y, dist = Math.hypot(dx, dy);
    if (dist > 2) {
      const ahead = Math.floor((dog.y + (dy / dist) * 10 * C) / C) * cols + Math.floor((dog.x + (dx / dist) * 15 * C) / C);
      const speed = Math.min((dug[ahead] ? 70 : 44) * C, 20 + dist * 6);
      dog.vx = (dx / dist) * speed;
      dog.vy = (dy / dist) * speed;
      dog.x += dog.vx * dt;
      dog.y += dog.vy * dt;
      if (Math.abs(dx) > 3 * C) dog.face = dx > 0 ? 1 : -1;
      dog.stride += speed * dt;
      dog.head = Math.min(1, dog.head + dt * 5);
      carve(dog.x, dog.y, 14, 9);
    } else {
      dog.vx = dog.vy = 0;
      dog.head = Math.max(0, dog.head - dt * 5);
      if (queue.length) reveal(queue[0]); // arrived, even if the edge kept it at a distance
      next();
    }
    dog.wag += dt * 9;
    for (const f of finds) if (!f.found && near(f)) reveal(f);
  }

  function draw(dt) {
    ctx.globalAlpha = 1;
    ctx.drawImage(soil, 0, 0, W, H);
    for (const f of finds) {
      const x0 = Math.round(f.x / C - f.art[0].length / 2) * C, y0 = Math.round(f.y / C - f.art.length / 2) * C;
      if (f.found) {
        f.art.forEach((row, r) => [...row].forEach((ch, c) => {
          if (ch === ".") return;
          ctx.fillStyle = COLORS[ch];
          ctx.fillRect(x0 + c * C, y0 + r * C, C, C);
        }));
      } else {
        // a glint, so there is something to aim for
        const tw = reduced ? 1 : 0.55 + 0.45 * Math.sin(time * 3 + f.x);
        ctx.globalAlpha = tw;
        ctx.fillStyle = "#fff3b0";
        const gx = Math.round(f.x / C) * C, gy = Math.round(f.y / C) * C;
        ctx.fillRect(gx, gy - C, C, 3 * C);
        ctx.fillRect(gx - C, gy, 3 * C, C);
        ctx.globalAlpha = 1;
      }
    }
    const ox = Math.round(dog.x / C - SPRITE_W / 2) * C, oy = Math.round(dog.y / C - SPRITE_H / 2) * C;
    for (const [r, c, ch] of Beagle.cells(dog, C)) {
      if (!pal.dog[ch]) continue;
      const px = ox + (dog.face > 0 ? c : SPRITE_W - 1 - c) * C, py = oy + r * C;
      ctx.fillStyle = "#1a100a";
      ctx.fillRect(px, py, C, C);
      ctx.fillStyle = shade(pal.dog[ch], 0.92 + hash(r * 31 + c) * 0.14);
      ctx.fillRect(px + 0.3, py + 0.3, C - 0.6, C - 0.6);
    }
    crumbs = crumbs.filter((p) => (p.life -= dt) > 0);
    for (const p of crumbs) {
      p.vy += 500 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x / C) * C, Math.round(p.y / C) * C, C, C);
    }
    barks = barks.filter((b) => (b.life -= dt) > 0);
    ctx.font = '500 15px "Geist Mono", ui-monospace, monospace';
    ctx.textAlign = "center";
    for (const b of barks) {
      ctx.fillStyle = pal.text;
      ctx.fillText(b.text, clamp(b.x, 40, W - 40), Math.max(34, b.y - (1.6 - b.life) * 14));
    }
  }

  let last = 0, raf = 0, visible = false;
  function loop(t) {
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
    last = t;
    update(dt);
    draw(dt);
    raf = requestAnimationFrame(loop);
  }
  function start() {
    if (reduced || raf || !visible || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }
  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || (r.width === W && r.height === H)) return;
    const first = !W, fx = dog.x / (W || 1), fy = dog.y / (H || 1);
    W = r.width;
    H = r.height;
    C = W < 640 ? 4 : W < 1100 ? 5 : 6;
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cols = Math.ceil(W / C);
    rows = Math.ceil(H / C);
    dug = new Uint8Array(cols * rows);
    const found = new Set(finds.filter((f) => f.found).map((f) => f.slot));
    finds = slots.map((slot) => {
      const [x, y] = PLACES[slot.dataset.find][W < 640 ? 1 : 0];
      return { slot, art: ART[slot.dataset.find], x: x * W, y: y * H, found: found.has(slot) };
    });
    queue = [];
    paintSoil();
    dog.x = dog.tx = first ? 13 * C : clamp(fx * W, 13 * C, W - 13 * C);
    dog.y = dog.ty = first ? 12 * C : clamp(fy * H, 12 * C, H - 9 * C);
    carve(dog.x, dog.y, 15, 10);
    finds.forEach((f) => f.found && carve(f.x, f.y, 10, 8));
    crumbs = [];
    draw(0);
  }

  // ---------- events ----------
  let played = false;
  const aim = (e) => {
    const r = canvas.getBoundingClientRect();
    played = true;
    queue = [];
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const f = finds.find((f) => Math.hypot(f.x - x, f.y - y) < 9 * C);
    f ? sendToFind(f) : sendTo(x, y);
  };
  canvas.addEventListener("click", aim);
  canvas.addEventListener("pointermove", (e) => e.pointerType === "mouse" && e.buttons === 1 && aim(e));
  slots.forEach((slot, i) => {
    slot.tabIndex = -1;
    slot.querySelector(".unknown").addEventListener("click", () => {
      played = true;
      queue = [finds[i]];
      if (reduced) reveal(finds[i]);
      next();
      if (reduced) sendToFind(finds[i]);
    });
  });
  digAll?.addEventListener("click", () => {
    played = true;
    if (reduced) {
      finds.forEach((f) => (sendToFind(f), reveal(f)));
      draw(0);
      return;
    }
    // nearest first, so it reads as one long dig
    let x = dog.x;
    const left = finds.filter((f) => !f.found);
    queue = [];
    while (left.length) {
      left.sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x));
      queue.push(left.shift());
      x = queue[queue.length - 1].x;
    }
    next();
  });

  section.classList.add("live"); // only hide the finds once there is a dog to dig them up
  readPalette();
  resize();
  setCount();
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    visible ? start() : stop();
    // dig up the first one unasked, to show how it works
    if (visible && !played && !reduced) {
      played = true;
      queue = [finds[0]];
      next();
    }
  }, { threshold: 0.35 }).observe(canvas);
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
  new MutationObserver(() => {
    readPalette();
    paintSoil();
    draw(0);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
})();
