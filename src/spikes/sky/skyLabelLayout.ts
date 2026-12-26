export type ScreenPoint = [number, number];
export type ScreenRect = { x: number; y: number; w: number; h: number };
export type LabelCandidate = { id: string; anchor: ScreenPoint; w: number; h: number;
  priority: number; cardinal?: boolean; figure?: ScreenPoint[]; horizonY?: number };
export type PlacedLabel = ScreenRect & { slot: string };

export const rectsOverlap = (a: ScreenRect, b: ScreenRect, gap = 0) =>
  a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;

/** Clip a convex outline against a plane before projecting or measuring it. */
export function clipPolygon<T extends number[]>(polygon: T[], distance: (point: T) => number): T[] {
  if (polygon.length < 3) return [];
  const clipped: T[] = [];
  let previous = polygon[polygon.length - 1], previousDistance = distance(previous);
  for (const point of polygon) {
    const currentDistance = distance(point);
    if ((currentDistance >= 0) !== (previousDistance >= 0)) {
      const fraction = previousDistance / (previousDistance - currentDistance);
      clipped.push(previous.map((value, i) => value + (point[i] - value) * fraction) as T);
    }
    if (currentDistance >= 0) clipped.push(point);
    previous = point;
    previousDistance = currentDistance;
  }
  return clipped;
}

/** Convex projected portrait quad, including its rotated silhouette envelope.
 * Use its edges rather than its axis-aligned box so diagonal drawings still leave usable sky.
 */
export function overlapsFigure(rect: ScreenRect, polygon: ScreenPoint[], gap = 6) {
  if (polygon.length < 3) return false;
  const corners: ScreenPoint[] = [[rect.x-gap,rect.y-gap],[rect.x+rect.w+gap,rect.y-gap],
    [rect.x+rect.w+gap,rect.y+rect.h+gap],[rect.x-gap,rect.y+rect.h+gap]];
  const axes: ScreenPoint[] = [[1,0],[0,1],...polygon.map((p,i): ScreenPoint => {
    const q=polygon[(i+1)%polygon.length];return [p[1]-q[1],q[0]-p[0]];
  })];
  return axes.every(([x,y])=>{
    const a=corners.map(p=>p[0]*x+p[1]*y),b=polygon.map(p=>p[0]*x+p[1]*y);
    return Math.max(...a)>=Math.min(...b) && Math.max(...b)>=Math.min(...a);
  });
}

function distanceToFigure([x, y]: ScreenPoint, figure: ScreenPoint[]) {
  let nearest = Infinity;
  for (let i = 0; i < figure.length; i++) {
    const [ax, ay] = figure[i];
    const [bx, by] = figure[(i + 1) % figure.length];
    const dx = bx - ax, dy = by - ay;
    const lengthSquared = dx * dx + dy * dy;
    const fraction = lengthSquared ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / lengthSquared)) : 0;
    nearest = Math.min(nearest, Math.hypot(x - ax - fraction * dx, y - ay - fraction * dy));
  }
  return nearest;
}

