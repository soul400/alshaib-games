/** Renders the race: owns the WebGL view, the camera director and the floating name tags. */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createHorse, Horse3D } from './horse3d';
import { Confetti, Particles } from './effects3d';
import { createWorld, LANE_WIDTH } from './world3d';
import { Horse, Race, standings, TRACK_METERS } from './sim';

type Quality = 'high' | 'medium' | 'low';

interface Runner { model: Horse3D; tag: HTMLDivElement; z: number; dust: number }

const FIRE = ['#fff1a8', '#ffb020', '#ff5a1f'].map(c => new THREE.Color(c));
const DUST = new THREE.Color('#c99565');

export class RaceScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.5, 1500);
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private sun = new THREE.DirectionalLight('#ffc58a', 3);
  private world = createWorld();
  private dust = new Particles(900, false);
  private sparks = new Particles(1800, true);
  private confetti = new Confetti();
  private runners = new Map<string, Runner>();
  private tags = document.createElement('div');
  private target = new THREE.Vector3(0, 1.4, 0);
  private width = 0;
  private height = 0;
  private shot = 0;
  private shotAge = 0;
  private phase = '';
  private spread = 0;
  private fov = 42;
  private slow = 0;
  private firework = 0;
  private quality: Quality = 'high';

  constructor(private container: HTMLElement, private forced: Quality | null = null) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
    this.tags.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none';
    container.append(this.renderer.domElement, this.tags);

    this.scene.fog = new THREE.Fog('#6b3560', 90, 430);
    this.scene.add(this.world.group, this.dust.points, this.sparks.points, this.confetti.mesh);
    this.scene.add(new THREE.HemisphereLight('#b9c6ff', '#7a4526', 1.35));
    const rim = new THREE.DirectionalLight('#8fb4ff', 1.3);
    rim.position.set(-30, 18, -40);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0005;
    const box = this.sun.shadow.camera;
    box.left = box.bottom = -34;
    box.right = box.top = 34;
    box.far = 140;
    this.scene.add(this.sun, this.sun.target, rim);

    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.5, 0.92);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    if (forced) this.setQuality(forced);
  }

  private setQuality(q: Quality) {
    this.quality = q;
    this.bloom.enabled = q === 'high';
    this.sun.castShadow = q !== 'low';
    this.width = 0; // force a resize with the new pixel ratio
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
    for (const p of [this.dust, this.sparks]) p.material.uniforms.scale.value = h * ratio * 1.2;
  }

  private makeTag(h: Horse) {
    const tag = document.createElement('div');
    tag.dir = 'rtl';
    tag.style.cssText = `position:absolute;left:0;top:0;display:flex;align-items:center;gap:5px;padding:2px 4px 2px 10px;border-radius:999px;background:rgba(8,9,22,.78);border:2px solid ${h.color};color:#fff;font:900 13px/1.5 Cairo,system-ui,sans-serif;white-space:nowrap;box-shadow:0 0 12px ${h.color}88;will-change:transform`;
    const badge = document.createElement('span');
    badge.style.cssText = `display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:${h.color};font-size:11px;overflow:hidden`;
    badge.textContent = String(h.number);
    if (h.avatarUrl) {
      const img = new Image();
      img.style.cssText = 'width:100%;height:100%;object-fit:cover';
      img.referrerPolicy = 'no-referrer';
      img.onload = () => badge.replaceChildren(img);
      img.src = h.avatarUrl;
    }
    const name = document.createElement('span');
    name.textContent = h.name.length > 14 ? `${h.name.slice(0, 13)}…` : h.name;
    tag.append(badge, name);
    this.tags.append(tag);
    return tag;
  }

  private sync(race: Race) {
    const ids = new Set(race.horses.map(h => h.id + h.number));
    for (const [key, r] of this.runners) {
      if (ids.has(key)) continue;
      this.scene.remove(r.model.root);
      r.model.dispose();
      r.tag.remove();
      this.runners.delete(key);
    }
    for (const h of race.horses) {
      const key = h.id + h.number;
      if (this.runners.has(key)) continue;
      const model = createHorse(h.number, h.color);
      this.scene.add(model.root);
      this.runners.set(key, { model, tag: this.makeTag(h), z: 0, dust: 0 });
    }
  }

  /** Lanes spread around the middle of the track, so a small field stays together. */
  private laneZ(index: number, count: number) {
    const field = Math.max(count, 6);
    return (index - (field - 1) / 2) * LANE_WIDTH;
  }

  private direct(race: Race, dt: number, time: number) {
    const portrait = this.camera.aspect < 0.9;
    const count = Math.max(6, race.horses.length);
    const half = (count * LANE_WIDTH) / 2;
    const xs = race.horses.map(h => h.x);
    const lead = xs.length ? Math.max(...xs) : 0;
    const tail = xs.length ? Math.min(...xs) : 0;
    this.spread += (lead - tail - this.spread) * Math.min(1, dt * 1.5);
    const focus = lead - Math.min(this.spread * 0.45, 7);
    // distance needed to fit all lanes across a narrow screen
    const fit = (half + 1) / (Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.aspect);

    if (race.phase !== this.phase) {
      this.phase = race.phase;
      this.shot = 0;
      this.shotAge = 0;
      if (race.phase === 'PODIUM') this.confetti.burst(new THREE.Vector3(lead, 0, 0));
      else this.confetti.mesh.visible = false;
    }
    this.shotAge += dt;

    const pos = this.camera.position;
    const look = this.target;
    if (race.phase === 'LOBBY') {
      const sway = Math.sin(time * 0.22);
      if (portrait) {
        const d = Math.min(fit, 30);
        pos.set(d * 0.9, d * 0.42 + sway, sway * 5);
        look.set(-1, 0.6, 0);
      } else {
        pos.set(9 + sway * 3, 3.6 + Math.sin(time * 0.13) * 0.8, half * 0.7 + 5 + Math.cos(time * 0.17) * 2);
        look.set(-0.5, 1.2, -0.5);
      }
    } else if (race.phase === 'COUNTDOWN') {
      const t = Math.min(1, race.clock / 3);
      const d = portrait ? Math.min(fit, 28) : half + 4;
      pos.set(d * (1 - t * 0.3), portrait ? d * 0.3 : 2.2 - t * 0.8, (1 - t) * half);
      look.set(0, 1.6, 0);
    } else if (race.phase === 'PODIUM') {
      const winner = standings(race)[0];
      const key = winner.id + winner.number;
      const z = this.runners.get(key)?.z ?? 0;
      const a = 0.5 + race.clock * 0.35;
      const radius = portrait ? 11 : 7;
      pos.set(winner.x + Math.cos(a) * radius, 2.6, z + Math.sin(a) * radius);
      look.set(winner.x, portrait ? 0.9 : 1.6, z);
    } else if (lead > TRACK_METERS - 85) {
      // home straight: wait at the finish line
      const d = portrait ? Math.min(fit, 24) : 6;
      pos.set(TRACK_METERS + (portrait ? d * 0.8 : 9), portrait ? d * 0.4 : 3, portrait ? 0 : half * 0.75 + 2);
      look.set(lead - 4, 1.1, 0);
    } else {
      if (this.shotAge > 6.5) {
        this.shot++;
        this.shotAge = 0;
      }
      const drift = this.shotAge / 6.5;
      if (portrait) {
        const d = Math.min(fit, 30);
        if (this.shot % 2 === 0) {
          pos.set(lead + d * 0.82, d * 0.45, 2 - drift * 4);
          look.set(lead - 5, 0, 0);
        } else {
          pos.set(focus - d * 0.8, d * 0.5, drift * 3 - 1.5);
          look.set(focus + 4, 0, 0);
        }
      } else {
        switch (this.shot % 4) {
          case 0: // broadside tracking
            pos.set(focus + 5 - drift * 4, 3.6, half + 8);
            look.set(focus, 1.2, 0);
            break;
          case 1: // low, looking back at the charge
            pos.set(lead + 10 - drift * 2, 1.7, half * 0.7 + 1);
            look.set(lead - 5, 1.5, -0.5);
            break;
          case 2: // drone
            pos.set(focus - 10 + drift * 6, 13, half + 7);
            look.set(focus + 2, 0, -1);
            break;
          default: // chasing from behind
            pos.set(focus - 13 + drift * 2, 5, half * 0.8);
            look.set(lead + 3, 1, -2);
        }
      }
    }

    const front = standings(race).slice(0, 3);
    const rush = race.phase === 'RACING' && front.some(h => h.boost > 0) ? 1 : 0;
    this.fov += ((portrait ? 58 : 42) + rush * 6 - this.fov) * Math.min(1, dt * 4);
    this.camera.fov = this.fov;
    if (race.phase === 'RACING') {
      pos.y += Math.sin(time * 31) * 0.025 * (1 + rush * 2);
      pos.z += Math.sin(time * 23) * 0.02 * (1 + rush * 2);
    }
    this.camera.lookAt(look);
    this.camera.updateProjectionMatrix();
    return { lead, rush };
  }

  update(race: Race, dt: number, time: number) {
    this.resize();
    if (!this.width) return;
    this.sync(race);

    const running = race.phase === 'RACING' || race.phase === 'PODIUM';
    race.horses.forEach((h, i) => {
      const r = this.runners.get(h.id + h.number)!;
      r.z = this.laneZ(i, race.horses.length);
      r.model.root.position.set(h.x, 0, r.z);
      r.model.update(h.step, running ? Math.min(1, h.speed / 10) : 0, h.boost > 0, time);

      if (running && h.speed > 5 && (r.dust += dt) > 0.04) {
        r.dust = 0;
        this.dust.emit(h.x - 0.8, 0.15, r.z + (Math.random() - 0.5) * 0.5, -1 - Math.random() * 2, 0.5 + Math.random(), (Math.random() - 0.5) * 1.2, 0.9, 0.35, DUST, { grow: 1.3, alpha: 0.5 });
        this.dust.emit(h.x - 0.6, 0.1, r.z, h.speed * 0.4, 2 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.5, 0.09, DUST, { gravity: 12 });
      }
      if (h.boost > 0 && running) {
        for (let n = 0; n < 3; n++) {
          this.sparks.emit(h.x - 1.1 - Math.random() * 0.4, 1 + Math.random() * 0.8, r.z + (Math.random() - 0.5) * 0.6, h.speed * 0.55, (Math.random() - 0.5) * 0.6, 0, 0.35, 0.3 + Math.random() * 0.3, FIRE[n], { grow: -0.5, alpha: 0.8 });
        }
      }
    });

    const { lead, rush } = this.direct(race, dt, time);

    if (race.phase === 'PODIUM' && (this.firework -= dt) <= 0) {
      this.firework = 0.45;
      const color = new THREE.Color().setHSL(Math.random(), 1, 0.6);
      const [x, y, z] = [lead + (Math.random() - 0.5) * 36, 9 + Math.random() * 7, -14 - Math.random() * 12];
      for (let n = 0; n < 90; n++) {
        const v = new THREE.Vector3().randomDirection().multiplyScalar(5 + Math.random() * 3);
        this.sparks.emit(x, y, z, v.x, v.y, v.z, 1.5, 0.45, color, { gravity: 3 });
      }
    }

    this.dust.update(dt);
    this.sparks.update(dt);
    this.confetti.update(dt, time);
    this.world.update(this.target.x, time, race.phase === 'PODIUM' ? 1 : rush ? 0.7 : running ? 0.45 : 0.1);
    this.sun.position.set(this.target.x + 24, 30, 26);
    this.sun.target.position.set(this.target.x, 0, 0);

    this.composer.render();
    this.placeTags(race);

    // step the quality down if this computer cannot keep up
    if (!this.forced && !document.hidden) {
      this.slow = dt > 1 / 33 ? this.slow + dt : Math.max(0, this.slow - dt * 0.5);
      if (this.slow > 3 && this.quality !== 'low') {
        this.slow = 0;
        this.setQuality(this.quality === 'high' ? 'medium' : 'low');
      }
    }
  }

  private placeTags(race: Race) {
    const leader = race.phase === 'RACING' || race.phase === 'PODIUM' ? standings(race)[0] : null;
    const placed: { x: number; y: number }[] = [];
    const v = new THREE.Vector3();
    const items = race.horses
      .map((h, i) => ({ h, r: this.runners.get(h.id + h.number)!, d: this.camera.position.distanceTo(v.set(h.x, 2.9, this.laneZ(i, race.horses.length))) }))
      .sort((a, b) => a.d - b.d);
    for (const { h, r, d } of items) {
      v.set(h.x, 3, r.z).project(this.camera);
      const x = ((v.x + 1) / 2) * this.width;
      let y = ((1 - v.y) / 2) * this.height;
      const visible = v.z < 1 && x > -40 && x < this.width + 40 && y > -20 && y < this.height;
      r.tag.style.display = visible ? 'flex' : 'none';
      if (!visible) continue;
      // nudge tags upwards so they do not cover each other
      for (let n = 0; n < 8 && placed.some(p => Math.abs(p.x - x) < 90 && Math.abs(p.y - y) < 24); n++) y -= 24;
      placed.push({ x, y });
      const scale = THREE.MathUtils.clamp(17 / d, 0.72, 1.15);
      r.tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%) scale(${scale})`;
      r.tag.style.zIndex = String(1000 - Math.round(d));
      r.tag.dataset.leader = leader?.id === h.id ? '1' : '';
      r.tag.style.filter = leader?.id === h.id ? 'brightness(1.35) drop-shadow(0 0 8px #ffd24a)' : '';
    }
  }

  clearEffects() {
    this.dust.clear();
    this.sparks.clear();
    this.confetti.mesh.visible = false;
  }

  dispose() {
    this.runners.forEach(r => r.model.dispose());
    this.runners.clear();
    this.scene.traverse(o => {
      const m = o as THREE.Mesh;
      // horse geometry is shared between scenes and stays cached
      if (m.geometry && !(o.parent instanceof THREE.Group && o.parent.parent !== this.scene)) m.geometry.dispose();
    });
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    this.tags.remove();
  }
}
