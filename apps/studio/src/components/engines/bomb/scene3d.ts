/** Bomb Pass 3D arena: players on a ring, the bomb flying between them, tension camera and a big explosion. */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Confetti, Particles } from '../race/effects3d';
import { BBomb, BPlayer, Fx, Game, byId } from './sim';

type Quality = 'high' | 'medium' | 'low';

const RING = 6.6;
const HAND = 2.35;
const CENTER = new THREE.Vector3(0, 0, 0);
const ORANGE = [new THREE.Color('#fff1a8'), new THREE.Color('#ffb020'), new THREE.Color('#ff5a1f')];
const SMOKE = new THREE.Color('#2a2a30');
const SKIN = '#ffd9b0';

interface Actor {
  root: THREE.Group;
  body: THREE.Mesh;
  bodyMat: THREE.MeshStandardMaterial;
  armL: THREE.Group;
  armR: THREE.Group;
  bubble: THREE.Mesh;
  tag: HTMLDivElement;
  badges: HTMLSpanElement;
  pos: THREE.Vector3;
  raise: number;
  hit: number;
  fly: { vel: THREE.Vector3; spin: THREE.Vector3 } | null;
  seed: number;
  power: string;
}

interface BombObj {
  group: THREE.Group;
  glow: THREE.Mesh;
  core: THREE.MeshStandardMaterial;
  light: THREE.PointLight;
  tip: THREE.Object3D;
  pos: THREE.Vector3;
  flight: { from: THREE.Vector3; to: string; t: number; dur: number } | null;
  gone: boolean;
  ratio: number;
}

