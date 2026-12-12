/** Procedural horse and jockey, built from smooth primitives and animated with a four-beat gallop. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const COATS = [
  { body: '#8b4a22', dark: '#2a1a12' }, // bay
  { body: '#33241e', dark: '#0e0b0a' }, // black
  { body: '#b8742f', dark: '#e8cfa0' }, // palomino-chestnut
  { body: '#6a3418', dark: '#3a1c0d' }, // liver chestnut
  { body: '#d9d3ca', dark: '#8d8580' }, // grey
  { body: '#a0552a', dark: '#4a2310' }, // sorrel
];

type V3 = [number, number, number];

function part(geo: THREE.BufferGeometry, position: V3 = [0, 0, 0], rotation: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
    new THREE.Vector3(...scale),
  );
  return geo.applyMatrix4(m);
}

const ball = (r: number) => new THREE.SphereGeometry(r, 18, 14);
const tube = (top: number, bottom: number, h: number) => new THREE.CylinderGeometry(top, bottom, h, 12);
const merge = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts)!;

/** A cylinder hanging down from its pivot, with a rounded joint at the top. */
const limb = (top: number, bottom: number, h: number) => merge([part(tube(top, bottom, h), [0, -h / 2, 0]), part(ball(top)), part(ball(bottom), [0, -h, 0])]);

function buildGeometry() {
  return {
    body: merge([
      part(new THREE.CapsuleGeometry(0.4, 0.75, 8, 18), [0, 0, 0], [0, 0, Math.PI / 2], [0.98, 1, 0.86]),
      part(ball(0.45), [0.48, 0.02, 0], [0, 0, 0], [1, 1.06, 0.86]),
      part(ball(0.47), [-0.5, 0.06, 0], [0, 0, 0], [1.02, 1, 0.9]),
    ]),
    neck: merge([
      part(tube(0.17, 0.31, 0.86), [0.26, 0.34, 0], [0, 0, -0.65], [1, 1, 0.75]),
      part(ball(0.21), [0.52, 0.68, 0], [0, 0, 0], [1.1, 0.95, 0.8]),
      part(tube(0.18, 0.1, 0.52), [0.74, 0.54, 0], [0, 0, 1.05], [1, 1, 0.78]),
      part(ball(0.11), [0.95, 0.42, 0], [0, 0, 0], [1.1, 0.95, 0.9]),
      part(new THREE.ConeGeometry(0.06, 0.2, 8), [0.46, 0.93, 0.1], [0, 0, 0.1]),
      part(new THREE.ConeGeometry(0.06, 0.2, 8), [0.46, 0.93, -0.1], [0, 0, 0.1]),
    ]),
    face: merge([
      part(ball(0.035), [0.66, 0.74, 0.14]),
      part(ball(0.035), [0.66, 0.74, -0.14]),
      part(ball(0.03), [1.0, 0.44, 0.075]),
      part(ball(0.03), [1.0, 0.44, -0.075]),
    ]),
    mane: merge(
      Array.from({ length: 9 }, (_, i) =>
        part(new THREE.ConeGeometry(0.085, 0.36 - i * 0.012, 6), [-0.02 + i * 0.062, 0.34 + i * 0.07, 0], [0, 0, 1.15], [1, 1, 0.45]),
      ),
    ),
    thighFront: limb(0.17, 0.085, 0.6),
    thighHind: limb(0.23, 0.09, 0.62),
    shin: limb(0.085, 0.06, 0.5),
    hoof: part(tube(0.07, 0.1, 0.13), [0.015, -0.565, 0]),
    tail: limb(0.11, 0.09, 0.34),
    tailEnd: part(new THREE.ConeGeometry(0.13, 0.6, 10), [0, -0.3, 0], [Math.PI, 0, 0]),
    cloth: part(new THREE.CylinderGeometry(0.415, 0.415, 0.55, 20, 1, true, -1.75, 3.5), [0.02, 0.02, 0], [0, 0, Math.PI / 2], [1, 1, 0.9]),
    saddle: part(ball(0.2), [0.04, 0.42, 0], [0, 0, 0], [1.4, 0.45, 1]),
    // jockey, crouched over the withers
    torso: merge([
      part(new THREE.CapsuleGeometry(0.17, 0.34, 6, 14), [0.2, 0.84, 0], [0, 0, -0.95], [1, 1, 0.95]),
      part(ball(0.18), [-0.02, 0.7, 0]),
    ]),
    breeches: merge(
      [-1, 1].flatMap(s => [
        part(tube(0.1, 0.08, 0.42), [0.1, 0.6, 0.25 * s], [-0.35 * s, 0, 1.15]),
        part(tube(0.075, 0.06, 0.38), [0.2, 0.37, 0.37 * s], [0, 0, -0.55]),
      ]),
    ),
    boots: merge([-1, 1].map(s => part(new THREE.BoxGeometry(0.22, 0.1, 0.1), [0.12, 0.2, 0.39 * s]))),
    head: part(ball(0.145), [0.52, 1.14, 0]),
    helmet: merge([
      part(new THREE.SphereGeometry(0.17, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), [0.52, 1.17, 0], [0, 0, 0.1]),
      part(new THREE.BoxGeometry(0.12, 0.03, 0.2), [0.68, 1.19, 0], [0, 0, -0.15]),
    ]),
    goggles: part(new THREE.BoxGeometry(0.05, 0.06, 0.22), [0.655, 1.14, 0]),
    arm: merge([
      part(tube(0.065, 0.05, 0.34), [0.1, -0.13, 0], [0, 0, 0.65]),
      part(tube(0.05, 0.04, 0.32), [0.35, -0.28, 0], [0, 0, 1.45]),
    ]),
    hand: part(ball(0.055), [0.51, -0.3, 0]),
  };
}

