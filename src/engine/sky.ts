import * as THREE from 'three';

export class Sky {
  readonly group = new THREE.Group();
  private domeMat: THREE.ShaderMaterial;
  private starsMat: THREE.PointsMaterial;
  private clouds: THREE.Mesh[] = [];
  private t = 0;

  constructor() {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(90, 16, 12),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          topColor: { value: new THREE.Color(0x5aa7e0) },
          bottomColor: { value: new THREE.Color(0xd9f0ff) },
        },
        vertexShader: `
          varying vec3 vPos;
          void main() {
            vPos = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `
          uniform vec3 topColor;
          uniform vec3 bottomColor;
          varying vec3 vPos;
          void main() {
            float h = normalize(vPos).y * 0.5 + 0.5;
            gl_FragColor = vec4(mix(bottomColor, topColor, smoothstep(0.02, 0.75, h)), 1.0);
          }`,
      }),
    );
    dome.renderOrder = -10;
    this.domeMat = dome.material as THREE.ShaderMaterial;
    this.group.add(dome);

    const starPos: number[] = [];
    for (let i = 0; i < 220; i++) {
      const a = Math.random() * Math.PI * 2;
      const y = 0.15 + Math.random() * 0.85;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      starPos.push(Math.cos(a) * r * 80, y * 80, Math.sin(a) * r * 80);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    this.starsMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.6, transparent: true, opacity: 0, depthWrite: false, fog: false });
    const stars = new THREE.Points(starGeo, this.starsMat);
    this.group.add(stars);

    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, roughness: 1, flatShading: true, depthWrite: false });
    const cloudGeo = new THREE.SphereGeometry(0.5, 7, 5);
    for (let i = 0; i < 8; i++) {
      const c = new THREE.Mesh(cloudGeo, cloudMat);
      c.position.set(-32 + i * 9, 15 + (i % 3) * 2.5, -26 + (i % 4) * 16);
      c.scale.set(7 + (i % 3) * 3, 1.5 + (i % 2) * 0.6, 4 + (i % 2) * 2);
      this.clouds.push(c);
      this.group.add(c);
    }
  }

  setDay(b: number, skyColor: number): void {
    const dayTop = new THREE.Color(skyColor);
    const dayBot = dayTop.clone().lerp(new THREE.Color(0xffffff), 0.55);
    const nightTop = new THREE.Color(0x070d1c);
    const nightBot = new THREE.Color(0x16243d);
    this.domeMat.uniforms.topColor.value.copy(nightTop).lerp(dayTop, b);
    this.domeMat.uniforms.bottomColor.value.copy(nightBot).lerp(dayBot, b);
    this.starsMat.opacity = Math.max(0, 1 - b * 1.6);
  }

  update(dt: number): void {
    this.t += dt;
    for (const c of this.clouds) {
      c.position.x += dt * 0.55;
      if (c.position.x > 42) c.position.x = -42;
    }
  }
}
