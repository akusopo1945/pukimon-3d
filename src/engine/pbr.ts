import * as THREE from 'three';
import { finishTextures, type Finish } from './textures';
import { applyToonLook } from './toon';

/**
 * Close-up PBR look for heroes, followers and trainers. The overworld remains on the
 * instanced MeshStandardMaterial path (normal + roughness maps only), while close-up
 * models get MeshPhysicalMaterial with clearcoat (eyes / glossy accents) and sheen
 * (hair & fur). No extra draw calls, no external textures, no runtime dependencies.
 */

export type RenderStyle = 'pbr' | 'toon';

const pbrCache = new Map<string, THREE.MeshPhysicalMaterial>();

function pbrMat(src: THREE.MeshStandardMaterial): THREE.MeshPhysicalMaterial {
  const finish = (src.userData.finish as Finish) ?? 'skin';
  const key = [
    src.color.getHex(),
    src.emissive.getHex(),
    src.emissiveIntensity.toFixed(3),
    src.opacity,
    src.transparent ? 1 : 0,
    finish,
  ].join('|');
  let m = pbrCache.get(key);
  if (!m) {
    const tex = finishTextures(finish);
    const fur = finish === 'fur';
    const gloss = finish === 'polish' || finish === 'scale' || finish === 'metal';
    const col = new THREE.Color(src.color.getHex());
    m = new THREE.MeshPhysicalMaterial({
      color: col,
      roughness: gloss ? 0.24 : fur ? 0.92 : 0.74,
      metalness: finish === 'metal' ? 0.65 : gloss ? 0.12 : 0.04,
      clearcoat: gloss ? 0.82 : fur ? 0 : 0.16,
      clearcoatRoughness: gloss ? 0.1 : 0.48,
      sheen: fur ? 0.9 : 0,
      sheenRoughness: 0.82,
      sheenColor: fur ? col.clone().lerp(new THREE.Color(0xfff2d8), 0.35) : new THREE.Color(0xffffff),
      normalMap: tex?.normal ?? null,
      normalScale: new THREE.Vector2(fur ? 0.9 : 0.55, fur ? 0.9 : 0.55),
      roughnessMap: tex?.roughness ?? null,
      emissive: src.emissive.getHex(),
      emissiveIntensity: src.emissiveIntensity,
      transparent: src.transparent,
      opacity: src.opacity,
    });
    pbrCache.set(key, m);
  }
  return m;
}

/** Upgrades a close-up model's materials to physical PBR (clearcoat eyes, fur sheen). */
export function applyPbrLook(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.outline) return;
    const src = mesh.material as THREE.MeshStandardMaterial;
    if (src && src.isMeshStandardMaterial) mesh.material = pbrMat(src);
  });
}

/** Applies the selected close-up look without touching the instanced overworld path. */
export function applyCloseupStyle(root: THREE.Object3D, style: RenderStyle): void {
  if (style === 'toon') applyToonLook(root);
  else applyPbrLook(root);
}
