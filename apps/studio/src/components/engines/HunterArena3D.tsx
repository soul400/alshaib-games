'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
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
  /** player the spotlight must stop on while spinning */
  spinTargetId: string | null;
  spinStartedAt: number;
  spinSeconds: number;
  /** true = live round, false = blank, null = not fired yet */
  loaded: boolean | null;
}

const FIRE = ['#fff1a8', '#ffb020', '#ff5a1f'].map(c => new THREE.Color(c));
const GREEN = new THREE.Color('#37ffb0');
const SMOKE = new THREE.Color('#4a4242');
const ringRadius = (n: number) => Math.max(4.4, n * 0.8);

/** Shooting arena: survivors stand on pedestals in a circle under a roaming spotlight. */
export function HunterArena3D({ state }: { state: HunterArenaState }) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef(state);
  live.current = state;

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
    const tags = document.createElement('div');
    tags.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none';
    el.append(renderer.domElement, tags);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#07060f');
    scene.fog = new THREE.FogExp2('#07060f', 0.024);
    const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 200);

    scene.add(new THREE.HemisphereLight('#8a8cff', '#2a1020', 0.75));
    const fill = new THREE.PointLight('#a8b4ff', 70, 34, 1.4);
    fill.position.set(0, 10, 9);
    scene.add(fill);

    const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 64), new THREE.MeshStandardMaterial({ color: '#15101f', roughness: 0.4, metalness: 0.65 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const ringMat = new THREE.MeshBasicMaterial({ color: '#ff3d5a', transparent: true, opacity: 0.6, side: THREE.DoubleSide, toneMapped: false });
    const outer = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 128), ringMat);
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = 0.02;
    scene.add(outer);
    const hub = new THREE.Mesh(new THREE.RingGeometry(0.8, 0.86, 64), new THREE.MeshBasicMaterial({ color: '#ffb020', transparent: true, opacity: 0.4, side: THREE.DoubleSide, toneMapped: false }));
    hub.rotation.x = -Math.PI / 2;
    hub.position.y = 0.02;
    scene.add(hub);

    const pillarMat = new THREE.MeshStandardMaterial({ color: '#1b1730', roughness: 0.5, metalness: 0.5 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.3, 15 + (i % 3) * 5, 1.3), pillarMat);
      p.position.set(Math.cos(a) * 34, 7.5, Math.sin(a) * 34);
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.1, 13, 0.1), new THREE.MeshBasicMaterial({ color: i % 2 ? '#ff3d5a' : '#ffb020', toneMapped: false }));
      l.position.set(Math.cos(a) * 33.3, 7.5, Math.sin(a) * 33.3);
      scene.add(p, l);
    }

    // spotlight: a bright disc on the floor, a soft beam from above, and a real light
    const spot = new THREE.SpotLight('#fff0c8', 700, 40, 0.32, 0.6, 1.3);
    spot.position.set(0, 16, 0);
    spot.castShadow = true;
    spot.shadow.mapSize.set(1024, 1024);
    scene.add(spot, spot.target);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 1.5, 15, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }),
    );
    scene.add(beam);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(1.4, 40), new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.04;
    scene.add(pool);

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
    const halo = new THREE.Mesh(new THREE.CircleGeometry(WR * 1.7, 48), new THREE.MeshBasicMaterial({ color: '#7c3aed', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    halo.position.z = -1;
    wheel.add(halo);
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

    // laser from shooter to target
    const laserGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]);
    const laser = new THREE.Line(laserGeo, new THREE.LineBasicMaterial({ color: '#ff2a3a', toneMapped: false }));
    laser.visible = false;
    scene.add(laser);
    const reticle = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.65, 40), new THREE.MeshBasicMaterial({ color: '#ff2a3a', side: THREE.DoubleSide, toneMapped: false }));
    reticle.visible = false;
    scene.add(reticle);
    const shock = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), new THREE.MeshBasicMaterial({ color: '#ffb020', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    shock.rotation.x = -Math.PI / 2;
    scene.add(shock);

    const sparks = new Particles(2200, true);
    const smoke = new Particles(400, false);
    scene.add(sparks.points, smoke.points);

    const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.7, 0.55, 0.85);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    type Pawn = { group: THREE.Group; tag: HTMLDivElement; sig: string; glow: THREE.MeshBasicMaterial; pos: THREE.Vector3; fall: number };
    const pawns = new Map<string, Pawn>();
    const pedGeo = new THREE.CylinderGeometry(0.85, 1, 0.5, 28);
    const discGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.06, 28);

    let lastPhase = '';
    let shake = 0;
    let shockT = 1;
    let flash = 0;
    let spotAngle = 0;
    let spotFrom = 0;
    let spotKey = -1;
    let w = 0;
    let h = 0;
    let frame = 0;
    let last = performance.now();
    let slow = 0;
    let ratio = 1.5;
    const camPos = new THREE.Vector3();
    const camLook = new THREE.Vector3();
    let camReady = false;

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
        for (const p of [sparks, smoke]) p.material.uniforms.scale.value = h * ratio * 1.2;
      }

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
        const ped = new THREE.Mesh(pedGeo, new THREE.MeshStandardMaterial({ color: '#2a2446', roughness: 0.4, metalness: 0.6 }));
        ped.position.y = 0.25;
        ped.castShadow = ped.receiveShadow = true;
        const glow = new THREE.MeshBasicMaterial({ color: '#37d5ff', toneMapped: false });
        const disc = new THREE.Mesh(discGeo, glow);
        disc.position.y = 0.53;
        group.add(ped, disc);
        scene.add(group);
        const tag = document.createElement('div');
        tag.dir = 'rtl';
        tag.style.cssText = 'position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:3px;will-change:transform;font-family:Cairo,system-ui,sans-serif';
        tags.append(tag);
        pawns.set(p.id, { group, tag, sig: '', glow, pos: new THREE.Vector3(), fall: 0 });
      }

      // layout: everyone on the ring, the dead one keeps its spot until it is removed
      const n = s.players.length;
      const radius = ringRadius(n);
      s.players.forEach((p, i) => {
        const a = (i / Math.max(n, 1)) * Math.PI * 2 - Math.PI / 2;
        const pawn = pawns.get(p.id)!;
        pawn.pos.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
        pawn.group.position.x += (pawn.pos.x - pawn.group.position.x) * Math.min(1, dt * 5);
        pawn.group.position.z += (pawn.pos.z - pawn.group.position.z) * Math.min(1, dt * 5);
        pawn.fall = p.dead ? Math.min(1, pawn.fall + dt * 2.2) : 0;
        pawn.group.position.y = -pawn.fall * 0.5;
        const isShooter = p.id === s.shooterId;
        const isTarget = p.id === s.targetId;
        pawn.glow.color.set(p.dead ? '#3a2a2a' : isShooter ? '#ffc933' : isTarget ? '#ff3a4a' : '#37d5ff');
        pawn.group.scale.setScalar(isShooter ? 1.12 : 1);
      });
      const find = (id: string | null) => (id ? s.players.findIndex(p => p.id === id) : -1);
      const angleOf = (i: number) => (i / Math.max(n, 1)) * Math.PI * 2 - Math.PI / 2;
      const shooterPawn = s.shooterId ? pawns.get(s.shooterId) : undefined;
      const targetPawn = s.targetId ? pawns.get(s.targetId) : undefined;

      const wheelMode = ['IDLE', 'REGISTERING', 'LOCKED', 'SPINNING', 'WINNER_REVEALED'].includes(s.phase);
      wheel.visible = wheelMode;
      halo.visible = wheelMode;
      for (const p of pawns.values()) p.group.visible = !wheelMode;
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

      // spotlight: roams while spinning, otherwise rests on the shooter (or the target in the duel)
      const spinIdx = find(s.spinTargetId);
      if (false && s.phase === 'SPINNING' && spinIdx >= 0) {
        spotFrom = spotAngle;
        const k = Math.min(1, (Date.now() - s.spinStartedAt) / (s.spinSeconds * 1000));
        const ease = 1 - Math.pow(1 - k, 3);
        let end = angleOf(spinIdx);
        while (end < spotFrom + Math.PI * 6) end += Math.PI * 2;
        spotAngle = spotFrom + (end - spotFrom) * ease;
      } else {
        const focus = find(s.phase === 'HUNTER_SCENE' || s.phase === 'ELIMINATED' || s.phase === 'SURVIVED' ? s.targetId : s.shooterId);
        if (focus >= 0) {
          let d = angleOf(focus) - spotAngle;
          d = Math.atan2(Math.sin(d), Math.cos(d));
          spotAngle += d * Math.min(1, dt * 6);
        } else spotAngle += dt * 0.5;
      }
      const lit = s.phase === 'IDLE' || s.phase === 'REGISTERING' || s.phase === 'LOCKED' ? 0.25 : 1;
      const sx = Math.cos(spotAngle) * radius;
      const sz = Math.sin(spotAngle) * radius;
      spot.position.set(sx * 0.35, 16, sz * 0.35 + 4);
      spot.target.position.set(sx, 0, sz);
      spot.intensity = 700 * lit;
      beam.position.set((sx + spot.position.x) / 2, 7.5, (sz + spot.position.z) / 2);
      beam.lookAt(sx, 0, sz);
      beam.rotateX(Math.PI / 2);
      (beam.material as THREE.MeshBasicMaterial).opacity = 0.14 * lit;
      beam.visible = pool.visible = !wheelMode;
      pool.position.set(sx, 0.04, sz);
      (pool.material as THREE.MeshBasicMaterial).opacity = 0.35 * lit;

      // phase events
      if (s.phase !== lastPhase) {
        lastPhase = s.phase;
        if ((s.phase === 'ELIMINATED' || s.phase === 'SURVIVED') && targetPawn && shooterPawn) {
          const from = shooterPawn.pos.clone().setY(1.6);
          for (let i = 0; i < 40; i++) sparks.emit(from.x, from.y, from.z, (Math.random() - 0.5) * 7, Math.random() * 4, (Math.random() - 0.5) * 7, 0.35, 0.3, FIRE[i % 3], { gravity: 6 });
          flash = 1;
          const c = targetPawn.pos.clone().setY(1.4);
          if (s.phase === 'ELIMINATED') {
            for (let i = 0; i < 380; i++) {
              const v = new THREE.Vector3().randomDirection().multiplyScalar(2 + Math.random() * 8);
              v.y = Math.abs(v.y) + 1;
              sparks.emit(c.x, c.y, c.z, v.x, v.y, v.z, 0.6 + Math.random(), 0.28 + Math.random() * 0.4, FIRE[i % 3], { gravity: 7, grow: -0.1 });
            }
            for (let i = 0; i < 70; i++) smoke.emit(c.x, c.y, c.z, (Math.random() - 0.5) * 4, 1 + Math.random() * 3, (Math.random() - 0.5) * 4, 1.6, 0.8, SMOKE, { grow: 1.6, alpha: 0.5 });
            shake = 1;
          } else {
            for (let i = 0; i < 160; i++) {
              const a = Math.random() * Math.PI * 2;
              sparks.emit(c.x, 0.4, c.z, Math.cos(a) * 4, 1 + Math.random() * 3, Math.sin(a) * 4, 1, 0.22, GREEN, { gravity: 4 });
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
            sparks.emit(wheelMode ? 0 : sx, wheelMode ? 6.5 : 1, wheelMode ? 2 : sz, v.x, v.y, v.z, 1.4, 0.3, new THREE.Color().setHSL(Math.random(), 1, 0.6), { gravity: 6 });
          }
        }
      }
      if (shockT < 1) {
        shockT = Math.min(1, shockT + dt / 0.8);
        shock.scale.setScalar(1 + shockT * 14);
        (shock.material as THREE.MeshBasicMaterial).opacity = (1 - shockT) * 0.9;
      }
      shake = Math.max(0, shake - dt * 1.8);
      flash = Math.max(0, flash - dt * 4);

      // aiming line, only while the duel is on screen
      const dueling = (s.phase === 'HUNTER_SCENE' || s.phase === 'ELIMINATED' || s.phase === 'SURVIVED') && shooterPawn && targetPawn;
      laser.visible = reticle.visible = !!dueling && s.phase === 'HUNTER_SCENE';
      if (dueling) {
        const a = shooterPawn!.pos.clone().setY(1.5);
        const b = targetPawn!.pos.clone().setY(1.5);
        const pos = laserGeo.attributes.position as THREE.BufferAttribute;
        pos.setXYZ(0, a.x, a.y, a.z);
        pos.setXYZ(1, b.x, b.y, b.z);
        pos.needsUpdate = true;
        reticle.position.copy(b);
        reticle.lookAt(camera.position);
        reticle.scale.setScalar(1.3 - 0.3 * Math.sin(t * 14));
        (laser.material as THREE.LineBasicMaterial).color.set(Math.sin(t * 20) > 0 ? '#ff2a3a' : '#ff9aa4');
      }

      // camera
      const portrait = camera.aspect < 0.9;
      const R = ringRadius(Math.max(n, 2));
      const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const tp = new THREE.Vector3();
      const tl = new THREE.Vector3();
      if (wheelMode) {
        const d = portrait ? (WR + 1.6) / (tanHalf * camera.aspect) : 22;
        tp.set(0, 7.2, d);
        tl.set(0, portrait ? 6.2 : 7, 0);
      } else {
        const fit = (R + 2.6) / (tanHalf * Math.min(1, camera.aspect));
        const base = Math.max(portrait ? fit : R * 3.2, 16);
        const closeUp = dueling ? 0.82 : 1;
        const orbit = s.phase === 'GAME_OVER' ? t * 0.1 : 0;
        const elev = portrait ? 0.95 : 0.62;
        const dist = base * closeUp;
        const az = Math.PI / 2 + orbit;
        tp.set(Math.cos(az) * dist * Math.cos(elev), dist * Math.sin(elev) + 1, Math.sin(az) * dist * Math.cos(elev));
        tl.set(0, portrait ? 0.2 : 1.4, 0);
      }
      if (!camReady) {
        camPos.copy(tp);
        camLook.copy(tl);
        camReady = true;
      }
      camPos.lerp(tp, Math.min(1, dt * 2.5));
      camLook.lerp(tl, Math.min(1, dt * 2.5));
      camera.position.copy(camPos);
      camera.position.x += (Math.random() - 0.5) * shake * 0.6;
      camera.position.y += (Math.random() - 0.5) * shake * 0.6;
      camera.lookAt(camLook);
      camera.updateProjectionMatrix();

      outer.scale.setScalar(radius + 1.1);
      ringMat.opacity = 0.35 + 0.25 * Math.sin(t * 2) + flash * 0.4;
      hub.scale.setScalar(1 + Math.sin(t * 2) * 0.05);

      sparks.update(dt);
      smoke.update(dt);
      composer.render();

      // HTML tags
      const v = new THREE.Vector3();
      const small = n > 14;
      for (const p of s.players) {
        const pawn = pawns.get(p.id)!;
        v.set(pawn.group.position.x, 1.5, pawn.group.position.z).project(camera);
        const x = ((v.x + 1) / 2) * w;
        const y = ((1 - v.y) / 2) * h;
        const shooter = p.id === s.shooterId;
        const target = p.id === s.targetId && s.phase !== 'SURVIVED';
        const sig = `${p.name}|${p.number}|${p.dead}|${shooter}|${target}|${p.avatarUrl}|${small}`;
        if (pawn.sig !== sig) {
          pawn.sig = sig;
          const size = shooter ? 62 : small ? 34 : 46;
          const edge = shooter ? '#ffc933' : target ? '#ff3a4a' : '#ffffff55';
          pawn.tag.innerHTML = '';
          const av = document.createElement('div');
          av.style.cssText = `position:relative;width:${size}px;height:${size}px;border-radius:50%;border:3px solid ${edge};background:#171430;overflow:hidden;display:grid;place-items:center;color:#fff;font-weight:900;font-size:${size * 0.4}px;box-shadow:0 0 ${shooter || target ? 26 : 10}px ${edge};${p.dead ? 'filter:grayscale(1) brightness(.45);' : ''}`;
          av.textContent = p.name.charAt(0);
          if (p.avatarUrl) {
            const img = new Image();
            img.referrerPolicy = 'no-referrer';
            img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover';
            img.onload = () => av.replaceChildren(img);
            img.src = p.avatarUrl;
          }
          const name = document.createElement('div');
          name.textContent = (shooter ? '👑 ' : '') + (p.name.length > 12 ? p.name.slice(0, 11) + '…' : p.name) + (p.dead ? ' ☠️' : '');
          name.style.cssText = `padding:1px 9px;border-radius:999px;background:rgba(6,5,16,.82);color:${shooter ? '#ffd24a' : '#fff'};font-weight:900;font-size:${shooter ? 15 : small ? 10 : 12}px;white-space:nowrap`;
          pawn.tag.append(av, name);
          if (p.number !== null && !p.dead) {
            const num = document.createElement('div');
            num.textContent = String(p.number);
            num.style.cssText = 'position:absolute;top:-8px;left:-10px;min-width:26px;height:26px;padding:0 6px;border-radius:9px;background:linear-gradient(135deg,#fbbf24,#fde68a);border:2px solid #fff7d1;color:#1a1204;font:900 15px/22px ui-monospace,monospace;text-align:center;box-shadow:0 0 12px #f59e0b';
            pawn.tag.append(num);
          }
        }
        pawn.tag.style.display = v.z < 1 && !wheelMode ? 'flex' : 'none';
        pawn.tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
        pawn.tag.style.zIndex = String(shooter || target ? 5 : 1);
      }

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

  return <div ref={host} className="absolute inset-0 bg-[#07060f]" />;
}