export class BombScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.3, 400);
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private key = new THREE.DirectionalLight('#ffe2c2', 2.2);
  private sparks = new Particles(2600, true);
  private smoke = new Particles(700, false);
  private confetti = new Confetti(380);
  private actors = new Map<string, Actor>();
  private bombs = new Map<number, BombObj>();
  private demo: BombObj;
  private tags = document.createElement('div');
  private flashes: { mesh: THREE.Mesh; age: number; kind: 'fire' | 'ring' }[] = [];
  private debris: { mesh: THREE.Mesh; vel: THREE.Vector3; spin: THREE.Vector3; life: number }[] = [];
  private scorches: THREE.Mesh[] = [];
  private geo: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  private lookAt = new THREE.Vector3(0, 1.5, 0);
  private camPos = new THREE.Vector3(0, 9, 22);
  private fov = 46;
  private width = 0;
  private height = 0;
  private shake = 0;
  private flash = 0;
  private slow = 0;
  private lag = 0;
  private fireworkAt = 0;
  private lastPhase = '';
  private quality: Quality = 'high';
  private floorMat!: THREE.MeshStandardMaterial;
  private coreRing!: THREE.Mesh;
  tension = 0;

  constructor(private container: HTMLElement, private forced: Quality | null = null) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
    this.tags.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none';
    container.append(this.renderer.domElement, this.tags);

    this.scene.background = new THREE.Color('#05060f');
    this.scene.fog = new THREE.FogExp2('#070a18', 0.018);
    this.scene.add(new THREE.HemisphereLight('#6d7cff', '#2a1020', 0.9));
    const rim = new THREE.DirectionalLight('#5b8cff', 1.4);
    rim.position.set(-14, 10, -16);
    this.key.position.set(8, 18, 10);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.bias = -0.0006;
    const sc = this.key.shadow.camera;
    sc.left = sc.bottom = -13;
    sc.right = sc.top = 13;
    sc.far = 50;
    this.scene.add(this.key, rim);
    this.buildArena();
    this.scene.add(this.sparks.points, this.smoke.points, this.confetti.mesh);

    this.demo = this.makeBomb();
    this.scene.add(this.demo.group);

    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.7, 0.55, 0.85);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    if (forced) this.setQuality(forced);
  }

  private g<T extends THREE.BufferGeometry>(geo: T): T {
    this.geo.push(geo);
    return geo;
  }
  private m<T extends THREE.Material>(mat: T): T {
    this.mats.push(mat);
    return mat;
  }

  private floorTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 1024;
    const x = c.getContext('2d')!;
    x.fillStyle = '#10142a';
    x.fillRect(0, 0, 1024, 1024);
    x.translate(512, 512);
    x.strokeStyle = 'rgba(80,120,255,0.35)';
    x.lineWidth = 3;
    for (let r = 80; r <= 500; r += 80) {
      x.beginPath();
      x.arc(0, 0, r, 0, Math.PI * 2);
      x.stroke();
    }
    x.lineWidth = 2;
    for (let i = 0; i < 24; i++) {
      x.rotate((Math.PI * 2) / 24);
      x.beginPath();
      x.moveTo(60, 0);
      x.lineTo(500, 0);
      x.stroke();
    }
    // hazard ring
    x.lineWidth = 26;
    for (let i = 0; i < 48; i++) {
      x.strokeStyle = i % 2 ? '#f5b50a' : '#14151c';
      x.beginPath();
      x.arc(0, 0, 486, (i * Math.PI * 2) / 48, ((i + 1) * Math.PI * 2) / 48);
      x.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  private buildArena() {
    const tex = this.floorTexture();
    this.floorMat = this.m(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.55, emissive: '#1b2a66', emissiveMap: tex, emissiveIntensity: 0.35 }));
    const plat = new THREE.Mesh(this.g(new THREE.CylinderGeometry(10, 10.7, 0.9, 72)), [
      this.m(new THREE.MeshStandardMaterial({ color: '#1a1e36', roughness: 0.5, metalness: 0.7 })),
      this.floorMat,
      this.m(new THREE.MeshStandardMaterial({ color: '#0d0f1c', roughness: 0.8 })),
    ]);
    plat.position.y = -0.45;
    plat.receiveShadow = true;
    this.scene.add(plat);

    const ground = new THREE.Mesh(this.g(new THREE.CircleGeometry(90, 48)), this.m(new THREE.MeshStandardMaterial({ color: '#080a16', roughness: 0.9 })));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -1.4;
    this.scene.add(ground);

    // glowing ring around the platform
    const edge = new THREE.Mesh(this.g(new THREE.TorusGeometry(10.15, 0.14, 12, 96)), this.m(new THREE.MeshBasicMaterial({ color: '#ff6a1a', toneMapped: false })));
    edge.rotation.x = Math.PI / 2;
    edge.position.y = 0.02;
    this.scene.add(edge);
    this.coreRing = edge;

    // centre pedestal
    const ped = new THREE.Mesh(this.g(new THREE.CylinderGeometry(1.5, 1.8, 0.5, 40)), this.m(new THREE.MeshStandardMaterial({ color: '#232842', roughness: 0.3, metalness: 0.8 })));
    ped.position.y = 0.2;
    ped.castShadow = ped.receiveShadow = true;
    this.scene.add(ped);
    const padGlow = new THREE.Mesh(this.g(new THREE.RingGeometry(1.1, 1.45, 48)), this.m(new THREE.MeshBasicMaterial({ color: '#ff4b1f', toneMapped: false, side: THREE.DoubleSide })));
    padGlow.rotation.x = -Math.PI / 2;
    padGlow.position.y = 0.46;
    this.scene.add(padGlow);

    // light towers with beams
    const towerGeo = this.g(new THREE.BoxGeometry(0.7, 9, 0.7));
    const beamGeo = this.g(new THREE.ConeGeometry(3.2, 14, 24, 1, true));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const cyan = i % 2 === 0;
      const col = cyan ? '#22d3ee' : '#f43f5e';
      const t = new THREE.Mesh(towerGeo, this.m(new THREE.MeshStandardMaterial({ color: '#12162b', roughness: 0.4, metalness: 0.8 })));
      t.position.set(Math.cos(a) * 28, 3.1, Math.sin(a) * 28);
      this.scene.add(t);
      const strip = new THREE.Mesh(this.g(new THREE.BoxGeometry(0.2, 8, 0.2)), this.m(new THREE.MeshBasicMaterial({ color: col, toneMapped: false })));
      strip.position.set(Math.cos(a) * 27.55, 3.1, Math.sin(a) * 27.55);
      this.scene.add(strip);
      const beam = new THREE.Mesh(beamGeo, this.m(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
      beam.position.set(Math.cos(a) * 28, 13, Math.sin(a) * 28);
      beam.lookAt(0, 0, 0);
      beam.rotateX(Math.PI / 2);
      this.scene.add(beam);
    }
  }

  private makeBomb(): BombObj {
    const group = new THREE.Group();
    const core = this.m(new THREE.MeshStandardMaterial({ color: '#15161c', roughness: 0.28, metalness: 0.85, emissive: '#ff2a0a', emissiveIntensity: 0.3 }));
    const ball = new THREE.Mesh(this.g(new THREE.SphereGeometry(0.62, 40, 28)), core);
    ball.castShadow = true;
    const cap = new THREE.Mesh(this.g(new THREE.CylinderGeometry(0.2, 0.26, 0.24, 20)), this.m(new THREE.MeshStandardMaterial({ color: '#8a8f9c', roughness: 0.3, metalness: 0.9 })));
    cap.position.y = 0.68;
    const band = new THREE.Mesh(this.g(new THREE.TorusGeometry(0.63, 0.04, 8, 40)), this.m(new THREE.MeshBasicMaterial({ color: '#ff5a1f', toneMapped: false })));
    band.rotation.x = Math.PI / 2;
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.78, 0), new THREE.Vector3(0.1, 1.0, 0), new THREE.Vector3(0.28, 1.12, 0), new THREE.Vector3(0.42, 1.08, 0)]);
    const fuse = new THREE.Mesh(this.g(new THREE.TubeGeometry(curve, 12, 0.035, 6)), this.m(new THREE.MeshStandardMaterial({ color: '#d9b77a', roughness: 0.9 })));
    const tip = new THREE.Object3D();
    tip.position.set(0.42, 1.1, 0);
    const glow = new THREE.Mesh(this.g(new THREE.SphereGeometry(0.85, 24, 18)), this.m(new THREE.MeshBasicMaterial({ color: '#ff2a0a', transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false })));
    const light = new THREE.PointLight('#ff3a12', 0, 9, 1.6);
    group.add(ball, cap, band, fuse, tip, glow, light);
    return { group, glow, core, light, tip, pos: new THREE.Vector3(0, 2.6, 0), flight: null, gone: false, ratio: 1 };
  }

  private makeActor(p: BPlayer): Actor {
    const root = new THREE.Group();
    const bodyMat = this.m(new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.45, metalness: 0.15 }));
    const body = new THREE.Mesh(this.g(new THREE.CapsuleGeometry(0.46, 0.7, 6, 18)), bodyMat);
    body.position.y = 0.95;
    body.castShadow = true;
    const head = new THREE.Mesh(this.g(new THREE.SphereGeometry(0.42, 24, 18)), this.m(new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.6 })));
    head.position.y = 1.95;
    head.castShadow = true;
    const eyeMat = this.m(new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    const pupilMat = this.m(new THREE.MeshBasicMaterial({ color: '#111' }));
    const eyeGeo = this.g(new THREE.SphereGeometry(0.1, 12, 10));
    const pupGeo = this.g(new THREE.SphereGeometry(0.05, 10, 8));
    [-1, 1].forEach(s => {
      const e = new THREE.Mesh(eyeGeo, eyeMat);
      e.position.set(s * 0.16, 2.0, 0.36);
      const pu = new THREE.Mesh(pupGeo, pupilMat);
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
    const footGeo = this.g(new THREE.SphereGeometry(0.22, 12, 10));
    [-1, 1].forEach(s => {
      const f = new THREE.Mesh(footGeo, this.m(new THREE.MeshStandardMaterial({ color: '#1b1b24', roughness: 0.6 })));
      f.position.set(s * 0.25, 0.15, 0.08);
      f.scale.set(1, 0.7, 1.3);
      root.add(f);
    });
    const bubble = new THREE.Mesh(this.g(new THREE.SphereGeometry(1.5, 28, 20)), this.m(new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false })));
    bubble.position.y = 1.2;
    bubble.visible = false;
    root.add(body, head, armL, armR, bubble);
    this.scene.add(root);

    const tag = document.createElement('div');
    tag.dir = 'rtl';
    tag.style.cssText = `position:absolute;left:0;top:0;display:flex;align-items:center;gap:5px;padding:2px 4px 2px 10px;border-radius:999px;background:rgba(8,9,22,.8);border:2px solid ${p.color};color:#fff;font:900 13px/1.5 Cairo,system-ui,sans-serif;white-space:nowrap;box-shadow:0 0 12px ${p.color}88;will-change:transform`;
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
    return { root, body, bodyMat, armL, armR, bubble, tag, badges, pos: new THREE.Vector3(), raise: 0, hit: 0, fly: null, seed: Math.random() * 10, power: '' };
  }

  private setQuality(q: Quality) {
    this.quality = q;
    this.bloom.enabled = q !== 'low';
    this.key.castShadow = q !== 'low';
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

  private slotPos(g: Game, p: BPlayer, out: THREE.Vector3) {
    const total = Math.max(g.players.length, 1);
    const a = Math.PI / 2 + (p.slot / total) * Math.PI * 2;
    return out.set(Math.cos(a) * RING, 0.0, Math.sin(a) * RING);
  }

  // ───────── events from the simulation ─────────
  handle(events: Fx[], g: Game) {
    for (const e of events) {
      if (e.kind === 'pass') {
        const b = this.bombs.get(e.bomb);
        if (b) b.flight = { from: b.pos.clone(), to: e.to, t: 0, dur: 0.5 };
      } else if (e.kind === 'boom') {
        const b = this.bombs.get(e.bomb);
        const a = this.actors.get(e.victim);
        const at = a ? a.pos.clone().setY(HAND) : CENTER.clone();
        if (b) b.gone = true;
        this.explode(at, a);
      } else if (e.kind === 'fizzle') {
        const b = this.bombs.get(e.bomb);
        if (b) {
          for (let i = 0; i < 40; i++) this.smoke.emit(b.pos.x, b.pos.y, b.pos.z, (Math.random() - 0.5) * 2, 1 + Math.random() * 2, (Math.random() - 0.5) * 2, 1.6, 0.9, SMOKE, { grow: 1.2, alpha: 0.7 });
          for (let i = 0; i < 30; i++) this.sparks.emit(b.pos.x, b.pos.y, b.pos.z, (Math.random() - 0.5) * 5, 2 + Math.random() * 4, (Math.random() - 0.5) * 5, 0.9, 0.22, ORANGE[1], { gravity: 8 });
          b.gone = true;
        }
      } else if (e.kind === 'shield') {
        const a = this.actors.get(e.player);
        if (a) {
          this.shake = Math.max(this.shake, 0.3);
          a.bubble.visible = true;
          a.hit = 1;
          for (let i = 0; i < 50; i++) this.sparks.emit(a.pos.x, 1.4, a.pos.z, (Math.random() - 0.5) * 9, Math.random() * 6, (Math.random() - 0.5) * 9, 0.8, 0.28, new THREE.Color('#7dd3fc'), { gravity: 4 });
        }
      } else if (e.kind === 'freeze') {
        const a = this.actors.get(e.player);
        if (a) for (let i = 0; i < 40; i++) this.sparks.emit(a.pos.x, HAND, a.pos.z, (Math.random() - 0.5) * 5, Math.random() * 5, (Math.random() - 0.5) * 5, 1, 0.25, new THREE.Color('#bae6fd'), { gravity: 2 });
      } else if (e.kind === 'spawn') {
        // the new bomb is created in sync()
      } else if (e.kind === 'chaos') {
        this.shake = Math.max(this.shake, 0.35);
        this.flash = Math.max(this.flash, 0.25);
      }
    }
    void g;
  }

  private explode(at: THREE.Vector3, victim?: Actor) {
    this.flash = 1;
    this.shake = 1;
    this.slow = 1.4;
    const fire = new THREE.Mesh(this.g(new THREE.SphereGeometry(1, 28, 20)), this.m(new THREE.MeshBasicMaterial({ color: '#ffb020', transparent: true, opacity: 1, toneMapped: false })));
    fire.position.copy(at);
    const ring = new THREE.Mesh(this.g(new THREE.RingGeometry(0.85, 1, 64)), this.m(new THREE.MeshBasicMaterial({ color: '#ffd9a0', transparent: true, opacity: 0.9, side: THREE.DoubleSide, toneMapped: false, depthWrite: false })));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(at.x, 0.08, at.z);
    this.scene.add(fire, ring);
    this.flashes.push({ mesh: fire, age: 0, kind: 'fire' }, { mesh: ring, age: 0, kind: 'ring' });
    for (let i = 0; i < 260; i++) {
      const a = Math.random() * Math.PI * 2;
      const u = Math.random() * 2 - 1;
      const s = 4 + Math.random() * 12;
      const r = Math.sqrt(1 - u * u);
      this.sparks.emit(at.x, at.y, at.z, Math.cos(a) * r * s, u * s * 0.9 + 3, Math.sin(a) * r * s, 0.7 + Math.random() * 1.1, 0.16 + Math.random() * 0.3, ORANGE[Math.floor(Math.random() * 3)], { gravity: 9 });
    }
    for (let i = 0; i < 70; i++) this.smoke.emit(at.x + (Math.random() - 0.5), at.y, at.z + (Math.random() - 0.5), (Math.random() - 0.5) * 4, 1 + Math.random() * 3.5, (Math.random() - 0.5) * 4, 2.4, 1.2, SMOKE, { grow: 2.4, alpha: 0.85 });
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(this.g(new THREE.BoxGeometry(0.18, 0.1, 0.24)), this.m(new THREE.MeshStandardMaterial({ color: '#23232c', roughness: 0.7 })));
      m.position.copy(at);
      this.scene.add(m);
      this.debris.push({ mesh: m, vel: new THREE.Vector3((Math.random() - 0.5) * 11, 5 + Math.random() * 7, (Math.random() - 0.5) * 11), spin: new THREE.Vector3(Math.random() * 12, Math.random() * 12, Math.random() * 12), life: 2.6 });
    }
    const scorch = new THREE.Mesh(this.g(new THREE.CircleGeometry(1.3, 24)), this.m(new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.55, depthWrite: false })));
    scorch.rotation.x = -Math.PI / 2;
    scorch.position.set(at.x, 0.03, at.z);
    this.scene.add(scorch);
    this.scorches.push(scorch);
    if (victim) {
      const out = new THREE.Vector3(victim.pos.x, 0, victim.pos.z).normalize();
      victim.fly = { vel: new THREE.Vector3(out.x * 7, 11, out.z * 7), spin: new THREE.Vector3(5 + Math.random() * 4, 3, 6) };
      victim.bodyMat.color.set('#26262e');
      victim.bodyMat.emissive.set('#ff3a00');
      victim.bodyMat.emissiveIntensity = 0.6;
      victim.tag.style.display = 'none';
    }
  }

  // ───────── frame ─────────
  private heldPos(g: Game, id: string, out: THREE.Vector3) {
    const a = this.actors.get(id);
    if (!a) return out.set(0, 2.6, 0);
    return out.set(a.pos.x, HAND + 0.05, a.pos.z);
  }

  private sync(g: Game) {
    const ids = new Set(g.players.map(p => p.id));
    for (const [id, a] of this.actors) {
      if (ids.has(id)) continue;
      this.scene.remove(a.root);
      a.tag.remove();
      this.actors.delete(id);
    }
    for (const p of g.players) {
      if (this.actors.has(p.id)) continue;
      const a = this.makeActor(p);
      this.slotPos(g, p, a.pos);
      a.pos.multiplyScalar(1.35);
      this.actors.set(p.id, a);
    }
    for (const b of g.bombs) {
      if (this.bombs.has(b.id)) continue;
      const o = this.makeBomb();
      o.pos.set(0, 2.6, 0);
      o.flight = { from: o.pos.clone(), to: b.holder, t: 0, dur: 0.7 };
      this.scene.add(o.group);
      this.bombs.set(b.id, o);
    }
    const live = new Set(g.bombs.map(b => b.id));
    for (const [id, o] of this.bombs) {
      if (live.has(id) && !o.gone) continue;
      this.scene.remove(o.group);
      this.bombs.delete(id);
    }
  }

  update(g: Game, rawDt: number, time: number) {
    this.resize();
    if (this.slow > 0) this.slow = Math.max(0, this.slow - rawDt);
    const dt = rawDt * (this.slow > 0.5 ? 0.3 : 1);
    this.sync(g);
    const holders = new Set(g.bombs.map(b => b.holder));
    const mainBomb: BBomb | undefined = g.bombs[0];
    const lowest = g.bombs.length ? Math.min(...g.bombs.map(b => b.fuse / b.total)) : 1;
    this.tension = g.phase === 'ACTIVE' ? 1 - Math.max(0, lowest) : 0;
    const winner = g.phase === 'WINNER' ? byId(g, g.winnerId) : undefined;

    // players
    const target = new THREE.Vector3();
    for (const p of g.players) {
      const a = this.actors.get(p.id)!;
      if (a.fly) {
        a.fly.vel.y -= 22 * dt;
        a.root.position.addScaledVector(a.fly.vel, dt);
        a.root.rotation.x += a.fly.spin.x * dt;
        a.root.rotation.z += a.fly.spin.z * dt;
        if (a.root.position.y < -6) a.root.visible = false;
        continue;
      }
      if (!p.alive) {
        a.root.visible = false;
        continue;
      }
      a.root.visible = true;
      if (winner && winner.id === p.id) target.set(0, 0.5, 0);
      else this.slotPos(g, p, target);
      a.pos.lerp(target, 1 - Math.exp(-4 * dt));
      const holding = holders.has(p.id);
      a.raise += ((holding || winner?.id === p.id ? 1 : 0) - a.raise) * (1 - Math.exp(-10 * dt));
      a.hit = Math.max(0, a.hit - dt * 3);
      const jitter = holding ? Math.sin(time * 38 + a.seed) * 0.05 * (0.3 + this.tension * 1.6) : 0;
      const bob = Math.sin(time * 2.4 + a.seed) * 0.05;
      a.root.position.set(a.pos.x + jitter, a.pos.y + bob + (winner?.id === p.id ? 0.4 + Math.abs(Math.sin(time * 4)) * 0.4 : 0), a.pos.z);
      a.root.rotation.set(0, Math.atan2(-a.pos.x, -a.pos.z) + (winner?.id === p.id ? time * 1.2 : 0), 0);
      a.root.scale.setScalar(1 + a.hit * 0.15);
      const wave = winner?.id === p.id ? Math.sin(time * 9) * 0.35 : 0;
      a.armL.rotation.z = THREE.MathUtils.lerp(0.25, -Math.PI + 0.45, a.raise) + wave;
      a.armR.rotation.z = THREE.MathUtils.lerp(-0.25, Math.PI - 0.45, a.raise) - wave;
      a.bodyMat.emissive.set(holding ? '#ff2a0a' : '#000000');
      a.bodyMat.emissiveIntensity = holding ? 0.15 + this.tension * 0.7 * (0.5 + 0.5 * Math.sin(time * (6 + this.tension * 22))) : 0;
      a.bubble.visible = p.shield > 0 && !winner;
      if (p.shield > 0) a.bubble.scale.setScalar(1 + Math.sin(time * 3 + a.seed) * 0.03);
      const power = `${p.shield > 0 ? '🛡️' : ''}${p.freeze > 0 ? '❄️' : ''}${p.swap > 0 ? '🔀' : ''}`;
      if (power !== a.power) {
        a.power = power;
        a.badges.textContent = power;
      }
    }

    // bombs
    const hand = new THREE.Vector3();
    const stateOf = new Map(g.bombs.map(b => [b.id, b]));
    const view = (id: number, o: BombObj) => {
      const b = stateOf.get(id);
      if (b) o.ratio = Math.max(0, b.fuse / b.total);
      const heat = 1 - o.ratio;
      const freq = 5 + heat * 26;
      const pulse = 0.5 + 0.5 * Math.sin(time * freq);
      o.core.emissiveIntensity = 0.3 + heat * 2.4 * pulse;
      o.core.emissive.set(heat > 0.7 ? '#ff1500' : '#ff5a1f');
      (o.glow.material as THREE.MeshBasicMaterial).opacity = 0.06 + heat * 0.4 * pulse;
      o.glow.scale.setScalar(1 + heat * 0.35 * pulse);
      o.light.intensity = 1.5 + heat * 14 * pulse;
      o.group.scale.setScalar(1 + heat * 0.08 * pulse);
      const tipWorld = o.tip.getWorldPosition(hand);
      for (let i = 0; i < 2; i++) this.sparks.emit(tipWorld.x, tipWorld.y, tipWorld.z, (Math.random() - 0.5) * 2.4, 1 + Math.random() * 2.6, (Math.random() - 0.5) * 2.4, 0.4, 0.14, ORANGE[Math.floor(Math.random() * 2)], { gravity: 3 });
    };
    this.bombs.forEach((o, id) => {
      if (o.flight) {
        const f = o.flight;
        f.t = Math.min(1, f.t + dt / f.dur);
        this.heldPos(g, f.to, hand);
        o.pos.lerpVectors(f.from, hand, f.t);
        o.pos.y += Math.sin(f.t * Math.PI) * 2.8;
        o.group.rotation.z += dt * 14;
        for (let i = 0; i < 3; i++) this.sparks.emit(o.pos.x, o.pos.y, o.pos.z, (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 1.5, 0.45, 0.3, ORANGE[Math.floor(Math.random() * 3)]);
        if (f.t >= 1) {
          const a = this.actors.get(f.to);
          if (a) {
            a.hit = 1;
            this.shake = Math.max(this.shake, 0.22);
            for (let i = 0; i < 26; i++) this.sparks.emit(o.pos.x, o.pos.y, o.pos.z, (Math.random() - 0.5) * 7, Math.random() * 5, (Math.random() - 0.5) * 7, 0.6, 0.22, ORANGE[1], { gravity: 8 });
          }
          o.flight = null;
        }
      } else {
        const holder = stateOf.get(id)?.holder;
        if (holder) o.pos.lerp(this.heldPos(g, holder, hand), 1 - Math.exp(-18 * dt));
        o.group.rotation.z *= 0.9;
      }
      o.group.position.copy(o.pos);
      view(id, o);
    });

    // idle bomb on the pedestal while waiting
    const showDemo = g.phase === 'INTRO' || g.phase === 'LOBBY' || g.phase === 'COUNTDOWN';
    this.demo.group.visible = showDemo;
    if (showDemo) {
      const cd = g.phase === 'COUNTDOWN';
      this.demo.pos.set(0, 2.7 + Math.sin(time * 1.6) * 0.18, 0);
      this.demo.group.position.copy(this.demo.pos);
      this.demo.group.rotation.y += dt * (cd ? 4 : 0.9);
      this.demo.ratio = cd ? Math.max(0.05, 1 - g.clock / 3.2) : 0.9;
      this.demo.ratio = Math.max(0, this.demo.ratio);
      view(-1, this.demo);
    }

    this.updateEffects(dt, time, g, winner);
    this.camera_(g, dt, time, winner, mainBomb);

    this.flash = Math.max(0, this.flash - rawDt * 2.2);
    this.shake = Math.max(0, this.shake - rawDt * 1.6);
    this.renderer.toneMappingExposure = 1.1 + this.flash * 3.2;
    this.bloom.strength = 0.7 + this.tension * 0.5 + this.flash * 1.2;
    this.coreRing.scale.setScalar(1 + Math.sin(time * (3 + this.tension * 12)) * 0.003 * (1 + this.tension * 10));
    this.floorMat.emissiveIntensity = 0.35 + this.tension * 0.6 * (0.5 + 0.5 * Math.sin(time * (5 + this.tension * 20)));
    this.key.position.set(8, 18, 10);

    this.sparks.update(dt);
    this.smoke.update(dt);
    this.confetti.update(dt, time);
    this.composer.render();
    this.placeTags(g, holders);

    if (!this.forced && !document.hidden) {
      this.lag = rawDt > 1 / 33 ? this.lag + rawDt : Math.max(0, this.lag - rawDt * 0.5);
      if (this.lag > 3 && this.quality !== 'low') {
        this.lag = 0;
        this.setQuality(this.quality === 'high' ? 'medium' : 'low');
      }
    }
    this.lastPhase = g.phase;
  }

  private updateEffects(dt: number, time: number, g: Game, winner?: BPlayer) {
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.age += dt;
      const mat = f.mesh.material as THREE.MeshBasicMaterial;
      if (f.kind === 'fire') {
        const k = Math.min(1, f.age / 0.55);
        f.mesh.scale.setScalar(0.3 + k * 3.6);
        mat.opacity = 1 - k;
        mat.color.set(k < 0.3 ? '#fff4c0' : '#ff7a1a');
      } else {
        const k = Math.min(1, f.age / 0.9);
        f.mesh.scale.setScalar(1 + k * 13);
        mat.opacity = 0.9 * (1 - k);
      }
      if (f.age > 1) {
        this.scene.remove(f.mesh);
        this.flashes.splice(i, 1);
      }
    }
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      d.vel.y -= 20 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.x += d.spin.x * dt;
      d.mesh.rotation.y += d.spin.y * dt;
      if (d.mesh.position.y < 0.1) {
        d.mesh.position.y = 0.1;
        d.vel.y *= -0.35;
        d.vel.x *= 0.7;
        d.vel.z *= 0.7;
      }
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        this.debris.splice(i, 1);
      }
    }
    // drifting embers
    if (Math.random() < 0.5) this.sparks.emit((Math.random() - 0.5) * 24, 0.2, (Math.random() - 0.5) * 24, 0, 0.8 + Math.random(), 0, 3, 0.1, ORANGE[2], { alpha: 0.6 });
    // victory fireworks
    if (g.phase === 'WINNER' && winner) {
      if (this.lastPhase !== 'WINNER') {
        this.confetti.burst(CENTER);
        this.fireworkAt = 0.6;
      }
      this.fireworkAt -= dt;
      if (this.fireworkAt <= 0) {
        this.fireworkAt = 0.7 + Math.random() * 0.5;
        const c = new THREE.Color().setHSL(Math.random(), 1, 0.6);
        const cx = (Math.random() - 0.5) * 14;
        const cy = 7 + Math.random() * 5;
        const cz = (Math.random() - 0.5) * 8 - 3;
        for (let i = 0; i < 90; i++) {
          const a = Math.random() * Math.PI * 2;
          const u = Math.random() * 2 - 1;
          const r = Math.sqrt(1 - u * u);
          const s = 4 + Math.random() * 3;
          this.sparks.emit(cx, cy, cz, Math.cos(a) * r * s, u * s, Math.sin(a) * r * s, 1.3, 0.3, c, { gravity: 4 });
        }
      }
    }
    void time;
  }

  private camera_(g: Game, dt: number, time: number, winner: BPlayer | undefined, main: BBomb | undefined) {
    const want = new THREE.Vector3();
    const look = new THREE.Vector3(0, 1.6, 0);
    let fov = 46;
    const orbit = (r: number, h: number, speed: number) => want.set(Math.sin(time * speed) * r, h, Math.cos(time * speed) * r);
    if (g.phase === 'ACTIVE' && main) {
      const h = this.actors.get(main.holder);
      if (h) {
        if (g.bombs.length > 1) orbit(19, 9.5, 0.15);
        else {
          want.set(h.pos.x * 1.9, 4.6 + (1 - this.tension) * 1.6, h.pos.z * 1.9);
          look.set(h.pos.x * 0.35, 2.1, h.pos.z * 0.35);
        }
        fov = 46 - this.tension * this.tension * 16;
      } else orbit(20, 9, 0.2);
    } else if (g.phase === 'EXPLODING') {
      orbit(18, 8, 0.25);
      fov = 50;
    } else if (g.phase === 'WINNER' && winner) {
      want.set(Math.sin(time * 0.35) * 12, 4, Math.cos(time * 0.35) * 12);
      look.set(0, 2.2, 0);
      fov = 44;
    } else if (g.phase === 'COUNTDOWN') {
      orbit(21 - g.clock * 0.8, 8.5, 0.4);
    } else orbit(22, 9.5, 0.12);
    this.camPos.lerp(want, 1 - Math.exp(-2.6 * dt));
    this.lookAt.lerp(look, 1 - Math.exp(-3.2 * dt));
    this.fov += (fov - this.fov) * (1 - Math.exp(-3 * dt));
    const s = (this.shake * 0.35 + this.tension * this.tension * 0.045) * (g.phase === 'ACTIVE' || g.phase === 'EXPLODING' ? 1 : 0.2);
    this.camera.position.set(this.camPos.x + (Math.random() - 0.5) * s, this.camPos.y + (Math.random() - 0.5) * s, this.camPos.z + (Math.random() - 0.5) * s);
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.lookAt);
  }

  private placeTags(g: Game, holders: Set<string>) {
    const v = new THREE.Vector3();
    const list = g.players.map(p => ({ p, a: this.actors.get(p.id)! })).filter(x => x.a && x.p.alive && !x.a.fly);
    list.sort((x, y) => this.camera.position.distanceTo(y.a.pos) - this.camera.position.distanceTo(x.a.pos));
    list.forEach(({ p, a }, order) => {
      v.set(a.root.position.x, a.root.position.y + (holders.has(p.id) ? 3.6 : 2.95), a.root.position.z).project(this.camera);
      const x = ((v.x + 1) / 2) * this.width;
      const y = ((1 - v.y) / 2) * this.height;
      const visible = v.z < 1 && x > -60 && x < this.width + 60 && y > -20 && y < this.height + 20;
      a.tag.style.display = visible && g.phase !== 'WINNER' ? 'flex' : 'none';
      if (!visible) return;
      const dist = this.camera.position.distanceTo(a.root.position);
      const scale = THREE.MathUtils.clamp(18 / dist, 0.62, 1.3) * (holders.has(p.id) ? 1.25 : 1);
      a.tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%) scale(${scale})`;
      a.tag.style.zIndex = String(10 + order);
      a.tag.style.filter = holders.has(p.id) ? 'drop-shadow(0 0 10px #ff3a12) brightness(1.3)' : '';
    });
  }

  clearEffects() {
    this.sparks.clear();
    this.smoke.clear();
    this.confetti.mesh.visible = false;
    this.scorches.forEach(s => this.scene.remove(s));
    this.scorches = [];
    this.debris.forEach(d => this.scene.remove(d.mesh));
    this.debris = [];
    this.flashes.forEach(f => this.scene.remove(f.mesh));
    this.flashes = [];
    this.actors.forEach(a => {
      this.scene.remove(a.root);
      a.tag.remove();
    });
    this.actors.clear();
    this.bombs.forEach(o => this.scene.remove(o.group));
    this.bombs.clear();
  }

  dispose() {
    this.clearEffects();
    this.geo.forEach(g => g.dispose());
    this.mats.forEach(m => m.dispose());
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    this.tags.remove();
  }
}
