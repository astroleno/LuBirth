import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Matrix4, PerspectiveCamera, type Camera, type Vector4 } from 'three';
import { artBounds, visibleArtwork } from './skyPresentation';
import { ConstellationArt } from './ConstellationArt';
import type { PortraitDisk } from './portraitInk';
import type { SkyCulture, SkyFrame } from './skyModel';

export function SkyArtwork({ highlighted, items, frame, ground, daylight, selected, projectionCamera, portraitDisk, earthDisk, opacityScale = 1, diagramVisibility = 0 }: {
  earthDisk?: Vector4;
  portraitDisk?: PortraitDisk;
  items: SkyCulture[]; frame: SkyFrame; ground: boolean; daylight: number; selected: string;
  projectionCamera?: Camera;
  opacityScale?: number; diagramVisibility?: number;
  highlighted?: ReadonlySet<string>;
}) {
  const width = useThree(state => state.size.width);
  const deepZoom = useRef(false);
  // In the two-mansion demonstration the images can finish seconds apart.
  // Let both textures compile before revealing either. A failed partner
  // must not keep the other hidden indefinitely.
  const paired = highlighted?.size === 2;
  const [prepared, setPrepared] = useState<string[]>([]);
  const [allowPartial, setAllowPartial] = useState(false);
  const noteReady = useCallback((file: string) => {
    setPrepared(files => files.includes(file) ? files : [...files, file]);
  }, []);
  useEffect(() => {
    if (!paired) { setPrepared(files => files.length ? [] : files); setAllowPartial(false); return; }
    if (prepared.length !== 1) return;
    const timer = setTimeout(() => setAllowPartial(true), 5000);
    return () => clearTimeout(timer);
  }, [paired, prepared.length]);
  const bounds = useMemo(() => items.filter(item => !highlighted || highlighted.has(item.id))
    .map(item => artBounds(item, frame)).filter((item): item is NonNullable<typeof item> => !!item), [items, frame, highlighted]);
  const emphasisScale = useMemo(() => {
    if (!highlighted || bounds.length < 2) return new Map<string, number>();
    const spans = bounds.map(({ item, corners: [a, , c] }) => ({ id: item.id, span: Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]) }));
    const largest = Math.max(...spans.map(({ span }) => span));
    return new Map(spans.map(({ id, span }) => [id, 1 - span / largest]));
  }, [bounds, highlighted]);
  const [visible, setVisible] = useState({ items: [] as SkyCulture[], preferMobile: false });
  const updateVisible = useMemo(() => {
    const inverseRotation = new Matrix4(), projection = new Matrix4(), previousProjection = new Matrix4();
    const previousDisk = earthDisk?.clone();
    return ({ camera }: { camera: Camera }) => {
      if (!width) return;
      const source = projectionCamera ?? camera;
      // The Earth background is rendered from the origin with the main camera's rotation and view offset.
      inverseRotation.makeRotationFromQuaternion(source.quaternion).transpose();
      projection.multiplyMatrices(source.projectionMatrix, inverseRotation);
      if (projection.equals(previousProjection) && (!earthDisk || previousDisk?.equals(earthDisk))) return;
      if (earthDisk) previousDisk?.copy(earthDisk);
      previousProjection.copy(projection);
      const narrow = width < 600;
      const next = visibleArtwork(bounds, projection, ground, selected, narrow ? 5 : 8, earthDisk);
      const fov = source instanceof PerspectiveCamera ? source.getEffectiveFOV() : Infinity;
      deepZoom.current = narrow && (deepZoom.current ? fov < 36 : fov <= 30);
      const preferMobile = narrow && !deepZoom.current;
      setVisible(previous => previous.preferMobile === preferMobile && previous.items.length === next.length
        && previous.items.every((item, index) => item === next[index]) ? previous : { items: next, preferMobile });
    };
  }, [bounds, ground, projectionCamera, selected, width, earthDisk]);
  useFrame(updateVisible);
  return <>{visible.items.filter(item => !highlighted || highlighted.has(item.id)).map(item => {
    const lineArt = item.id.includes('chinese_song_dynasty');
    const focused = item.id === selected;
    // The artwork fades in behind the stars and their connecting lines.
    const emphasized = highlighted?.has(item.id);
    // A smaller drawing needs more stroke contrast to read beside a larger partner.
    const opacity = emphasized && lineArt ? (.625 + .055 * diagramVisibility) + .25 * (emphasisScale.get(item.id) ?? 0)
      : lineArt ? (focused ? .44 : selected === 'all' ? .36 : .21)
      : focused ? .38 : .22;
    return <ConstellationArt key={item.id} image={item.image!} frame={frame} ground={ground} portraitDisk={portraitDisk}
      onPrepared={paired ? noteReady : undefined} hold={paired && prepared.length < 2 && !allowPartial}
      daylight={emphasized ? Math.max(daylight, diagramVisibility) : daylight}
      preferMobile={visible.preferMobile && !emphasized} lineArt={lineArt} strokeDepth={lineArt ? (emphasized ? 1 : .3) : 0} opacity={Math.min(1, opacity * opacityScale * (paired && width < 600 ? .87 : 1))} />;
  })}</>;
}
