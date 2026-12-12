'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Particles } from './race/effects3d';

export interface HunterPlayer {
  id: string;
  name: string;
  avatarUrl: string;
  /** number viewers type to pick this player, null for the shooter */
  number: number | null;
  dead: boolean;
}

export interface HunterArenaState {
  phase: string;
  players: HunterPlayer[];
  shooterId: string | null;
  targetId: string | null;
  /** player the wheel must stop on while spinning */
  spinTargetId: string | null;
  spinStartedAt: number;
  spinSeconds: number;
  /** true = live round, false = blank, null = not fired yet */
  loaded: boolean | null;
}

const FIRE = ['#fff1a8', '#ffb020', '#ff5a1f'].map(c => new THREE.Color(c));
const WOOD = ['#c58a4a', '#8a5a2b', '#e0b070'].map(c => new THREE.Color(c));
const GREEN = new THREE.Color('#37ffb0');
const SMOKE = new THREE.Color('#4a4a4a');
const FLY = new THREE.Color('#d7ff7a');
const HUNTER_Z = 5;
const ROW_GAP = 3.4;

const rand = (n: number) => {
  const v = Math.sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
};

function grain(base: string, specks: string[], rx: number, ry: number) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) {
    g.fillStyle = specks[i % specks.length];
    g.fillRect(rand(i) * 256, rand(i + 5000) * 256, 1 + rand(i + 9) * 3, 1 + rand(i + 3) * 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function targetTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const cols = ['#f4efe2', '#d92b2b', '#f4efe2', '#d92b2b', '#f4efe2', '#d92b2b'];
  cols.forEach((col, i) => {
    g.beginPath();
    g.arc(256, 256, 250 - i * 40, 0, Math.PI * 2);
    g.fillStyle = col;
    g.fill();
  });
  g.lineWidth = 6;
  g.strokeStyle = '#3a2412';
  g.beginPath();
  g.arc(256, 256, 252, 0, Math.PI * 2);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const slotOf = (i: number, n: number, perRow: number, gap: number) => {
  const row = Math.floor(i / perRow);
  const inRow = Math.min(perRow, n - row * perRow);
  return { x: ((i % perRow) - (inRow - 1) / 2) * gap, z: -8 - row * ROW_GAP, row };
};

/** Night hunting ground: a fortune wheel picks the hunter, who then shoots wooden targets that carry the players. */
export function HunterArena3D({ state }: { state: HunterArenaState }) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef(state);
  live.current = state;

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = true;
    renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
    const tags = document.createElement('div');
    tags.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none';
    const scope = document.createElement('div');
    scope.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .35s';
    scope.innerHTML = '<div data-cross style="position:absolute;left:0;top:0;width:1px;height:1px"></div>';
    el.append(renderer.domElement, tags, scope);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050b12');
    scene.fog = new THREE.FogExp2('#0a1a22', 0.017);
    const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 400);

    // sky with stars and a big moon
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(300, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `varying vec3 v;
          float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
          void main(){ float h = max(v.y, 0.0);
            vec3 c = mix(vec3(0.07,0.2,0.24), vec3(0.01,0.03,0.08), smoothstep(0.0,0.55,h));
            c += vec3(step(0.9972, hash(floor(v * 240.0)))) * smoothstep(0.12,0.4,h) * 0.9;
            gl_FragColor = vec4(c,1.0); }`,
      }),
    );
    scene.add(sky);
    const moon = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshBasicMaterial({ color: '#fff4cf', toneMapped: false, fog: false }));
    moon.position.set(-46, 62, -150);
    moon.lookAt(0, 0, 0);
    const moonGlow = new THREE.Mesh(new THREE.CircleGeometry(34, 48), new THREE.MeshBasicMaterial({ color: '#7fb4d6', transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
    moonGlow.position.copy(moon.position).multiplyScalar(1.001);
    moonGlow.lookAt(0, 0, 0);
    scene.add(moon, moonGlow);

    scene.add(new THREE.HemisphereLight('#5d86b0', '#1a1410', 0.75));
    const sun = new THREE.DirectionalLight('#a9c8ff', 1.6);
    sun.position.set(-14, 26, 6);
    sun.target.position.set(0, 0, -8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0006;
    Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 22, bottom: -22, near: 1, far: 90 });
    scene.add(sun, sun.target);
    const warm = new THREE.PointLight('#ffb15a', 0, 40, 1.4);
    warm.position.set(0, 8, 6);
    scene.add(warm);

    // ground, lane and backstop
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ map: grain('#0e1f1a', ['#14302a', '#0a1713', '#1c3b30'], 90, 90), roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    const lane = new THREE.Mesh(new THREE.PlaneGeometry(46, 90), new THREE.MeshStandardMaterial({ map: grain('#4a3524', ['#5e452f', '#33261a', '#6b5039'], 14, 28), roughness: 1 }));
    lane.rotation.x = -Math.PI / 2;
    lane.position.set(0, 0.01, -18);
    lane.receiveShadow = true;
    scene.add(lane);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(80, 3, 0.8), new THREE.MeshStandardMaterial({ map: grain('#3b2a1a', ['#5a4028', '#2a1d11'], 10, 1), roughness: 0.9 }));
    wall.castShadow = wall.receiveShadow = true;
    scene.add(wall);
    const lampMat = new THREE.MeshBasicMaterial({ color: '#ffcf7a', toneMapped: false });
    const lamps: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), lampMat);
      scene.add(lamp);
      lamps.push(lamp);
    }

    // pine forest around the lane
    const pine = mergeGeometries([
      new THREE.CylinderGeometry(0.25, 0.4, 2, 8).translate(0, 1, 0),
      new THREE.ConeGeometry(2.4, 4.6, 8).translate(0, 4.2, 0),
      new THREE.ConeGeometry(1.9, 4, 8).translate(0, 6.4, 0),
      new THREE.ConeGeometry(1.3, 3.2, 8).translate(0, 8.3, 0),
    ])!;
    const trees = new THREE.InstancedMesh(pine, new THREE.MeshStandardMaterial({ color: '#0d2420', roughness: 1 }), 140);
    const o = new THREE.Object3D();
    for (let i = 0; i < 140; i++) {
      const side = rand(i) < 0.5 ? -1 : 1;
      const back = rand(i + 40) < 0.55;
      const x = back ? (rand(i + 7) - 0.5) * 140 : side * (30 + rand(i + 7) * 36);
      const z = back ? -42 - rand(i + 13) * 50 : 6 - rand(i + 13) * 70;
      o.position.set(x, 0, z);
      o.scale.setScalar(0.9 + rand(i + 21) * 1.1);
      o.rotation.y = rand(i) * 6;
      o.updateMatrix();
      trees.setMatrixAt(i, o.matrix);
    }
    trees.castShadow = false;
    scene.add(trees);

    // targets, hunter and fortune wheel
    const boardTex = targetTexture();
    const boardGeo = new THREE.CylinderGeometry(1.5, 1.5, 0.18, 40);
    const boardMats = [new THREE.MeshStandardMaterial({ color: '#8a5a2b', roughness: 0.8 }), new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.7 }), new THREE.MeshStandardMaterial({ color: '#8a5a2b', roughness: 0.8 })];
    const postGeo = new THREE.BoxGeometry(0.22, 2.4, 0.22);
    const postMat = new THREE.MeshStandardMaterial({ color: '#5a3a1c', roughness: 0.9 });

    const hunter = new THREE.Group();
    const cloak = new THREE.MeshStandardMaterial({ color: '#4f8f5f', roughness: 0.7, emissive: '#10301a', emissiveIntensity: 0.6 });
    const hBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 1.2, 8, 16), cloak);
    hBody.position.y = 1.5;
    const hHead = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), new THREE.MeshStandardMaterial({ color: '#c98d63', roughness: 0.7 }));
    hHead.position.y = 2.75;
    const hat = new THREE.Group();
    hat.add(new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.07, 24), new THREE.MeshStandardMaterial({ color: '#4a2f18', roughness: 0.8 })));
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.45, 20), new THREE.MeshStandardMaterial({ color: '#3a2412', roughness: 0.8 }));
    crown.position.y = 0.25;
    hat.add(crown);
    hat.position.y = 3.0;
    const rifle = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: '#2a2d36', metalness: 0.8, roughness: 0.35 });
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.2, 12), metal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = -1.5;
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 1.1), new THREE.MeshStandardMaterial({ color: '#6b4223', roughness: 0.7 }));
    stock.position.z = 0.35;
    const muzzle = new THREE.Object3D();
    muzzle.position.z = -3.15;
    rifle.add(barrel, stock, muzzle);
    rifle.position.set(0.5, 2.0, -0.35);
    hunter.add(hBody, hHead, hat, rifle);
    hunter.traverse(m => ((m as THREE.Mesh).isMesh ? ((m as THREE.Mesh).castShadow = true) : null));
    hunter.position.set(0, 0, HUNTER_Z);
    hunter.scale.setScalar(1.25);
    hunter.visible = false;
    scene.add(hunter);

    // fortune wheel: standing disc with a lit golden rim, hub and pointer
    const WR = 5.2;
    const wheel = new THREE.Group();
    wheel.position.set(0, 6, 0);
    scene.add(wheel);
    const wheelCanvas = document.createElement('canvas');
    wheelCanvas.width = wheelCanvas.height = 1024;
    const wheelTex = new THREE.CanvasTexture(wheelCanvas);
    wheelTex.colorSpace = THREE.SRGBColorSpace;
    wheelTex.anisotropy = 8;
    const spinner = new THREE.Group();
    spinner.add(new THREE.Mesh(new THREE.CircleGeometry(WR, 96), new THREE.MeshBasicMaterial({ map: wheelTex, toneMapped: false })));
    wheel.add(spinner);
    const gold = new THREE.MeshStandardMaterial({ color: '#f0c050', metalness: 0.9, roughness: 0.22, emissive: '#7a5208', emissiveIntensity: 0.6 });
    const rimMesh = new THREE.Mesh(new THREE.TorusGeometry(WR + 0.2, 0.3, 16, 96), gold);
    rimMesh.position.z = 0.1;
    wheel.add(rimMesh);
    const bulbs: THREE.MeshBasicMaterial[] = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const m = new THREE.MeshBasicMaterial({ color: '#ffe9a8', toneMapped: false });
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), m);
      b.position.set(Math.cos(a) * (WR + 0.2), Math.sin(a) * (WR + 0.2), 0.42);
      bulbs.push(m);
      wheel.add(b);
    }
    const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.5, 40), gold);
    wheelHub.rotation.x = Math.PI / 2;
    wheelHub.position.z = 0.3;
    const hubCap = new THREE.Mesh(new THREE.CircleGeometry(0.55, 32), new THREE.MeshBasicMaterial({ color: '#ff3d5a', toneMapped: false }));
    hubCap.position.z = 0.58;
    const pointer = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.5, 4), new THREE.MeshStandardMaterial({ color: '#ff2a3a', emissive: '#ff0a1a', emissiveIntensity: 1.2, metalness: 0.3, roughness: 0.3 }));
    pointer.rotation.z = Math.PI;
    pointer.position.set(0, WR + 0.55, 0.6);
    wheel.add(wheelHub, hubCap, pointer);
    const stand = new THREE.MeshStandardMaterial({ color: '#2a2446', metalness: 0.7, roughness: 0.4 });
    for (const x of [-2.6, 2.6]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.4, 7, 10), stand);
      leg.position.set(x, -3.6, -0.5);
      leg.rotation.z = x > 0 ? 0.28 : -0.28;
      wheel.add(leg);
    }
    const halo = { visible: true };
    const SLICES = ['#7c3aed', '#f59e0b', '#06b6d4', '#ef4444', '#10b981', '#ec4899', '#6366f1', '#f97316', '#0ea5e9', '#e11d48', '#22c55e', '#d946ef'];
    let wheelSig = '';
    let wheelAngle = 0;
    let spinFrom = 0;
    let spinEnd = 0;
    const drawWheel = (names: string[]) => {
      const g = wheelCanvas.getContext('2d')!;
      const R = 512;
      const list = names.length ? names : ['؟', '؟', '؟', '؟', '؟', '؟', '؟', '؟'];
      const n = list.length;
      const step = (Math.PI * 2) / n;
      g.clearRect(0, 0, 1024, 1024);
      g.save();
      g.translate(R, R);
      list.forEach((name, i) => {
        const a0 = i * step - Math.PI / 2;
        let color = SLICES[i % SLICES.length];
        if (n % SLICES.length === 1 && i === n - 1) color = '#334155';
        if (!names.length) color = i % 2 ? '#1e1b3a' : '#2b2552';
        g.beginPath();
        g.moveTo(0, 0);
        g.arc(0, 0, R, a0, a0 + step);
        g.closePath();
        const grad = g.createRadialGradient(0, 0, 40, 0, 0, R);
        grad.addColorStop(0, color);
        grad.addColorStop(1, color + 'cc');
        g.fillStyle = grad;
        g.fill();
        g.lineWidth = 5;
        g.strokeStyle = 'rgba(255,255,255,0.85)';
        g.stroke();
        g.save();
        g.rotate(a0 + step / 2);
        g.fillStyle = '#fff';
        g.shadowColor = 'rgba(0,0,0,.7)';
        g.shadowBlur = 8;
        g.font = `900 ${Math.max(18, Math.min(58, ((Math.PI * 2 * R * 0.7) / n) * 0.55))}px Cairo, system-ui, sans-serif`;
        g.textAlign = 'right';
        g.textBaseline = 'middle';
        g.direction = 'rtl';
        g.fillText(name.length > 12 ? name.slice(0, 11) + '…' : name, R - 38, 0);
        g.restore();
      });
      g.restore();
      wheelTex.needsUpdate = true;
    };


    // beam + pool of light on whoever matters right now
    const spot = new THREE.SpotLight('#fff0c8', 0, 50, 0.34, 0.6, 1.3);
    spot.castShadow = false;
    scene.add(spot, spot.target);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.8, 16, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
    scene.add(beam);

    const tracer = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]), new THREE.LineBasicMaterial({ color: '#fff3b0', toneMapped: false }));
    tracer.visible = false;
    scene.add(tracer);
    const shock = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), new THREE.MeshBasicMaterial({ color: '#ffb020', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    shock.rotation.x = -Math.PI / 2;
    scene.add(shock);

    const sparks = new Particles(2600, true);
    const smoke = new Particles(500, false);
    const dirt = new Particles(900, false);
    scene.add(sparks.points, smoke.points, dirt.points);

    const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.65, 0.55, 0.88);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    type Pawn = { group: THREE.Group; board: THREE.Mesh; tag: HTMLDivElement; sig: string; pos: THREE.Vector3; fall: number; spin: number };
    const pawns = new Map<string, Pawn>();

    let lastPhase = '';
    let spotKey = -1;
    const find = (id: string | null) => (id ? live.current.players.findIndex(p => p.id === id) : -1);
    let shake = 0;
    let shockT = 1;
    let aim = 0;
    let tracerT = 0;
    let fly = 0;
    let w = 0;
    let h = 0;
    let frame = 0;
    let last = performance.now();
    let slow = 0;
    let ratio = 1.5;
    const camPos = new THREE.Vector3();
    const camLook = new THREE.Vector3();
    let camReady = false;
    let fov = 46;

    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      const s = live.current;

      if (el.clientWidth !== w || el.clientHeight !== h) {
        w = el.clientWidth;
        h = el.clientHeight;
        if (!w || !h) return;
        renderer.setPixelRatio(ratio);
        renderer.setSize(w, h, false);
        composer.setPixelRatio(ratio);
        composer.setSize(w, h);
        camera.aspect = w / h;
        for (const p of [sparks, smoke, dirt]) p.material.uniforms.scale.value = h * ratio * 1.2;
      }
      const portrait = camera.aspect < 0.9;

      // targets
      const ids = new Set(s.players.map(p => p.id));
      for (const [id, pawn] of pawns) {
        if (ids.has(id)) continue;
        scene.remove(pawn.group);
        pawn.tag.remove();
        pawns.delete(id);
      }
      for (const p of s.players) {
        if (pawns.has(p.id)) continue;
        const group = new THREE.Group();
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.y = 1.2;
        const board = new THREE.Mesh(boardGeo, boardMats);
        board.rotation.x = Math.PI / 2;
        board.position.set(0, 2.6, 0.12);
        board.castShadow = post.castShadow = true;
        group.add(post, board);
        scene.add(group);
        const tag = document.createElement('div');
        tag.dir = 'rtl';
        tag.style.cssText = 'position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:3px;will-change:transform;font-family:Cairo,system-ui,sans-serif';
        tags.append(tag);
        pawns.set(p.id, { group, board, tag, sig: '', pos: new THREE.Vector3(), fall: 0, spin: 0 });
      }
      const n = s.players.length;
      const perRow = portrait ? 3 : 6;
      const gap = portrait ? 4.2 : 4.6;
      const rows = Math.max(1, Math.ceil(n / perRow));
      s.players.forEach((p, i) => {
        const pawn = pawns.get(p.id)!;
        const slot = slotOf(i, n, perRow, gap);
        pawn.pos.set(slot.x, 0, slot.z);
        pawn.group.position.x += (pawn.pos.x - pawn.group.position.x) * Math.min(1, dt * 5);
        pawn.group.position.z += (pawn.pos.z - pawn.group.position.z) * Math.min(1, dt * 5);
        pawn.fall = p.dead ? Math.min(1, pawn.fall + dt * 2.4) : 0;
        pawn.group.scale.setScalar(1.3);
        pawn.group.rotation.x = -pawn.fall * 1.45;
        pawn.group.rotation.y = pawn.spin;
        if (pawn.spin > 0) pawn.spin = Math.max(0, pawn.spin - dt * 12);
        const mat = pawn.board.material as THREE.MeshStandardMaterial[];
        const hot = p.id === s.targetId && s.phase !== 'SURVIVED' ? 0.5 + 0.4 * Math.sin(t * 12) : 0;
        mat[1].emissive.set('#ff1a2a');
        mat[1].emissiveIntensity = hot;
      });
      const rowsZ = -8 - (rows - 1) * ROW_GAP;
      wall.position.set(0, 1.5, rowsZ - 4);
      lamps.forEach((l, i) => l.position.set((i - 2.5) * 10, 3.6, rowsZ - 3.7));
      warm.position.set(0, 7, rowsZ + 2);

      // hunter
      const wheelMode = ['IDLE', 'REGISTERING', 'LOCKED', 'SPINNING', 'WINNER_REVEALED'].includes(s.phase);
      const shooterIdx = s.shooterId ? s.players.findIndex(p => p.id === s.shooterId) : -1;
      hunter.visible = !wheelMode && !!s.shooterId;
      const targetPawn = s.targetId ? pawns.get(s.targetId) : undefined;
      const dueling = (s.phase === 'HUNTER_SCENE' || s.phase === 'ELIMINATED' || s.phase === 'SURVIVED') && !!targetPawn;
      const choosing = s.phase === 'TARGET_SELECTION';
      let aimTo = aim;
      if (targetPawn && dueling) aimTo = Math.atan2(targetPawn.pos.x - hunter.position.x, -(targetPawn.pos.z - HUNTER_Z));
      else if (choosing || s.phase === 'REVIVED') aimTo = Math.sin(t * 0.7) * 0.5;
      else aimTo = 0;
      aim += (aimTo - aim) * Math.min(1, dt * (dueling ? 8 : 2.5));
      hunter.rotation.y = -aim * 0.35;
      rifle.rotation.y = -aim * 0.65;
      rifle.rotation.x = dueling && targetPawn ? Math.atan2(0.2, 1) * 0 : 0;
      hunter.position.y = Math.sin(t * 2) * 0.03;

      // wheel
      wheel.visible = wheelMode;
      if (wheelMode) {
        const sig = s.players.map(p => p.id + p.name).join('|');
        if (sig !== wheelSig) {
          wheelSig = sig;
          drawWheel(s.players.map(p => p.name));
        }
        const count = Math.max(s.players.length, 1);
        const wedge = (Math.PI * 2) / count;
        const wIdx = find(s.spinTargetId);
        if (s.phase === 'SPINNING' && wIdx >= 0) {
          if (spotKey !== s.spinStartedAt) {
            spotKey = s.spinStartedAt;
            spinFrom = wheelAngle;
            spinEnd = (wIdx + 0.5 + (Math.random() - 0.5) * 0.6) * wedge;
            while (spinEnd < spinFrom + Math.PI * 2 * 7) spinEnd += Math.PI * 2;
          }
          const k = Math.min(1, (Date.now() - s.spinStartedAt) / (s.spinSeconds * 1000));
          wheelAngle = spinFrom + (spinEnd - spinFrom) * (1 - Math.pow(1 - k, 4));
        } else if (s.phase !== 'WINNER_REVEALED') wheelAngle += dt * 0.25;
        spinner.rotation.z = wheelAngle;
        const fast = s.phase === 'SPINNING' ? 14 : 4;
        bulbs.forEach((b, i) => b.color.set((Math.floor(t * fast) + i) % 3 === 0 ? '#fff6c8' : '#6b5420'));
        wheel.position.y = 6 + Math.sin(t * 1.5) * 0.05;
      }


      for (const pawn of pawns.values()) pawn.group.visible = !wheelMode;

      // spotlight: the hunter while choosing, the target during the duel
      const focusPos = dueling && targetPawn ? targetPawn.pos.clone().setY(0) : choosing ? hunter.position.clone() : null;
      const lit = focusPos ? 1 : 0;
      if (focusPos) {
        spot.position.set(focusPos.x * 0.5, 17, focusPos.z + 5);
        spot.target.position.copy(focusPos);
        beam.position.set((focusPos.x + spot.position.x) / 2, 8.5, (focusPos.z + spot.position.z) / 2);
        beam.lookAt(focusPos);
        beam.rotateX(Math.PI / 2);
      }
      spot.intensity = 900 * lit;
      beam.visible = !!focusPos && !wheelMode;
      warm.intensity = wheelMode ? 0 : 60;

      // events at phase changes
      const muz = new THREE.Vector3();
      muzzle.getWorldPosition(muz);
      if (s.phase !== lastPhase) {
        lastPhase = s.phase;
        if ((s.phase === 'ELIMINATED' || s.phase === 'SURVIVED') && targetPawn) {
          for (let i = 0; i < 50; i++) sparks.emit(muz.x, muz.y, muz.z, (Math.random() - 0.5) * 6, (Math.random() - 0.2) * 4, -3 - Math.random() * 6, 0.3, 0.25, FIRE[i % 3], { gravity: 4 });
          smoke.emit(muz.x, muz.y, muz.z, 0, 0.5, -1, 1.2, 0.5, SMOKE, { grow: 1, alpha: 0.4 });
          const c = targetPawn.pos.clone().setY(3.4);
          tracerT = 0.14;
          const tp = tracer.geometry.attributes.position as THREE.BufferAttribute;
          tp.setXYZ(0, muz.x, muz.y, muz.z);
          tp.setXYZ(1, c.x, c.y, c.z);
          tp.needsUpdate = true;
          if (s.phase === 'ELIMINATED') {
            for (let i = 0; i < 220; i++) {
              const v = new THREE.Vector3().randomDirection().multiplyScalar(2 + Math.random() * 7);
              v.y = Math.abs(v.y) + 1;
              sparks.emit(c.x, c.y, c.z, v.x, v.y, v.z, 0.5 + Math.random() * 0.8, 0.14 + Math.random() * 0.3, i % 3 === 0 ? FIRE[i % 3] : WOOD[i % 3], { gravity: 9 });
            }
            for (let i = 0; i < 60; i++) smoke.emit(c.x, c.y, c.z, (Math.random() - 0.5) * 4, 1 + Math.random() * 2, (Math.random() - 0.5) * 3, 1.6, 0.8, SMOKE, { grow: 1.4, alpha: 0.5 });
            shake = 1;
          } else {
            targetPawn.spin = Math.PI * 2;
            for (let i = 0; i < 140; i++) {
              const a = Math.random() * Math.PI * 2;
              sparks.emit(c.x, c.y, c.z + 0.4, Math.cos(a) * 3, Math.sin(a) * 3, 1 + Math.random() * 2, 0.9, 0.2, GREEN, { gravity: 0 });
            }
            shake = 0.15;
          }
          shock.position.set(c.x, 0.1, c.z);
          (shock.material as THREE.MeshBasicMaterial).color.set(s.phase === 'ELIMINATED' ? '#ffb020' : '#37ffb0');
          shockT = 0;
        }
        if (s.phase === 'GAME_OVER' || s.phase === 'WINNER_REVEALED' || s.phase === 'REVIVED') {
          for (let i = 0; i < 200; i++) {
            const v = new THREE.Vector3().randomDirection().multiplyScalar(3 + Math.random() * 6);
            v.y = Math.abs(v.y) + 3;
            sparks.emit(wheelMode ? 0 : hunter.position.x, wheelMode ? 6.5 : 3, wheelMode ? 2 : hunter.position.z, v.x, v.y, v.z, 1.4, 0.3, new THREE.Color().setHSL(Math.random(), 1, 0.6), { gravity: 6 });
          }
        }
      }
      tracerT = Math.max(0, tracerT - dt);
      tracer.visible = tracerT > 0;
      if (shockT < 1) {
        shockT = Math.min(1, shockT + dt / 0.8);
        shock.scale.setScalar(1 + shockT * 10);
        (shock.material as THREE.MeshBasicMaterial).opacity = (1 - shockT) * 0.8;
      }
      shake = Math.max(0, shake - dt * 1.8);

      // fireflies
      if ((fly += dt) > 0.12) {
        fly = 0;
        sparks.emit((Math.random() - 0.5) * 50, 0.6 + Math.random() * 5, 8 - Math.random() * 34, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.6, 5, 0.09, FLY, { alpha: 0.7 });
      }

      // camera
      const tanHalf = Math.tan(THREE.MathUtils.degToRad(46 / 2));
      const tp = new THREE.Vector3();
      const tl = new THREE.Vector3();
      let targetFov = 46;
      if (wheelMode) {
        const d = portrait ? (WR + 1.6) / (tanHalf * camera.aspect) : 22;
        tp.set(0, 7.2, d);
        tl.set(0, portrait ? 6.2 : 7, 0);
      } else if (dueling && targetPawn && s.phase === 'HUNTER_SCENE') {
        tp.set(hunter.position.x * 0.6, 3.4, HUNTER_Z + 3.2);
        tl.set(targetPawn.pos.x, 3.4, targetPawn.pos.z);
        targetFov = portrait ? 34 : 24;
      } else {
        const widest = Math.min(perRow, Math.max(n, 3));
        const halfW = ((widest - 1) * gap) / 2 + 3.4;
        const d = Math.max(portrait ? halfW / (tanHalf * camera.aspect) : halfW / (tanHalf * Math.min(camera.aspect, 2.2)), 17);
        const cz = rowsZ + (rows - 1) * ROW_GAP * 0.5;
        tl.set(0, portrait ? 3.4 : 4.2, portrait ? cz + 2 : cz);
        tp.set(0, 2.4 + d * 0.13 + rows * 0.5, Math.max(cz + d * 0.95, HUNTER_Z + 5.5));
        if (dueling && targetPawn) {
          tl.x = targetPawn.pos.x * 0.6;
          tp.x = targetPawn.pos.x * 0.25;
        }
      }
      if (!camReady) {
        camPos.copy(tp);
        camLook.copy(tl);
        camReady = true;
      }
      const k = Math.min(1, dt * (s.phase === 'HUNTER_SCENE' ? 4 : 2.5));
      camPos.lerp(tp, k);
      camLook.lerp(tl, k);
      fov += (targetFov - fov) * Math.min(1, dt * 4);
      camera.fov = fov;
      camera.position.copy(camPos);
      camera.position.x += (Math.random() - 0.5) * shake * 0.5;
      camera.position.y += (Math.random() - 0.5) * shake * 0.5;
      camera.lookAt(camLook);
      camera.updateProjectionMatrix();
      bloom.strength = 0.65 + shake * 0.5;

      // scope vignette centred on the target
      const scoped = s.phase === 'HUNTER_SCENE' && !!targetPawn;
      scope.style.opacity = scoped ? '1' : '0';
      if (scoped && targetPawn) {
        const q = targetPawn.pos.clone().setY(3.4).project(camera);
        const cx = ((q.x + 1) / 2) * w;
        const cy = ((1 - q.y) / 2) * h;
        const r = Math.min(w, h) * 0.36;
        scope.style.background = `radial-gradient(circle at ${cx}px ${cy}px, transparent 0, transparent ${r * 0.8}px, rgba(0,0,0,.93) ${r * 1.15}px)`;
        scope.innerHTML = `<div style="position:absolute;left:${cx - r}px;top:${cy - 1}px;width:${r * 2}px;height:2px;background:rgba(255,40,60,.75)"></div><div style="position:absolute;left:${cx - 1}px;top:${cy - r}px;width:2px;height:${r * 2}px;background:rgba(255,40,60,.75)"></div><div style="position:absolute;left:${cx - r}px;top:${cy - r}px;width:${r * 2}px;height:${r * 2}px;border-radius:50%;border:3px solid rgba(255,40,60,.8);box-sizing:border-box"></div>`;
      }

      sparks.update(dt);
      smoke.update(dt);
      dirt.update(dt);
      composer.render();

      // HTML tags
      const v = new THREE.Vector3();
      const v2 = new THREE.Vector3();
      const small = n > 14;
      for (const p of s.players) {
        const pawn = pawns.get(p.id)!;
        const centre = new THREE.Vector3(0, 2.6 * 1.3, 0.2).applyEuler(pawn.group.rotation).add(pawn.group.position);
        v.copy(centre).project(camera);
        v2.copy(centre).add(new THREE.Vector3(1.5 * 1.3, 0, 0)).project(camera);
        const x = ((v.x + 1) / 2) * w;
        const y = ((1 - v.y) / 2) * h;
        const boardPx = Math.abs(((v2.x - v.x) / 2) * w);
        const size = Math.max(26, Math.min(70, Math.round((boardPx * 1.15) / 4) * 4));
        const target = p.id === s.targetId && s.phase !== 'SURVIVED';
        const sig = `${p.name}|${p.number}|${p.dead}|${target}|${p.avatarUrl}|${size}`;
        if (pawn.sig !== sig) {
          pawn.sig = sig;
          const edge = target ? '#ff3a4a' : '#ffffffcc';
          pawn.tag.innerHTML = '';
          const av = document.createElement('div');
          av.style.cssText = `position:relative;width:${size}px;height:${size}px;border-radius:50%;border:3px solid ${edge};background:#171430;overflow:hidden;display:grid;place-items:center;color:#fff;font-weight:900;font-size:${size * 0.4}px;box-shadow:0 2px 10px rgba(0,0,0,.7)${target ? ',0 0 24px #ff3a4a' : ''};${p.dead ? 'filter:grayscale(1) brightness(.5);' : ''}`;
          av.textContent = p.name.charAt(0);
          if (p.avatarUrl) {
            const img = new Image();
            img.referrerPolicy = 'no-referrer';
            img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover';
            img.onload = () => av.replaceChildren(img);
            img.src = p.avatarUrl;
          }
          const name = document.createElement('div');
          name.textContent = (p.name.length > 12 ? p.name.slice(0, 11) + '…' : p.name) + (p.dead ? ' ☠️' : '');
          name.style.cssText = `position:absolute;top:${size + 4}px;padding:1px 9px;border-radius:999px;background:rgba(6,8,14,.85);color:#fff;font-weight:900;font-size:${small ? 10 : 12}px;white-space:nowrap`;
          pawn.tag.append(av, name);
          if (p.number !== null && !p.dead) {
            const num = document.createElement('div');
            num.textContent = String(p.number);
            num.style.cssText = 'position:absolute;top:-10px;left:-12px;min-width:26px;height:26px;padding:0 6px;border-radius:9px;background:linear-gradient(135deg,#fbbf24,#fde68a);border:2px solid #fff7d1;color:#1a1204;font:900 15px/22px ui-monospace,monospace;text-align:center;box-shadow:0 0 12px #f59e0b';
            pawn.tag.append(num);
          }
        }
        pawn.tag.style.display = v.z < 1 && !wheelMode ? 'flex' : 'none';
        pawn.tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -${size / 2}px)`;
        pawn.tag.style.zIndex = String(target ? 5 : 1);
      }

      // the hunter's own tag floats above his hat
      const shooter = s.players.find(p => p.id === s.shooterId) ?? null;
      void shooterIdx;
      let hTag = tags.querySelector<HTMLDivElement>('[data-hunter]');
      if (!hTag) {
        hTag = document.createElement('div');
        hTag.dataset.hunter = '1';
        hTag.style.cssText = 'position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:3px;will-change:transform;font-family:Cairo,system-ui,sans-serif;z-index:6';
        tags.append(hTag);
      }
      const hv = new THREE.Vector3(hunter.position.x, 3.9, hunter.position.z).project(camera);
      hTag.style.display = hunter.visible && hv.z < 1 && shooter !== undefined ? 'flex' : 'none';
      const info = s.shooterId ?? '';
      if (hTag.dataset.sig !== info + (shooter?.name ?? '')) {
        hTag.dataset.sig = info + (shooter?.name ?? '');
        hTag.innerHTML = '';
        const nm = document.createElement('div');
        nm.textContent = `👑 ${shooter?.name ?? 'الصياد'}`;
        nm.style.cssText = 'padding:2px 12px;border-radius:999px;background:rgba(6,8,14,.88);border:2px solid #ffc933;color:#ffd24a;font-weight:900;font-size:15px;white-space:nowrap;box-shadow:0 0 18px #ffc93388';
        hTag.append(nm);
      }
      hTag.style.transform = `translate(${((hv.x + 1) / 2) * w}px, ${((1 - hv.y) / 2) * h}px) translate(-50%, -100%)`;

      slow = dt > 1 / 33 ? slow + dt : Math.max(0, slow - dt * 0.5);
      if (slow > 3 && ratio > 0.75) {
        slow = 0;
        ratio = ratio > 1 ? 1 : 0.75;
        bloom.enabled = ratio > 1;
        w = 0;
      }
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      composer.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      el.replaceChildren();
    };
  }, []);

  return <div ref={host} className="absolute inset-0 bg-[#050b12]" />;
}
