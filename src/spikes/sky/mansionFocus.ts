import { MathUtils, Vector3 } from 'three';
import type { SkyView } from './SkyRuntime';
import type { ScreenRect } from './skyLabelLayout';

type Direction = [number, number, number];
export const MIN_MANSION_FOV = 12;

/** Aim an upright perspective camera at the projected artwork and asterism bounds. */
export function fitMansionView(points: Direction[], canvas: { width: number; height: number },
  available: ScreenRect, pair: boolean): SkyView | null {
  if (!points.length || !canvas.width || !canvas.height) return null;
  const { width, height } = canvas;
  const directions = points.map(point => new Vector3(...point));
  const center = directions.reduce((sum, point) => sum.add(point), new Vector3()).normalize();
  const initialAz = Math.atan2(center.x, -center.z);
  const initialAlt = Math.asin(center.y);
  const targetX = available.x + available.w / 2, targetY = available.y + available.h / 2;
  const forward = new Vector3(), right = new Vector3(), up = new Vector3();
  const maxAlt = MathUtils.degToRad(85);
  const fitAt = (fov: number) => {
    const scale = height / (2 * Math.tan(MathUtils.degToRad(fov / 2)));
    let az = initialAz, alt = MathUtils.clamp(initialAlt, -maxAlt, maxAlt);
    let fits = false;
    for (let pass = 0; pass < 12; pass++) {
      forward.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt));
      right.set(Math.cos(az), 0, Math.sin(az));
      up.crossVectors(right, forward);
      let left = Infinity, top = Infinity, rightEdge = -Infinity, bottom = -Infinity;
      for (const point of directions) {
        const depth = point.dot(forward);
        if (depth <= 0) return { fits: false, az, alt, fov };
        const x = width / 2 + scale * point.dot(right) / depth;
        const y = height / 2 - scale * point.dot(up) / depth;
        left = Math.min(left, x); rightEdge = Math.max(rightEdge, x);
        top = Math.min(top, y); bottom = Math.max(bottom, y);
      }
      fits = left >= available.x && rightEdge <= available.x + available.w
        && top >= available.y && bottom <= available.y + available.h;
      const dx = (left + rightEdge) / 2 - targetX, dy = (top + bottom) / 2 - targetY;
      if (Math.hypot(dx, dy) < .25 || pass === 11) break;
      az += MathUtils.clamp(Math.atan(dx / scale) / Math.cos(alt) * .65, -.35, .35);
      alt = MathUtils.clamp(alt - Math.atan(dy / scale) * .75, -maxAlt, maxAlt);
    }
    return { fits, az, alt, fov };
  };
  let low = pair ? 25 : MIN_MANSION_FOV, high = 100;
  let best = fitAt(low);
  if (!best.fits) {
    best = fitAt(high);
    for (let step = 0; step < 12; step++) {
      const candidate = fitAt((low + high) / 2);
      if (candidate.fits) { best = candidate; high = candidate.fov; }
      else low = candidate.fov;
    }
  }
  return { azimuth: MathUtils.euclideanModulo(MathUtils.radToDeg(best.az), 360),
    altitude: MathUtils.radToDeg(best.alt), fov: best.fov };
}
