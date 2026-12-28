/** Arena 3D: large floating stone island (collapsing rings), cartoon fighters with costumes, hazards and effects. */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Confetti, Particles } from '../race/effects3d';
import { AP, BANDS, CMD_LABEL, CORE_R, FULL_R, Fx, Game, byId } from './sim';

type Quality = 'high' | 'medium' | 'low';
const SECTORS = 8;
const DEPTH = 2.4;
const S = 1.15; // character scale
const SKINS = ['#ffd7b5', '#f1c27d', '#e0ac69', '#c68642', '#a9764f'];

interface Actor {
  root: THREE.Group; inner: THREE.Group; legL: THREE.Group; legR: THREE.Group; armL: THREE.Group; armR: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial; ring: THREE.Mesh; shadow: THREE.Mesh; bubble: THREE.Mesh; rose: THREE.Group;
  beam: THREE.Mesh; arrow: THREE.Mesh; bomb: THREE.Group; crown: THREE.Group; prop: THREE.Object3D | null;
  tag: HTMLDivElement; plate: HTMLDivElement; cmd: HTMLDivElement; ic: HTMLSpanElement;
  punch: number; seed: number; hurt: number; costume: number; pop: number;
}
interface Piece { group: THREE.Group; body: THREE.Mesh; stripes: THREE.Mesh; band: number; delay: number; vy: number; spin: THREE.Vector3; fallen: boolean; fall: number; base: THREE.Vector3 }
interface FxObj { obj: THREE.Object3D; life: number; max: number; tick: (k: number, dt: number) => void; mats: THREE.Material[] }

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void, repeat = false) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}

