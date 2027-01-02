import * as THREE from 'three';
import { geoKey, mat, matKey } from './models';

export type MatOpts = Parameters<typeof mat>[1];
export interface PartRef {
  b: number;
  i: number;
}

/** One growable InstancedMesh: geometry × material template × shadow flags, with a slot free-list. */
interface InstBucket {
  mesh: THREE.InstancedMesh;
  geo: THREE.BufferGeometry;
  material: THREE.Material;
  next: number;
  cap: number;
  free: number[];
  dirtyM: boolean;
  dirtyC: boolean;
}

/**
 * Instancing batcher for the static + small animated world: props, terrain tiles, landmarks,
 * pick-ups, garden plots, clock hands, flags, smoke, butterflies… Every colour of the same
 * (geometry, material template, shadow flags) shares ONE InstancedMesh; the colour travels per
 * instance in `instanceColor`. Buckets grow by doubling and never shrink; released slots go to a
 * free-list and are parked at an off-screen hidden matrix so `mesh.count` never has to drop.
 * All writes go straight into the instance buffers; `flush()` uploads them once per frame.
 */
export class Instancer {
  readonly buckets: InstBucket[] = [];
  readonly templates = new Map<THREE.Material, THREE.Material>();
  private byKey = new Map<string, number>();
  private hiddenM = new Map<number, number[]>();
  private d = new THREE.Object3D();
  private c = new THREE.Color();

  constructor(private group: THREE.Group) {}

  /**
   * Material used by the bucket for a source material. mat() caches one source material per
   * colour, so the white per-instance-colour template cannot be shared across buckets of
   * different geometry / shadow flags: each bucket owns its copy and vertex hooks (sway,
   * water ripple) can be attached to it without leaking into other buckets or worlds.
   */
  template(src: THREE.Material): THREE.Material {
    if (src.userData.keepColor) return src;
    let base = this.templates.get(src);
    if (!base) {
      base = src.clone();
      if ((base as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
        base.userData.instTemplate = true; // white colour must survive matKey; colour is per instance
        (base as THREE.MeshStandardMaterial).color.setHex(0xffffff);
      }
      base.name = base.type;
      this.templates.set(src, base);
    }
    const t = base.clone();
    (t as THREE.MeshStandardMaterial).color.setHex(0xffffff);
    t.onBeforeCompile = () => {}; // custom shader hooks are attached to the bucket material itself
    t.name = t.type;
    return t;
  }

  private bucket(geo: THREE.BufferGeometry, src: THREE.Material, cast: boolean, receive: boolean): number {
    const t = this.template(src);
    const isStd = !!(t as THREE.MeshStandardMaterial).isMeshStandardMaterial;
    // Standard materials: emissive/roughness/opacity are identical across buckets (mat() cache), the
    // colour is per instance. Non-standard (basic) materials are keyed by identity.
    const k = isStd
      ? `${geoKey(geo)}|${matKey(t as unknown as THREE.MeshStandardMaterial)}|${cast ? 1 : 0}|${receive ? 1 : 0}`
      : `${geoKey(geo)}|${t.type}|${t.id}|${cast ? 1 : 0}|${receive ? 1 : 0}`;
    const hit = this.byKey.get(k);
    if (hit !== undefined) return hit;
    const cap = 32;
    const mesh = new THREE.InstancedMesh(geo, t, cap);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.name = k;
    this.d.position.set(0, -9999, 0);
    this.d.rotation.set(0, 0, 0);
    this.d.scale.set(0, 0, 0);
    this.d.updateMatrix();
    const hid = this.d.matrix.toArray();
    for (let i = 0; i < cap; i++) mesh.setMatrixAt(i, this.d.matrix);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < cap; i++) mesh.setColorAt(i, this.c.setHex(0xffffff));
    mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    this.group.add(mesh);
    const bi = this.buckets.length;
    this.buckets.push({ mesh, geo, material: t, next: 0, cap, free: [], dirtyM: false, dirtyC: false });
    this.byKey.set(k, bi);
    this.hiddenM.set(bi, hid);
    return bi;
  }

  private grow(b: number): void {
    const bk = this.buckets[b];
    const cap = bk.cap + Math.max(32, bk.cap >> 1);
    const mesh = bk.mesh;
    const mArr = new Float32Array(cap * 16);
    mArr.set(mesh.instanceMatrix.array as Float32Array);
    const cArr = new Float32Array(cap * 3);
    cArr.set(mesh.instanceColor!.array as Float32Array);
    const hid = this.hiddenM.get(b)!;
    for (let i = bk.cap; i < cap; i++) {
      for (let k = 0; k < 16; k++) mArr[i * 16 + k] = hid[k];
      cArr[i * 3] = 1;
      cArr[i * 3 + 1] = 1;
      cArr[i * 3 + 2] = 1;
    }
    mesh.instanceMatrix = new THREE.InstancedBufferAttribute(mArr, 16).setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(cArr, 3).setUsage(THREE.DynamicDrawUsage);
    bk.cap = cap;
    bk.dirtyM = false;
    bk.dirtyC = true;
  }

