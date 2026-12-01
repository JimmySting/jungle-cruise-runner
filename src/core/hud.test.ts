import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hudDistance } from './hud';
import { BANK_WIDTH } from './run';

/**
 * How wide `text` draws in Galmuri7, in native px, from the font's own BMFont
 * data: every glyph's advance, then the last glyph's ink. The font has no kerning.
 */
const galmuri7Width = (text: string): number => {
  const xml = readFileSync(
    new URL('../assets/fonts/galmuri7/galmuri7.xml', import.meta.url),
    'utf8',
  );
  const glyphs = new Map<number, { width: number; xoffset: number; xadvance: number }>();
  for (const [tag] of xml.matchAll(/<char [^>]*\/>/g)) {
    const attr = (name: string) => Number(new RegExp(`\\b${name}="(-?\\d+)"`).exec(tag)![1]);
    glyphs.set(attr('id'), {
      width: attr('width'),
      xoffset: attr('xoffset'),
      xadvance: attr('xadvance'),
    });
  }
  const chars = [...text].map((char) => glyphs.get(char.codePointAt(0)!)!);
  const last = chars.at(-1)!;
  return chars.slice(0, -1).reduce((x, glyph) => x + glyph.xadvance, 0) + last.xoffset + last.width;
};

describe('HUD distance', () => {
  it.each([
    [0, '0m'],
    [1240, '1240m'],
    [9999, '9999m'],
    [10_000, '10000'],
    [12_400, '12400'],
    [99_999, '99999'],
  ])('shows %i m as %j', (metres, text) => {
    expect(hudDistance(metres)).toBe(text);
  });

  it.each([9999, 99_999])('fits %i m inside the 26 px right bank', (metres) => {
    expect(BANK_WIDTH).toBe(26);
    expect(galmuri7Width(hudDistance(metres))).toBeLessThanOrEqual(26);
  });

  it('measures "99999" at 24 px, so the measure itself is sound', () => {
    // Five 4 px digits, each advancing 5 px: four advances and the last digit's ink.
    expect(galmuri7Width('99999')).toBe(24);
  });
});
