// View sizing: how the 180 px wide view fits the browser at a crisp scale.
// Presentation rather than a game rule, but Phaser-free, so it lives in the core.

/** Width of the view in native pixels, on every screen. */
export const VIEW_WIDTH = 180;
/** Shortest view height in native pixels; the scale is chosen so this always fits. */
export const MIN_VIEW_HEIGHT = 320;
/** Tallest view height in native pixels; taller screens get bars instead of more river. */
export const MAX_VIEW_HEIGHT = 400;

/** The browser's viewport: CSS pixel size and device pixels per CSS pixel. */
export interface Viewport {
  width: number;
  height: number;
  devicePixelRatio: number;
}

/** How the view sits on screen. Scale and bars are in device pixels. */
export interface ViewSize {
  /** Device pixels per native pixel, a whole number. */
  scale: number;
  /** Always `VIEW_WIDTH`. */
  viewWidth: number;
  /** Native pixels, from `MIN_VIEW_HEIGHT` to `MAX_VIEW_HEIGHT`. */
  viewHeight: number;
  /** Left bar in device pixels; the right bar gets this plus any odd pixel. */
  barWidth: number;
  /** Top bar in device pixels; the bottom bar gets this plus any odd pixel. */
  barHeight: number;
}

/**
 * Sizes the view for a viewport: the largest whole scale k with 180·k and
 * 320·k fitting the device pixels, then as much height as fits at that scale,
 * up to 400. The rest is split evenly into bars.
 */
export const sizeView = ({ width, height, devicePixelRatio }: Viewport): ViewSize => {
  const deviceWidth = Math.floor(width * devicePixelRatio);
  const deviceHeight = Math.floor(height * devicePixelRatio);
  // Never below 1: a window too small for 180×320 crops rather than vanishing.
  const scale = Math.max(
    1,
    Math.min(Math.floor(deviceWidth / VIEW_WIDTH), Math.floor(deviceHeight / MIN_VIEW_HEIGHT)),
  );
  const viewHeight = Math.min(
    MAX_VIEW_HEIGHT,
    Math.max(MIN_VIEW_HEIGHT, Math.floor(deviceHeight / scale)),
  );
  return {
    scale,
    viewWidth: VIEW_WIDTH,
    viewHeight,
    barWidth: Math.max(0, Math.floor((deviceWidth - VIEW_WIDTH * scale) / 2)),
    barHeight: Math.max(0, Math.floor((deviceHeight - viewHeight * scale) / 2)),
  };
};

/** A point in the view, in native px: `x` from the left edge, `y` up from the bottom edge. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/**
 * A point in client (CSS) px, as pointer events give it, in native view px.
 * Points in the bars land outside the view.
 */
export const clientToView = (
  { x, y }: Point,
  { scale, viewHeight, barWidth, barHeight }: ViewSize,
  devicePixelRatio: number,
): Point => ({
  x: (x * devicePixelRatio - barWidth) / scale,
  y: viewHeight - (y * devicePixelRatio - barHeight) / scale,
});
