/** Hunter Roulette 3D: a night forest clearing around a campfire, players on a ring, a revolver and a close-up shot. */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Confetti, Particles } from '../race/effects3d';
import { Fx, Game, HPlayer, byId } from './sim';

type Quality = 'high' | 'medium' | 'low';

const SKIN = '#ffd9b0';
const SPARK = [new THREE.Color('#fff1a8'), new THREE.Color('#ffb020'), new THREE.Color('#ff5a1f')];
const FIREFLY = new THREE.Color('#c8ff6a');
const SMOKE = new THREE.Color('#9aa0a6');

interface Actor {
  root: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  armR: THREE.Group;
  gun: THREE.Group;
  bubble: THREE.Mesh;
  tag: HTMLDivElement;
  badges: HTMLSpanElement;
  pos: THREE.Vector3;
  yaw: number;
  hit: number;
  hop: number;
  seed: number;
  fly: { vel: THREE.Vector3; spin: THREE.Vector3 } | null;
  power: string;
  aim: { x: number; z: number; up: number } | null;
}

export class HunterScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.3, 500);
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private moon = new THREE.DirectionalLight('#9db8ff', 1.6);
  private fireLight = new THREE.PointLight('#ff7a22', 30, 26, 1.7);
  private muzzle = new THREE.PointLight('#ffd27a', 0, 14, 1.4);
  private sparks = new Particles(2200, true);
  private smoke = new Particles(500, false);
  private confetti = new Confetti(320);
  private actors = new Map<string, Actor>();
  private tags = document.createElement('div');
  private geo: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  private scorches: THREE.Mesh[] = [];
  private lookAt = new THREE.Vector3(0, 1.5, 0);
  private camPos = new THREE.Vector3(0, 9, 22);
  private fov = 46;
  private width = 0;
  private height = 0;
  private shake = 0;
  private flash = 0;
  private lag = 0;
  private fireworkAt = 0;
  private lastPhase = '';
  private quality: Quality = 'high';

  constructor(private container: HTMLElement, private forced: Quality | null = null) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
    this.tags.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none';
    container.append(this.renderer.domElement, this.tags);

    this.scene.background = new THREE.Color('#050a12');
    this.scene.fog = new THREE.FogExp2('#0a1520', 0.028);
    this.scene.add(new THREE.HemisphereLight('#6f8fff', '#1a2a12', 0.75));
    this.moon.position.set(-18, 30, -12);
    this.moon.castShadow = true;
    this.moon.shadow.mapSize.set(2048, 2048);
    this.moon.shadow.bias = -0.0006;
    const sc = this.moon.shadow.camera;
    sc.left = sc.bottom = -16;
    sc.right = sc.top = 16;
    sc.far = 80;
    this.fireLight.position.set(0, 1.4, 0);
    this.muzzle.position.set(0, 2, 0);
    this.scene.add(this.moon, this.fireLight, this.muzzle, this.sparks.points, this.smoke.points, this.confetti.mesh);
    this.buildForest();

    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.6, 0.6, 0.85);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    if (forced) this.setQuality(forced);
  }

  private g<T extends THREE.BufferGeometry>(x: T): T {
    this.geo.push(x);
    return x;
  }
  private m<T extends THREE.Material>(x: T): T {
    this.mats.push(x);
    return x;
  }

  private buildForest() {
    // clearing
    const dirt = new THREE.Mesh(this.g(new THREE.CircleGeometry(15, 56)), this.m(new THREE.MeshStandardMaterial({ color: '#3a2c1f', roughness: 1 })));
    dirt.rotation.x = -Math.PI / 2;
    dirt.receiveShadow = true;
    this.scene.add(dirt);
    const grass = new THREE.Mesh(this.g(new THREE.CircleGeometry(120, 48)), this.m(new THREE.MeshStandardMaterial({ color: '#16301c', roughness: 1 })));
    grass.rotation.x = -Math.PI / 2;
    grass.position.y = -0.03;
    grass.receiveShadow = true;
    this.scene.add(grass);

    // trees: trunks and two stacked cones, instanced
    const rnd = (a: number) => (Math.sin(a * 91.7) * 43758.5453) % 1;
    const count = 190;
    const trunk = new THREE.InstancedMesh(this.g(new THREE.CylinderGeometry(0.22, 0.34, 3, 7)), this.m(new THREE.MeshStandardMaterial({ color: '#2a1d14', roughness: 1 })), count);
    const lowCone = new THREE.InstancedMesh(this.g(new THREE.ConeGeometry(1.9, 4.2, 8)), this.m(new THREE.MeshStandardMaterial({ color: '#12341f', roughness: 0.95 })), count);
    const topCone = new THREE.InstancedMesh(this.g(new THREE.ConeGeometry(1.4, 3.6, 8)), this.m(new THREE.MeshStandardMaterial({ color: '#174a2a', roughness: 0.95 })), count);
    const d = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const a = Math.abs(rnd(i + 1)) * Math.PI * 2;
      const r = 17 + Math.abs(rnd(i + 200)) * 60;
      const s = 0.8 + Math.abs(rnd(i + 400)) * 1.3;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      d.rotation.set(0, a, 0);
      d.scale.setScalar(s);
      d.position.set(x, 1.5 * s, z);
      d.updateMatrix();
      trunk.setMatrixAt(i, d.matrix);
      d.position.set(x, 4.2 * s, z);
      d.updateMatrix();
      lowCone.setMatrixAt(i, d.matrix);
      d.position.set(x, 6.4 * s, z);
      d.updateMatrix();
      topCone.setMatrixAt(i, d.matrix);
    }
    trunk.castShadow = lowCone.castShadow = topCone.castShadow = true;
    this.scene.add(trunk, lowCone, topCone);

    // campfire: stones, logs and a glowing core
    const stoneGeo = this.g(new THREE.DodecahedronGeometry(0.34, 0));
    const stoneMat = this.m(new THREE.MeshStandardMaterial({ color: '#555a60', roughness: 0.9 }));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const s = new THREE.Mesh(stoneGeo, stoneMat);
      s.position.set(Math.cos(a) * 1.15, 0.2, Math.sin(a) * 1.15);
      s.castShadow = true;
      this.scene.add(s);
    }
    const logGeo = this.g(new THREE.CylinderGeometry(0.12, 0.14, 1.5, 8));
    const logMat = this.m(new THREE.MeshStandardMaterial({ color: '#3a2412', roughness: 1 }));
    for (let i = 0; i < 4; i++) {
      const l = new THREE.Mesh(logGeo, logMat);
      l.rotation.set(Math.PI / 2.4, (i / 4) * Math.PI * 2, 0, 'YXZ');
      l.position.set(0, 0.28, 0);
      this.scene.add(l);
    }
    const core = new THREE.Mesh(this.g(new THREE.SphereGeometry(0.5, 16, 12)), this.m(new THREE.MeshBasicMaterial({ color: '#ff8a2a', toneMapped: false })));
    core.position.y = 0.45;
    core.scale.set(1, 0.7, 1);
    this.scene.add(core);

    // moon disc and glow
    const moon = new THREE.Mesh(this.g(new THREE.SphereGeometry(5, 24, 18)), this.m(new THREE.MeshBasicMaterial({ color: '#e8f0ff', toneMapped: false, fog: false })));
    moon.position.set(-60, 55, -90);
    const halo = new THREE.Mesh(this.g(new THREE.SphereGeometry(10, 24, 18)), this.m(new THREE.MeshBasicMaterial({ color: '#6f8fff', transparent: true, opacity: 0.18, fog: false, depthWrite: false })));
    halo.position.copy(moon.position);
    this.scene.add(moon, halo);
  }

  private makeActor(p: HPlayer): Actor {
    const root = new THREE.Group();
    const bodyMat = this.m(new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.45, metalness: 0.15 }));
    const body = new THREE.Mesh(this.g(new THREE.CapsuleGeometry(0.46, 0.7, 6, 18)), bodyMat);
    body.position.y = 0.95;
    body.castShadow = true;
    const head = new THREE.Mesh(this.g(new THREE.SphereGeometry(0.42, 24, 18)), this.m(new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.6 })));
    head.position.y = 1.95;
    head.castShadow = true;
    const eyeMat = this.m(new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    const pupMat = this.m(new THREE.MeshBasicMaterial({ color: '#111' }));
    const eyeGeo = this.g(new THREE.SphereGeometry(0.1, 12, 10));
    const pupGeo = this.g(new THREE.SphereGeometry(0.05, 10, 8));
    [-1, 1].forEach(s => {
      const e = new THREE.Mesh(eyeGeo, eyeMat);
      e.position.set(s * 0.16, 2.0, 0.36);
      const pu = new THREE.Mesh(pupGeo, pupMat);
      pu.position.set(s * 0.16, 2.0, 0.44);
      root.add(e, pu);
    });
    const armGeo = this.g(new THREE.CapsuleGeometry(0.12, 0.55, 4, 10));
    const mkArm = (s: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.58, 1.45, 0);
      const arm = new THREE.Mesh(armGeo, bodyMat);
      arm.position.y = -0.38;
      arm.castShadow = true;
      pivot.add(arm);
      return pivot;
    };
    const armL = mkArm(-1);
    const armR = mkArm(1);
    // revolver (hidden until this player is the hunter)
    const gun = new THREE.Group();
    const metal = this.m(new THREE.MeshStandardMaterial({ color: '#2b2f38', roughness: 0.3, metalness: 0.9 }));
    const barrel = new THREE.Mesh(this.g(new THREE.CylinderGeometry(0.05, 0.06, 0.62, 12)), metal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = 0.34;
    const frame = new THREE.Mesh(this.g(new THREE.BoxGeometry(0.1, 0.2, 0.34)), metal);
    frame.position.set(0, 0, 0.05);
    const cyl = new THREE.Mesh(this.g(new THREE.CylinderGeometry(0.13, 0.13, 0.22, 12)), this.m(new THREE.MeshStandardMaterial({ color: '#8a8f98', roughness: 0.3, metalness: 0.9 })));
    cyl.rotation.x = Math.PI / 2;
    cyl.position.z = 0.1;
    const grip = new THREE.Mesh(this.g(new THREE.BoxGeometry(0.09, 0.26, 0.12)), this.m(new THREE.MeshStandardMaterial({ color: '#5a3a1f', roughness: 0.8 })));
    grip.position.set(0, -0.19, -0.08);
    grip.rotation.x = 0.35;
    gun.add(barrel, frame, cyl, grip);
    gun.position.set(0.55, 1.5, 0.45);
    gun.visible = false;
    [-1, 1].forEach(s => {
      const f = new THREE.Mesh(this.g(new THREE.SphereGeometry(0.22, 12, 10)), this.m(new THREE.MeshStandardMaterial({ color: '#1b1b24', roughness: 0.6 })));
      f.position.set(s * 0.25, 0.15, 0.08);
      f.scale.set(1, 0.7, 1.3);
      root.add(f);
    });
    const bubble = new THREE.Mesh(this.g(new THREE.SphereGeometry(1.5, 28, 20)), this.m(new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false })));
    bubble.position.y = 1.2;
    bubble.visible = false;
    root.add(body, head, armL, armR, gun, bubble);
    this.scene.add(root);

    const tag = document.createElement('div');
    tag.dir = 'rtl';
    tag.style.cssText = `position:absolute;left:0;top:0;display:flex;align-items:center;gap:5px;padding:2px 4px 2px 10px;border-radius:999px;background:rgba(6,12,10,.82);border:2px solid ${p.color};color:#fff;font:900 13px/1.5 Cairo,system-ui,sans-serif;white-space:nowrap;box-shadow:0 0 12px ${p.color}88;will-change:transform`;
    const badge = document.createElement('span');
    badge.style.cssText = `display:grid;place-items:center;width:22px;height:22px;border-radius:50%;background:${p.color};font-size:12px;overflow:hidden`;
    badge.textContent = String(p.number);
    if (p.avatarUrl) {
      const img = new Image();
      img.style.cssText = 'width:100%;height:100%;object-fit:cover';
      img.referrerPolicy = 'no-referrer';
      img.onload = () => badge.replaceChildren(img);
      img.src = p.avatarUrl;
    }
    const num = document.createElement('span');
    num.textContent = String(p.number);
    num.style.cssText = `font-size:11px;padding:0 5px;border-radius:8px;background:${p.color};`;
    const name = document.createElement('span');
    name.textContent = p.name.length > 12 ? `${p.name.slice(0, 11)}…` : p.name;
    const badges = document.createElement('span');
    tag.append(badge, name, num, badges);
    this.tags.append(tag);
    return { root, bodyMat, armR, gun, bubble, tag, badges, pos: new THREE.Vector3(), yaw: 0, hit: 0, hop: 0, seed: Math.random() * 10, fly: null, power: '', aim: null };
  }

  private setQuality(q: Quality) {
    this.quality = q;
    this.bloom.enabled = q !== 'low';
    this.moon.castShadow = q !== 'low';
    this.width = 0;
  }

  private resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h || (w === this.width && h === this.height)) return;
    this.width = w;
    this.height = h;
    const ratio = this.quality === 'high' ? Math.min(window.devicePixelRatio || 1, 1.5) : this.quality === 'medium' ? 1 : 0.75;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    for (const p of [this.sparks, this.smoke]) p.material.uniforms.scale.value = h * ratio * 1.2;
  }

  /** Two rings when the clearing is crowded. */
  private slotPos(g: Game, p: HPlayer, out: THREE.Vector3) {
    const total = Math.max(g.players.length + g.removed.length, ...g.players.map(x => x.slot + 1), 1);
    const slot = p.slot;
    const two = total > 14;
    const inner = two ? Math.ceil(total * 0.4) : total;
    const ring = two && slot >= inner ? 1 : 0;
    const count = ring === 0 ? inner : total - inner;
    const idx = ring === 0 ? slot : slot - inner;
    const a = Math.PI / 2 + (idx / count) * Math.PI * 2 + ring * 0.2;
    const r = two ? (ring === 0 ? 5.4 : 9.4) : Math.max(5.2, total * 0.52);
    return out.set(Math.cos(a) * r, 0, Math.sin(a) * r);
  }

  handle(events: Fx[], g: Game) {
    for (const e of events) {
      if (e.kind === 'aim') {
        const h = this.actors.get(e.hunter);
        if (h) {
          const t = e.target === 'self' ? null : this.actors.get(e.target);
          h.aim = t ? { x: t.pos.x, z: t.pos.z, up: 0 } : { x: h.pos.x, z: h.pos.z, up: 1 };
        }
      } else if (e.kind === 'shot') this.shot(e, g);
      else if (e.kind === 'power') {
        const a = this.actors.get(e.player);
        if (a) {
          a.hit = 1;
          for (let i = 0; i < 40; i++) this.sparks.emit(a.pos.x, 1.6, a.pos.z, (Math.random() - 0.5) * 6, Math.random() * 5, (Math.random() - 0.5) * 6, 0.9, 0.25, new THREE.Color('#7dd3fc'), { gravity: 3 });
        }
      } else if (e.kind === 'revive') {
        const a = this.actors.get(e.player);
        if (a) {
          a.fly = null;
          a.root.visible = true;
          a.root.rotation.set(0, 0, 0);
          a.bodyMat.color.set(g.players.find(p => p.id === e.player)?.color || '#fff');
          a.bodyMat.emissive.set('#000');
          a.hit = 1;
          for (let i = 0; i < 70; i++) this.sparks.emit(a.pos.x, 0.3, a.pos.z, (Math.random() - 0.5) * 3, 2 + Math.random() * 6, (Math.random() - 0.5) * 3, 1.3, 0.28, new THREE.Color('#9fffb0'), { gravity: -1 });
        }
      }
    }
  }

  private shot(e: Extract<Fx, { kind: 'shot' }>, g: Game) {
    const h = this.actors.get(e.hunter);
    const v = this.actors.get(e.target);
    const live = e.outcome === 'live' || e.outcome === 'selfLive';
    if (h) {
      const gp = new THREE.Vector3();
      h.gun.getWorldPosition(gp);
      if (live || e.outcome === 'shield') {
        this.flash = Math.max(this.flash, 0.6);
        this.shake = Math.max(this.shake, 1);
        this.muzzle.intensity = 160;
        this.muzzle.position.copy(gp);
        for (let i = 0; i < 70; i++) {
          const a = (Math.random() - 0.5) * 0.5;
          const s = 8 + Math.random() * 14;
          this.sparks.emit(gp.x, gp.y, gp.z, Math.sin(h.yaw + a) * s, (Math.random() - 0.5) * 3, Math.cos(h.yaw + a) * s, 0.35, 0.22, SPARK[Math.floor(Math.random() * 3)], { gravity: 2 });
        }
        for (let i = 0; i < 16; i++) this.smoke.emit(gp.x, gp.y, gp.z, (Math.random() - 0.5) * 2, 0.5 + Math.random(), (Math.random() - 0.5) * 2, 1.8, 0.5, SMOKE, { grow: 1.2, alpha: 0.5 });
        h.hit = 1;
      } else {
        for (let i = 0; i < 8; i++) this.smoke.emit(gp.x, gp.y, gp.z, (Math.random() - 0.5) * 0.8, 0.4, (Math.random() - 0.5) * 0.8, 1.4, 0.3, SMOKE, { grow: 0.9, alpha: 0.4 });
      }
      h.aim = null;
    }
    if (!v) return;
    if (e.outcome === 'live' || e.outcome === 'selfLive') {
      const out = new THREE.Vector3(v.pos.x, 0, v.pos.z).normalize();
      v.fly = { vel: new THREE.Vector3(out.x * 4, 7, out.z * 4), spin: new THREE.Vector3(3, 2, 5) };
      v.bodyMat.color.set('#2a2a30');
      v.tag.style.display = 'none';
      for (let i = 0; i < 50; i++) this.sparks.emit(v.pos.x, 1.4, v.pos.z, (Math.random() - 0.5) * 8, Math.random() * 7, (Math.random() - 0.5) * 8, 0.8, 0.2, SPARK[1], { gravity: 12 });
      const sc = new THREE.Mesh(this.g(new THREE.CircleGeometry(0.9, 20)), this.m(new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.5, depthWrite: false })));
      sc.rotation.x = -Math.PI / 2;
      sc.position.set(v.pos.x, 0.03, v.pos.z);
      this.scene.add(sc);
      this.scorches.push(sc);
    } else if (e.outcome === 'shield') {
      v.bubble.visible = true;
      v.hit = 1;
      for (let i = 0; i < 50; i++) this.sparks.emit(v.pos.x, 1.5, v.pos.z, (Math.random() - 0.5) * 9, Math.random() * 6, (Math.random() - 0.5) * 9, 0.8, 0.28, new THREE.Color('#7dd3fc'), { gravity: 4 });
    } else {
      v.hop = 1;
    }
    void g;
  }

  private sync(g: Game) {
    const live = new Set([...g.players, ...g.removed].map(p => p.id));
    for (const [id, a] of this.actors) {
      if (live.has(id) && !g.removed.some(p => p.id === id)) continue;
      this.scene.remove(a.root);
      a.tag.remove();
      this.actors.delete(id);
    }
    for (const p of g.players) {
      if (this.actors.has(p.id)) continue;
      const a = this.makeActor(p);
      this.slotPos(g, p, a.pos);
      a.pos.multiplyScalar(1.3);
      this.actors.set(p.id, a);
    }
  }

  update(g: Game, rawDt: number, time: number) {
    this.resize();
    const dt = rawDt;
    this.sync(g);
    const hunter = byId(g, g.hunterId);
    const winner = g.phase === 'WINNER' ? byId(g, g.winnerId) : undefined;
    const target = new THREE.Vector3();
    const hunting = ['PICK', 'SHOT'].includes(g.phase);

    for (const p of g.players) {
      const a = this.actors.get(p.id)!;
      if (a.fly) {
        a.fly.vel.y -= 22 * dt;
        a.root.position.addScaledVector(a.fly.vel, dt);
        a.root.rotation.x += a.fly.spin.x * dt;
        a.root.rotation.z += a.fly.spin.z * dt;
        if (a.root.position.y < -5) a.root.visible = false;
        continue;
      }
      if (!p.alive) {
        a.root.visible = false;
        continue;
      }
      a.root.visible = true;
      if (winner?.id === p.id) target.set(0, 0, 3.2);
      else this.slotPos(g, p, target);
      a.pos.lerp(target, 1 - Math.exp(-4 * dt));
      a.hit = Math.max(0, a.hit - dt * 3);
      a.hop = Math.max(0, a.hop - dt * 2.2);
      const isHunter = hunter?.id === p.id && hunting;
      const bob = Math.sin(time * 2.2 + a.seed) * 0.04;
      const hopY = a.hop > 0 ? Math.abs(Math.sin((1 - a.hop) * Math.PI * 3)) * 0.8 * a.hop : 0;
      a.root.position.set(a.pos.x, a.pos.y + bob + hopY + (winner?.id === p.id ? 0.4 + Math.abs(Math.sin(time * 4)) * 0.4 : 0), a.pos.z);
      // face the fire, or the target for the hunter
      let yaw = Math.atan2(-a.pos.x, -a.pos.z);
      if (isHunter && a.aim) yaw = Math.atan2(a.aim.x - a.pos.x, a.aim.z - a.pos.z);
      if (winner?.id === p.id) yaw += Math.sin(time) * 0.4 + Math.PI;
      a.yaw += Math.atan2(Math.sin(yaw - a.yaw), Math.cos(yaw - a.yaw)) * (1 - Math.exp(-9 * dt));
      a.root.rotation.set(0, a.yaw, 0);
      a.root.scale.setScalar(1 + a.hit * 0.12);
      a.gun.visible = isHunter;
      const self = isHunter && a.aim?.up === 1;
      a.armR.rotation.x = isHunter ? (self ? -2.2 : -1.55) : 0;
      a.armR.rotation.z = isHunter ? 0 : -0.25;
      a.gun.position.set(isHunter && self ? 0.2 : 0.55, isHunter && self ? 2.05 : 1.5, isHunter && self ? 0.35 : 0.45);
      a.gun.rotation.x = isHunter && self ? -1.2 : 0;
      a.bodyMat.emissive.set(isHunter ? '#ff2a0a' : '#000');
      a.bodyMat.emissiveIntensity = isHunter ? 0.12 + 0.1 * Math.sin(time * 6) : 0;
      a.bubble.visible = p.shield > 0;
      if (p.shield > 0) a.bubble.scale.setScalar(1 + Math.sin(time * 3 + a.seed) * 0.03);
      const power = `${p.shield > 0 ? '🛡️' : ''}${isHunter ? '🎯' : ''}`;
      if (power !== a.power) {
        a.power = power;
        a.badges.textContent = power;
      }
    }

    // fire and ambience
    const flicker = 1 + Math.sin(time * 17) * 0.12 + Math.sin(time * 29) * 0.08;
    this.fireLight.intensity = 30 * flicker;
    for (let i = 0; i < 3; i++) this.sparks.emit((Math.random() - 0.5) * 0.7, 0.5, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.6, 2 + Math.random() * 3, (Math.random() - 0.5) * 0.6, 0.9, 0.11, SPARK[Math.floor(Math.random() * 3)], { alpha: 0.85 });
    if (Math.random() < 0.35) this.sparks.emit((Math.random() - 0.5) * 34, 0.4 + Math.random() * 4, (Math.random() - 0.5) * 34, (Math.random() - 0.5) * 0.4, 0.2, (Math.random() - 0.5) * 0.4, 5, 0.12, FIREFLY, { alpha: 0.9 });
    this.muzzle.intensity *= Math.pow(0.0005, dt);
    if (g.phase === 'WINNER' && winner) {
      if (this.lastPhase !== 'WINNER') {
        this.confetti.burst(new THREE.Vector3(0, 0, 3));
        this.fireworkAt = 0.5;
      }
      this.fireworkAt -= dt;
      if (this.fireworkAt <= 0) {
        this.fireworkAt = 0.7 + Math.random() * 0.5;
        const c = new THREE.Color().setHSL(Math.random(), 1, 0.6);
        const cx = (Math.random() - 0.5) * 14;
        const cy = 8 + Math.random() * 5;
        const cz = (Math.random() - 0.5) * 8 - 4;
        for (let i = 0; i < 90; i++) {
          const a = Math.random() * Math.PI * 2;
          const u = Math.random() * 2 - 1;
          const r = Math.sqrt(1 - u * u);
          const s = 4 + Math.random() * 3;
          this.sparks.emit(cx, cy, cz, Math.cos(a) * r * s, u * s, Math.sin(a) * r * s, 1.3, 0.3, c, { gravity: 4 });
        }
      }
    }

    this.cameraRig(g, dt, time, hunter, winner);
    this.flash = Math.max(0, this.flash - rawDt * 3);
    this.shake = Math.max(0, this.shake - rawDt * 2);
    this.renderer.toneMappingExposure = 1.05 + this.flash * 2.4;
    this.sparks.update(dt);
    this.smoke.update(dt);
    this.confetti.update(dt, time);
    this.composer.render();
    this.placeTags(g, hunter?.id);

    if (!this.forced && !document.hidden) {
      this.lag = rawDt > 1 / 33 ? this.lag + rawDt : Math.max(0, this.lag - rawDt * 0.5);
      if (this.lag > 3 && this.quality !== 'low') {
        this.lag = 0;
        this.setQuality(this.quality === 'high' ? 'medium' : 'low');
      }
    }
    this.lastPhase = g.phase;
  }

  private cameraRig(g: Game, dt: number, time: number, hunter: HPlayer | undefined, winner: HPlayer | undefined) {
    const want = new THREE.Vector3();
    const look = new THREE.Vector3(0, 1.6, 0);
    let fov = 46;
    const orbit = (r: number, h: number, s: number) => want.set(Math.sin(time * s) * r, h, Math.cos(time * s) * r);
    const ha = hunter ? this.actors.get(hunter.id) : undefined;
    const ta = g.targetId && g.targetId !== 'self' ? this.actors.get(g.targetId) : undefined;
    if (g.phase === 'PICK' && ha) {
      // look across the clearing from behind the hunter
      want.set(ha.pos.x * 1.55, 4.6, ha.pos.z * 1.55);
      look.set(ha.pos.x * -0.2, 1.8, ha.pos.z * -0.2);
    } else if (g.phase === 'SHOT' && ha) {
      const to = ta ? new THREE.Vector3(ta.pos.x, 1.6, ta.pos.z) : new THREE.Vector3(ha.pos.x, 2.1, ha.pos.z);
      const from = new THREE.Vector3(ha.pos.x, 1.7, ha.pos.z);
      const dir = to.clone().sub(from).setY(0);
      if (dir.lengthSq() < 0.01) dir.set(-ha.pos.x, 0, -ha.pos.z);
      dir.normalize();
      const side = new THREE.Vector3(-dir.z, 0, dir.x);
      want.copy(from).addScaledVector(dir, -1.0).addScaledVector(side, 3.2).setY(3.1);
      look.copy(ta ? to : from);
      look.lerp(from, ta ? 0.25 : 0);
      fov = 34 - Math.min(1, g.clock / 3) * 10;
    } else if (g.phase === 'RESULT') {
      orbit(17, 8, 0.2);
      fov = 48;
    } else if (g.phase === 'WINNER' && winner) {
      want.set(Math.sin(time * 0.3) * 6, 3.4, 3.2 + Math.cos(time * 0.3) * 6);
      look.set(0, 2.2, 3.2);
    } else if (g.phase === 'CHARGE' || g.phase === 'SPIN') orbit(19, 8.5, 0.12);
    else orbit(21, 9, 0.1);
    this.camPos.lerp(want, 1 - Math.exp(-2.8 * dt));
    this.lookAt.lerp(look, 1 - Math.exp(-3.4 * dt));
    this.fov += (fov - this.fov) * (1 - Math.exp(-3 * dt));
    const s = this.shake * 0.4 + (g.phase === 'SHOT' ? Math.min(1, g.clock / 3) * 0.03 : 0);
    this.camera.position.set(this.camPos.x + (Math.random() - 0.5) * s, this.camPos.y + (Math.random() - 0.5) * s, this.camPos.z + (Math.random() - 0.5) * s);
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.lookAt);
  }

  private placeTags(g: Game, hunterId?: string) {
    const v = new THREE.Vector3();
    const list = g.players.map(p => ({ p, a: this.actors.get(p.id)! })).filter(x => x.a && x.p.alive && !x.a.fly);
    list.sort((x, y) => this.camera.position.distanceTo(y.a.pos) - this.camera.position.distanceTo(x.a.pos));
    list.forEach(({ p, a }, order) => {
      v.set(a.root.position.x, a.root.position.y + 3, a.root.position.z).project(this.camera);
      const x = ((v.x + 1) / 2) * this.width;
      const y = ((1 - v.y) / 2) * this.height;
      const visible = v.z < 1 && x > -60 && x < this.width + 60 && y > -20 && y < this.height + 20 && g.phase !== 'WINNER' && g.phase !== 'CHARGE' && g.phase !== 'SPIN';
      a.tag.style.display = visible ? 'flex' : 'none';
      if (!visible) return;
      const dist = this.camera.position.distanceTo(a.root.position);
      const isH = p.id === hunterId && (g.phase === 'PICK' || g.phase === 'SHOT');
      const scale = THREE.MathUtils.clamp(18 / dist, 0.6, 1.25) * (isH ? 1.2 : 1);
      a.tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%) scale(${scale})`;
      a.tag.style.zIndex = String(10 + order);
      a.tag.style.filter = isH ? 'drop-shadow(0 0 10px #ffb020) brightness(1.3)' : '';
    });
  }

  clearEffects() {
    this.sparks.clear();
    this.smoke.clear();
    this.confetti.mesh.visible = false;
    this.scorches.forEach(s => this.scene.remove(s));
    this.scorches = [];
    this.actors.forEach(a => {
      this.scene.remove(a.root);
      a.tag.remove();
    });
    this.actors.clear();
  }

  dispose() {
    this.clearEffects();
    this.geo.forEach(x => x.dispose());
    this.mats.forEach(x => x.dispose());
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    this.tags.remove();
  }
}