/** Screen labels move into nearby negative space; stars and figure registration never move. */
export function layoutSkyLabels(labels: LabelCandidate[], viewport: { width: number; height: number },
  obstructions: ScreenRect[], limit: number, previous: ReadonlyMap<string, PlacedLabel> = new Map(),
  figureObstacles?: ScreenPoint[][]) {
  const placed = new Map<string, PlacedLabel>(), figures=figureObstacles??labels.filter(l=>l.figure).map(l=>l.figure!);
  const envelopes=figures.map(p=>{const xs=p.map(v=>v[0]),ys=p.map(v=>v[1]);return {p,
    bounds:{x:Math.min(...xs),y:Math.min(...ys),w:Math.max(...xs)-Math.min(...xs),h:Math.max(...ys)-Math.min(...ys)}};});
  let count=0;
  const inside=(r:ScreenRect)=>r.x>=12 && r.y>=16 && r.x+r.w<=viewport.width-12 && r.y+r.h<=viewport.height-16;
  for(const label of [...labels].sort((a,b)=>b.priority-a.priority)){
    if(!label.cardinal && count>=limit)continue;
    const [x,y]=label.anchor,w=label.w,h=label.h;
    let maxTravel=110;
    const options: PlacedLabel[]=[{x:x-w/2,y:y+9,w,h,slot:'anchor'}];
    const edgeSlots: PlacedLabel[] = [];
    if(label.figure){
      const xs=label.figure.map(p=>p[0]),ys=label.figure.map(p=>p[1]);
      const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys),cx=(left+right)/2;
      maxTravel=Math.max(110,Math.min(170,Math.hypot(right-left,bottom-top)*.75));
      // A large rotated figure can put the foot anchor next to a different
      // mansion. Allow its side captions to travel across the full silhouette.
      if (label.priority >= 90) maxTravel = Math.max(maxTravel, Math.min(260, Math.hypot(right - left, bottom - top) + w));
      options.push({x:cx-w/2,y:bottom+10,w,h,slot:'below'},
        {x:x-w-14,y:y+9,w,h,slot:'foot-left'},{x:x+14,y:y+9,w,h,slot:'foot-right'},
        {x:right+12,y:(top+bottom-h)/2,w,h,slot:'right'},
        {x:left-w-12,y:(top+bottom-h)/2,w,h,slot:'left'},
        {x:cx-w/2,y:top-h-12,w,h,slot:'above'},
        {x:x-w/2,y:y+33,w,h,slot:'lower'});
      if (label.priority >= 70) {
        const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
        // Slide along the figure edge to find a clear caption position when
        // its center is boxed in by neighboring figures or the viewport.
        for (const offset of [-.5, .5, -1, 1]) {
          const nearX = clamp(cx - w / 2 + offset * w, 12, viewport.width - w - 12);
          const nearY = clamp((top + bottom - h) / 2 + offset * h, 16, viewport.height - h - 16);
          edgeSlots.push(
            { x: nearX, y: bottom + 10, w, h, slot: `below-${offset}` },
            { x: nearX, y: top - h - 12, w, h, slot: `above-${offset}` },
            { x: right + 12, y: nearY, w, h, slot: `right-${offset}` },
            { x: left - w - 12, y: nearY, w, h, slot: `left-${offset}` },
          );
        }
      }
    }
    // A fixed portrait disc can cover an otherwise valid caption anchor. Offer
    // nearby edges before giving up, while keeping the caption tied to its stars.
    const anchor=options[0];
    const figureSlots = [...options];
    obstructions.forEach((obstacle,index)=>{
      if(!figureSlots.some(option=>rectsOverlap(option,obstacle,10)))return;
      options.push({x:anchor.x,y:obstacle.y+obstacle.h+12,w,h,slot:`obstacle-${index}-below`},
        {x:obstacle.x-w-12,y:anchor.y,w,h,slot:`obstacle-${index}-left`},
        {x:obstacle.x+obstacle.w+12,y:anchor.y,w,h,slot:`obstacle-${index}-right`},
        {x:anchor.x,y:obstacle.y-h-12,w,h,slot:`obstacle-${index}-above`});
    });
    options.push(...edgeSlots);
    const oldSlot=previous.get(label.id)?.slot;
    const stable=options.find(o=>o.slot===oldSlot);
    const placedRects = [...placed.values()];
    const figure = label.figure;
    const nearAnchor = (r: PlacedLabel) => {
      const center: ScreenPoint = [r.x + r.w / 2, r.y + r.h / 2];
      return Math.hypot(center[0] - x, center[1] - y) <= maxTravel
        || (figure && label.priority >= 90 && distanceToFigure(center, figure) <= 84);
    };
    const fits = (r: PlacedLabel) => inside(r) && r.y + r.h <= (label.horizonY ?? Infinity) && nearAnchor(r)
      && !obstructions.some(o=>rectsOverlap(r,o,10))
      && !placedRects.some(o=>rectsOverlap(r,o,8))
      && !envelopes.some(({p,bounds})=>rectsOverlap(r,bounds,6)&&overlapsFigure(r,p));
    let chosen: PlacedLabel | undefined;
    const nearbySlots = () => {
      if (!figure || label.priority < 90) return [];
      const minY = Math.max(16, Math.min(...figure.map(p => p[1])) - h / 2);
      const maxY = Math.min(viewport.height - 16 - h, Math.max(...figure.map(p => p[1])) - h / 2);
      const slots: PlacedLabel[] = [];
      // The return sides of a diagonal silhouette leave spaces inside its bounding box.
      // Look at the full caption-height strip so the entire touch target stays clear.
      for (const fraction of [.5, .35, .65, .2, .8, .05, .95]) {
        const y = minY + (maxY - minY) * fraction;
        const strip = clipPolygon(clipPolygon(figure, point => point[1] - y + 6), point => y + h + 6 - point[1]);
        if (!strip.length) continue;
        const xs = strip.map(point => point[0]);
        slots.push({ x: Math.min(...xs) - w - 10, y, w, h, slot: `left-outline-${fraction}` },
          { x: Math.max(...xs) + 10, y, w, h, slot: `right-outline-${fraction}` });
      }
      return slots.filter(fits);
    };
    if (figure && ((viewport.width < 600 && label.priority >= 70) || label.priority === 90)) {
      const feasible = options.filter(fits);
      if (!feasible.length) feasible.push(...nearbySlots());
      if (!feasible.length) continue;
      const midline = options.find(option => option.slot === 'right')?.y ?? y - h / 2;
      const neighbors = envelopes.filter(({ p }) => p !== figure);
      const ranked = feasible.map(option => {
        const center: ScreenPoint = [option.x + w / 2, option.y + h / 2];
        const own = distanceToFigure(center, figure);
        let other = own + (label.priority === 90 ? 32 : 16);
        for (const { p, bounds } of neighbors) {
          const dx = Math.max(0, bounds.x - center[0], center[0] - bounds.x - bounds.w);
          const dy = Math.max(0, bounds.y - center[1], center[1] - bounds.y - bounds.h);
          if (dx * dx + dy * dy < other * other) {
            other = Math.min(other, distanceToFigure(center, p));
          }
        }
        const side = /^(left|right)(-|$)/.test(option.slot);
        const midlineOffset = Math.abs(option.y - midline);
        const paired = label.priority === 90;
        const ambiguity = Math.max(0, own + (paired ? 32 : 16) - other);
        const edgeSpace = Math.min(option.x, viewport.width - option.x - option.w);
        const portraitPair = paired && viewport.width < 600 && viewport.height > viewport.width;
        const edgePenalty = portraitPair ? Math.max(0, 28 - edgeSpace) * 2 : 0;
        const score = own + ambiguity * (paired ? 5 : 2) + (side ? midlineOffset * (paired ? .16 : .32) : paired ? 12 : 36)
          + edgePenalty;
        return { option, score };
      }).sort((a, b) => a.score - b.score);
      const prior = ranked.find(({ option }) => option === stable);
      chosen = prior && prior.score <= ranked[0].score + 10 ? prior.option : ranked[0].option;
    } else {
      chosen = stable && fits(stable) ? stable : options.find(fits);
      if (!chosen) {
        const nearby = nearbySlots();
        chosen = nearby.find(option => option.slot === oldSlot) ?? nearby[0];
      }
    }
    if(!chosen)continue;
    placed.set(label.id,chosen);if(!label.cardinal)count++;
  }
  return placed;
}
