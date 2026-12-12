import React from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import type { ParallaxOffset } from './useParallaxInput';

const ARRIVAL_SECONDS = 4.2;

// Approach along the local meridian. The tangent ray keeps the limb in the
// same part of the frame even at the poles, without rotating the Earth.
export function approachBirthplace(camera: THREE.Camera, right: THREE.Vector3, radius: number, elapsed: number) {
  const remaining = 1 - THREE.MathUtils.smootherstep(elapsed, 0, ARRIVAL_SECONDS);
  if (!remaining) return;
  const distance = camera.position.length();
  const scale = 1 + .36 * remaining;
  const arc = Math.asin(radius / distance) - Math.asin(radius / (distance * scale));
  camera.position.multiplyScalar(scale).applyAxisAngle(right, arc * .5);
  camera.rotateX(-arc * .5 - remaining * .032);
}

/** Small lateral camera shift: the Earth moves more than the anchored Moon. */
export function useParallaxCamera(
  enabled: boolean,
  target: React.MutableRefObject<ParallaxOffset>,
  cameraKey: string,
  arrival?: { moment: object; radius: number },
) {
  const { camera } = useThree();
  const current = React.useRef<ParallaxOffset>({ x: 0, y: 0 });
  const base = React.useRef(camera.position.clone());
  const rotation = React.useRef(camera.quaternion.clone());
  const right = React.useMemo(() => new THREE.Vector3(), []);
  const up = React.useMemo(() => new THREE.Vector3(), []);
  const start = React.useRef<number>();
  React.useLayoutEffect(() => {
    start.current = arrival ? performance.now() : undefined;
  }, [arrival?.moment]);

  // The camera layout hook applies the new pose before we copy its base.
  React.useLayoutEffect(() => {
    base.current.copy(camera.position);
    rotation.current.copy(camera.quaternion);
    current.current = { x: 0, y: 0 };
    return () => {
      camera.position.copy(base.current);
      camera.quaternion.copy(rotation.current);
      camera.updateMatrixWorld();
    };
  }, [camera, cameraKey, enabled]);

  useFrame((_, delta) => {
    const weight = 1 - Math.exp(-Math.min(delta, 0.1) * 10);
    const tx = enabled ? target.current.x : 0;
    const ty = enabled ? target.current.y : 0;
    current.current.x += (tx - current.current.x) * weight;
    current.current.y += (ty - current.current.y) * weight;
    if (!enabled) return;
    right.set(1, 0, 0).applyQuaternion(rotation.current);
    up.set(0, 1, 0).applyQuaternion(rotation.current);
    camera.position.copy(base.current);
    camera.quaternion.copy(rotation.current);
    if (arrival && start.current !== undefined) {
      const elapsed = (performance.now() - start.current) / 1000;
      if (elapsed >= ARRIVAL_SECONDS) start.current = undefined;
      else approachBirthplace(camera, right, arrival.radius, elapsed);
    }
    camera.position.addScaledVector(right, current.current.x * 0.14)
      .addScaledVector(up, -current.current.y * 0.10);
    camera.updateMatrixWorld();
  }, -1);

  return current;
}
