/* global window, document, CustomEvent */
// PROTOTYPE. Throwaway specimen page for the font shortlist (issue #44).
// One Phaser game per candidate, each at the game's native 180 px width,
// drawing the font through Phaser's own BitmapText from the converted
// PNG + XML. Each canvas is snapshotted and shown at 1x and 4x.
import { AUTO, Game, Scene } from 'phaser';

const FONTS = [
  { key: 'pixel-operator-8', label: 'Pixel Operator 8' },
  { key: 'monogram', label: 'monogram' },
  { key: 'galmuri7', label: 'Galmuri7' },
  { key: 'mocci-7', label: 'Dogica Pixel (converted as mocci-7, see SHORTLIST.md)' },
];

const WIDTH = 180;
const WATER = 0x2f6f8f;
const BANK = 0x3d6b2a;
const CREAM = 0xf4e9c8;
const INK = 0x2b2118;
const BRASS = 0xd9a441;
const RED = 0xb8322a;
const SIGN = 0x6b4a2b;

const HUD_FORMS = ['1240 m', '1240m', '1240', '99999 m'];
const HUD_DISTANCE = HUD_FORMS[0];
const BANK_PLANNED = 26; // (180 - 128 water) / 2
const BANK_MINIMUM = 16;

const SIGNS = ['NO WAKE', 'HIPPOS NEXT 2 KM', 'ZONE 3: THE NARROWS', 'SPEED LIMIT 4 KNOTS!'];

const REPORT = [
  'RIVER AUTHORITY - INCIDENT REPORT #0042',
  'Vessel: Probably Fine (launch, steam).',
  'Cause: Hippopotamus (Disgruntled)',
  'The Probably Fine was, in the end, not.',
  'Distance: 1,240 m. Rank: Bilge Apprentice.',
  'Remarks: "Unscheduled" stops [sic] were 100% the vessel\'s fault; see s.4(b) & form 7/C. Queries? Write to: claims@river.auth ~ #12 {urgent}',
];

// All 95 printable ASCII characters, 16 per row so every font fits 180 px.
const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
const CHARSET = ASCII.match(/.{1,16}/g);

class Specimen extends Scene {
  constructor(font) {
    super('Specimen');
    this.font = font;
  }

  preload() {
    const base = `font-shortlist/fonts/${this.font.key}/${this.font.key}`;
    this.load.bitmapFont(this.font.key, `${base}.png`, `${base}.xml`);
  }

  text(x, y, str, tint, maxWidth = 0) {
    const t = this.add.bitmapText(x, y, this.font.key, str);
    if (maxWidth) t.setMaxWidth(maxWidth);
    t.setTint(tint);
    return t;
  }

  // A HUD strip: banks of `bank` px, water between, pips on the left bank,
  // distance right-aligned on the right bank. Returns the strip's bottom.
  hudStrip(y, bank) {
    const lineHeight = this.lineHeight;
    const h = lineHeight + 4;
    const g = this.add.graphics();
    g.fillStyle(WATER).fillRect(0, y, WIDTH, h);
    g.fillStyle(BANK)
      .fillRect(0, y, bank, h)
      .fillRect(WIDTH - bank, y, bank, h);
    // Water edge markers, so text spilling over the water is obvious.
    g.fillStyle(RED)
      .fillRect(bank, y, 1, h)
      .fillRect(WIDTH - bank - 1, y, 1, h);
    for (let i = 0; i < 3; i++) {
      g.fillStyle(CREAM).fillRect(2 + i * 4, y + 2, 3, 3);
      g.fillStyle(RED).fillRect(3 + i * 4, y + 3, 1, 1);
    }
    const t = this.text(0, y + 2, HUD_DISTANCE, CREAM);
    t.setX(WIDTH - 1 - Math.round(t.width));
    return y + h;
  }

