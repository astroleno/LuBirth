import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

// Keep the same subdivided sky directions as the ordinary line layer.
// One narrow quad per segment allows a soft dark margin behind the ink,
// even on browsers whose native line width is fixed at one device pixel.
export function MansionLines({ segments, visibility, ground }: {
  segments: THREE.BufferGeometry; visibility: number; ground: boolean;
}) {
  const { size } = useThree();
  const geometry = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry();
    const endpoints = new THREE.InstancedInterleavedBuffer(segments.getAttribute('position').array, 6, 1);
    g.setAttribute('startDir', new THREE.InterleavedBufferAttribute(endpoints, 3, 0));
    g.setAttribute('endDir', new THREE.InterleavedBufferAttribute(endpoints, 3, 3));
    g.setAttribute('position', new THREE.Float32BufferAttribute([0,-1,0, 1,-1,0, 1,1,0, 0,1,0], 3));
    g.setIndex([0,1,2, 0,2,3]);
    g.instanceCount = endpoints.count;
    return g;
  }, [segments]);
  const material = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { viewport: { value: new THREE.Vector2() }, visibility: { value: 1 }, ground: { value: 1 } },
    vertexShader: `
      uniform vec2 viewport;
      attribute vec3 startDir, endDir;
      varying float altitude, side;
      void main() {
        mat4 m = projectionMatrix * modelViewMatrix;
        vec4 a = m * vec4(startDir * 100., 1.);
        vec4 b = m * vec4(endDir * 100., 1.);
        // No perspective divide here: a segment can straddle the camera plane.
        vec2 dir = (b.xy * a.w - a.xy * b.w) * viewport;
        vec2 normal = vec2(-dir.y, dir.x) / max(length(dir), .0001);
        vec4 clip = mix(a, b, position.x);
        side = position.y * 3. * clip.w;
        altitude = mix(startDir.y, endDir.y, position.x);
        clip.xy += 2. * normal * side / viewport;
        gl_Position = clip;
      }
    `,
    fragmentShader: `
      uniform float ground, visibility;
      varying float altitude, side;
      void main() {
        float d = abs(side * gl_FragCoord.w);
        float cover = 1. - smoothstep(.08, 1.18, d);
        float margin = .64 * (1. - smoothstep(.42, 2.85, d));
        float air = ground > .5 ? smoothstep(0., .025, altitude) : 1.;
        vec3 ink = mix(vec3(.012, .040, .088), vec3(.42, .805, 1.), cover);
        gl_FragColor = vec4(ink, mix(margin, .95, cover) * air * visibility);
      }
    `,
  }), []);
  material.uniforms.viewport.value.set(size.width, size.height);
  material.uniforms.visibility.value = visibility;
  material.uniforms.ground.value = ground ? 1 : 0;
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  return <mesh name="mansionLines" geometry={geometry} material={material}
    frustumCulled={false} renderOrder={1} dispose={null} />;
}
