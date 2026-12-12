/** Soft particles (dust, flames, fireworks) and tumbling confetti. */
import * as THREE from 'three';

interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; grow: number; gravity: number; r: number; g: number; b: number; alpha: number }

export class Particles {
  readonly points: THREE.Points;
  private list: P[] = [];
  private position: THREE.BufferAttribute;
  private color: THREE.BufferAttribute;
  private size: THREE.BufferAttribute;
  readonly material: THREE.ShaderMaterial;

  constructor(private capacity: number, additive: boolean) {
    const geo = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3);
    this.color = new THREE.BufferAttribute(new Float32Array(capacity * 4), 4);
    this.size = new THREE.BufferAttribute(new Float32Array(capacity), 1);
    geo.setAttribute('position', this.position);
    geo.setAttribute('tint', this.color);
    geo.setAttribute('size', this.size);
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { scale: { value: 600 } },
      vertexShader: `
        attribute float size; attribute vec4 tint; uniform float scale; varying vec4 vTint;
        void main(){ vTint = tint; vec4 mv = modelViewMatrix * vec4(position,1.0);
          gl_PointSize = min(size * scale / -mv.z, 256.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `
        varying vec4 vTint;
        void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
          gl_FragColor = vec4(vTint.rgb, vTint.a * (1.0 - d * d));
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: THREE.Color, opts: { grow?: number; gravity?: number; alpha?: number } = {}) {
    if (this.list.length >= this.capacity) this.list.shift();
    this.list.push({ x, y, z, vx, vy, vz, life, max: life, size, grow: opts.grow ?? 0, gravity: opts.gravity ?? 0, alpha: opts.alpha ?? 1, r: color.r, g: color.g, b: color.b });
  }

  update(dt: number) {
    this.list = this.list.filter(p => (p.life -= dt) > 0);
    this.list.forEach((p, i) => {
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.size += p.grow * dt;
      this.position.setXYZ(i, p.x, p.y, p.z);
      this.color.setXYZW(i, p.r, p.g, p.b, p.alpha * Math.min(1, (p.life / p.max) * 1.6));
      this.size.setX(i, p.size);
    });
    this.points.geometry.setDrawRange(0, this.list.length);
    this.position.needsUpdate = this.color.needsUpdate = this.size.needsUpdate = true;
  }

  clear() {
    this.list = [];
  }
}

export class Confetti {
  readonly mesh: THREE.InstancedMesh;
  private bits: { p: THREE.Vector3; spin: number; speed: number }[] = [];
  private dummy = new THREE.Object3D();

  constructor(count = 450) {
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.12), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), count);
    const colors = ['#facc15', '#f43f5e', '#38bdf8', '#4ade80', '#c084fc', '#ffffff'];
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      this.mesh.setColorAt(i, c.set(colors[i % colors.length]));
      this.bits.push({ p: new THREE.Vector3(), spin: Math.random() * 9, speed: 1.5 + Math.random() * 2 });
    }
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  burst(center: THREE.Vector3) {
    for (const b of this.bits) b.p.set(center.x + (Math.random() - 0.5) * 22, 3 + Math.random() * 12, center.z + (Math.random() - 0.5) * 18);
    this.mesh.visible = true;
  }

  update(dt: number, time: number) {
    if (!this.mesh.visible) return;
    this.bits.forEach((b, i) => {
      b.p.y -= b.speed * dt;
      b.p.x += Math.sin(time * 2 + b.spin) * dt;
      if (b.p.y < 0) b.p.y += 13;
      this.dummy.position.copy(b.p);
      this.dummy.rotation.set(time * b.spin, time * 2 + i, b.spin);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
