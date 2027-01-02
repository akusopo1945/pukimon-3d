import * as THREE from 'three';

/**
 * Stylised 3-band cel shading + inverted-hull outline for close-up hero models
 * (battle arena and title screen). World/NPC models stay on the instanced PBR path,
 * so this adds zero draw calls to the overworld's 27-mesh town budget.
 */

const BANDS = new Uint8Array([78, 164, 255]);
const GRADIENT = new THREE.DataTexture(BANDS, BANDS.length, 1, THREE.RedFormat);
GRADIENT.minFilter = THREE.NearestFilter;
GRADIENT.magFilter = THREE.NearestFilter;
GRADIENT.generateMipmaps = false;
GRADIENT.needsUpdate = true;

type ToonOpts = { emissive?: number; emissiveIntensity?: number; opacity?: number; transparent?: boolean };

const toonCache = new Map<string, THREE.MeshToonMaterial>();

export function toonMat(color: number, opts: ToonOpts = {}): THREE.MeshToonMaterial {
  const key = `${color}|${opts.emissive ?? 0}|${opts.emissiveIntensity ?? 0.45}|${opts.opacity ?? 1}|${opts.transparent ?? false}`;
  let m = toonCache.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({
      color,
      gradientMap: GRADIENT,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissive ? (opts.emissiveIntensity ?? 0.45) : 0,
      transparent: opts.transparent ?? false,
      opacity: opts.opacity ?? 1,
    });
    toonCache.set(key, m);
  }
  return m;
}

const OUTLINE_MAT = new THREE.MeshBasicMaterial({
  color: 0x18202c,
  side: THREE.BackSide,
  polygonOffset: true,
  polygonOffsetFactor: 1,
  polygonOffsetUnits: 1,
});
OUTLINE_MAT.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace(
    '#include <begin_vertex>',
    '#include <begin_vertex>\ntransformed += normalize(normal) * 0.018;',
  );
};

/** Converts a procedural model's materials to cel shading and adds normal-pushed outlines. */
export function applyToonLook(root: THREE.Object3D): void {
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !m.userData.outline) meshes.push(m);
  });
  for (const m of meshes) {
    const src = m.material as THREE.MeshStandardMaterial;
    if (src && src.isMeshStandardMaterial) {
      m.material = toonMat(src.color.getHex(), {
        emissive: src.emissive.getHex(),
        emissiveIntensity: src.emissiveIntensity,
        opacity: src.opacity,
        transparent: src.transparent,
      });
    }
    // Skip tiny details (eye catchlights, sparkles): a dark shell there reads as noise.
    const biggest = Math.max(m.scale.x, m.scale.y, m.scale.z);
    if (biggest < 0.07) continue;
    const shell = new THREE.Mesh(m.geometry, OUTLINE_MAT);
    shell.userData.outline = true;
    shell.castShadow = false;
    shell.receiveShadow = false;
    m.add(shell);
  }
}
