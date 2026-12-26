// Snapshot at pointerdown. Some event sources assign timeStamp on first read.
export function tapStart({ pointerId, clientX, clientY, timeStamp }: PointerEvent) {
  return { pointerId, clientX, clientY, timeStamp };
}
export type TapStart = ReturnType<typeof tapStart>;

// Shared by the Earth hit test and the immersive controls. A single
// pointermove can contain a whole excursion out of the tap area and back.
export function movedBeyondTap(start: TapStart, event: PointerEvent) {
  const outside = (point: PointerEvent) =>
    Math.hypot(point.clientX - start.clientX, point.clientY - start.clientY) > 7;
  return outside(event) || (event.type === 'pointermove' && !!event.getCoalescedEvents?.().some(outside));
}

export function completedTap(start: TapStart | null | undefined, end: PointerEvent) {
  return !!start && end.type === 'pointerup' && start.pointerId === end.pointerId
    && end.timeStamp - start.timeStamp < 550 && !movedBeyondTap(start, end);
}
