'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Particles } from './race/effects3d';

export interface ArenaPlayer {
  id: string;
  name: string;
  avatarUrl: string;
  number: number | null;
  eliminated: boolean;
  shield: boolean;
}

export interface ArenaState {
  phase: string;
  players: ArenaPlayer[];
  holderId: string | null;
  explodedId: string | null;
  timeLeftMs: number;
  /** changes every time something is thrown, so identical hand-offs still animate */
  throwKey: number;
}

interface Props { state: ArenaState }

const FIRE = ['#fff1a8', '#ffb020', '#ff5a1f'].map(c => new THREE.Color(c));
const SMOKE = new THREE.Color('#554a4a');

const ringRadius = (n: number) => Math.max(4.6, n * 0.82);

/** Arena for Bomb Pass: players on pedestals around a ring, the bomb hovering over the holder. */
export function BombArena3D({ state }: Props) {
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
    scene.background = new THREE.Color('#080a16');
    scene.fog = new THREE.FogExp2('#080a16', 0.022);
    const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 200);

    scene.add(new THREE.HemisphereLight('#8aa0ff', '#3a1a10', 0.9));
    const key = new THREE.SpotLight('#ffd9a8', 900, 60, 0.7, 0.6, 1.4);
    key.position.set(0, 20, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key, key.target);
    const fill = new THREE.PointLight('#9db4ff', 60, 30, 1.4);
    fill.position.set(0, 9, 8);
    scene.add(fill);
    const bombLight = new THREE.PointLight('#ff6a1a', 0, 14, 1.6);
    scene.add(bombLight);

    // floor with glowing ring marks
    const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 64), new THREE.MeshStandardMaterial({ color: '#12142a', roughness: 0.45, metalness: 0.6 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const rings: THREE.Mesh[] = [];
    for (const [r, c] of [[0.9, '#ff3d3d'], [1.5, '#ffb020']] as const) {
      const m = new THREE.Mesh(new THREE.RingGeometry(r - 0.03, r, 96), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.5, side: THREE.DoubleSide, toneMapped: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.02;
      scene.add(m);
      rings.push(m);
    }
    const outer = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 128), new THREE.MeshBasicMaterial({ color: '#37d5ff', transparent: true, opacity: 0.55, side: THREE.DoubleSide, toneMapped: false }));
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = 0.02;
    scene.add(outer);

    // background pillars to give depth
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#1b1e3c', roughness: 0.5, metalness: 0.5 });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.2, 14 + (i % 3) * 5, 1.2), pillarMat);
      p.position.set(Math.cos(a) * 34, 7, Math.sin(a) * 34);
      scene.add(p);
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.1, 12, 0.1), new THREE.MeshBasicMaterial({ color: i % 2 ? '#ff3d81' : '#37d5ff', toneMapped: false }));
      l.position.set(Math.cos(a) * 33.3, 7, Math.sin(a) * 33.3);
      scene.add(l);
    }

    // bomb
    const bomb = new THREE.Group();
    const bombMat = new THREE.MeshStandardMaterial({ color: '#4a5073', roughness: 0.3, metalness: 0.35, emissive: '#ff2a00', emissiveIntensity: 0 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.62, 32, 24), bombMat);
    body.castShadow = true;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.2, 16), new THREE.MeshStandardMaterial({ color: '#b8bcc8', metalness: 0.9, roughness: 0.3 }));
    cap.position.y = 0.66;
    const fuse = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 8, 20, Math.PI * 1.2), new THREE.MeshStandardMaterial({ color: '#c9a06a', roughness: 0.9 }));
    fuse.position.set(0.1, 0.9, 0);
    fuse.rotation.z = 0.5;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffd24a', toneMapped: false }));
    skull.position.set(0, 0.05, 0.6);
    bomb.add(body, cap, fuse, skull);
    scene.add(bomb);

    const shock = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), new THREE.MeshBasicMaterial({ color: '#ffb020', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    shock.rotation.x = -Math.PI / 2;
    shock.position.y = 0.1;
    scene.add(shock);

    const sparks = new Particles(2200, true);
    const smoke = new Particles(500, false);
    scene.add(sparks.points, smoke.points);

    const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.7, 0.55, 0.85);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    type Pawn = { group: THREE.Group; tag: HTMLDivElement; avatar: HTMLImageElement | null; shown: string; ped: THREE.Mesh; glow: THREE.MeshBasicMaterial; pos: THREE.Vector3; fall: number };
    const pawns = new Map<string, Pawn>();
    const pedGeo = new THREE.CylinderGeometry(0.85, 1, 0.5, 28);
    const discGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.06, 28);

    const makeTag = () => {
      const tag = document.createElement('div');
      tag.dir = 'rtl';
      tag.style.cssText = 'position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:3px;will-change:transform;font-family:Cairo,system-ui,sans-serif';
      return tag;
    };

    const bombPos = new THREE.Vector3(0, 3, 0);
    let from = new THREE.Vector3(0, 3, 0);
    let flight = 1;
    let lastThrow = live.current.throwKey;
    let lastHolder: string | null = null;
    let lastPhase = '';
    let shake = 0;
    let shockT = 1;
    let spark = 0;
    let w = 0;
    let h = 0;
    let frame = 0;
    let last = performance.now();
    let slow = 0;
    let ratio = 1.5;

    const place = (list: ArenaPlayer[]) => {
      const alive = list.length;
      const radius = ringRadius(alive);
      list.forEach((p, i) => {
        const a = (i / alive) * Math.PI * 2 - Math.PI / 2;
        const pawn = pawns.get(p.id);
        if (pawn) pawn.pos.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
      });
    };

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

      // sync pawns with players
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
        const ped = new THREE.Mesh(pedGeo, new THREE.MeshStandardMaterial({ color: '#242848', roughness: 0.4, metalness: 0.6 }));
        ped.position.y = 0.25;
        ped.castShadow = ped.receiveShadow = true;
        const glow = new THREE.MeshBasicMaterial({ color: '#37d5ff', toneMapped: false });
        const disc = new THREE.Mesh(discGeo, glow);
        disc.position.y = 0.53;
        group.add(ped, disc);
        scene.add(group);
        const tag = makeTag();
        tags.append(tag);
        pawns.set(p.id, { group, tag, avatar: null, shown: '', ped, glow, pos: new THREE.Vector3(), fall: 0 });
      }
      const ring = s.players.filter(p => !p.eliminated);
      const standing = [...ring];
      place(standing);
      const holderPawn = s.holderId ? pawns.get(s.holderId) : null;
      const explodedPawn = s.explodedId ? pawns.get(s.explodedId) : null;

      // keep eliminated pedestals where they fell
      for (const p of s.players) {
        const pawn = pawns.get(p.id)!;
        if (p.eliminated) {
          pawn.fall = Math.min(1, pawn.fall + dt * 2);
          pawn.glow.color.set('#3a2a2a');
        } else {
          pawn.fall = 0;
          pawn.glow.color.set(p.id === s.holderId ? '#ff3d3d' : p.shield ? '#37ffb0' : '#37d5ff');
        }
        pawn.group.position.lerp(pawn.pos, p.eliminated ? 0 : Math.min(1, dt * 5));
        pawn.group.position.y = -pawn.fall * 0.45;
        pawn.group.scale.setScalar(p.id === s.holderId ? 1.12 + Math.sin(t * 8) * 0.03 : 1);
      }

      // bomb flight / hover
      if (s.throwKey !== lastThrow) {
        lastThrow = s.throwKey;
        from = bombPos.clone();
        flight = 0;
      }
      if (s.holderId !== lastHolder && lastHolder === null) bombPos.copy(holderPawn ? holderPawn.group.position : bombPos);
      lastHolder = s.holderId;
      const exploding = s.phase === 'EXPLOSION';
      const bombVisible = !!holderPawn && !exploding && s.phase !== 'GAME_OVER';
      bomb.visible = bombVisible;
      if (holderPawn) {
        const rest = holderPawn.group.position.clone().setY(3.9 + Math.sin(t * 3) * 0.12);
        if (flight < 1) {
          flight = Math.min(1, flight + dt / 0.55);
          const k = flight * flight * (3 - 2 * flight);
          bombPos.lerpVectors(from, rest, k);
          bombPos.y += Math.sin(k * Math.PI) * 3.2;
          if (flight === 1) shake = 0.35;
        } else bombPos.copy(rest);
      }
      bomb.position.copy(bombPos);
      bomb.rotation.y = t * 1.5;
      bomb.rotation.z = Math.sin(t * 9) * 0.05;

      // heat: more glow and tremble as the fuse burns down
      const danger = bombVisible && s.timeLeftMs > 0 ? THREE.MathUtils.clamp(1 - s.timeLeftMs / 6000, 0, 1) : 0;
      const pulse = 0.5 + 0.5 * Math.sin(t * (6 + danger * 22));
      bombMat.emissiveIntensity = danger * (0.6 + pulse * 2.2);
      bomb.scale.setScalar(1.55 * (1 + danger * pulse * 0.16));
      bombLight.position.copy(bombPos);
      bombLight.intensity = bombVisible ? 25 + danger * 160 * pulse : 0;
      if (bombVisible && (spark += dt) > 0.025) {
        spark = 0;
        const tip = bombPos.clone().add(new THREE.Vector3(0.1, 1.0, 0));
        sparks.emit(tip.x, tip.y, tip.z, (Math.random() - 0.5) * 2, 1.5 + Math.random() * 2.5, (Math.random() - 0.5) * 2, 0.45, 0.18 + danger * 0.2, FIRE[Math.floor(Math.random() * 3)], { gravity: 5 });
        if (danger > 0.6) smoke.emit(tip.x, tip.y, tip.z, (Math.random() - 0.5), 1.2, (Math.random() - 0.5), 1, 0.25, SMOKE, { grow: 0.6, alpha: 0.4 });
      }

      // explosion
      if (s.phase !== lastPhase) {
        if (s.phase === 'EXPLOSION' && explodedPawn) {
          const c = explodedPawn.pos.clone().setY(1.6);
          for (let i = 0; i < 420; i++) {
            const v = new THREE.Vector3().randomDirection().multiplyScalar(2 + Math.random() * 9);
            v.y = Math.abs(v.y) + 1;
            sparks.emit(c.x, c.y, c.z, v.x, v.y, v.z, 0.7 + Math.random() * 1.1, 0.3 + Math.random() * 0.5, FIRE[i % 3], { gravity: 7, grow: -0.1 });
          }
          for (let i = 0; i < 90; i++) smoke.emit(c.x, c.y, c.z, (Math.random() - 0.5) * 5, 1 + Math.random() * 3, (Math.random() - 0.5) * 5, 1.8, 0.9, SMOKE, { grow: 1.8, alpha: 0.55 });
          shock.position.set(c.x, 0.1, c.z);
          shockT = 0;
          shake = 1;
        }
        lastPhase = s.phase;
      }
      if (shockT < 1) {
        shockT = Math.min(1, shockT + dt / 0.9);
        shock.scale.setScalar(1 + shockT * 16);
        (shock.material as THREE.MeshBasicMaterial).opacity = (1 - shockT) * 0.9;
      } else (shock.material as THREE.MeshBasicMaterial).opacity = 0;
      shake = Math.max(0, shake - dt * 1.6);

      outer.scale.setScalar(ringRadius(Math.max(ring.length, 1)) + 1.1);
      rings.forEach((r, i) => ((r.material as THREE.MeshBasicMaterial).opacity = 0.25 + 0.25 * Math.sin(t * 2 + i)));

      // camera: slow orbit around the ring, framed to fit narrow screens
      const R = ringRadius(Math.max(ring.length, 2));
      const portrait = camera.aspect < 0.9;
      const fit = (R + 2.5) / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.min(1, camera.aspect));
      const dist = Math.max(portrait ? fit * 1.0 : R * 2.8, 15);
      const orbit = s.phase === 'ROUND_ACTIVE' || s.phase === 'BOMB_TRANSFERRING' ? 0 : t * 0.12;
      const az = Math.PI / 2 + orbit + (holderPawn && !exploding ? Math.atan2(holderPawn.pos.z, holderPawn.pos.x) * 0 : 0);
      const elev = portrait ? 0.95 : 0.62;
      camera.position.set(Math.cos(az) * dist * Math.cos(elev), dist * Math.sin(elev) + 1, Math.sin(az) * dist * Math.cos(elev));
      camera.position.x += (Math.random() - 0.5) * shake * 0.5;
      camera.position.y += (Math.random() - 0.5) * shake * 0.5;
      camera.lookAt(0, portrait ? 0.2 : 1.4, 0);
      camera.updateProjectionMatrix();

      sparks.update(dt);
      smoke.update(dt);
      composer.render();

      // HTML name tags
      const v = new THREE.Vector3();
      for (const p of s.players) {
        const pawn = pawns.get(p.id)!;
        v.set(pawn.group.position.x, 1.5, pawn.group.position.z).project(camera);
        const x = ((v.x + 1) / 2) * w;
        const y = ((1 - v.y) / 2) * h;
        const dim = p.eliminated;
        const holder = p.id === s.holderId && !exploding;
        const sig = `${p.name}|${p.number}|${dim}|${holder}|${p.shield}|${p.avatarUrl}`;
        if (pawn.shown !== sig) {
          pawn.shown = sig;
          const size = holder ? 64 : 48;
          const ring = holder ? '#ff3d3d' : p.shield ? '#37ffb0' : '#ffffff55';
          pawn.tag.innerHTML = '';
          const av = document.createElement('div');
          av.style.cssText = `position:relative;width:${size}px;height:${size}px;border-radius:50%;border:3px solid ${ring};background:#171a34;overflow:hidden;display:grid;place-items:center;color:#fff;font-weight:900;font-size:${size * 0.4}px;box-shadow:0 0 ${holder ? 26 : 10}px ${ring};${dim ? 'filter:grayscale(1) brightness(.5);' : ''}`;
          av.textContent = p.name.charAt(0);
          if (p.avatarUrl) {
            const img = new Image();
            img.referrerPolicy = 'no-referrer';
            img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover';
            img.onload = () => av.replaceChildren(img);
            img.src = p.avatarUrl;
          }
          const name = document.createElement('div');
          name.textContent = (p.name.length > 12 ? p.name.slice(0, 11) + '…' : p.name) + (dim ? ' ☠️' : p.shield ? ' 🛡️' : '');
          name.style.cssText = `padding:1px 9px;border-radius:999px;background:rgba(6,8,20,.8);color:${holder ? '#ffd24a' : '#fff'};font-weight:900;font-size:${holder ? 15 : 12}px;white-space:nowrap;${dim ? 'opacity:.55;' : ''}`;
          pawn.tag.append(av, name);
          if (p.number !== null && !dim) {
            const n = document.createElement('div');
            n.textContent = String(p.number);
            n.style.cssText = 'position:absolute;top:-8px;left:-10px;min-width:26px;height:26px;padding:0 6px;border-radius:9px;background:linear-gradient(135deg,#fbbf24,#fde68a);border:2px solid #fff7d1;color:#1a1204;font:900 15px/22px ui-monospace,monospace;text-align:center;box-shadow:0 0 12px #f59e0b';
            pawn.tag.append(n);
          }
        }
        pawn.tag.style.display = v.z < 1 ? 'flex' : 'none';
        pawn.tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
        pawn.tag.style.zIndex = String(holder ? 5 : 1);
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

  return <div ref={host} className="absolute inset-0 bg-[#080a16]" />;
}