export interface Horse3D {
  root: THREE.Group;
  update(phase: number, running: number, boost: boolean, time: number): void;
  dispose(): void;
}

let shared: ReturnType<typeof buildGeometry> | null = null;

function numberCloth(color: string, num: number) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = color;
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 8);
  g.fillRect(0, 120, 256, 8);
  g.font = '900 54px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // one number on each flank, turned to read upright from the side
  for (const [u, turn] of [[62, -1], [194, 1]] as const) {
    g.save();
    g.translate(u, 64);
    g.rotate((turn * Math.PI) / 2);
    g.fillText(String(num), 0, 0);
    g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

export function createHorse(num: number, color: string): Horse3D {
  const geo = (shared ??= buildGeometry());
  const coat = COATS[(num - 1) % COATS.length];
  const materials: THREE.Material[] = [];
  const mat = (params: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial(params);
    materials.push(m);
    return m;
  };
  const hide = mat({ color: coat.body, roughness: 0.5, metalness: 0.08 });
  const hair = mat({ color: coat.dark, roughness: 0.75 });
  const black = mat({ color: '#0b0908', roughness: 0.3 });
  const silk = mat({ color, roughness: 0.32, metalness: 0.15, emissive: color, emissiveIntensity: 0.14 });
  const white = mat({ color: '#f1f1f4', roughness: 0.6 });
  const skin = mat({ color: '#c98d63', roughness: 0.7 });
  const clothMap = numberCloth(color, num);
  const cloth = mat({ map: clothMap, roughness: 0.5, side: THREE.DoubleSide });

  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, position?: V3) => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = true;
    if (position) o.position.set(...position);
    parent.add(o);
    return o;
  };
  const group = (parent: THREE.Object3D, position: V3) => {
    const g = new THREE.Group();
    g.position.set(...position);
    parent.add(g);
    return g;
  };

  const root = new THREE.Group();
  const trunk = group(root, [0, 1.34, 0]);
  mesh(geo.body, hide, trunk);
  mesh(geo.cloth, cloth, trunk);
  mesh(geo.saddle, black, trunk);

  const neck = group(trunk, [0.62, 0.12, 0]);
  mesh(geo.neck, hide, neck);
  mesh(geo.mane, hair, neck);
  mesh(geo.face, black, neck);

  // legs, in gallop order: hind-left, hind-right, front-left, front-right
  const legs = ([
    { x: -0.55, z: 0.23, hind: true, offset: 0 },
    { x: -0.55, z: -0.23, hind: true, offset: 0.14 },
    { x: 0.55, z: 0.21, hind: false, offset: 0.48 },
    { x: 0.55, z: -0.21, hind: false, offset: 0.62 },
  ] as const).map(def => {
    const hip = group(root, [def.x, 1.18, def.z]);
    mesh(def.hind ? geo.thighHind : geo.thighFront, hide, hip);
    const knee = group(hip, [0, def.hind ? -0.62 : -0.6, 0]);
    mesh(geo.shin, hair, knee);
    mesh(geo.hoof, black, knee);
    return { ...def, hip, knee };
  });

  const tail = group(trunk, [-0.88, 0.22, 0]);
  mesh(geo.tail, hair, tail);
  const tail2 = group(tail, [0, -0.34, 0]);
  mesh(geo.tailEnd, hair, tail2);

  const rider = group(trunk, [0, 0, 0]);
  mesh(geo.torso, silk, rider);
  mesh(geo.breeches, white, rider);
  mesh(geo.boots, black, rider);
  mesh(geo.head, skin, rider);
  mesh(geo.helmet, silk, rider);
  mesh(geo.goggles, black, rider);
  const arms = [-1, 1].map(s => {
    const shoulder = group(rider, [0.3, 0.92, 0.2 * s]);
    mesh(geo.arm, silk, shoulder);
    mesh(geo.hand, skin, shoulder);
    return shoulder;
  });

  return {
    root,
    update(phase, running, boost, time) {
      const cycle = phase / (Math.PI * 2);
      const wave = cycle * Math.PI * 2;

      for (const leg of legs) {
        const t = (((cycle + leg.offset) % 1) + 1) % 1;
        const stance = 0.38;
        let swing: number;
        let lift = 0;
        if (t < stance) swing = 0.65 - 1.35 * (t / stance);
        else {
          const u = (t - stance) / (1 - stance);
          swing = -0.7 + 1.35 * smooth(u);
          lift = Math.sin(u * Math.PI);
        }
        leg.hip.rotation.z = (leg.hind ? -0.18 : 0) + swing * running;
        leg.knee.rotation.z = (leg.hind ? 0.22 : 0) - lift * (leg.hind ? 1.25 : 1.9) * running;
      }

      const idle = 1 - running;
      trunk.position.y = 1.34 + Math.abs(Math.sin(wave * 0.5 + 0.4)) * 0.17 * running + Math.sin(time * 1.6 + num) * 0.012 * idle;
      trunk.rotation.z = Math.sin(wave + 1.1) * 0.085 * running;
      neck.rotation.z = -0.22 * running + Math.sin(wave - 0.4) * 0.16 * running + Math.sin(time * 1.3 + num * 2) * 0.09 * idle;
      tail.rotation.z = -0.45 - 0.95 * running + Math.sin(wave) * 0.18 * running;
      tail.rotation.x = Math.sin(time * 2.2 + num) * (0.2 * idle + 0.07);
      tail2.rotation.z = -0.2 * running + Math.sin(wave - 1) * 0.3 * running;

      // the jockey absorbs the stride and pumps the reins when boosting
      rider.position.y = -Math.sin(wave + 1.4) * 0.05 * running + (1 - running) * 0.04;
      rider.rotation.z = -trunk.rotation.z * 0.6;
      arms[0].rotation.z = Math.sin(wave) * 0.12 * running;
      arms[1].rotation.z = boost ? 1.4 + Math.sin(time * 22) * 0.9 : Math.sin(wave) * 0.12 * running;
    },
    dispose() {
      materials.forEach(m => m.dispose());
      clothMap.dispose();
    },
  };
}