  alloc(geo: THREE.BufferGeometry, material: THREE.Material, cast: boolean, receive: boolean): PartRef {
    const b = this.bucket(geo, material, cast, receive);
    const bk = this.buckets[b];
    let i: number;
    if (bk.free.length) {
      i = bk.free.pop()!;
      if (i + 1 > bk.mesh.count) bk.mesh.count = i + 1;
    } else {
      if (bk.next >= bk.cap) this.grow(b);
      i = bk.next++;
      bk.mesh.count = bk.next;
    }
    return { b, i };
  }

  /** Places one instance with position / Euler XYZ rotation / scale (and optional colour). */
  setMatrix(b: number, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0, color?: number): void {
    const bk = this.buckets[b];
    const mesh = bk.mesh;
    this.d.position.set(x, y, z);
    this.d.rotation.set(rx, ry, rz);
    this.d.scale.set(sx, sy, sz);
    this.d.updateMatrix();
    mesh.setMatrixAt(i, this.d.matrix);
    bk.dirtyM = true;
    if (color !== undefined) {
      mesh.setColorAt(i, this.c.setHex(color));
      bk.dirtyC = true;
    }
  }

  /** Places one instance from a full matrix (optionally re-colouring it). */
  setRaw(b: number, i: number, m: THREE.Matrix4, color?: number): void {
    const bk = this.buckets[b];
    bk.mesh.setMatrixAt(i, m);
    bk.dirtyM = true;
    if (color !== undefined) {
      bk.mesh.setColorAt(i, this.c.setHex(color));
      bk.dirtyC = true;
    }
  }

  /** Re-colours one instance (e.g. outfit swap on an adopted character). */
  setColor(b: number, i: number, color: number): void {
    const bk = this.buckets[b];
    bk.mesh.setColorAt(i, this.c.setHex(color));
    bk.dirtyC = true;
  }

  /** Copies the transform + colour of one slot onto another (garden plots reuse their own slots). */
  copySlot(from: PartRef, to: PartRef): void {
    const a = this.buckets[from.b];
    const b = this.buckets[to.b];
    const ma = a.mesh.instanceMatrix.array as Float32Array;
    const mb = b.mesh.instanceMatrix.array as Float32Array;
    for (let k = 0; k < 16; k++) mb[to.i * 16 + k] = ma[from.i * 16 + k];
    b.dirtyM = true;
    const ca = a.mesh.instanceColor?.array as Float32Array | undefined;
    const cb = b.mesh.instanceColor?.array as Float32Array | undefined;
    if (ca && cb) {
      cb[to.i * 3] = ca[from.i * 3];
      cb[to.i * 3 + 1] = ca[from.i * 3 + 1];
      cb[to.i * 3 + 2] = ca[from.i * 3 + 2];
      b.dirtyC = true;
    }
  }

  /** Hides an instance (parked at the hidden matrix, slot queued for reuse). */
  release(b: number, i: number): void {
    const bk = this.buckets[b];
    const arr = bk.mesh.instanceMatrix.array as Float32Array;
    const hid = this.hiddenM.get(b)!;
    const o = i * 16;
    for (let k = 0; k < 16; k++) arr[o + k] = hid[k];
    bk.dirtyM = true;
    if (!bk.free.includes(i)) bk.free.push(i);
  }

  /** Instance of a mat()-backed colour (shared template material, colour per instance). */
  add(geo: THREE.BufferGeometry, color: number, opts: MatOpts | undefined, cast: boolean, receive: boolean, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0): PartRef {
    const ref = this.alloc(geo, mat(color, opts), cast, receive);
    this.setMatrix(ref.b, ref.i, x, y, z, sx, sy, sz, rx, ry, rz, color);
    return ref;
  }

  /** Instance of a dedicated material; `color` multiplies it (0xffffff = as-is). */
  addMat(geo: THREE.BufferGeometry, m: THREE.Material, color: number, cast: boolean, receive: boolean, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0): PartRef {
    m.userData.keepColor = true;
    const ref = this.alloc(geo, m, cast, receive);
    this.setMatrix(ref.b, ref.i, x, y, z, sx, sy, sz, rx, ry, rz, color);
    return ref;
  }