  create() {
    this.lineHeight = this.cache.bitmapFont.get(this.font.key).data.lineHeight;
    const g = this.add.graphics();
    let y = 0;

    // HUD over the planned 26 px banks, then over the 16 px minimum.
    const wide = this.hudStrip(y, BANK_PLANNED);
    y = this.hudStrip(wide + 1, BANK_MINIMUM) + 2;

    // Bank signs: brass-edged boards, capitals in cream.
    g.fillStyle(BANK).fillRect(0, y, WIDTH, SIGNS.length * (this.lineHeight + 5) + 2);
    y += 2;
    for (const s of SIGNS) {
      const t = this.text(0, 0, s, CREAM);
      const w = Math.round(t.width) + 4;
      const x = Math.round((WIDTH - w) / 2);
      g.fillStyle(BRASS).fillRect(x - 1, y - 1, w + 2, this.lineHeight + 4);
      g.fillStyle(SIGN).fillRect(x, y, w, this.lineHeight + 2);
      t.setPosition(x + 2, y + 1);
      t.setDepth(1);
      y += this.lineHeight + 5;
    }
    y += 2;

    // Incident report: ink on cream, wrapped to the card.
    const cardTop = y;
    const card = this.add.graphics();
    y += 3;
    for (const line of REPORT) {
      const t = this.text(5, y, line, INK, WIDTH - 10);
      t.setDepth(1);
      y += Math.round(t.height) + 2;
    }
    card.fillStyle(CREAM).fillRect(2, cardTop, WIDTH - 4, y - cardTop + 1);
    card.fillStyle(RED).fillRect(2, cardTop, WIDTH - 4, 1);
    y += 3;

    // Full printable ASCII, cream on dark.
    const charsetTop = y;
    const bg = this.add.graphics();
    y += 2;
    for (const line of CHARSET) {
      const t = this.text(2, y, line, CREAM);
      t.setDepth(1);
      y += this.lineHeight + 1;
    }
    bg.fillStyle(INK).fillRect(0, charsetTop, WIDTH, y - charsetTop + 1);
    y += 1;

    // Widths of other HUD forms, measured but not drawn.
    const widths = {};
    for (const s of HUD_FORMS) {
      const t = this.add.bitmapText(0, 0, this.font.key, s).setVisible(false);
      widths[s] = Math.round(t.width);
    }
    this.hudWidths = widths;

    this.scale.resize(WIDTH, y);
    this.game.events.once('postrender', () => {
      this.game.renderer.snapshot((img) => {
        window.dispatchEvent(
          new CustomEvent('specimen', {
            detail: { key: this.font.key, img, hudWidths: this.hudWidths },
          }),
        );
      });
    });
  }
}

const results = {};
window.specimenResults = results;

const list = document.getElementById('specimens');
for (const font of FONTS) {
  const section = document.createElement('section');
  section.id = font.key;
  section.innerHTML = `<h2>${font.label}</h2><div class="row"><figure><div class="native"></div><figcaption>1x (native)</figcaption></figure><figure><div class="x4"></div><figcaption>4x</figcaption></figure><dl class="facts"></dl></div>`;
  list.append(section);
  const host = document.createElement('div');
  host.className = 'phaser-host';
  section.append(host);
  new Game({
    type: AUTO,
    parent: host,
    width: WIDTH,
    height: 400,
    pixelArt: true,
    roundPixels: true,
    backgroundColor: '#000000',
    banner: false,
    scene: new Specimen(font),
  });
}

window.addEventListener('specimen', (e) => {
  const { key, img, hudWidths } = e.detail;
  const section = document.getElementById(key);
  const native = img.cloneNode();
  section.querySelector('.native').append(native);
  const big = img.cloneNode();
  big.style.width = `${img.width * 4}px`;
  section.querySelector('.x4').append(big);
  results[key] = { hudWidths, png: img.src };
  section.querySelector('.facts').insertAdjacentHTML(
    'beforeend',
    Object.entries(hudWidths)
      .map(([s, w]) => `<dt>"${s}" width</dt><dd>${w} px</dd>`)
      .join('') +
      `<dt>Bank width</dt><dd>${BANK_PLANNED} px planned, ${BANK_MINIMUM} px minimum</dd>`,
  );
  if (Object.keys(results).length === FONTS.length) document.body.dataset.ready = 'true';
});
