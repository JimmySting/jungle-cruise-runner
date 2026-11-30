import { describe, expect, it } from 'vitest';
import { sizeView } from './view';

describe('sizeView', () => {
  it.each([
    {
      name: 'a 360×560 phone at DPR 3 fills its width',
      viewport: { width: 360, height: 560, devicePixelRatio: 3 },
      expected: { scale: 5, viewWidth: 180, viewHeight: 336, barWidth: 90, barHeight: 0 },
    },
    {
      name: 'a tall 390×844 phone at DPR 3 is capped at 400 high',
      viewport: { width: 390, height: 844, devicePixelRatio: 3 },
      expected: { scale: 6, viewWidth: 180, viewHeight: 400, barWidth: 45, barHeight: 66 },
    },
    {
      name: 'a 1920×1080 desktop window gets a centred column with side bars',
      viewport: { width: 1920, height: 1080, devicePixelRatio: 1 },
      expected: { scale: 3, viewWidth: 180, viewHeight: 360, barWidth: 690, barHeight: 0 },
    },
    {
      name: 'a landscape 844×390 phone at DPR 3 gets a small centred column',
      viewport: { width: 844, height: 390, devicePixelRatio: 3 },
      expected: { scale: 3, viewWidth: 180, viewHeight: 390, barWidth: 996, barHeight: 0 },
    },
    {
      name: 'a fractional DPR of 2.75 rounds device pixels down',
      viewport: { width: 393, height: 851, devicePixelRatio: 2.75 },
      expected: { scale: 6, viewWidth: 180, viewHeight: 390, barWidth: 0, barHeight: 0 },
    },
    {
      name: 'a window smaller than 180×320 keeps scale 1 and crops',
      viewport: { width: 160, height: 300, devicePixelRatio: 1 },
      expected: { scale: 1, viewWidth: 180, viewHeight: 320, barWidth: 0, barHeight: 0 },
    },
  ])('$name', ({ viewport, expected }) => {
    expect(sizeView(viewport)).toEqual(expected);
  });
});