  /** Uploads every instance buffer that changed since the last flush. */
  flush(): void {
    for (const bk of this.buckets) {
      if (bk.dirtyM) {
        bk.dirtyM = false;
        bk.mesh.instanceMatrix.needsUpdate = true;
      }
      if (bk.dirtyC && bk.mesh.instanceColor) {
        bk.dirtyC = false;
        bk.mesh.instanceColor.needsUpdate = true;
      }
    }
  }

  counts(): { buckets: number; instances: number } {
    let instances = 0;
    for (const bk of this.buckets) instances += bk.mesh.count;
    return { buckets: this.buckets.length, instances };
  }

  dispose(): void {
    for (const bk of this.buckets) bk.mesh.dispose();
    this.buckets.length = 0;
    this.byKey.clear();
    this.templates.clear();
    this.hiddenM.clear();
  }
}

export interface SetPart {
  ref: PartRef;
  /** Mirror pivot of the model part's group (null = the part belongs to the root group). */
  pivot: THREE.Object3D | null;
  local: THREE.Matrix4;
}

/**
 * Animated multi-part model (NPC, wild Pukimon). Its parts live in shared InstancedMesh buckets;
 * every part remembers the pivot Object3D mirroring the group it hangs from, so the usual
 * `pivot.rotation / position` animation drives the instanced copy. `flush()` recomputes
 * matrix = pivot.matrixWorld · local for each part; the colour stays in the instance buffer.
 */
export class PartSet {
  readonly parts: SetPart[] = [];
  readonly root: THREE.Object3D;
  private tmp = new THREE.Matrix4();

  constructor(root: THREE.Object3D) {
    this.root = root;
  }

  attach(pivot: THREE.Object3D | null, local: THREE.Matrix4, ref: PartRef): void {
    this.parts.push({ ref, pivot, local });
  }

  /** Pushes every part's world matrix into its bucket. */
  flush(inst: Instancer): void {
    this.root.updateWorldMatrix(true, true);
    for (const p of this.parts) {
      if (p.pivot) {
        this.tmp.multiplyMatrices(p.pivot.matrixWorld, p.local);
        inst.setRaw(p.ref.b, p.ref.i, this.tmp);
      } else {
        // Root-level parts still inherit the model root's position, rotation and scale.
        this.tmp.multiplyMatrices(this.root.matrixWorld, p.local);
        inst.setRaw(p.ref.b, p.ref.i, this.tmp);
      }
    }
  }
}

/**
 * Adopts a built model (Group of tagged unit parts) into the instancer: returns a pivot-tree
 * mirror of the model's groups (root pivot added to `parent`) and registers every part.
 * `mirror(src)` maps any source group of the model to its pivot so callers can animate limbs.
 */
export function adoptModel(
  inst: Instancer,
  parent: THREE.Group,
  src: THREE.Group,
): { pivot: THREE.Object3D; ps: PartSet; mirror: (o: THREE.Object3D | null | undefined) => THREE.Object3D | null } {
  const rootPivot = pivotNode(src);
  parent.add(rootPivot);
  const ps = new PartSet(rootPivot);
  const map = new Map<THREE.Object3D, THREE.Object3D>();
  map.set(src, rootPivot);
  const local = new THREE.Matrix4();
  const color = new THREE.Color();
  const walk = (s: THREE.Object3D, pv: THREE.Object3D): void => {
    for (const ch of s.children) {
      const mesh = ch as THREE.Mesh;
      if (mesh.isMesh) {
        if (!ch.userData.part || Array.isArray(mesh.material)) continue;
        const material = mesh.material as THREE.Material;
        local.compose(mesh.position, mesh.quaternion, mesh.scale);
        const hex = material.userData.keepColor
          ? 0xffffff
          : ((material as THREE.MeshStandardMaterial).color?.getHex() ?? 0xffffff);
        const ref = inst.alloc(mesh.geometry, material, mesh.castShadow, mesh.receiveShadow);
        inst.setRaw(ref.b, ref.i, local, color.setHex(hex).getHex());
        ps.attach(pv === rootPivot ? null : pv, local.clone(), ref);
        continue;
      }
      const p = pivotNode(ch);
      pv.add(p);
      map.set(ch, p);
      walk(ch, p);
    }
  };
  walk(src, rootPivot);
  return { pivot: rootPivot, ps, mirror: (o) => (o ? map.get(o) ?? null : null) };
}

/** Creates a pivot Object3D mirroring a source group's local transform. */
export function pivotNode(src: THREE.Object3D): THREE.Object3D {
  const n = new THREE.Object3D();
  n.position.copy(src.position);
  n.quaternion.copy(src.quaternion);
  n.scale.copy(src.scale);
  return n;
}
