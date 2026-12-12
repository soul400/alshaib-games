/** The racecourse: sunset sky, dirt track, rails, crowd, floodlights, gates and scenery. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TRACK_METERS } from './sim';

export const LANE_WIDTH = 1.7;
export const HALF_TRACK = 11.5;

const FONT = '"Cairo", "Readex Pro", system-ui, sans-serif';
const FROM = -60;
const TO = TRACK_METERS + 90;
const LENGTH = TO - FROM;
const MID = (FROM + TO) / 2;

/** Deterministic noise so the scenery looks the same every race. */
const rand = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

export function canvasTexture(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function grain(base: string, specks: string[], repeatX: number, repeatY: number, furrows: boolean) {
  const tex = canvasTexture(256, 256, g => {
    g.fillStyle = base;
    g.fillRect(0, 0, 256, 256);
    if (furrows) {
      for (let y = 0; y < 256; y += 14) {
        g.fillStyle = 'rgba(0,0,0,0.09)';
        g.fillRect(0, y + rand(y) * 6, 256, 4);
      }
    }
    for (let i = 0; i < 3500; i++) {
      g.fillStyle = specks[i % specks.length];
      const s = 1 + rand(i + 3) * 3;
      g.fillRect(rand(i) * 256, rand(i + 7000) * 256, s * (furrows ? 2 : 1), s);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

function banner(text: string, bg: string, fg: string, w = 1024, h = 160) {
  return canvasTexture(w, h, g => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    g.font = `900 ${Math.round(h * 0.56)}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.direction = 'rtl';
    g.fillText(text, w / 2, h / 2 + 4);
    g.fillRect(0, 0, w, 7);
    g.fillRect(0, h - 7, w, 7);
  });
}

function sky() {
  return new THREE.Mesh(
    new THREE.SphereGeometry(600, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { sun: { value: new THREE.Vector3(0.35, 0.12, -0.93).normalize() } },
      vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `
        uniform vec3 sun; varying vec3 v;
        float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
        void main(){
          float h = max(v.y, 0.0);
          vec3 c = mix(vec3(1.0,0.44,0.22), vec3(0.52,0.16,0.42), smoothstep(0.0,0.16,h));
          c = mix(c, vec3(0.045,0.055,0.2), smoothstep(0.12,0.55,h));
          float d = max(dot(v, sun), 0.0);
          c += vec3(1.0,0.62,0.25) * (pow(d, 18.0) * 0.55 + pow(d, 700.0) * 3.0);
          vec3 cell = floor(v * 260.0);
          c += vec3(step(0.9972, hash(cell))) * smoothstep(0.2,0.5,h) * 0.9;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
}

export interface World {
  group: THREE.Group;
  /** keeps sky and mountains centred on the action */
  update(focusX: number, time: number, excitement: number): void;
}

export function createWorld(): World {
  const group = new THREE.Group();
  const add = <T extends THREE.Object3D>(o: T): T => (group.add(o), o);
  const std = (params: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...params });
  const glow = (color: string, power: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) });

  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    return add(o);
  };
  const plane = (w: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
    o.rotation.x = -Math.PI / 2;
    o.position.set(x, y, z);
    o.receiveShadow = true;
    return add(o);
  };
  const instances = (geo: THREE.BufferGeometry, m: THREE.Material, count: number, place: (i: number, o: THREE.Object3D) => void) => {
    const mesh = new THREE.InstancedMesh(geo, m, count);
    const o = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      o.position.set(0, 0, 0);
      o.rotation.set(0, 0, 0);
      o.scale.set(1, 1, 1);
      place(i, o);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    }
    mesh.frustumCulled = false;
    return add(mesh);
  };

  const skyMesh = add(sky());

  // ground
  plane(LENGTH + 700, 800, std({ map: grain('#1f4a2a', ['#2d6a3a', '#173a20', '#35753f'], 280, 200, false) }), MID, -0.03, 0);
  plane(LENGTH, HALF_TRACK * 2, std({ map: grain('#a5622f', ['#c98a4e', '#7d4520', '#b97840', '#8f5228'], LENGTH / 9, 3, true), roughness: 0.95 }), MID, 0, 0);
  const chalk = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.2, depthWrite: false });
  for (let z = -HALF_TRACK + 1.3; z < HALF_TRACK; z += LANE_WIDTH) plane(LENGTH, 0.05, chalk, MID, 0.012, z);

  // rails on both sides
  const railMat = std({ color: '#f4f6fb', roughness: 0.35, metalness: 0.3, emissive: '#555a6a' });
  for (const z of [-HALF_TRACK - 0.4, HALF_TRACK + 0.4]) {
    box(LENGTH, 0.09, 0.09, railMat, MID, 0.95, z);
    box(LENGTH, 0.05, 0.05, railMat, MID, 0.55, z);
    instances(new THREE.BoxGeometry(0.09, 1, 0.09), railMat, Math.floor(LENGTH / 3), (i, o) => o.position.set(FROM + i * 3, 0.5, z));
  }

  // advertising wall in front of the stand
  const stand = -HALF_TRACK - 4;
  const ads: [string, string, string][] = [
    ['ستديو الشايب', '#12142b', '#ffd24a'],
    ['كبّس للتسريع', '#e11d48', '#ffffff'],
    ['اكتب «العب»', '#ffd24a', '#14121f'],
    ['شجّع برقم الحصان', '#1d4ed8', '#ffffff'],
  ];
  ads.forEach(([text, bg, fg], k) => {
    const mat = new THREE.MeshBasicMaterial({ map: banner(text, bg, fg), toneMapped: false });
    instances(new THREE.PlaneGeometry(8.8, 1.4), mat, Math.ceil(LENGTH / 36), (i, o) => o.position.set(FROM + k * 9 + i * 36, 0.75, stand + 0.55));
  });

  // grandstand: stepped concrete, bouncing crowd, lit roof
  const concrete = std({ color: '#2a2c48' });
  const rows = 8;
  for (let r = 0; r < rows; r++) box(LENGTH, 0.75 * (r + 1), 1.25, concrete, MID, 0.375 * (r + 1), stand - r * 1.25);

  const person = mergeGeometries([
    new THREE.CapsuleGeometry(0.22, 0.3, 3, 8).translate(0, 0.35, 0),
    new THREE.SphereGeometry(0.17, 8, 6).translate(0, 0.9, 0),
  ])!;
  const clock = { value: 0 };
  const cheer = { value: 0.1 };
  const crowdMat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#14101c' });
  crowdMat.onBeforeCompile = shader => {
    shader.uniforms.uTime = clock;
    shader.uniforms.uCheer = cheer;
    shader.vertexShader = 'uniform float uTime; uniform float uCheer;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float seed = instanceMatrix[3].x * 2.3 + instanceMatrix[3].y * 5.1;
       transformed.y += max(0.0, sin(uTime * (4.0 + fract(seed) * 4.0) + seed)) * uCheer;`,
    );
  };
  const perRow = Math.floor(LENGTH / 0.75);
  const crowd = instances(person, crowdMat, perRow * rows, (i, o) => {
    const r = Math.floor(i / perRow);
    o.position.set(FROM + (i % perRow) * 0.75 + rand(i) * 0.3, 0.75 * (r + 1) - 0.05, stand - r * 1.25);
    o.scale.setScalar(0.85 + rand(i + 9) * 0.3);
    if (rand(i + 55) < 0.06) o.scale.setScalar(0); // empty seats
  });
  const shirts = ['#ef4444', '#3b82f6', '#fbbf24', '#f4f4f5', '#10b981', '#a855f7', '#27272a', '#f97316'];
  const tint = new THREE.Color();
  for (let i = 0; i < perRow * rows; i++) crowd.setColorAt(i, tint.set(shirts[Math.floor(rand(i + 31) * shirts.length)]));

  const roofY = 0.75 * rows + 2.8;
  box(LENGTH, 0.35, 11, std({ color: '#191b33', metalness: 0.5, roughness: 0.4 }), MID, roofY, stand - 6);
  box(LENGTH, 0.14, 0.14, glow('#ff3d81', 2.2), MID, roofY - 0.1, stand - 0.5);
  box(LENGTH, 0.14, 0.14, glow('#37d5ff', 1.6), MID, 1.55, stand + 0.55);
  instances(new THREE.CylinderGeometry(0.14, 0.14, roofY, 8), concrete, Math.floor(LENGTH / 14), (i, o) => o.position.set(FROM + i * 14, roofY / 2, stand - 11));

  // floodlight towers
  const towers = Math.floor(LENGTH / 55);
  const steel = std({ color: '#3b3f5c', metalness: 0.7, roughness: 0.35 });
  instances(new THREE.CylinderGeometry(0.22, 0.4, 22, 8), steel, towers, (i, o) => o.position.set(FROM + 20 + i * 55, 11, stand - 13));
  instances(new THREE.BoxGeometry(4.4, 2, 0.4), steel, towers, (i, o) => o.position.set(FROM + 20 + i * 55, 22.5, stand - 13));
  instances(new THREE.CircleGeometry(0.34, 12), glow('#fff3d0', 3.2), towers * 8, (i, o) => {
    const t = Math.floor(i / 8);
    o.position.set(FROM + 20 + t * 55 - 1.5 + (i % 4), 22.05 + Math.floor((i % 8) / 4) * 0.9, stand - 12.75);
  });

  // palms behind the stand and along the infield
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 9, 7).translate(0, 4.5, 0);
  const frond = mergeGeometries(
    Array.from({ length: 8 }, (_, i) =>
      new THREE.ConeGeometry(0.65, 4.4, 4).scale(1, 1, 0.12).translate(0, 2.2, 0).rotateZ(-1.35 - (i % 2) * 0.3).rotateY((i / 8) * Math.PI * 2).translate(0, 9, 0),
    ),
  )!;
  const palm = (i: number, o: THREE.Object3D) => {
    const front = i % 3 === 0;
    o.position.set(FROM - 40 + i * 9 + rand(i) * 5, 0, front ? HALF_TRACK + 34 + rand(i + 2) * 16 : stand - 18 - rand(i + 4) * 12);
    o.scale.setScalar(0.8 + rand(i + 8) * 0.6);
  };
  const palms = Math.floor((LENGTH + 80) / 9);
  instances(trunkGeo, std({ color: '#5a3d2b' }), palms, palm);
  instances(frond, std({ color: '#1f6b43', side: THREE.DoubleSide }), palms, palm);

  // far mountains, kept around the camera
  const hills = new THREE.Group();
  const hillMat = new THREE.MeshBasicMaterial({ color: '#2b1a45', fog: false });
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2;
    const h = 26 + rand(i + 70) * 46;
    const hill = new THREE.Mesh(new THREE.ConeGeometry(34 + rand(i) * 30, h, 5), hillMat);
    hill.position.set(Math.cos(a) * 420, h / 2 - 4, Math.sin(a) * 420);
    hills.add(hill);
  }
  add(hills);

  // distance boards
  for (let m = 100; m < TRACK_METERS; m += 100) {
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(3, 1.3),
      new THREE.MeshBasicMaterial({ map: banner(`باقي ${TRACK_METERS - m}م`, '#10122a', '#ffd24a', 384, 168), toneMapped: false }),
    );
    board.position.set(m, 2.3, -HALF_TRACK - 0.9);
    add(board);
    box(0.12, 1.7, 0.12, steel, m, 0.85, -HALF_TRACK - 0.95);
  }

  // start and finish arches
  const arch = (x: number, text: string, bg: string, fg: string, light: string) => {
    for (const z of [-HALF_TRACK - 0.8, HALF_TRACK + 0.8]) {
      box(0.5, 7, 0.5, steel, x, 3.5, z);
      box(0.12, 7, 0.12, glow(light, 2.4), x - 0.3, 3.5, z);
    }
    box(0.4, 1.7, HALF_TRACK * 2 + 2.2, steel, x, 7.4, 0);
    const mat = new THREE.MeshBasicMaterial({ map: banner(text, bg, fg), toneMapped: false });
    for (const side of [-1, 1]) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(11, 1.55), mat);
      sign.position.set(x + side * 0.22, 7.4, 0);
      sign.rotation.y = (side * Math.PI) / 2;
      add(sign);
    }
  };
  arch(-3, 'خط الانطلاق', '#12142b', '#37d5ff', '#37d5ff');
  arch(TRACK_METERS, 'خط النهاية 🏁', '#ffd24a', '#14121f', '#ffd24a');

  const chequer = canvasTexture(64, 512, g => {
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 2; x++) {
        g.fillStyle = (x + y) % 2 ? '#0b0b10' : '#ffffff';
        g.fillRect(x * 32, y * 32, 32, 32);
      }
  });
  plane(1.8, HALF_TRACK * 2, new THREE.MeshBasicMaterial({ map: chequer }), TRACK_METERS, 0.02, 0);
  plane(0.18, HALF_TRACK * 2, new THREE.MeshBasicMaterial({ color: '#ffffff' }), 1.7, 0.02, 0);

  return {
    group,
    update(focusX, time, excitement) {
      clock.value = time;
      cheer.value = 0.08 + excitement * 0.35;
      skyMesh.position.x = focusX;
      hills.position.x = focusX;
    },
  };
}
