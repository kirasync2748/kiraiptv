export interface GesturePoint {
  x: number;
  y: number;
}

export function playerGesturePoint(
  x: number,
  y: number,
  bounds: Pick<DOMRect, "left" | "right" | "top" | "width" | "height">,
  rotated: boolean
): GesturePoint {
  return rotated
    ? { x: (y - bounds.top) / bounds.height, y: (bounds.right - x) / bounds.width }
    : { x: (x - bounds.left) / bounds.width, y: (y - bounds.top) / bounds.height };
}

export function playerGestureLevel(start: number, startY: number, currentY: number): number {
  return Math.round(Math.min(1, Math.max(0, start + (startY - currentY) * 1.5)) * 100) / 100;
}
