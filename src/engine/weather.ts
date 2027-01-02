import * as THREE from 'three';
import type { WeatherOption } from '../game/town';

type WeatherKind = 'petals' | 'leaves' | 'embers' | 'sparkles' | 'rain' | 'snow' | 'none';

const KIND_BY_REGION: Record<string, WeatherKind> = {
  palmwind: 'petals',
  mosswood: 'leaves',
  ember: 'embers',
  tidal: 'sparkles',
};

interface Particle {
  vel: THREE.Vector3;
  phase: number;
}

const COUNT = 220;
const RANGE_XZ = 20;
const RANGE_Y = 14;

export class Weather {
  readonly group = new THREE.Group();
  private points: THREE.Points;
  private positions: Float32Array;
  private particles: Particle[] = [];
  private kind: WeatherKind = 'petals';
  private elapsed = 0;
  private active = COUNT;

  constructor() {
    const geo = new THREE.BufferGeometry();
    this.positions = new Float32Array(COUNT * 3);
    const colors = new Float32Array(COUNT * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.22,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.group.add(this.points);
    this.setTheme('palmwind');
  }

  /** Scales the number of active particles with the graphics quality preset. */
  setDensity(frac: number): void {
    this.active = Math.max(40, Math.min(COUNT, Math.round(COUNT * frac)));
    this.points.geometry.setDrawRange(0, this.active);
  }

  /** `region` picks the default particles; `override` is the Weather Vane setting (auto/clear/rain/snow). */
  setTheme(region: string, override: WeatherOption = 'auto'): void {
    let kind: WeatherKind;
    if (override === 'clear') kind = 'none';
    else if (override === 'rain') kind = 'rain';
    else if (override === 'snow') kind = 'snow';
    else kind = KIND_BY_REGION[region] ?? 'none';
    this.kind = kind;
    this.points.visible = kind !== 'none';
    if (kind === 'none') return;
    (this.points.material as THREE.PointsMaterial).size = kind === 'rain' ? 0.17 : kind === 'snow' ? 0.24 : 0.22;
    const geo = this.points.geometry;
    const colorAttr = geo.getAttribute('color') as THREE.BufferAttribute;
    const palette: number[] = kind === 'petals' ? [0xffd6e6, 0xffffff, 0xffc2d8]
      : kind === 'leaves' ? [0x9fd06a, 0x6fae4f, 0xd9c25a]
      : kind === 'embers' ? [0xffb347, 0xff6a2a, 0xffd166]
      : kind === 'rain' ? [0x9fd3ff, 0xcfe8ff, 0x7fb8e8]
      : kind === 'snow' ? [0xffffff, 0xeaf6ff, 0xcfe8ff]
      : [0xbdefff, 0xffffff, 0x8fd3ff];
    const c = new THREE.Color();
    for (let i = 0; i < COUNT; i++) {
      this.positions[i * 3] = (Math.random() * 2 - 1) * RANGE_XZ;
      this.positions[i * 3 + 1] = Math.random() * RANGE_Y;
      this.positions[i * 3 + 2] = (Math.random() * 2 - 1) * RANGE_XZ;
      const speed = 0.25 + Math.random() * 0.5;
      const v = new THREE.Vector3();
      if (kind === 'embers') {
        v.set((Math.random() - 0.5) * 0.25, 0.35 + speed * 0.5, (Math.random() - 0.5) * 0.25);
      } else if (kind === 'sparkles') {
        v.set((Math.random() - 0.5) * 0.15, 0.05 + Math.random() * 0.1, (Math.random() - 0.5) * 0.15);
      } else if (kind === 'rain') {
        v.set(-0.55 - Math.random() * 0.25, -(4.6 + speed * 3.4), (Math.random() - 0.5) * 0.3);
      } else if (kind === 'snow') {
        v.set((Math.random() - 0.5) * 0.45, -(0.34 + speed * 0.42), (Math.random() - 0.5) * 0.35);
      } else {
        v.set((Math.random() - 0.5) * 0.3, -(0.35 + speed * 0.6), (Math.random() - 0.5) * 0.3);
      }
      this.particles[i] = { vel: v, phase: Math.random() * Math.PI * 2 };
      c.setHex(palette[i % palette.length]);
      colorAttr.setXYZ(i, c.r, c.g, c.b);
    }
    colorAttr.needsUpdate = true;
    (geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  update(dt: number, px: number, pz: number): void {
    if (this.kind === 'none') return;
    this.elapsed += dt;
    this.group.position.set(px, 0, pz);
    for (let i = 0; i < this.active; i++) {
      const p = this.particles[i];
      const ix = i * 3;
      const sway = Math.sin(this.elapsed * 1.5 + p.phase) * 0.25;
      this.positions[ix] += (p.vel.x + sway * 0.4) * dt;
      this.positions[ix + 1] += p.vel.y * dt;
      this.positions[ix + 2] += (p.vel.z + Math.cos(this.elapsed * 1.2 + p.phase) * 0.15) * dt;
      if (this.positions[ix + 1] > RANGE_Y) this.positions[ix + 1] = 0;
      if (this.positions[ix + 1] < 0) this.positions[ix + 1] = RANGE_Y;
      if (this.positions[ix] > RANGE_XZ) this.positions[ix] = -RANGE_XZ;
      if (this.positions[ix] < -RANGE_XZ) this.positions[ix] = RANGE_XZ;
      if (this.positions[ix + 2] > RANGE_XZ) this.positions[ix + 2] = -RANGE_XZ;
      if (this.positions[ix + 2] < -RANGE_XZ) this.positions[ix + 2] = RANGE_XZ;
    }
    (this.points.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }
}
