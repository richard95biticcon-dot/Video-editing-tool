/** Corrections made by hand with a brush. The preview on the page and the saved file draw them with the same code. */

export interface Stroke {
  /** True brings the picture back, false erases it. */
  keep: boolean;
  /** Width as a share of the picture's longer side. */
  size: number;
  /** x and y in turn, 0..1 in the picture. */
  points: number[];
}

/** Draws the part of a stroke that begins at the point with this index. `original` has the same proportions as the canvas. */
export function drawStroke(context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, original: ImageBitmap | OffscreenCanvas, { keep, size, points }: Stroke, from = 0): void {
  const { width, height } = context.canvas;
  const pattern = keep ? context.createPattern(original, 'no-repeat') : null;
  pattern?.setTransform(new DOMMatrix([width / original.width, 0, 0, height / original.height, 0, 0]));
  context.save();
  context.globalCompositeOperation = keep ? 'source-over' : 'destination-out';
  context.strokeStyle = pattern ?? '#000';
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.lineWidth = size * Math.max(width, height);
  context.beginPath();
  const at = Math.max(0, from) * 2;
  context.moveTo(points[at]! * width, points[at + 1]! * height);
  // A line of no length still draws its round ends, so a single click leaves a dot.
  context.lineTo(points[at]! * width, points[at + 1]! * height);
  for (let i = at + 2; i < points.length; i += 2) context.lineTo(points[i]! * width, points[i + 1]! * height);
  context.stroke();
  context.restore();
}
