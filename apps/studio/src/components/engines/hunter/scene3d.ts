/** Hunter Roulette 3D: a night forest clearing around a campfire, players on a ring, a hunting rifle and a close-up shot. */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Confetti, Particles } from '../race/effects3d';
import { Fx, Game, HPlayer, SHOT_SECONDS, byId } from './sim';

type Quality = 'high' | 'medium' | 'low';

const SKIN = '#ffd9b0';
const SPARK = [new THREE.Color('#fff1a8'), new THREE.Color('#ffb020'), new THREE.Color('#ff5a1f')];
const FIREFLY = new THREE.Color('#c8ff6a');
const SMOKE = new THREE.Color('#9aa0a6');

interface Actor {
  root: THREE.Group;
  bodyMat: THREE.MeshToonMaterial;
  armL: THREE.Group;
  armR: THREE.Group;
  gun: THREE.Group;
  muzzle: THREE.Object3D;
  hat: THREE.Group;
  kit: THREE.Group;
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
  keep: number;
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
  private hemi = new THREE.HemisphereLight('#6f8fff', '#1a2a12', 0.75);
  private spot = new THREE.SpotLight('#fff0d0', 0, 45, 0.3, 0.7, 1.1);
  private laser!: THREE.Mesh;
  private bullet!: THREE.Mesh;
  private chunks!: THREE.InstancedMesh;
  private chunkData: { p: THREE.Vector3; v: THREE.Vector3; spin: THREE.Vector3; life: number; s: number }[] = [];
  private flashes: { mesh: THREE.Mesh; age: number; kind: 'fire' | 'ring' }[] = [];
  private impacts: { t: number; fn: () => void }[] = [];
  private bulletFrom = new THREE.Vector3();
  private bulletTo = new THREE.Vector3();
  private bulletT = -1;
  private slowT = 0;
  private impactPos = new THREE.Vector3();
  private impactAge = 99;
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
    this.scene.add(this.hemi, this.spot, this.spot.target);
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
    this.laser = new THREE.Mesh(this.g(new THREE.CylinderGeometry(0.014, 0.014, 1, 6)), this.m(new THREE.MeshBasicMaterial({ color: '#ff2a1a', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })));
    this.laser.visible = false;
    this.bullet = new THREE.Mesh(this.g(new THREE.SphereGeometry(0.07, 8, 8)), this.m(new THREE.MeshBasicMaterial({ color: '#fff3b0', toneMapped: false })));
    this.bullet.scale.set(1, 1, 5);
    this.bullet.visible = false;
    this.chunks = new THREE.InstancedMesh(this.g(new THREE.BoxGeometry(0.26, 0.26, 0.26)), this.m(new THREE.MeshStandardMaterial({ roughness: 0.6 })), 90);
    this.chunks.frustumCulled = false;
    this.chunks.castShadow = true;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < 90; i++) {
      this.chunks.setMatrixAt(i, zero);
      this.chunks.setColorAt(i, new THREE.Color('#fff'));
      this.chunkData.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), spin: new THREE.Vector3(), life: 0, s: 1 });
    }
    this.scene.add(this.laser, this.bullet, this.chunks);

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
    const toon = (c: string) => this.m(new THREE.MeshToonMaterial({ color: c }));
    const bodyMat = toon(p.color);
    const skinTones = ['#ffd9b0', '#f3c58f', '#e0ac69', '#c68642'];
    const hairTones = ['#3b2415', '#1c1c1c', '#7a4a21', '#c9a227', '#8b2e1a'];
    const skinMat = toon(skinTones[p.number % skinTones.length]);
    const ink = this.m(new THREE.MeshBasicMaterial({ color: '#0b0b12', side: THREE.BackSide }));
    const sphere = this.g(new THREE.SphereGeometry(1, 28, 20));
    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx = 1, sy = sx, sz = sx, shadow = false) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      m.castShadow = shadow;
      parent.add(m);
      return m;
    };
    // body, head and a thick black outline behind each for the cartoon look
    add(root, sphere, bodyMat, 0, 0.92, 0, 0.58, 0.66, 0.5, true);
    add(root, sphere, ink, 0, 0.92, 0, 0.62, 0.7, 0.54);
    add(root, sphere, skinMat, 0, 1.98, 0, 0.66, 0.62, 0.64, true);
    add(root, sphere, ink, 0, 1.98, 0, 0.7, 0.66, 0.68);
    [-1, 1].forEach(s => {
      add(root, sphere, skinMat, s * 0.64, 1.95, 0, 0.12, 0.15, 0.1);
      add(root, sphere, this.m(new THREE.MeshToonMaterial({ color: '#16161d' })), s * 0.22, 0.14, 0.1, 0.2, 0.13, 0.28, true);
      // legs
      add(root, sphere, bodyMat, s * 0.2, 0.36, 0, 0.14, 0.24, 0.14);
      // eyes
      add(root, sphere, this.m(new THREE.MeshBasicMaterial({ color: '#ffffff' })), s * 0.24, 2.04, 0.53, 0.17, 0.21, 0.12);
      add(root, sphere, this.m(new THREE.MeshBasicMaterial({ color: '#111' })), s * 0.24, 2.03, 0.62, 0.085, 0.11, 0.06);
      add(root, sphere, this.m(new THREE.MeshBasicMaterial({ color: '#fff' })), s * 0.27, 2.08, 0.67, 0.03, 0.03, 0.02);
      // cheeks
      add(root, sphere, this.m(new THREE.MeshBasicMaterial({ color: '#ff8fa3', transparent: true, opacity: 0.7 })), s * 0.4, 1.84, 0.5, 0.1, 0.07, 0.03);
    });
    add(root, sphere, skinMat, 0, 1.9, 0.65, 0.08, 0.07, 0.07);
    const smile = new THREE.Mesh(this.g(new THREE.TorusGeometry(0.15, 0.028, 8, 20, Math.PI)), this.m(new THREE.MeshBasicMaterial({ color: '#4a1f1f' })));
    smile.position.set(0, 1.78, 0.58);
    smile.rotation.z = Math.PI;
    root.add(smile);
    // a different hat / hair for each player
    const hat = new THREE.Group();
    const style = p.number % 5;
    const hairMat = toon(hairTones[p.number % hairTones.length]);
    const hatMat = toon(p.color === '#ffffff' ? '#e11d48' : '#' + new THREE.Color(p.color).offsetHSL(0.5, 0, -0.1).getHexString());
    if (style === 0) {
      add(hat, sphere, hatMat, 0, 2.3, 0, 0.62, 0.38, 0.62);
      add(hat, sphere, toon('#ffffff'), 0, 2.67, 0, 0.1);
    } else if (style === 1) {
      add(hat, sphere, hatMat, 0, 2.3, 0, 0.64, 0.4, 0.64);
      add(hat, this.g(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 20)), hatMat, 0, 2.2, 0.55, 1, 1, 0.8);
    } else if (style === 2) {
      for (let i = -1; i <= 1; i++) add(hat, sphere, hairMat, i * 0.18, 2.58, 0, 0.12, 0.24, 0.12);
    } else if (style === 3) add(hat, sphere, hairMat, 0, 2.2, -0.05, 0.7, 0.42, 0.68);
    else add(hat, this.g(new THREE.TorusGeometry(0.64, 0.06, 8, 28)), hatMat, 0, 2.2, 0).rotation.x = Math.PI / 2;
    root.add(hat);
    // hunter outfit: ranger hat, camouflage vest and a moustache
    const kit = new THREE.Group();
    const olive = toon('#55652f');
    add(kit, this.g(new THREE.CylinderGeometry(0.95, 0.95, 0.06, 28)), toon('#6b5632'), 0, 2.42, 0);
    add(kit, this.g(new THREE.CylinderGeometry(0.5, 0.58, 0.42, 24)), toon('#6b5632'), 0, 2.66, 0);
    add(kit, this.g(new THREE.CylinderGeometry(0.585, 0.585, 0.09, 24)), toon('#2b3a1a'), 0, 2.52, 0);
    add(kit, sphere, olive, 0, 1.0, 0.04, 0.63, 0.48, 0.54);
    add(kit, this.g(new THREE.BoxGeometry(0.62, 0.1, 0.06)), toon('#3b2a14'), 0, 1.15, 0.5).rotation.z = 0.7;
    [-1, 1].forEach(s => add(kit, sphere, hairMat, s * 0.1, 1.72, 0.64, 0.12, 0.06, 0.07));
    kit.visible = false;
    root.add(kit);
    // arms with sleeves and round hands
    const armGeo = this.g(new THREE.CapsuleGeometry(0.115, 0.5, 4, 10));
    const mkArm = (s: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.62, 1.3, 0);
      const arm = new THREE.Mesh(armGeo, bodyMat);
      arm.position.y = -0.36;
      arm.castShadow = true;
      pivot.add(arm);
      add(pivot, sphere, skinMat, 0, -0.76, 0, 0.14);
      root.add(pivot);
      return pivot;
    };
    const armL = mkArm(-1);
    const armR = mkArm(1);
    // hunting rifle: wooden stock and fore-end, long barrel, scope and bolt (hidden until this player is the hunter)
    const gun = new THREE.Group();
    const metal = this.m(new THREE.MeshStandardMaterial({ color: '#23262d', roughness: 0.3, metalness: 0.9 }));
    const wood = this.m(new THREE.MeshStandardMaterial({ color: '#7a4a24', roughness: 0.55 }));
    const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0) => {
      const m = new THREE.Mesh(this.g(new THREE.BoxGeometry(w, h, d)), mat);
      m.position.set(x, y, z);
      m.rotation.x = rx;
      m.castShadow = true;
      gun.add(m);
    };
    const cyl = (r1: number, r2: number, len: number, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(this.g(new THREE.CylinderGeometry(r1, r2, len, 14)), mat);
      m.rotation.x = Math.PI / 2;
      m.position.set(x, y, z);
      m.castShadow = true;
      gun.add(m);
    };
    box(0.12, 0.22, 0.62, wood, 0, -0.03, -0.52, -0.08);
    box(0.13, 0.26, 0.06, this.m(new THREE.MeshStandardMaterial({ color: '#15171c', roughness: 0.8 })), 0, -0.04, -0.84, -0.08);
    box(0.11, 0.16, 0.46, metal, 0, 0.02, -0.02);
    box(0.1, 0.1, 0.58, wood, 0, -0.04, 0.46);
    box(0.04, 0.12, 0.1, metal, 0, -0.12, -0.02);
    cyl(0.035, 0.032, 1.1, metal, 0, 0.04, 0.8);
    cyl(0.045, 0.045, 0.06, metal, 0, 0.04, 1.36);
    cyl(0.045, 0.045, 0.45, metal, 0, 0.2, 0.05);
    cyl(0.07, 0.05, 0.1, metal, 0, 0.2, 0.3);
    cyl(0.05, 0.07, 0.1, metal, 0, 0.2, -0.2);
    box(0.03, 0.08, 0.03, metal, 0, 0.12, 0.12);
    box(0.03, 0.08, 0.03, metal, 0, 0.12, -0.1);
    const bolt = new THREE.Mesh(this.g(new THREE.SphereGeometry(0.04, 8, 8)), metal);
    bolt.position.set(0.12, 0.03, -0.1);
    gun.add(bolt);
    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0.04, 1.4);
    gun.add(muzzle);
    gun.position.set(0.1, 1.32, 0.55);
    gun.scale.setScalar(0.85);
    gun.visible = false;
    const bubble = new THREE.Mesh(this.g(new THREE.SphereGeometry(1.6, 28, 20)), this.m(new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false })));
    bubble.position.y = 1.3;
    bubble.visible = false;
    root.add(gun, bubble);
    this.scene.add(root);

    const tag = document.createElement('div');
    tag.dir = 'rtl';
    tag.style.cssText = `position:absolute;left:0;top:0;display:flex;align-items:center;gap:5px;padding:2px 4px 2px 10px;border-radius:999px;background:rgba(6,12,10,.82);border:2px solid ${p.color};color:#fff;font:900 13px/1.5 Cairo,system-ui,sans-serif;white-space:nowrap;box-shadow:0 0 12px ${p.color}88;will-change:transform`;
    const badge = document.createElement('span');
    badge.style.cssText = `display:grid;place-items:center;width:22px;height:22px;border-radius:50%;background:${p.color};font-size:12px;overflow:hidden`;
    badge.textContent = p.name.charAt(0);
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
    return { root, bodyMat, armL, armR, gun, muzzle, hat, kit, bubble, tag, badges, pos: new THREE.Vector3(), yaw: 0, hit: 0, hop: 0, seed: Math.random() * 10, fly: null, power: '', keep: 0, aim: null };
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

  /** Where the hunter stands: in front of the ring, close to the camera. */
  private stageZ(g: Game) {
    const total = Math.max(g.players.length + g.removed.length, ...g.players.map(x => x.slot + 1), 1);
    return (total > 14 ? 9.4 : Math.max(5.2, total * 0.52)) + 3.6;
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
    const gp = new THREE.Vector3();
    if (h) h.muzzle.getWorldPosition(gp);
    const self = e.target === e.hunter;
    const vp = v ? new THREE.Vector3(v.pos.x, self ? 2.0 : 1.4, v.pos.z) : gp.clone();
    this.impactPos.copy(vp);
    this.impactAge = 0;
    const real = e.outcome === 'live' || e.outcome === 'selfLive' || e.outcome === 'shield';
    if (h) {
      h.aim = null;
      h.hit = 1;
      if (real) {
        this.muzzle.intensity = 220;
        this.muzzle.position.copy(gp);
        const dir = new THREE.Vector3().subVectors(vp, gp).setY(0).normalize();
        for (let i = 0; i < 80; i++) {
          const a = (Math.random() - 0.5) * 0.45;
          const sp = 9 + Math.random() * 16;
          const c = Math.cos(a);
          const sn = Math.sin(a);
          this.sparks.emit(gp.x, gp.y, gp.z, (dir.x * c - dir.z * sn) * sp, (Math.random() - 0.5) * 3, (dir.x * sn + dir.z * c) * sp, 0.3, 0.14, SPARK[Math.floor(Math.random() * 3)], { gravity: 2 });
        }
        for (let i = 0; i < 18; i++) this.smoke.emit(gp.x, gp.y, gp.z, (Math.random() - 0.5) * 2, 0.5 + Math.random(), (Math.random() - 0.5) * 2, 2, 0.45, SMOKE, { grow: 1.1, alpha: 0.45 });
      } else {
        for (let i = 0; i < 12; i++) this.sparks.emit(gp.x, gp.y, gp.z, (Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2, 0.35, 0.08, SPARK[0], { gravity: 4 });
        for (let i = 0; i < 6; i++) this.smoke.emit(gp.x, gp.y, gp.z, (Math.random() - 0.5) * 0.6, 0.4, (Math.random() - 0.5) * 0.6, 1.4, 0.25, SMOKE, { grow: 0.8, alpha: 0.35 });
      }
    }
    if (!real) {
      if (v) v.hop = 1;
      this.slowT = 0.8;
      return;
    }
    this.flash = 1;
    this.shake = 1;
    this.slowT = 1.8;
    this.bulletFrom.copy(gp);
    this.bulletTo.copy(vp);
    this.bulletT = 0;
    if (v) v.keep = 0.3;
    this.impacts.push({ t: 0.16, fn: () => this.impact(e, v, vp) });
    void g;
  }

  private impact(e: Extract<Fx, { kind: 'shot' }>, v: Actor | undefined, at: THREE.Vector3) {
    this.flash = 1;
    this.shake = 1.5;
    if (e.outcome === 'shield') {
      if (v) {
        v.bubble.visible = true;
        v.hit = 1;
      }
      for (let i = 0; i < 90; i++) this.sparks.emit(at.x, at.y, at.z, (Math.random() - 0.5) * 12, Math.random() * 8, (Math.random() - 0.5) * 12, 0.9, 0.16, new THREE.Color('#7dd3fc'), { gravity: 5 });
      const ring = new THREE.Mesh(this.g(new THREE.RingGeometry(0.85, 1, 48)), this.m(new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.9, side: THREE.DoubleSide, toneMapped: false, depthWrite: false })));
      ring.position.copy(at);
      ring.lookAt(this.camera.position);
      this.scene.add(ring);
      this.flashes.push({ mesh: ring, age: 0, kind: 'ring' });
      return;
    }
    // the victim is torn into pieces
    const colors = [v?.bodyMat.color.clone() ?? new THREE.Color('#888'), new THREE.Color(SKIN), new THREE.Color('#1b1b24')];
    if (v) {
      v.root.visible = false;
      v.tag.style.display = 'none';
      v.keep = 0;
    }
    for (let i = 0; i < 90; i++) {
      const c = this.chunkData[i];
      c.p.set(at.x + (Math.random() - 0.5) * 0.8, at.y - 0.5 + Math.random() * 1.6, at.z + (Math.random() - 0.5) * 0.8);
      c.v.set((Math.random() - 0.5) * 12, 4 + Math.random() * 10, (Math.random() - 0.5) * 12);
      c.spin.set(Math.random() * 14, Math.random() * 14, Math.random() * 14);
      c.life = 3.2;
      c.s = 0.5 + Math.random() * 1.1;
      this.chunks.setColorAt(i, colors[i % 3]);
    }
    if (this.chunks.instanceColor) this.chunks.instanceColor.needsUpdate = true;
    const fire = new THREE.Mesh(this.g(new THREE.SphereGeometry(1, 28, 20)), this.m(new THREE.MeshBasicMaterial({ color: '#fff4c0', transparent: true, opacity: 1, toneMapped: false })));
    fire.position.copy(at);
    const ring = new THREE.Mesh(this.g(new THREE.RingGeometry(0.85, 1, 64)), this.m(new THREE.MeshBasicMaterial({ color: '#ffd9a0', transparent: true, opacity: 0.9, side: THREE.DoubleSide, toneMapped: false, depthWrite: false })));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(at.x, 0.08, at.z);
    this.scene.add(fire, ring);
    this.flashes.push({ mesh: fire, age: 0, kind: 'fire' }, { mesh: ring, age: 0, kind: 'ring' });
    for (let i = 0; i < 280; i++) {
      const a = Math.random() * Math.PI * 2;
      const u = Math.random() * 2 - 1;
      const sp = 4 + Math.random() * 13;
      const r = Math.sqrt(1 - u * u);
      this.sparks.emit(at.x, at.y, at.z, Math.cos(a) * r * sp, u * sp * 0.9 + 3, Math.sin(a) * r * sp, 0.7 + Math.random() * 1.1, 0.13 + Math.random() * 0.2, SPARK[Math.floor(Math.random() * 3)], { gravity: 9 });
    }
    for (let i = 0; i < 80; i++) this.smoke.emit(at.x + (Math.random() - 0.5), at.y, at.z + (Math.random() - 0.5), (Math.random() - 0.5) * 4, 1 + Math.random() * 3.5, (Math.random() - 0.5) * 4, 2.8, 1.1, SMOKE, { grow: 2.2, alpha: 0.8 });
    const sc = new THREE.Mesh(this.g(new THREE.CircleGeometry(1.3, 24)), this.m(new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.55, depthWrite: false })));
    sc.rotation.x = -Math.PI / 2;
    sc.position.set(at.x, 0.03, at.z);
    this.scene.add(sc);
    this.scorches.push(sc);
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
    const dt = rawDt * (this.slowT > 0 ? 0.2 + 0.8 * (1 - Math.min(1, this.slowT)) : 1);
    this.slowT = Math.max(0, this.slowT - rawDt);
    this.impactAge += rawDt;
    this.sync(g);
    const hunter = byId(g, g.hunterId);
    const winner = g.phase === 'WINNER' ? byId(g, g.winnerId) : undefined;
    const target = new THREE.Vector3();
    const hunting = ['PICK', 'SHOT'].includes(g.phase);
    const duel = !!hunter && ['PICK', 'SHOT', 'RESULT'].includes(g.phase);
    const zH = this.stageZ(g);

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
        if (a.keep > 0) a.keep -= rawDt;
        if (a.keep <= 0) {
          a.root.visible = false;
          continue;
        }
      }
      a.root.visible = true;
      if (winner?.id === p.id) target.set(0, 0, 3.2);
      else if (duel && p.id === hunter!.id) target.set(0, 0, zH);
      else if (duel && g.phase !== 'PICK' && g.targetId === p.id) target.set(0, 0, zH - 6.5);
      else this.slotPos(g, p, target);
      a.pos.lerp(target, 1 - Math.exp(-4 * dt));
      a.hit = Math.max(0, a.hit - dt * 3);
      a.hop = Math.max(0, a.hop - dt * 2.2);
      const isHunter = hunter?.id === p.id && duel;
      const bob = Math.sin(time * 2.2 + a.seed) * 0.04;
      const hopY = a.hop > 0 ? Math.abs(Math.sin((1 - a.hop) * Math.PI * 3)) * 0.8 * a.hop : 0;
      a.root.position.set(a.pos.x, a.pos.y + bob + hopY + (winner?.id === p.id ? 0.4 + Math.abs(Math.sin(time * 4)) * 0.4 : 0), a.pos.z);
      // face the fire, or the target for the hunter
      let yaw = duel ? Math.atan2(-a.pos.x, zH - a.pos.z) : Math.atan2(-a.pos.x, -a.pos.z);
      if (duel && p.id === hunter!.id) yaw = Math.PI;
      if (isHunter && a.aim) yaw = Math.atan2(a.aim.x - a.pos.x, a.aim.z - a.pos.z);
      if (winner?.id === p.id) yaw += Math.sin(time) * 0.4 + Math.PI;
      a.yaw += Math.atan2(Math.sin(yaw - a.yaw), Math.cos(yaw - a.yaw)) * (1 - Math.exp(-9 * dt));
      a.root.rotation.set(0, a.yaw, 0);
      a.root.scale.setScalar(1 + a.hit * 0.12);
      const armed = !!hunter && p.id === hunter.id && duel;
      // keep the camera's view of the duel clear
      if (duel && g.phase !== 'PICK' && !armed && p.id !== g.targetId && ((Math.abs(a.root.position.x) < 4.5 && a.root.position.z > zH - 10 && a.root.position.z < zH + 2) || a.root.position.distanceTo(this.camPos) < 7)) a.root.visible = false;
      a.gun.visible = armed;
      a.kit.visible = armed;
      a.hat.visible = !armed;
      const self = armed && a.aim?.up === 1;
      a.armR.rotation.set(armed ? (self ? -2.0 : -1.38) : 0, 0, armed ? -0.42 : -0.12);
      a.armL.rotation.set(armed ? (self ? -2.0 : -1.3) : 0, 0, armed ? 0.55 : 0.12);
      a.gun.position.set(armed && self ? 0 : 0.1, armed && self ? 1.1 : 1.32, armed && self ? 0.2 : 0.55);
      a.gun.rotation.set(armed && self ? -1.15 : armed ? Math.sin(time * 1.6 + a.seed) * 0.01 - 0.02 : 0, 0, 0);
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

    this.cinema(g, rawDt, dt, hunter);
    this.cameraRig(g, rawDt, time, hunter, winner);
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

  /** Cinematic extras: light changes, laser sight, bullet, impacts and flying pieces. */
  private cinema(g: Game, rawDt: number, dt: number, hunter: HPlayer | undefined) {
    const shooting = g.phase === 'SHOT';
    const k = shooting ? Math.min(1, g.clock / 1.0) : 0;
    const blend = 1 - Math.exp(-4 * rawDt);
    this.hemi.intensity += ((shooting ? 0.42 : 0.75) - this.hemi.intensity) * blend;
    this.moon.intensity += ((shooting ? 0.45 : 1.6) - this.moon.intensity) * blend;
    const ta = g.targetId && g.targetId !== 'self' ? this.actors.get(g.targetId) : undefined;
    const ha = hunter ? this.actors.get(hunter.id) : undefined;
    const spotOn = shooting && (ta || ha);
    const sa = ta || ha;
    if (spotOn && sa) {
      // one wide spotlight over both the hunter and the victim
      const mx = ta && ha ? (ta.pos.x + ha.pos.x) / 2 : sa.pos.x;
      const mz = ta && ha ? (ta.pos.z + ha.pos.z) / 2 : sa.pos.z;
      this.spot.position.set(mx, 11, mz);
      this.spot.target.position.set(mx, 1.2, mz);
      this.spot.angle = ta && ha ? 0.5 : 0.3;
      this.spot.intensity = (ta && ha ? 360 : 320) * k;
    } else this.spot.intensity *= Math.pow(0.001, rawDt);
    // red laser sight from the gun to the victim
    if (shooting && ta && ha && g.clock < SHOT_SECONDS - 0.05) {
      const a = new THREE.Vector3();
      ha.muzzle.getWorldPosition(a);
      const b = new THREE.Vector3(ta.pos.x, 1.4, ta.pos.z);
      const len = a.distanceTo(b);
      this.laser.visible = true;
      this.laser.position.copy(a).lerp(b, 0.5);
      this.laser.scale.set(1 + Math.sin(g.clock * 30) * 0.4, len, 1 + Math.sin(g.clock * 30) * 0.4);
      this.laser.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
    } else this.laser.visible = false;
    // bullet tracer
    if (this.bulletT >= 0) {
      this.bulletT += rawDt / 0.16;
      const p = Math.min(1, this.bulletT);
      this.bullet.visible = this.bulletT < 1;
      this.bullet.position.lerpVectors(this.bulletFrom, this.bulletTo, p);
      this.bullet.lookAt(this.bulletTo);
      this.sparks.emit(this.bullet.position.x, this.bullet.position.y, this.bullet.position.z, 0, 0, 0, 0.25, 0.12, SPARK[0], { alpha: 0.9 });
      if (this.bulletT >= 1) this.bulletT = -1;
    }
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      this.impacts[i].t -= rawDt;
      if (this.impacts[i].t <= 0) {
        this.impacts[i].fn();
        this.impacts.splice(i, 1);
      }
    }
    // fire balls and shock rings
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.age += dt;
      const mat = f.mesh.material as THREE.MeshBasicMaterial;
      if (f.kind === 'fire') {
        const t = Math.min(1, f.age / 0.55);
        f.mesh.scale.setScalar(0.3 + t * 3.2);
        mat.opacity = 1 - t;
        mat.color.set(t < 0.3 ? '#fff4c0' : '#ff7a1a');
      } else {
        const t = Math.min(1, f.age / 0.9);
        f.mesh.scale.setScalar(1 + t * 9);
        mat.opacity = 0.9 * (1 - t);
      }
      if (f.age > 1) {
        this.scene.remove(f.mesh);
        this.flashes.splice(i, 1);
      }
    }
    // flying pieces
    const d = new THREE.Object3D();
    let any = false;
    this.chunkData.forEach((c, i) => {
      if (c.life <= 0) return;
      any = true;
      c.life -= dt;
      c.v.y -= 22 * dt;
      c.p.addScaledVector(c.v, dt);
      if (c.p.y < 0.13) {
        c.p.y = 0.13;
        c.v.y *= -0.35;
        c.v.x *= 0.7;
        c.v.z *= 0.7;
      }
      d.position.copy(c.p);
      d.rotation.set(c.life * c.spin.x, c.life * c.spin.y, c.life * c.spin.z);
      d.scale.setScalar(c.life > 0.4 ? c.s : Math.max(0, (c.life / 0.4) * c.s));
      d.updateMatrix();
      this.chunks.setMatrixAt(i, d.matrix);
    });
    if (any) this.chunks.instanceMatrix.needsUpdate = true;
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
      const zh = this.stageZ(g);
      want.set(4.6, 3.6, zh + 4.4);
      look.set(-0.6, 1.3, zh - 5.5);
      fov = 54;
    } else if (g.phase === 'SHOT' && ha) {
      const p = Math.min(1, g.clock / SHOT_SECONDS);
      const from = new THREE.Vector3(ha.pos.x, 1.7, ha.pos.z);
      if (ta) {
        const to = new THREE.Vector3(ta.pos.x, 1.5, ta.pos.z);
        const dir = to.clone().sub(from).setY(0).normalize();
        const side = new THREE.Vector3(-dir.z, 0, dir.x);
        // side-on duel: hunter with the rifle on one side, the victim facing him, slow push-in
        const mid = from.clone().lerp(to, 0.5 + 0.12 * p);
        want.copy(mid).addScaledVector(side, 8.4 - 1.0 * p).setY(2.4 - 0.2 * p);
        look.copy(mid).setY(1.5);
        fov = 42 - 4 * p;
      } else {
        const front = new THREE.Vector3(-ha.pos.x, 0, -ha.pos.z).normalize();
        want.set(ha.pos.x + front.x * 3.4, 2.2, ha.pos.z + front.z * 3.4);
        look.set(ha.pos.x, 2.0, ha.pos.z);
        fov = 34 - 8 * p;
      }
    } else if (g.phase === 'RESULT' && this.impactAge < 3.2) {
      const ang = 0.6 + this.impactAge * 0.55;
      want.set(this.impactPos.x + Math.sin(ang) * 5.2, 1.6 + this.impactAge * 0.25, this.impactPos.z + Math.cos(ang) * 5.2);
      look.copy(this.impactPos).setY(1.3);
      fov = 40;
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
      v.set(a.root.position.x, a.root.position.y + 3.15, a.root.position.z).project(this.camera);
      const x = ((v.x + 1) / 2) * this.width;
      const y = ((1 - v.y) / 2) * this.height;
      const visible = v.z < 1 && x > -60 && x < this.width + 60 && y > -20 && y < this.height + 20 && g.phase !== 'WINNER' && g.phase !== 'CHARGE' && g.phase !== 'SPIN' && g.phase !== 'SHOT' && g.phase !== 'RESULT';
      const compact = list.length > 14;
      const pick = g.phase === 'PICK';
      const big = pick ? 1.5 : 1;
      (a.tag.children[0] as HTMLElement).style.cssText += `;width:${22 * big}px;height:${22 * big}px`;
      (a.tag.children[1] as HTMLElement).style.display = compact ? 'none' : '';
      (a.tag.children[2] as HTMLElement).style.display = '';
      (a.tag.children[2] as HTMLElement).style.fontSize = pick ? '20px' : '11px';
      a.tag.style.display = visible ? 'flex' : 'none';
      if (!visible) return;
      const dist = this.camera.position.distanceTo(a.root.position);
      const isH = p.id === hunterId && (g.phase === 'PICK' || g.phase === 'SHOT');
      const scale = THREE.MathUtils.clamp(20 / dist, 0.7, 1.25) * (isH ? 1.15 : 1);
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