export class ArenaScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.5, 600);
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private sun = new THREE.DirectionalLight('#fff3d6', 2.6);
  private sparks = new Particles(2600, true);
  private smoke = new Particles(900, false);
  private confetti = new Confetti(420);
  private actors = new Map<string, Actor>();
  private tags = document.createElement('div');
  private pieces: Piece[] = [];
  private coreMat!: THREE.MeshStandardMaterial;
  private bandMats: THREE.MeshStandardMaterial[] = [];
  private clouds: { g: THREE.Group; r: number; a: number; s: number; y: number }[] = [];
  private falls: { mat: THREE.MeshBasicMaterial; tex: THREE.Texture }[] = [];
  private fxs: FxObj[] = [];
  private matCache = new Map<string, THREE.MeshStandardMaterial>();
  private outlineMat = new THREE.MeshBasicMaterial({ color: '#1b1230', side: THREE.BackSide });
  private skinMats = SKINS.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));
  private white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 });
  private black = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.4 });
  private quakeG = new THREE.Group();
  private quakeFill!: THREE.Mesh;
  private quakeRing!: THREE.Mesh;
  private boulder!: THREE.Mesh;
  private ballWarn!: THREE.Mesh;
  private ballWarnTex!: THREE.Texture;
  private ballG = new THREE.Group();
  private blastRing!: THREE.Mesh;
  private unitCyl = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true);
  private unitBox = new THREE.BoxGeometry(1, 1, 1);
  private unitRing = new THREE.RingGeometry(0.9, 1, 48);
  private sphere = new THREE.SphereGeometry(1, 16, 12);
  private width = 0;
  private height = 0;
  private shake = 0;
  private flash = 0;
  private lastPhase = '';
  private quality: Quality = 'high';
  private slow = 0;
  private slowN = 0;
  private fireAt = 0;
  private winnerLook = 0;
  private camTarget = new THREE.Vector3(0, -1, 2);
  private camPos = new THREE.Vector3(0, 32, 36);
  private flashLight = new THREE.PointLight('#bcd6ff', 0, 60, 1.5);

  constructor(private container: HTMLElement, private forced: Quality | null = null) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
    this.tags.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none';
    const st = document.createElement('style');
    st.textContent = `@keyframes arPulse{0%,100%{transform:translateX(-50%) scale(var(--s,1))}50%{transform:translateX(-50%) scale(calc(var(--s,1)*1.12))}}
@keyframes arBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}`;
    this.tags.append(st);
    container.append(this.renderer.domElement, this.tags);

    this.scene.background = new THREE.Color('#8cc8ff');
    this.scene.fog = new THREE.FogExp2('#b9dcff', 0.0016);
    this.scene.add(new THREE.HemisphereLight('#cfe8ff', '#6d6a8a', 1.15));
    this.sun.position.set(18, 40, 16);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0005;
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -24;
    sc.right = sc.top = 24;
    sc.far = 120;
    this.scene.add(this.sun, this.flashLight);

    this.buildSky();
    this.buildIsland();
    this.buildSideIslands();
    this.buildClouds();
    this.buildHazards();
    this.scene.add(this.sparks.points, this.smoke.points, this.confetti.mesh);

    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.45, 0.6, 0.9);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    if (forced) this.setQuality(forced);
  }

  // ───────── materials ─────────
  private mat(color: string, rough = 0.55) {
    const k = color + rough;
    let m = this.matCache.get(k);
    if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: rough }); this.matCache.set(k, m); }
    return m;
  }

  // ───────── world ─────────
  private buildSky() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {},
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vP; void main(){ float h = vP.y;
        vec3 top = vec3(0.10,0.42,0.86); vec3 mid = vec3(0.45,0.74,1.0); vec3 low = vec3(0.80,0.92,1.0);
        vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.6)) : mix(mid, low, clamp(-h*2.0, 0.0, 1.0));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 16), mat);
    this.scene.add(sky);
    const glow = canvasTex(256, 256, x => {
      const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
      g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(0.25, 'rgba(255,235,170,0.55)'); g.addColorStop(1, 'rgba(255,220,150,0)');
      x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    });
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    sprite.position.set(150, 120, -230);
    sprite.scale.setScalar(160);
    this.scene.add(sprite);
  }

  private stoneTexture(cracked: boolean, base: string) {
    return canvasTex(256, 256, x => {
      x.fillStyle = base; x.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,20'},${Math.random() * 0.07})`; x.fillRect(Math.random() * 256, Math.random() * 256, 3, 3); }
      x.strokeStyle = 'rgba(20,24,44,0.55)'; x.lineWidth = 3;
      for (let r = 0; r <= 256; r += 64) { x.beginPath(); x.moveTo(0, r); x.lineTo(256, r); x.stroke(); }
      for (let r = 0; r < 4; r++) for (let c = 0; c <= 4; c++) { const o = (r % 2) * 32; x.beginPath(); x.moveTo(c * 64 + o, r * 64); x.lineTo(c * 64 + o, r * 64 + 64); x.stroke(); }
      if (cracked) {
        x.strokeStyle = 'rgba(10,10,20,0.85)'; x.lineWidth = 2;
        for (let i = 0; i < 6; i++) {
          let px = Math.random() * 256; let py = Math.random() * 256;
          x.beginPath(); x.moveTo(px, py);
          for (let s = 0; s < 7; s++) { px += rnd(-26, 26); py += rnd(-26, 26); x.lineTo(px, py); }
          x.stroke();
        }
      }
    }, true);
  }

  private stripeTexture() {
    return canvasTex(128, 128, x => {
      x.fillStyle = '#facc15'; x.fillRect(0, 0, 128, 128);
      x.fillStyle = '#111827';
      for (let i = -2; i < 6; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32 + 16, 0); x.lineTo(i * 32 + 16 + 128, 128); x.lineTo(i * 32 + 128, 128); x.fill(); }
    }, true);
  }

  private arrowGeo(): THREE.ShapeGeometry {
    const s = new THREE.Shape();
    s.moveTo(0, 0.9); s.lineTo(0.8, 0); s.lineTo(0.45, 0); s.lineTo(0.45, -0.7); s.lineTo(-0.45, -0.7); s.lineTo(-0.45, 0); s.lineTo(-0.8, 0); s.closePath();
    return new THREE.ShapeGeometry(s);
  }

  private buildIsland() {
    const rock = new THREE.MeshStandardMaterial({ color: '#7d7468', roughness: 0.95, flatShading: true });
    const stoneA = this.stoneTexture(false, '#9aa4b8');
    stoneA.repeat.set(1 / 4, 1 / 4);
    // core
    const coreTop = this.stoneTexture(false, '#a9b3c8');
    coreTop.repeat.set(1 / 4, 1 / 4);
    this.coreMat = new THREE.MeshStandardMaterial({ map: coreTop, roughness: 0.8, emissive: '#000000' });
    const core = new THREE.Mesh(new THREE.CylinderGeometry(CORE_R, CORE_R, DEPTH, 48), [rock, this.coreMat, rock]);
    core.position.y = -DEPTH / 2;
    core.receiveShadow = true;
    this.scene.add(core);
    // center emblem (rings + compass arrows)
    const emblem = canvasTex(512, 512, x => {
      x.translate(256, 256);
      x.strokeStyle = 'rgba(34,211,238,0.95)'; x.lineWidth = 6;
      for (const r of [236, 200, 120]) { x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.stroke(); }
      x.fillStyle = 'rgba(250,204,21,0.95)';
      for (let i = 0; i < 4; i++) { x.save(); x.rotate((i * Math.PI) / 2); x.beginPath(); x.moveTo(0, -112); x.lineTo(22, -60); x.lineTo(-22, -60); x.fill(); x.restore(); }
      x.fillStyle = 'rgba(34,211,238,0.35)'; x.beginPath(); x.arc(0, 0, 54, 0, Math.PI * 2); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.9)'; x.font = 'bold 52px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('★', 0, 4);
    });
    const em = new THREE.Mesh(new THREE.CircleGeometry(CORE_R - 0.15, 64), new THREE.MeshBasicMaterial({ map: emblem, transparent: true, depthWrite: false, toneMapped: false }));
    em.rotation.x = -Math.PI / 2; em.position.y = 0.025;
    this.scene.add(em);
    // rock body below
    const cone = new THREE.CylinderGeometry(CORE_R * 1.01, 1.4, 15, 28, 7, true);
    const pos = cone.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < 7) { const k = 1 + Math.sin(i * 12.9898) * 0.11; pos.setX(i, pos.getX(i) * k); pos.setZ(i, pos.getZ(i) * k); pos.setY(i, y + Math.sin(i * 7.7) * 0.35); }
    }
    cone.computeVertexNormals();
    const body = new THREE.Mesh(cone, rock);
    body.position.y = -DEPTH - 7.5;
    body.castShadow = true;
    this.scene.add(body);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + rnd(-0.2, 0.2);
      const h = rnd(3, 7);
      const st = new THREE.Mesh(new THREE.ConeGeometry(rnd(0.5, 1.1), h, 6), rock);
      st.rotation.x = Math.PI;
      st.position.set(Math.cos(a) * rnd(3.5, 6.2), -DEPTH - 3 - h / 2 - rnd(0, 6), Math.sin(a) * rnd(3.5, 6.2));
      this.scene.add(st);
    }
    // sectors of the outer rings (these collapse)
    const stripe = this.stripeTexture();
    stripe.repeat.set(2.2, 2.2);
    const arrowG = this.arrowGeo();
    const arrowM = new THREE.MeshBasicMaterial({ color: '#22d3ee', toneMapped: false, transparent: true, opacity: 0.9, depthWrite: false });
    const edgeM = new THREE.MeshBasicMaterial({ color: '#38e8ff', toneMapped: false });
    const stripeM = new THREE.MeshBasicMaterial({ map: stripe, toneMapped: false, transparent: true, opacity: 0.95, depthWrite: false });
    for (let k = 0; k < BANDS; k++) {
      const rin = CORE_R + k * 2;
      const rout = rin + 2;
      const tex = this.stoneTexture(k >= 2, k % 2 ? '#99a2b6' : '#a7b0c4');
      tex.repeat.set(1 / 4, 1 / 4);
      const topMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, emissive: '#000000' });
      this.bandMats.push(topMat);
      for (let j = 0; j < SECTORS; j++) {
        const a0 = (j / SECTORS) * Math.PI * 2;
        const a1 = ((j + 1) / SECTORS) * Math.PI * 2 - 0.004;
        const sh = new THREE.Shape();
        sh.moveTo(Math.cos(a0) * rin, Math.sin(a0) * rin);
        sh.lineTo(Math.cos(a0) * rout, Math.sin(a0) * rout);
        sh.absarc(0, 0, rout, a0, a1, false);
        sh.lineTo(Math.cos(a1) * rin, Math.sin(a1) * rin);
        sh.absarc(0, 0, rin, a1, a0, true);
        const geo = new THREE.ExtrudeGeometry(sh, { depth: DEPTH, bevelEnabled: false, curveSegments: 6 });
        const group = new THREE.Group();
        group.rotation.x = -Math.PI / 2;
        const body = new THREE.Mesh(geo, [topMat, rock]);
        body.receiveShadow = true;
        body.castShadow = true;
        group.add(body);
        // neon edge (arc) on top
        const arcLen = a1 - a0;
        const edge = new THREE.Mesh(new THREE.TorusGeometry(rout - 0.06, 0.07, 6, 10, arcLen), edgeM);
        edge.rotation.z = a0;
        edge.position.z = DEPTH + 0.02;
        group.add(edge);
        // hazard stripes along the rim (shown only on the current outermost ring)
        const ring = new THREE.Mesh(new THREE.RingGeometry(rout - 0.8, rout - 0.12, 10, 1, a0, arcLen), stripeM);
        ring.position.z = DEPTH + 0.03;
        group.add(ring);
        // inward arrows
        if (j % 2 === (k % 2)) {
          const am = (a0 + a1) / 2;
          const ar = new THREE.Mesh(arrowG, arrowM);
          const rm = (rin + rout) / 2 - 0.1;
          ar.position.set(Math.cos(am) * rm, Math.sin(am) * rm, DEPTH + 0.03);
          ar.rotation.z = am + Math.PI / 2; // tip points to the center
          ar.scale.setScalar(0.62);
          group.add(ar);
        }
        const outer = new THREE.Group();
        outer.add(group);
        outer.position.y = -DEPTH;
        this.scene.add(outer);
        this.pieces.push({ group: outer, body, stripes: ring, band: k, delay: 0, vy: 0, spin: new THREE.Vector3(), fallen: false, fall: 0, base: new THREE.Vector3() });
      }
    }
  }

  private buildSideIslands() {
    const rock = new THREE.MeshStandardMaterial({ color: '#8a7f73', roughness: 0.95, flatShading: true });
    const grass = this.mat('#5cc04c', 0.9);
    const trunk = this.mat('#7a4a22');
    const leaf = this.mat('#2f9e44');
    const wf = canvasTex(64, 256, x => {
      const g = x.createLinearGradient(0, 0, 64, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 256);
      for (let i = 0; i < 30; i++) { x.fillStyle = 'rgba(180,225,255,0.5)'; x.fillRect(Math.random() * 58, Math.random() * 256, 3, 24 + Math.random() * 30); }
    }, true);
    wf.repeat.set(1, 2);
    const defs = [
      { x: -32, y: -1, z: -6, r: 6.5 }, { x: 33, y: 1, z: -10, r: 7 }, { x: -22, y: 2, z: -34, r: 5.5 },
      { x: 24, y: -2, z: -36, r: 6 }, { x: 0, y: 4, z: -58, r: 8 }, { x: -46, y: -5, z: -26, r: 5 }, { x: 44, y: -4, z: -24, r: 5 },
    ];
    defs.forEach((d, i) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.ConeGeometry(d.r, d.r * 1.7, 9, 3), rock);
      body.rotation.x = Math.PI; body.position.y = -d.r * 0.85;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(d.r, d.r, 0.9, 9), grass);
      top.position.y = -0.45; top.receiveShadow = true;
      g.add(body, top);
      for (let t = 0; t < 3; t++) {
        const a = rnd(0, 6.28); const rr = rnd(0.2, d.r * 0.6);
        const h = rnd(1.4, 2.4);
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, h, 6), trunk);
        const cr = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.2, 7), leaf);
        tr.position.set(Math.cos(a) * rr, h / 2, Math.sin(a) * rr);
        cr.position.set(Math.cos(a) * rr, h + 0.9, Math.sin(a) * rr);
        g.add(tr, cr);
      }
      // waterfall over the rim toward the clouds
      if (i % 2 === 0 || i === 4) {
        const m = new THREE.MeshBasicMaterial({ map: wf, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
        this.falls.push({ mat: m, tex: wf });
        const w = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 30), m);
        const ang = Math.atan2(d.x, d.z + 20) + Math.PI;
        w.position.set(Math.sin(ang) * (d.r - 0.3), -15, Math.cos(ang) * (d.r - 0.3));
        w.rotation.y = ang;
        g.add(w);
      }
      g.position.set(d.x, d.y, d.z);
      g.rotation.y = i;
      this.scene.add(g);
    });
  }

  private buildClouds() {
    const sph = new THREE.IcosahedronGeometry(1, 1);
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#cfe3ff', emissiveIntensity: 0.35, fog: false });
    for (let i = 0; i < 26; i++) {
      const g = new THREE.Group();
      const n = 5 + Math.floor(Math.random() * 4);
      for (let k = 0; k < n; k++) {
        const s = new THREE.Mesh(sph, m);
        s.position.set((k - n / 2) * rnd(1.4, 2.2), rnd(-0.4, 0.9), rnd(-1, 1));
        s.scale.set(rnd(2, 3.6), rnd(1.4, 2.2), rnd(1.8, 3));
        g.add(s);
      }
      const r = rnd(45, 130);
      const a = rnd(0, 6.28);
      const y = i < 18 ? rnd(-34, -20) : rnd(10, 34);
      g.position.set(Math.cos(a) * r, y, -Math.abs(Math.sin(a)) * r - 12);
      g.scale.setScalar(rnd(1.2, 2.6));
      this.scene.add(g);
      this.clouds.push({ g, r, a, s: rnd(0.004, 0.012) * (Math.random() < 0.5 ? -1 : 1), y });
    }
  }

  private buildHazards() {
    // quake marker
    const stripe = this.stripeTexture();
    stripe.repeat.set(3, 3);
    this.quakeFill = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: '#ff2a1a', transparent: true, opacity: 0.25, depthWrite: false, toneMapped: false }));
    this.quakeFill.rotation.x = -Math.PI / 2;
    this.quakeRing = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 64), new THREE.MeshBasicMaterial({ map: stripe, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    this.quakeRing.rotation.x = -Math.PI / 2;
    this.boulder = new THREE.Mesh(new THREE.IcosahedronGeometry(2.1, 1), new THREE.MeshStandardMaterial({ color: '#4b4a55', roughness: 0.9, flatShading: true, emissive: '#ff3a10', emissiveIntensity: 0.25 }));
    this.boulder.castShadow = true;
    this.quakeG.add(this.quakeFill, this.quakeRing, this.boulder);
    this.quakeFill.position.y = 0.04; this.quakeRing.position.y = 0.05;
    this.quakeG.visible = false;
    this.scene.add(this.quakeG);
    // iron ball warning strip
    this.ballWarnTex = canvasTex(64, 128, x => {
      x.fillStyle = 'rgba(255,40,30,0.35)'; x.fillRect(0, 0, 64, 128);
      x.fillStyle = 'rgba(255,255,255,0.95)';
      for (let i = 0; i < 2; i++) { x.beginPath(); x.moveTo(8, i * 64 + 6); x.lineTo(32, i * 64 + 34); x.lineTo(56, i * 64 + 6); x.lineTo(56, i * 64 + 20); x.lineTo(32, i * 64 + 48); x.lineTo(8, i * 64 + 20); x.fill(); }
    }, true);
    this.ballWarnTex.repeat.set(1, 1);
    this.ballWarn = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1), new THREE.MeshBasicMaterial({ map: this.ballWarnTex, transparent: true, depthWrite: false, toneMapped: false }));
    this.ballWarn.rotation.x = -Math.PI / 2;
    this.ballWarn.position.y = 0.06;
    this.ballWarn.visible = false;
    this.scene.add(this.ballWarn);
    // spiked iron ball
    const metal = new THREE.MeshStandardMaterial({ color: '#3a3f4b', metalness: 0.85, roughness: 0.35 });
    const spike = new THREE.MeshStandardMaterial({ color: '#c3c9d6', metalness: 0.9, roughness: 0.25 });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1.5, 24, 16), metal);
    ball.castShadow = true;
    this.ballG.add(ball);
    const cg = new THREE.ConeGeometry(0.3, 0.95, 8);
    for (let i = 0; i < 18; i++) {
      const y = 1 - (i / 17) * 2;
      const r = Math.sqrt(1 - y * y);
      const th = i * 2.399963;
      const dir = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r);
      const sp = new THREE.Mesh(cg, spike);
      sp.position.copy(dir).multiplyScalar(1.7);
      sp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      ball.add(sp);
    }
    this.ballG.visible = false;
    this.scene.add(this.ballG);
    // bomb blast telegraph ring
    this.blastRing = new THREE.Mesh(new THREE.RingGeometry(5.6, 6, 64), new THREE.MeshBasicMaterial({ color: '#ff3b2a', transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    this.blastRing.rotation.x = -Math.PI / 2;
    this.blastRing.visible = false;
    this.scene.add(this.blastRing);
  }

  // ───────── characters ─────────
  private part(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0, outline = false, shadow = true) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    parent.add(m);
    if (outline) {
      const o = new THREE.Mesh(geo, this.outlineMat);
      o.scale.setScalar(1.07);
      m.add(o);
    }
    return m;
  }

  private costume(head: THREE.Group, torso: THREE.Mesh, kind: number, a: Actor, accent: string) {
    const hat = this.mat(accent, 0.45);
    const steel = new THREE.MeshStandardMaterial({ color: '#aab4c4', metalness: 0.8, roughness: 0.3 });
    const gold = new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.7, roughness: 0.3 });
    const dome = new THREE.SphereGeometry(0.62, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    const ear = new THREE.ConeGeometry(0.2, 0.42, 6);
    switch (kind) {
      case 0: { // helmet with visor
        this.part(dome, hat, head, 0, 0.04, 0, true);
        this.part(new THREE.BoxGeometry(0.78, 0.1, 0.5), this.black, head, 0, 0.1, 0.3);
        this.part(new THREE.BoxGeometry(0.1, 0.1, 0.9), gold, head, 0, 0.66, 0);
        break;
      }
      case 1: { // winged helmet
        this.part(dome, gold, head, 0, 0.04, 0, true);
        const wing = new THREE.Shape();
        wing.moveTo(0, 0); wing.quadraticCurveTo(0.7, 0.1, 1.0, 0.7); wing.quadraticCurveTo(0.6, 0.45, 0.45, 0.5); wing.quadraticCurveTo(0.5, 0.25, 0.2, 0.25); wing.closePath();
        const wg = new THREE.ShapeGeometry(wing);
        const wm = new THREE.MeshStandardMaterial({ color: '#ffffff', side: THREE.DoubleSide, roughness: 0.4 });
        for (const s of [-1, 1]) { const w = this.part(wg, wm, head, s * 0.58, 0.28, 0, false, false); w.scale.x = s; w.rotation.y = s * 0.25; }
        break;
      }
      case 2: { // knight
        this.part(dome, steel, head, 0, 0.02, 0, true);
        this.part(new THREE.BoxGeometry(0.6, 0.09, 0.3), this.black, head, 0, 0.12, 0.48);
        const plume = this.part(new THREE.SphereGeometry(0.2, 8, 6), this.mat('#e11d48'), head, 0, 0.78, -0.1, false, false);
        plume.scale.set(0.7, 1.2, 1.9);
        this.part(new THREE.SphereGeometry(0.22, 8, 6), steel, a.inner, -0.55, 1.45, 0);
        this.part(new THREE.SphereGeometry(0.22, 8, 6), steel, a.inner, 0.55, 1.45, 0);
        this.part(new THREE.CylinderGeometry(0.36, 0.33, 0.55, 10), steel, a.inner, 0, 1.0, 0.04);
        break;
      }
      case 3: { // lion
        const hood = this.part(dome, this.mat('#f59e0b'), head, 0, 0.0, -0.02, true);
        hood.scale.setScalar(1.02);
        const mane = this.part(new THREE.TorusGeometry(0.52, 0.2, 8, 18), this.mat('#92400e'), head, 0, 0, -0.08, false, false);
        mane.scale.z = 1.4;
        for (const s of [-1, 1]) this.part(new THREE.SphereGeometry(0.17, 8, 6), this.mat('#92400e'), head, s * 0.38, 0.58, 0, false, false);
        this.part(new THREE.SphereGeometry(0.1, 8, 6), this.mat('#7c2d12'), head, 0, -0.05, 0.54, false, false);
        break;
      }
      case 4: { // cat
        const hood = this.part(dome, this.mat('#94a3b8'), head, 0, 0.0, -0.02, true);
        hood.scale.setScalar(1.02);
        for (const s of [-1, 1]) {
          const e = this.part(ear, this.mat('#94a3b8'), head, s * 0.36, 0.74, 0, true);
          e.rotation.z = -s * 0.25;
          this.part(new THREE.ConeGeometry(0.1, 0.24, 5), this.mat('#f9a8d4'), head, s * 0.36, 0.72, 0.1, false, false).rotation.z = -s * 0.25;
          for (let w = 0; w < 2; w++) { const wh = this.part(this.unitBox, this.white, head, s * 0.52, -0.1 - w * 0.07, 0.42, false, false); wh.scale.set(0.38, 0.015, 0.015); wh.rotation.z = s * (0.15 - w * 0.3); }
        }
        break;
      }
      case 5: { // propeller cap
        this.part(new THREE.SphereGeometry(0.58, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2.2), hat, head, 0, 0.05, 0, true);
        this.part(new THREE.CylinderGeometry(0.62, 0.62, 0.05, 16), this.white, head, 0, 0.12, 0);
        const prop = new THREE.Group();
        this.part(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 6), this.black, prop, 0, 0.0, 0);
        for (let i = 0; i < 2; i++) { const b = this.part(this.unitBox, this.mat(i ? '#ef4444' : '#3b82f6'), prop, 0, 0.12, 0, false, false); b.scale.set(0.8, 0.03, 0.16); b.rotation.y = i * Math.PI / 2; }
        prop.position.y = 0.66;
        head.add(prop);
        a.prop = prop;
        break;
      }
      default: { // bunny hood
        const hood = this.part(dome, this.white, head, 0, 0.0, -0.02, true);
        hood.scale.setScalar(1.02);
        for (const s of [-1, 1]) {
          const e = this.part(new THREE.CapsuleGeometry(0.12, 0.6, 4, 8), this.white, head, s * 0.22, 1.0, 0, true);
          e.rotation.z = -s * 0.16;
          this.part(new THREE.CapsuleGeometry(0.06, 0.45, 4, 6), this.mat('#f9a8d4'), head, s * 0.22, 1.0, 0.07, false, false).rotation.z = -s * 0.16;
        }
      }
    }
    void torso;
  }

  private makeActor(p: AP): Actor {
    const root = new THREE.Group();
    const inner = new THREE.Group();
    inner.scale.setScalar(S);
    root.add(inner);
    const bodyMat = this.mat(p.color, 0.5) as THREE.MeshStandardMaterial;
    const mine = new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.5, emissive: '#000000' });
    const skin = this.skinMats[p.number % SKINS.length];
    const legs: THREE.Group[] = [];
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(s * 0.2, 0.62, 0);
      this.part(new THREE.CapsuleGeometry(0.15, 0.3, 4, 8), this.mat('#334155'), g, 0, -0.28, 0);
      this.part(new THREE.SphereGeometry(0.2, 8, 6), this.mat('#f8fafc'), g, 0, -0.58, 0.07).scale.set(1, 0.6, 1.4);
      inner.add(g);
      legs.push(g);
    }
    const torso = this.part(new THREE.CapsuleGeometry(0.36, 0.22, 6, 12), mine, inner, 0, 1.0, 0, true);
    const arms: THREE.Group[] = [];
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(s * 0.5, 1.28, 0);
      this.part(new THREE.CapsuleGeometry(0.12, 0.32, 4, 8), mine, g, 0, -0.26, 0);
      this.part(new THREE.SphereGeometry(0.15, 8, 6), skin, g, 0, -0.54, 0);
      inner.add(g);
      arms.push(g);
    }
    const head = new THREE.Group();
    head.position.set(0, 1.9, 0);
    inner.add(head);
    this.part(new THREE.SphereGeometry(0.56, 20, 14), skin, head, 0, 0, 0, true);
    for (const s of [-1, 1]) {
      this.part(new THREE.SphereGeometry(0.15, 10, 8), this.white, head, s * 0.2, 0.05, 0.47, false, false);
      this.part(new THREE.SphereGeometry(0.085, 8, 6), this.black, head, s * 0.2, 0.04, 0.6, false, false);
      this.part(new THREE.SphereGeometry(0.1, 8, 6), this.mat('#fda4af'), head, s * 0.36, -0.13, 0.4, false, false).scale.set(1, 0.6, 0.5);
    }
    const mouth = this.part(new THREE.TorusGeometry(0.13, 0.025, 6, 12, Math.PI), this.black, head, 0, -0.14, 0.52, false, false);
    mouth.rotation.z = Math.PI;
    const a = { inner } as Actor;
    this.costume(head, torso, p.costume, a, p.color);

    // helpers around the fighter
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.12, 32), new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.95, side: THREE.DoubleSide, toneMapped: false, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05;
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.75, 16), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.28, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.04;
    const bubble = new THREE.Mesh(new THREE.SphereGeometry(1.7, 20, 14), new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.26, depthWrite: false, toneMapped: false }));
    bubble.position.y = 1.7; bubble.visible = false;
    const rose = new THREE.Group();
    const petal = new THREE.SphereGeometry(0.17, 8, 6);
    for (let i = 0; i < 5; i++) { const pt = this.part(petal, this.mat('#f43f5e'), rose, Math.cos(i * 1.256) * 0.17, 0, Math.sin(i * 1.256) * 0.17, false, false); pt.scale.y = 0.7; }
    this.part(new THREE.SphereGeometry(0.15, 8, 6), this.mat('#be123c'), rose, 0, 0.07, 0, false, false);
    this.part(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 5), this.mat('#16a34a'), rose, 0, -0.3, 0, false, false);
    rose.position.set(0, 3.9, 0); rose.visible = false;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 34, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    beam.position.y = 17; beam.visible = false;
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.4, 4), new THREE.MeshBasicMaterial({ color: '#fde047', toneMapped: false }));
    arrow.rotation.x = Math.PI; arrow.visible = false;
    // bomb
    const bomb = new THREE.Group();
    this.part(new THREE.SphereGeometry(0.5, 14, 10), this.mat('#16161d', 0.3), bomb, 0, 0, 0, true);
    this.part(new THREE.CylinderGeometry(0.1, 0.12, 0.2, 8), this.mat('#6b7280'), bomb, 0, 0.55, 0);
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffb020', toneMapped: false }));
    spark.position.set(0.1, 0.8, 0);
    bomb.add(spark);
    bomb.position.y = 3.4; bomb.visible = false;
    // winner crown
    const crown = new THREE.Group();
    const cm = new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.8, roughness: 0.25, emissive: '#b45309', emissiveIntensity: 0.4 });
    this.part(new THREE.CylinderGeometry(0.4, 0.4, 0.2, 12, 1, true), cm, crown, 0, 0, 0, false, false);
    for (let i = 0; i < 5; i++) { const sp = this.part(new THREE.ConeGeometry(0.1, 0.32, 5), cm, crown, Math.cos(i * 1.2566) * 0.4, 0.26, Math.sin(i * 1.2566) * 0.4, false, false); sp.position.y = 0.24; }
    crown.position.y = 3.2; crown.visible = false;
    root.add(ring, shadow, bubble, rose, beam, arrow, bomb, crown);

    // HTML name plate: big number so every viewer can find himself
    const tag = document.createElement('div');
    tag.style.cssText = 'position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:2px;will-change:transform;transform-origin:50% 100%';
    const cmd = document.createElement('div');
    cmd.style.cssText = 'font-size:12px;font-weight:900;color:#fff;background:rgba(15,23,42,0.85);border:1px solid rgba(255,255,255,0.35);border-radius:10px;padding:0 7px;height:18px;line-height:17px;opacity:0;transition:opacity .25s;white-space:nowrap';
    const plate = document.createElement('div');
    plate.style.cssText = `display:flex;align-items:center;gap:4px;direction:rtl;padding:1px 6px 1px 2px;border-radius:14px;background:rgba(10,14,30,0.82);border:2px solid ${p.color};box-shadow:0 2px 8px rgba(0,0,0,0.45);color:#fff;font-weight:900;font-size:12px;white-space:nowrap`;
    const num = document.createElement('b');
    num.textContent = String(p.number);
    num.style.cssText = `min-width:22px;height:22px;border-radius:11px;background:${p.color};color:#fff;font-size:13px;display:flex;align-items:center;justify-content:center;padding:0 4px;text-shadow:0 1px 2px rgba(0,0,0,0.6)`;
    const nm = document.createElement('span');
    nm.textContent = p.name.length > 11 ? `${p.name.slice(0, 10)}…` : p.name;
    const ic = document.createElement('span');
    plate.append(num, nm, ic);
    tag.append(cmd, plate);
    this.tags.append(tag);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    void bodyMat;
    return { root, inner, legL: legs[0], legR: legs[1], armL: arms[0], armR: arms[1], bodyMat: mine, ring, shadow, bubble, rose, beam, arrow, bomb, crown, prop: a.prop || null, tag, plate, cmd, ic, punch: 0, seed: Math.random() * 10, hurt: 0, costume: p.costume, pop: 0 };
  }

  // ───────── helpers ─────────
  private setQuality(q: Quality) {
    this.quality = q;
    this.bloom.enabled = q !== 'low';
    this.sun.castShadow = q !== 'low';
    this.width = 0;
  }

  private resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h || (w === this.width && h === this.height)) return;
    this.width = w; this.height = h;
    const ratio = this.quality === 'high' ? Math.min(window.devicePixelRatio || 1, 1.5) : this.quality === 'medium' ? 1 : 0.75;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    for (const p of [this.sparks, this.smoke]) p.material.uniforms.scale.value = h * ratio * 1.2;
  }

  private addFx(obj: THREE.Object3D, life: number, tick: (k: number, dt: number) => void, mats: THREE.Material[] = []) {
    this.scene.add(obj);
    this.fxs.push({ obj, life, max: life, tick, mats });
  }

  private burst(x: number, y: number, z: number, n: number, color: THREE.Color, speed: number, size = 0.35, life = 0.8, gravity = 14) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const u = rnd(0.1, 1);
      const sp = speed * rnd(0.4, 1);
      this.sparks.emit(x, y, z, Math.cos(a) * sp, u * speed * 0.8, Math.sin(a) * sp, life * rnd(0.6, 1), size * rnd(0.6, 1.2), color, { gravity });
    }
  }

  private dust(x: number, z: number, n: number, r: number) {
    const c = new THREE.Color('#cfd6e4');
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      this.smoke.emit(x + Math.cos(a) * r * 0.4, 0.3, z + Math.sin(a) * r * 0.4, Math.cos(a) * rnd(2, 6), rnd(0.5, 2.5), Math.sin(a) * rnd(2, 6), rnd(0.8, 1.6), rnd(1.4, 2.6), c, { grow: 1.6, alpha: 0.55 });
    }
  }

  private ringFx(x: number, z: number, r: number, color: string, life = 0.7, y = 0.1) {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    const o = new THREE.Mesh(this.unitRing, m);
    o.rotation.x = -Math.PI / 2;
    o.position.set(x, y, z);
    this.addFx(o, life, k => { o.scale.setScalar(0.3 + k * r); m.opacity = 0.9 * (1 - k); }, [m]);
  }

  private bolt(x: number, z: number) {
    const g = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ color: '#e8f4ff', toneMapped: false });
    const gm = new THREE.MeshBasicMaterial({ color: '#7cc4ff', transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    let prev = new THREE.Vector3(x + rnd(-3, 3), 46, z + rnd(-3, 3));
    for (let i = 1; i <= 12; i++) {
      const next = i === 12 ? new THREE.Vector3(x, 0.2, z) : new THREE.Vector3(x + rnd(-1.6, 1.6) * (1 - i / 12) * 3, 46 - i * 3.8, z + rnd(-1.6, 1.6) * (1 - i / 12) * 3);
      const d = next.clone().sub(prev);
      const len = d.length();
      const seg = new THREE.Mesh(this.unitBox, m);
      seg.scale.set(0.22, len, 0.22);
      seg.position.copy(prev).addScaledVector(d, 0.5);
      seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      g.add(seg);
      prev = next;
    }
    const glow = new THREE.Mesh(this.unitCyl, gm);
    glow.scale.set(1.1, 46, 1.1);
    glow.position.set(x, 23, z);
    g.add(glow);
    this.flash = Math.max(this.flash, 0.55);
    this.shake = Math.max(this.shake, 0.7);
    this.flashLight.position.set(x, 8, z);
    this.flashLight.intensity = 900;
    this.addFx(g, 0.5, k => { m.color.setScalar(1 + (1 - k)); glow.scale.x = glow.scale.z = 1.1 * (1 - k * 0.8); gm.opacity = 0.45 * (1 - k); g.visible = ((k * 20) | 0) % 3 !== 2; }, [m, gm]);
    this.burst(x, 0.3, z, 50, new THREE.Color('#bfe3ff'), 12, 0.4, 0.9);
    this.ringFx(x, z, 5, '#9fd3ff', 0.6);
  }

  // ───────── events from the simulation ─────────
  handle(events: Fx[], g: Game) {
    for (const e of events) {
      switch (e.kind) {
        case 'join': { const a = this.actors.get(e.id); if (a) a.pop = 1; break; }
        case 'jump': { const p = byId(g, e.id); if (p) this.dust(p.x, p.z, 4, 0.6); break; }
        case 'punch': {
          const a = this.actors.get(e.from);
          if (a) a.punch = 0.4;
          const t = e.to ? byId(g, e.to) : undefined;
          if (t && !e.blocked) {
            this.burst(t.x, 1.8, t.z, 16, new THREE.Color('#fff1a8'), 8, 0.35, 0.5);
            this.shake = Math.max(this.shake, 0.15);
            const ta = this.actors.get(t.id);
            if (ta) ta.hurt = 0.4;
          }
          break;
        }
        case 'block': { const p = byId(g, e.id); if (p) { this.ringFx(p.x, p.z, 2.6, '#7dd3fc', 0.45, 0.2); this.burst(p.x, 1.7, p.z, 10, new THREE.Color('#7dd3fc'), 6, 0.3, 0.5); } break; }
        case 'shield': { const p = byId(g, e.id); if (p) { this.ringFx(p.x, p.z, 3.4, '#7dd3fc', 0.8, 0.15); this.burst(p.x, 1.5, p.z, 24, new THREE.Color('#fda4af'), 7, 0.3, 0.9, 2); } break; }
        case 'revive': {
          const p = byId(g, e.id);
          const a = this.actors.get(e.id);
          if (!p) break;
          if (a) { a.pop = 1; a.root.visible = true; }
          const m = new THREE.MeshBasicMaterial({ color: '#fde68a', transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
          const col = new THREE.Mesh(this.unitCyl, m);
          col.scale.set(1.5, 22, 1.5); col.position.set(p.x, 11, p.z);
          this.addFx(col, 1.1, k => { col.scale.x = col.scale.z = 1.5 * (1 - k * 0.6); m.opacity = 0.7 * (1 - k); }, [m]);
          this.ringFx(p.x, p.z, 5, '#fde047', 0.9, 0.12);
          this.burst(p.x, 0.5, p.z, 40, new THREE.Color('#fde68a'), 6, 0.4, 1.2, -3);
          break;
        }
        case 'lightning': { const p = byId(g, e.id); if (p) this.bolt(p.x, p.z); break; }
        case 'quake': {
          this.shake = Math.max(this.shake, 1.2);
          this.flash = Math.max(this.flash, 0.25);
          this.dust(e.x, e.z, 36, e.r);
          this.ringFx(e.x, e.z, e.r * 1.2, '#fff1c2', 0.8, 0.12);
          this.burst(e.x, 0.5, e.z, 50, new THREE.Color('#ffb066'), 11, 0.45, 1.0);
          const crack = canvasTex(256, 256, x => {
            x.translate(128, 128); x.strokeStyle = '#0b0b14'; x.lineWidth = 4;
            for (let i = 0; i < 12; i++) { x.beginPath(); x.moveTo(0, 0); let px = 0; let py = 0; const a = (i / 12) * 6.28 + rnd(-0.2, 0.2); for (let s = 0; s < 6; s++) { px += Math.cos(a + rnd(-0.5, 0.5)) * 20; py += Math.sin(a + rnd(-0.5, 0.5)) * 20; x.lineTo(px, py); } x.stroke(); }
          });
          const cm = new THREE.MeshBasicMaterial({ map: crack, transparent: true, depthWrite: false, opacity: 0.9 });
          const cr = new THREE.Mesh(new THREE.PlaneGeometry(e.r * 2, e.r * 2), cm);
          cr.rotation.x = -Math.PI / 2; cr.position.set(e.x, 0.04, e.z);
          this.addFx(cr, 5, k => { cm.opacity = 0.9 * (1 - k * k); }, [cm, ]);
          for (let i = 0; i < 10; i++) {
            const rock = new THREE.Mesh(this.unitBox, this.mat('#5a5967', 0.9));
            rock.scale.setScalar(rnd(0.25, 0.6));
            rock.position.set(e.x, 0.5, e.z);
            const v = new THREE.Vector3(rnd(-6, 6), rnd(7, 13), rnd(-6, 6));
            this.addFx(rock, 1.6, (k, dt) => { v.y -= 26 * dt; rock.position.addScaledVector(v, dt); rock.rotation.x += 6 * dt; rock.rotation.z += 5 * dt; });
          }
          break;
        }
        case 'ballhit': { const p = byId(g, e.id); if (p) { this.burst(p.x, 1.6, p.z, 24, new THREE.Color('#ffd27a'), 10, 0.4, 0.7); this.shake = Math.max(this.shake, 0.4); const a = this.actors.get(e.id); if (a) a.hurt = 0.5; } break; }
        case 'bomb_pass': { const p = byId(g, e.to); if (p) this.burst(p.x, 2.4, p.z, 14, new THREE.Color('#ffb020'), 6, 0.3, 0.5); break; }
        case 'bomb_boom': {
          this.shake = Math.max(this.shake, 1.3);
          this.flash = Math.max(this.flash, 0.5);
          this.burst(e.x, 1.2, e.z, 90, new THREE.Color('#ffb020'), 15, 0.6, 1.1);
          this.burst(e.x, 1.2, e.z, 40, new THREE.Color('#fff1a8'), 9, 0.7, 0.8);
          this.dust(e.x, e.z, 26, 5);
          this.ringFx(e.x, e.z, 7, '#ff9a3c', 0.7, 0.2);
          const m = new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
          const s = new THREE.Mesh(this.sphere, m);
          s.position.set(e.x, 1.5, e.z);
          this.addFx(s, 0.5, k => { s.scale.setScalar(0.6 + k * 4.5); m.opacity = 0.95 * (1 - k); }, [m]);
          break;
        }
        case 'collapse': {
          this.shake = Math.max(this.shake, 1.0);
          for (const pc of this.pieces) if (pc.band === e.k && !pc.fallen) this.dropPiece(pc);
          break;
        }
        case 'out': { const a = this.actors.get(e.id); if (a) { a.root.visible = false; a.tag.style.display = 'none'; } break; }
        case 'win': { const p = byId(g, e.id); if (p) { this.confetti.burst(new THREE.Vector3(p.x, 3, p.z)); this.winnerLook = 1; } break; }
        default: break;
      }
    }
  }

  private dropPiece(pc: Piece) {
    pc.fallen = true;
    pc.fall = 0;
    pc.delay = Math.random() * 0.5;
    pc.vy = 0;
    pc.spin.set(rnd(-1.2, 1.2), 0, rnd(-1.2, 1.2));
    const w = new THREE.Vector3();
    pc.body.getWorldPosition(w);
    this.dust(w.x, w.z, 6, 2);
  }

  private resetPieces() {
    for (const pc of this.pieces) {
      pc.fallen = false; pc.fall = 0;
      pc.group.position.set(0, -DEPTH, 0);
      pc.group.rotation.set(0, 0, 0);
      pc.group.visible = true;
    }
  }

  clearEffects() {
    this.sparks.clear(); this.smoke.clear();
    for (const f of this.fxs) { this.scene.remove(f.obj); f.mats.forEach(m => m.dispose()); }
    this.fxs = [];
    this.actors.forEach(a => { this.scene.remove(a.root); a.tag.remove(); });
    this.actors.clear();
    this.resetPieces();
    this.quakeG.visible = false; this.ballG.visible = false; this.ballWarn.visible = false; this.blastRing.visible = false;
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
      a.pop = 1;
      a.root.position.set(p.x, p.y, p.z);
      this.scene.add(a.root);
      this.actors.set(p.id, a);
    }
  }

  // ───────── frame ─────────
  update(g: Game, rawDt: number, time: number) {
    this.resize();
    // adaptive quality
    if (!this.forced) {
      this.slowN = rawDt > 0.034 ? this.slowN + 1 : Math.max(0, this.slowN - 1);
      if (this.slowN > 90) {
        this.slowN = 0;
        if (this.quality === 'high') this.setQuality('medium');
        else if (this.quality === 'medium') this.setQuality('low');
      }
    }
    const dt = rawDt;
    this.sync(g);
    if (g.phase !== this.lastPhase) {
      if (g.phase === 'LOBBY' && g.bands === BANDS) this.resetPieces();
      if (g.phase === 'WINNER') this.winnerLook = 1;
      else this.winnerLook = 0;
      this.lastPhase = g.phase;
    }
    void this.slow;

    // clouds drift, waterfalls flow
    for (const c of this.clouds) { c.a += c.s * dt; c.g.position.x = Math.cos(c.a) * c.r; c.g.position.z = -Math.abs(Math.sin(c.a)) * c.r - 12; }
    for (const f of this.falls) f.tex.offset.y -= dt * 0.9;

    // collapsing rings
    const warnK = g.collapse ? g.collapse.k : -1;
    const blink = 0.5 + 0.5 * Math.sin(time * 16);
    this.bandMats.forEach((m, k) => {
      m.emissive.set(k === warnK ? '#ff2a10' : '#000000');
      m.emissiveIntensity = k === warnK ? 0.2 + blink * 0.6 : 0;
    });
    for (const pc of this.pieces) {
      if (!pc.fallen && pc.band >= g.bands && g.phase !== 'LOBBY') this.dropPiece(pc);
      pc.stripes.visible = pc.band === g.bands - 1 && !pc.fallen;
      if (pc.fallen) {
        pc.fall += dt;
        if (pc.fall > pc.delay && pc.group.visible) {
          pc.vy -= 24 * dt;
          pc.group.position.y += pc.vy * dt;
          pc.group.rotation.x += pc.spin.x * dt;
          pc.group.rotation.z += pc.spin.z * dt;
          if (pc.group.position.y < -60) pc.group.visible = false;
        }
      } else if (pc.band === warnK) {
        pc.group.position.y = -DEPTH + Math.sin(time * 40 + pc.band * 3 + pc.group.id) * 0.04;
      }
    }

    // quake telegraph
    const q = g.quake;
    this.quakeG.visible = !!q && !q.landed;
    if (q && !q.landed) {
      const k = 1 - q.left / q.total;
      this.quakeG.position.set(q.x, 0, q.z);
      this.quakeFill.scale.setScalar(q.r);
      this.quakeRing.scale.setScalar(q.r);
      (this.quakeFill.material as THREE.MeshBasicMaterial).opacity = 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(time * 12));
      const fall = Math.max(0, (k - 0.7) / 0.3);
      this.boulder.position.y = 1.8 + (1 - fall * fall) * 32;
      this.boulder.rotation.x += dt * 2;
    }

    // iron ball
    const b = g.ball;
    this.ballWarn.visible = !!b && b.state === 'warn';
    this.ballG.visible = !!b && b.state === 'roll';
    if (b) {
      const ang = Math.atan2(b.dx, b.dz);
      if (b.state === 'warn') {
        this.ballWarn.scale.set(1, b.len, 1);
        this.ballWarn.position.set(b.x0 + b.dx * b.len / 2, 0.07, b.z0 + b.dz * b.len / 2);
        this.ballWarn.rotation.order = 'YXZ';
        this.ballWarn.rotation.set(-Math.PI / 2, ang, 0);
        this.ballWarnTex.repeat.set(1, b.len / 6);
        this.ballWarnTex.offset.y -= dt * 2.5;
        (this.ballWarn.material as THREE.MeshBasicMaterial).opacity = 0.6 + 0.4 * Math.sin(time * 14);
      } else {
        this.ballG.position.set(b.x, 1.5, b.z);
        this.ballG.rotation.x += (b.dz) * dt * 8;
        this.ballG.rotation.z -= (b.dx) * dt * 8;
        if (Math.random() < 0.6) this.sparks.emit(b.x, 0.2, b.z, rnd(-2, 2), rnd(1, 4), rnd(-2, 2), 0.4, 0.3, new THREE.Color('#ffb347'), { gravity: 8 });
        this.shake = Math.max(this.shake, 0.06);
      }
    }

    // bomb blast radius
    const bomb = g.bomb;
    const holder = bomb ? byId(g, bomb.holder) : undefined;
    this.blastRing.visible = !!(bomb && holder && holder.alive);
    if (bomb && holder) {
      this.blastRing.position.set(holder.x, 0.09, holder.z);
      (this.blastRing.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.5 * (0.5 + 0.5 * Math.sin(time * (6 + (1 - bomb.left / bomb.total) * 20)));
    }

    // fighters
    const cam = this.camera.position;
    const v = new THREE.Vector3();
    const idle = g.phase === 'LOBBY' || g.phase === 'COUNTDOWN' || g.phase === 'INTRO';
    for (const p of g.players) {
      const a = this.actors.get(p.id);
      if (!a) continue;
      const visible = p.alive || p.falling;
      a.root.visible = visible && p.y > -30;
      a.tag.style.display = visible && p.y > -3 ? '' : 'none';
      if (!visible) continue;
      a.pop = Math.max(0, a.pop - dt * 2.2);
      a.hurt = Math.max(0, a.hurt - dt);
      a.punch = Math.max(0, a.punch - dt);
      const born = Math.min(1, Math.max(0, (g.t - p.reviveAt) / 0.8));
      const rev = g.phase === 'ACTIVE' && p.reviveAt > -90 && g.t - p.reviveAt < 0.8;
      const ease = 1 - Math.pow(1 - born, 3);
      const sc = (rev ? 0.3 + 0.7 * ease : 1) * (1 + a.pop * 0.35 * Math.sin(a.pop * 3));
      a.root.scale.setScalar(sc);
      a.root.position.set(p.x, p.y + (rev ? (1 - ease) * 3 : 0), p.z);
      const sp = Math.hypot(p.vx + p.kx, p.vz + p.kz);
      const grounded = p.y < 0.05 && !p.falling;
      const walk = grounded && p.stun <= 0 ? Math.min(1, sp / 5) : 0;
      const ph = time * 13 + a.seed;
      a.legL.rotation.x = Math.sin(ph) * 0.8 * walk;
      a.legR.rotation.x = -Math.sin(ph) * 0.8 * walk;
      const hop = idle ? Math.abs(Math.sin(time * 3 + a.seed)) * 0.12 : 0;
      a.inner.position.y = hop + (grounded ? Math.abs(Math.sin(ph)) * 0.08 * walk : 0);
      a.inner.rotation.y = p.face;
      a.inner.rotation.z = p.stun > 0 ? Math.sin(time * 30) * 0.18 : 0;
      a.inner.rotation.x = p.falling ? time * 6 + a.seed : sp > 8 ? 0.2 : 0;
      const up = !grounded && !p.falling;
      const winner = g.phase === 'WINNER' && g.winnerId === p.id;
      if (a.punch > 0) {
        const k = a.punch / 0.4;
        a.armR.rotation.x = -Math.PI / 2 * Math.sin(k * Math.PI);
        a.armL.rotation.x = 0.4;
      } else if (up || winner) {
        a.armL.rotation.x = -2.6 + Math.sin(time * 14 + a.seed) * 0.3;
        a.armR.rotation.x = -2.6 + Math.cos(time * 14 + a.seed) * 0.3;
      } else if (idle) {
        a.armR.rotation.x = -2.4 + Math.sin(time * 6 + a.seed) * 0.5;
        a.armL.rotation.x = 0.1;
      } else {
        a.armL.rotation.x = -Math.sin(ph) * 0.7 * walk;
        a.armR.rotation.x = Math.sin(ph) * 0.7 * walk;
      }
      if (winner && grounded) a.inner.position.y = Math.abs(Math.sin(time * 6)) * 0.7;
      if (a.prop) a.prop.rotation.y += dt * 25;
      a.bodyMat.emissive.set(a.hurt > 0 ? '#ff4040' : '#000000');
      a.bodyMat.emissiveIntensity = a.hurt > 0 ? 0.8 : 0;
      a.shadow.position.y = 0.04 - p.y + 0.0;
      a.shadow.scale.setScalar(Math.max(0.3, 1 - p.y * 0.12));
      a.ring.visible = !p.falling;
      a.shadow.visible = !p.falling;
      const sh = p.shield > 0;
      a.bubble.visible = sh && !(p.shield < 2 && Math.sin(time * 20) > 0);
      a.rose.visible = a.bubble.visible;
      if (sh) { a.bubble.scale.setScalar(1 + Math.sin(time * 5) * 0.03); a.rose.rotation.y += dt * 2; }
      const carrier = !!bomb && bomb.holder === p.id;
      a.bomb.visible = carrier;
      if (carrier && bomb) { a.bomb.scale.setScalar(1 + 0.12 * Math.sin(time * (8 + (1 - bomb.left / bomb.total) * 25))); a.bomb.rotation.y += dt * 3; }
      a.crown.visible = winner;
      const loc = p.locate > 0;
      a.beam.visible = loc; a.arrow.visible = loc;
      if (loc) {
        a.arrow.position.y = 4.4 + Math.abs(Math.sin(time * 6)) * 0.8;
        (a.beam.material as THREE.MeshBasicMaterial).opacity = 0.25 + 0.2 * Math.sin(time * 8);
      }

      // name plate
      v.set(p.x, p.y + 2.55 * S + 0.55 + (carrier ? 1.3 : 0), p.z).project(this.camera);
      const dist = cam.distanceTo(a.root.position);
      const k = Math.max(0.78, Math.min(1.5, 44 / dist)) * (loc ? 1.7 : 1) * (winner ? 1.5 : 1);
      const sx = (v.x * 0.5 + 0.5) * this.width;
      const sy = (-v.y * 0.5 + 0.5) * this.height;
      a.tag.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) translate(-50%,-100%) scale(${k.toFixed(2)})`;
      a.tag.style.zIndex = String(loc ? 999 : Math.round(1000 - dist));
      a.plate.style.background = loc ? 'rgba(250,204,21,0.95)' : 'rgba(10,14,30,0.82)';
      a.plate.style.color = loc ? '#111' : '#fff';
      a.plate.style.boxShadow = loc ? '0 0 22px 6px rgba(250,204,21,0.9)' : '0 2px 8px rgba(0,0,0,0.45)';
      a.plate.style.animation = loc ? 'arBob .5s ease-in-out infinite' : '';
      const age = g.t - p.lastCmdAt;
      if (p.lastCmd && age < 2 && g.phase === 'ACTIVE') { a.cmd.textContent = `${p.lastCmd === 'punch' ? '👊 ' : p.lastCmd === 'jump' ? '⬆ ' : ''}${CMD_LABEL[p.lastCmd]}`; a.cmd.style.opacity = '1'; }
      else a.cmd.style.opacity = '0';
      a.ic.textContent = `${carrier ? `💣${Math.ceil(bomb!.left)}` : ''}${sh ? '🛡️' : ''}${p.stun > 0 ? '😵' : ''}${winner ? '👑' : ''}`;
    }

    // effects
    for (let i = this.fxs.length - 1; i >= 0; i--) {
      const f = this.fxs[i];
      f.life -= dt;
      const k = 1 - Math.max(0, f.life) / f.max;
      f.tick(k, dt);
      if (f.life <= 0) { this.scene.remove(f.obj); f.mats.forEach(m => m.dispose()); this.fxs.splice(i, 1); }
    }
    this.flashLight.intensity *= Math.exp(-9 * dt);
    this.flash = Math.max(0, this.flash - dt * 1.6);
    this.sparks.update(dt); this.smoke.update(dt); this.confetti.update(dt, time);
    this.bloom.strength = 0.4 + this.flash * 1.2;
    if (g.phase === 'WINNER' && time - this.fireAt > 0.5) {
      this.fireAt = time;
      const w = byId(g, g.winnerId);
      const c = new THREE.Color().setHSL(Math.random(), 1, 0.6);
      if (w) this.burst(w.x + rnd(-5, 5), rnd(6, 11), w.z + rnd(-5, 5), 40, c, 9, 0.5, 1.2, 4);
      if (Math.random() < 0.3 && w) this.confetti.burst(new THREE.Vector3(w.x, 3, w.z));
    }

    // camera: frames the whole island, closes in as the rings fall, pushes toward the winner
    const aspect = this.width / Math.max(1, this.height);
    const fit = Math.max(1, 1.62 / Math.max(0.5, aspect));
    const shrink = 0.7 + 0.3 * ((g.radius - CORE_R) / (FULL_R - CORE_R));
    const w = g.phase === 'WINNER' ? byId(g, g.winnerId) : undefined;
    const tgt = w ? new THREE.Vector3(w.x * 0.6, 1.5, w.z * 0.6) : new THREE.Vector3(0, -1.5, 1.5);
    const wantPos = w ? new THREE.Vector3(w.x * 0.5, 10, w.z * 0.5 + 17) : new THREE.Vector3(0, 34 * shrink * fit, 37 * shrink * fit);
    const f = 1 - Math.exp(-2.2 * dt);
    this.camPos.lerp(wantPos, f);
    this.camTarget.lerp(tgt, f);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    this.camera.position.copy(this.camPos).add(new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(this.shake * 0.5));
    this.camera.lookAt(this.camTarget);
    this.composer.render();
  }

  dispose() {
    this.clearEffects();
    this.scene.traverse(o => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach(x => { (x as THREE.MeshStandardMaterial).map?.dispose?.(); x.dispose(); });
    });
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    this.tags.remove();
  }
}
