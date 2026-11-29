/* global window, document, ImageData */
// PROTOTYPE. Draws each shortlisted palette as swatches, a role checklist and a
// launch/water/bank sample scene at the game's native 180 px width. Everything
// is drawn on canvas at page load from palettes.js, so nothing here is a
// generated image file.

(() => {
  const palettes = /** @type {any[]} */ (/** @type {any} */ (window).PALETTES);

  const W = 180; // native width (CONTEXT.md, Art direction)
  const H = 160; // a slice of the 320–400 px native height
  const BANK = 26; // planned bank width, from the font shortlist's HUD notes
  const SCALE = 3;
  const CRATE_X = 112; // top-left of the repair crate in the scene
  const CRATE_Y = 40;
  const CROP_PAD = 8; // pixels of water kept around the crate in its close-up

  // The Probably Fine, frame 1 of art/launch.grid (stand-in sprite, 16×24).
  const LAUNCH = [
    '.......kk.......',
    '......kRRk......',
    '.....kRrrRk.....',
    '.....kcttck.....',
    '....kcttttck....',
    '....kctbbtck....',
    '...kcttyyttck...',
    '...kctykkytck...',
    '...kcttyyttck...',
    '..kkkkkkkkkkkk..',
    '..krcrcrcrcrck..',
    '..krcrcrcrcrck..',
    '..krcrcrcrcrck..',
    '..krcrcrcecrck..',
    '..krcrcrcrcrck..',
    '..kRtRtRtRtRtk..',
    '..kkkkkkkkkkkkk.',
    '...kcttttttckff.',
    '...kctbttbtckf..',
    '...kcttdttttck..',
    '....kcttttck....',
    '....kRrrrrRk....',
    '.....kkkkkk.....',
    '................',
  ];

  // A 12×10 floating repair crate; `a` is the reserved accent (stencil + glint).
  const CRATE = [
    '.kkkkkkkkkk.',
    'kTTTTTTTTTTk',
    'kTdTTTTTTdTk',
    'kWWWWWWWWWWk',
    'kWdaaaaaadWk',
    'kWWWWWWWWWWk',
    'kTdTTTTTTdTk',
    'kTTTTTTTTTTk',
    '.kkkkkkkkkk.',
    '..LLLLLLLL..',
  ];

  /** @param {any} r @param {string} accent */
  function charMap(r, accent) {
    return {
      k: r.outline,
      R: r.redDark,
      r: r.red,
      c: r.cream,
      t: r.woodLight,
      b: r.wood,
      d: r.woodDark,
      y: r.brass,
      e: r.patch,
      f: r.pennant,
      T: r.woodLight,
      W: r.wood,
      a: accent,
      L: r.blues[2],
    };
  }

  /** @param {string} hex */
  const rgb = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));

  /** Deterministic noise so every palette gets the same scene layout. */
  /** @param {number} x @param {number} y */
  function noise(x, y) {
    let n = (x * 374761393 + y * 668265263) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  /** @param {number} w @param {number} h */
  function makePixels(w, h) {
    const img = new ImageData(w, h);
    return {
      img,
      /** @param {number} x @param {number} y @param {string} hex */
      set(x, y, hex) {
        if (x < 0 || y < 0 || x >= w || y >= h) return;
        const [r, g, b] = rgb(hex);
        const i = (y * w + x) * 4;
        img.data[i] = r;
        img.data[i + 1] = g;
        img.data[i + 2] = b;
        img.data[i + 3] = 255;
      },
    };
  }

  /** @param {{ set: (x: number, y: number, hex: string) => void }} px @param {string[]} grid @param {Record<string, string>} map @param {number} ox @param {number} oy */
  function blit(px, grid, map, ox, oy) {
    grid.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        if (ch !== '.') px.set(ox + x, oy + y, map[ch]);
      });
    });
  }

  /** Bank edge as distance from the screen side, bending gently so the river winds. */
  /** @param {number} y @param {number} side */
  function bankEdge(y, side) {
    const bend = Math.round(3 * Math.sin((y + side * 40) / 23) + 2 * Math.sin((y + side * 7) / 9));
    return BANK + bend;
  }

  /** @param {any} p @param {string} accent */
  function drawScene(p, accent) {
    const r = p.roles;
    const [gL, gM, gD] = r.greens;
    const [bL, bM, bD] = r.blues;
    const px = makePixels(W, H);

    for (let y = 0; y < H; y++) {
      const left = bankEdge(y, 0);
      const right = W - bankEdge(y, 1);
      const mid = (left + right) / 2;
      for (let x = 0; x < W; x++) {
        if (x < left || x >= right) {
          // Bank: dark ground, mid-green leaf clumps, light highlights.
          const n = noise(x >> 1, y >> 1);
          const fromEdge = x < left ? left - x : x - right + 1;
          let c = gD;
          if (n > 0.55) c = gM;
          if (n > 0.86 && fromEdge > 2) c = gL;
          if (fromEdge <= 1 && noise(x, y * 3) > 0.6) c = r.woodDark; // muddy lip
          px.set(x, y, c);
        } else {
          // Water: three bands, deepest in the middle.
          const d = Math.abs(x - mid) / ((right - left) / 2);
          px.set(x, y, d < 0.45 ? bD : d < 0.8 ? bM : bL);
        }
      }
      // Outline where land meets water, plus a one-pixel shadow on the water.
      px.set(left, y, r.outline);
      px.set(right - 1, y, r.outline);
      px.set(left + 1, y, bD);
      px.set(right - 2, y, bD);
    }

    // Overhanging foliage: leaf blobs that poke past the bank edge.
    for (let i = 0; i < 14; i++) {
      const side = i % 2;
      const y = 6 + i * 11 + Math.round(noise(i, 99) * 6);
      const edge = side === 0 ? bankEdge(y, 0) : W - bankEdge(y, 1);
      const rad = 3 + Math.round(noise(i, 7) * 2);
      const cx = side === 0 ? edge + 1 : edge - 2;
      for (let dy = -rad - 1; dy <= rad + 1; dy++) {
        for (let dx = -rad - 1; dx <= rad + 1; dx++) {
          const d2 = dx * dx + dy * dy;
          if (d2 <= rad * rad) {
            const hi = dx * (side === 0 ? -1 : 1) + dy < -rad / 2;
            px.set(cx + dx, y + dy, hi ? gL : d2 > (rad - 1) * (rad - 1) ? gD : gM);
          } else if (d2 <= (rad + 1) * (rad + 1)) {
            const x = cx + dx;
            const onWater = x > bankEdge(y + dy, 0) && x < W - bankEdge(y + dy, 1) - 1;
            if (onWater) px.set(x, y + dy, r.outline);
          }
        }
      }
    }

    // Ripple marks: short light dashes on the water (these are what scroll in game).
    for (let i = 0; i < 26; i++) {
      const y = Math.floor(noise(i, 3) * (H - 4)) + 2;
      const left = bankEdge(y, 0) + 5;
      const right = W - bankEdge(y, 1) - 8;
      const x = left + Math.floor(noise(i, 5) * (right - left));
      const len = 3 + Math.floor(noise(i, 11) * 3);
      for (let k = 0; k < len; k++) px.set(x + k, y, bL);
      px.set(x + 1, y + 1, bM);
    }

    // Wake behind the launch.
    const lx = 82;
    const ly = 92;
    for (let k = 0; k < 18; k++) {
      px.set(lx + 3 - (k >> 2), ly + 23 + k, bL);
      px.set(lx + 12 + (k >> 2), ly + 23 + k, bL);
    }

    // Steam puffs from the stack.
    for (const [cx, cy, rad] of [
      [lx + 8, ly - 4, 2],
      [lx + 10, ly - 10, 3],
      [lx + 7, ly - 17, 2],
    ]) {
      for (let dy = -rad; dy <= rad; dy++)
        for (let dx = -rad; dx <= rad; dx++)
          if (dx * dx + dy * dy <= rad * rad) px.set(cx + dx, cy + dy, r.cream);
    }

    const map = charMap(r, accent);
    blit(px, LAUNCH, map, lx, ly);
    blit(px, CRATE, map, CRATE_X, CRATE_Y);
    // The crate's code glint, in the accent colour.
    px.set(CRATE_X + 9, CRATE_Y + 1, accent);
    px.set(CRATE_X + 10, CRATE_Y, accent);
    return px.img;
  }

  /** @param {ImageData} img @param {number} scale @param {string} label */
  function figure(img, scale, label) {
    const fig = document.createElement('figure');
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    c.getContext('2d')?.putImageData(img, 0, 0);
    c.style.width = `${img.width * scale}px`;
    c.style.height = `${img.height * scale}px`;
    const cap = document.createElement('figcaption');
    cap.textContent = label;
    fig.append(c, cap);
    return fig;
  }

  /** @param {string} tag @param {string} [text] @param {string} [cls] */
  function el(tag, text, cls) {
    const e = document.createElement(tag);
    if (text) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  }

  /** @param {any} p */
  function roleTagsByHex(p) {
    /** @type {Record<string, string[]>} */
    const tags = {};
    const add = (/** @type {string} */ hex, /** @type {string} */ tag) =>
      (tags[hex] ??= []).push(tag);
    const r = p.roles;
    add(r.cream, 'cream');
    add(r.red, 'red');
    add(r.redDark, 'red 2');
    add(r.brass, 'brass');
    r.greens.forEach((/** @type {string} */ g, /** @type {number} */ i) =>
      add(g, `green ${i + 1}`),
    );
    r.blues.forEach((/** @type {string} */ b, /** @type {number} */ i) => add(b, `water ${i + 1}`));
    add(r.outline, 'outline');
    add(r.woodLight, 'wood');
    add(r.wood, 'wood');
    add(r.woodDark, 'wood');
    add(r.patch, 'detail');
    add(r.pennant, 'detail');
    for (const a of p.accents) add(a.hex, 'accent?');
    return tags;
  }

  /** @param {any} p */
  function checklist(p) {
    const r = p.roles;
    const has = (/** @type {string} */ h) => p.colors.includes(h);
    const distinct = (/** @type {string[]} */ hs) => new Set(hs).size === hs.length;
    const rows = [
      ['Cream', [r.cream]],
      ['Two reds', [r.red, r.redDark]],
      ['Brass / yellow', [r.brass]],
      ['Three greens', r.greens],
      ['Three water blues', r.blues],
      ['Dark outline', [r.outline]],
    ];
    const ul = el('ul', undefined, 'checklist');
    let allOk = true;
    for (const [label, hexes] of rows) {
      const ok = hexes.every(has) && distinct(hexes);
      allOk &&= ok;
      const li = el('li', undefined, ok ? 'ok' : 'bad');
      li.append(el('span', ok ? '✓ ' : '✗ '), el('span', `${label}: `));
      for (const h of hexes) li.append(chip(h));
      ul.append(li);
    }
    // Every role colour the scene uses (wood and details too) must be in the palette,
    // and no accent candidate may double as a role colour.
    const roleHexes = Object.values(r).flat();
    const accentsOk = p.accents.every(
      (/** @type {{hex: string}} */ a) => has(a.hex) && !roleHexes.includes(a.hex),
    );
    const rolesOk = roleHexes.every(has);
    allOk &&= accentsOk && rolesOk;
    if (!rolesOk || !accentsOk) {
      ul.append(el('li', '✗ a wood/detail role or accent is off-palette or reused', 'bad'));
    }
    const sizeOk = p.colors.length >= 28 && p.colors.length <= 42;
    const li = el('li', undefined, sizeOk ? 'ok' : 'bad');
    li.append(el('span', `${sizeOk ? '✓' : '✗'} ${p.colors.length} colours (about 32)`));
    ul.append(li);
    return { ul, allOk: allOk && sizeOk };
  }

  /** Hexes in `img` that are not palette colours (or not fully opaque). */
  /** @param {ImageData} img @param {string[]} colors */
  function offPalette(img, colors) {
    const off = new Set();
    for (let i = 0; i < img.data.length; i += 4) {
      const hex = [0, 1, 2].map((k) => img.data[i + k].toString(16).padStart(2, '0')).join('');
      if (img.data[i + 3] !== 255 || !colors.includes(hex)) off.add(hex);
    }
    return [...off];
  }

  /** @param {string} hex */
  function chip(hex) {
    const s = el('span', `#${hex}`, 'chip');
    s.style.setProperty('--c', `#${hex}`);
    return s;
  }

  /** @param {any} p */
  function swatches(p) {
    const tags = roleTagsByHex(p);
    const grid = el('div', undefined, 'swatches');
    for (const hex of p.colors) {
      const cell = el('div', undefined, 'swatch');
      const box = el('div', undefined, 'box');
      box.style.background = `#${hex}`;
      cell.append(box, el('code', hex), el('small', (tags[hex] ?? []).join(', ')));
      grid.append(cell);
    }
    return grid;
  }

  const root = document.getElementById('palettes');
  const overview = document.getElementById('overview');
  if (!root || !overview) return;

  for (const p of palettes) {
    const url = `https://lospec.com/palette-list/${p.slug}`;
    const firstAccent = p.accents[0].hex;
    const scene = drawScene(p, firstAccent);

    // Overview: every palette's scene side by side, native size ×2.
    overview.append(figure(scene, 2, p.name));

    const sec = el('section');
    sec.id = p.slug;
    const h2 = el('h2');
    const a = document.createElement('a');
    a.href = url;
    a.textContent = p.name;
    h2.append(a, el('span', ` by ${p.author}`, 'muted'));
    sec.append(h2, el('p', p.note));

    const facts = el('p', undefined, 'muted');
    facts.append(
      el('span', `Lospec: `),
      Object.assign(document.createElement('a'), { href: url, textContent: url }),
      el('span', ' · Licence: none stated on Lospec (see SHORTLIST.md).'),
    );
    sec.append(facts);

    const row = el('div', undefined, 'row');
    row.append(figure(scene, 1, '1× native'), figure(scene, SCALE, `${SCALE}×`));
    const side = el('div', undefined, 'side');
    const { ul, allOk } = checklist(p);
    const scenes = p.accents.map((/** @type {{hex: string}} */ acc, /** @type {number} */ i) =>
      i === 0 ? scene : drawScene(p, acc.hex),
    );
    const off = [
      ...new Set(scenes.flatMap((/** @type {ImageData} */ img) => offPalette(img, p.colors))),
    ];
    ul.append(
      el(
        'li',
        off.length
          ? `✗ off-palette pixels: ${off.join(' ')}`
          : '✓ every scene pixel is a palette colour',
        off.length ? 'bad' : 'ok',
      ),
    );
    const pass = allOk && !off.length;
    side.append(el('h3', pass ? 'Checklist: all met' : 'Checklist: PROBLEMS'), ul);

    side.append(el('h3', 'Repair crate accent candidates'));
    const crates = el('div', undefined, 'crates');
    for (const [i, acc] of p.accents.entries()) {
      const img = scenes[i];
      // Crop the crate and its surroundings out of the scene.
      const cw = CRATE[0].length + 2 * CROP_PAD;
      const ch = CRATE.length + 2 * CROP_PAD;
      const ox = CRATE_X - CROP_PAD;
      const oy = CRATE_Y - CROP_PAD;
      const crop = new ImageData(cw, ch);
      for (let y = 0; y < ch; y++)
        for (let x = 0; x < cw; x++)
          for (let k = 0; k < 4; k++)
            crop.data[(y * cw + x) * 4 + k] = img.data[((oy + y) * W + ox + x) * 4 + k];
      const f = figure(crop, 4, '');
      const cap = f.querySelector('figcaption');
      cap?.replaceChildren(chip(acc.hex), el('span', ` ${acc.why}`));
      crates.append(f);
    }
    side.append(crates);
    row.append(side);
    sec.append(
      row,
      el('h3', 'Swatches (Lospec order, with the role each colour plays here)'),
      swatches(p),
    );
    root.append(sec);
  }
})();
