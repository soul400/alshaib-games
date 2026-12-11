/** Canvas drawing for the race: parallax stadium, perspective lanes and animated horses. */
import { Horse, Race, TRACK_METERS } from './sim';

const NAME_FONT = '"Cairo", "Readex Pro", system-ui, sans-serif';

export interface Scene {
  camera: number; // metres at the anchor point
  particles: { x: number; y: number; vx: number; vy: number; life: number; size: number; color: string }[];
  avatars: Map<string, HTMLImageElement>;
}

export const createScene = (): Scene => ({ camera: 0, particles: [], avatars: new Map() });

function avatar(scene: Scene, url: string): HTMLImageElement | null {
  if (!url) return null;
  let img = scene.avatars.get(url);
  if (!img) {
    img = new Image();
    img.src = url;
    scene.avatars.set(url, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

const mod = (n: number, m: number) => ((n % m) + m) % m;

function backdrop(ctx: CanvasRenderingContext2D, w: number, horizon: number, scroll: number, time: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#070b1f');
  sky.addColorStop(0.6, '#1b1f4a');
  sky.addColorStop(1, '#5b3a63');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizon);

  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  for (let i = 0; i < 60; i++) {
    const x = mod(i * 137.5 - scroll * 0.02, w);
    const y = (i * 53) % (horizon * 0.5);
    ctx.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(time + i));
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;

  // floodlights
  const gap = Math.max(260, w / 3);
  for (let x = mod(-scroll * 0.12, gap) - gap; x < w + gap; x += gap) {
    const top = horizon * 0.22;
    const glow = ctx.createRadialGradient(x, top, 0, x, top, horizon * 0.45);
    glow.addColorStop(0, 'rgba(255,244,214,0.55)');
    glow.addColorStop(1, 'rgba(255,244,214,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - horizon, top - horizon * 0.5, horizon * 2, horizon);
    ctx.fillStyle = '#10132b';
    ctx.fillRect(x - 3, top, 6, horizon - top);
    ctx.fillStyle = '#fff6da';
    ctx.fillRect(x - 22, top - 6, 44, 10);
  }

  // grandstand and crowd
  const standTop = horizon * 0.58;
  ctx.fillStyle = '#171a35';
  ctx.fillRect(0, standTop, w, horizon - standTop);
  const colors = ['#f87171', '#60a5fa', '#fbbf24', '#e5e7eb', '#34d399', '#c084fc'];
  const rows = 5;
  const rowH = (horizon - standTop - 6) / rows;
  const offset = scroll * 0.3;
  const first = Math.floor(offset / 13);
  for (let r = 0; r < rows; r++) {
    for (let i = first - 1; i < first + w / 13 + 2; i++) {
      const bob = Math.sin(time * 5 + i * 1.7 + r * 2.3) * 1.6;
      ctx.fillStyle = colors[mod(i * 7 + r * 3, colors.length)];
      ctx.globalAlpha = 0.45 + r * 0.1;
      ctx.beginPath();
      ctx.arc(i * 13 - offset + (r % 2) * 6, standTop + 6 + r * rowH + bob, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function rail(ctx: CanvasRenderingContext2D, w: number, y: number, scroll: number, scale: number) {
  const gap = 90 * scale;
  ctx.strokeStyle = '#e8ecf5';
  ctx.lineWidth = 4 * scale;
  ctx.beginPath();
  ctx.moveTo(0, y);
  ctx.lineTo(w, y);
  for (let x = mod(-scroll, gap) - gap; x < w + gap; x += gap) {
    ctx.moveTo(x, y);
    ctx.lineTo(x - 5 * scale, y + 20 * scale);
  }
  ctx.stroke();
}

/** One leg: hip -> knee -> hoof, swinging with the gallop phase. */
function leg(ctx: CanvasRenderingContext2D, hx: number, hy: number, phase: number, hind: boolean, running: number) {
  const swing = Math.sin(phase) * 0.85 * running;
  const lift = Math.max(0, Math.cos(phase)) * running;
  const kx = hx + Math.sin(swing) * 17;
  const ky = hy + Math.cos(swing) * 17;
  const bend = swing + (hind ? 0.7 : -1.1) * lift;
  const fx = kx + Math.sin(bend) * 19;
  const fy = ky + Math.cos(bend) * 19;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.lineTo(kx, ky);
  ctx.stroke();
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(kx, ky);
  ctx.lineTo(fx, fy);
  ctx.stroke();
  ctx.fillStyle = '#14100e';
  ctx.fillRect(fx - 3.5, fy - 2, 8, 5);
}

const COATS = ['#8a4b25', '#3b2a22', '#b97a3e', '#5d3320', '#cfc3b4', '#77452a'];

/** Horse and rider facing right, drawn around the point where the hooves meet the ground. */
function horse(ctx: CanvasRenderingContext2D, h: Horse, x: number, y: number, s: number, running: number, face: HTMLImageElement | null) {
  const coat = COATS[(h.number - 1) % COATS.length];
  const p = h.step;
  const bob = Math.sin(p * 2) * 3 * running;

  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + 2 * s, 52 * s, 7 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (h.boost > 0) {
    const flame = ctx.createLinearGradient(-130, 0, -30, 0);
    flame.addColorStop(0, 'rgba(255,170,40,0)');
    flame.addColorStop(1, 'rgba(255,200,80,0.85)');
    ctx.strokeStyle = flame;
    ctx.lineWidth = 5;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-135 + Math.random() * 40, -70 + i * 14);
      ctx.lineTo(-40, -70 + i * 14);
      ctx.stroke();
    }
  }

  ctx.translate(0, bob);
  // far legs
  ctx.strokeStyle = '#241812';
  leg(ctx, -24, -37, p + 0.5, true, running);
  leg(ctx, 24, -37, p + Math.PI + 0.5, false, running);

  // tail
  ctx.strokeStyle = '#1d1410';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(-36, -52);
  ctx.quadraticCurveTo(-60, -58 + Math.sin(p) * 8, -68, -34 + Math.sin(p + 1) * 10);
  ctx.stroke();

  // body, neck, head
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.ellipse(0, -45, 38, 18, -0.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(18, -58);
  ctx.quadraticCurveTo(38, -68, 46, -88);
  ctx.lineTo(60, -80);
  ctx.quadraticCurveTo(50, -56, 36, -40);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.translate(56, -84);
  ctx.rotate(0.45);
  ctx.beginPath();
  ctx.ellipse(6, 0, 17, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(46, -88);
  ctx.lineTo(48, -102);
  ctx.lineTo(55, -90);
  ctx.fill();
  ctx.fillStyle = '#0b0807';
  ctx.beginPath();
  ctx.arc(59, -84, 1.8, 0, Math.PI * 2);
  ctx.fill();
  // mane
  ctx.strokeStyle = '#1d1410';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(20, -60);
  ctx.quadraticCurveTo(34, -72 + Math.sin(p * 2) * 3, 45, -90);
  ctx.stroke();

  // near legs
  ctx.strokeStyle = coat;
  leg(ctx, -22, -36, p, true, running);
  leg(ctx, 26, -36, p + Math.PI, false, running);

  // saddle cloth with number
  ctx.fillStyle = h.color;
  ctx.beginPath();
  ctx.roundRect(-18, -62, 28, 26, 5);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = `900 15px ${NAME_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(h.number), -4, -47);

  // jockey: leg, leaning torso, arm, face
  ctx.strokeStyle = '#f4f4f5';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(-6, -66);
  ctx.lineTo(10, -58);
  ctx.lineTo(4, -44);
  ctx.stroke();
  ctx.strokeStyle = h.color;
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.moveTo(-6, -70);
  ctx.lineTo(12, -84);
  ctx.stroke();
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(10, -82);
  ctx.lineTo(24, -70);
  ctx.lineTo(42, -72);
  ctx.stroke();

  const hx = 18;
  const hy = -100;
  ctx.save();
  ctx.beginPath();
  ctx.arc(hx, hy, 15, 0, Math.PI * 2);
  ctx.fillStyle = '#111827';
  ctx.fill();
  ctx.clip();
  if (face) {
    ctx.drawImage(face, hx - 15, hy - 15, 30, 30);
  } else {
    ctx.fillStyle = '#fff';
    ctx.font = `900 16px ${NAME_FONT}`;
    ctx.fillText(h.name.replace('@', '').charAt(0), hx, hy + 1);
  }
  ctx.restore();
  ctx.strokeStyle = h.color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(hx, hy, 16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function draw(ctx: CanvasRenderingContext2D, w: number, hgt: number, race: Race, scene: Scene, dt: number, time: number) {
  const portrait = hgt > w;
  const horizon = hgt * (portrait ? 0.3 : 0.34);
  // leave room under the last lane for the host controls
  const trackBottom = hgt - 66;
  const pxPerMeter = Math.max(11, Math.min(26, w / 34));

  // camera: keep the leader on screen while showing as much of the pack as possible
  const xs = race.horses.map(h => h.x);
  const lead = xs.length ? Math.max(...xs) : 0;
  const tail = xs.length ? Math.min(...xs) : 0;
  const viewMeters = w / pxPerMeter;
  const goal = Math.min(TRACK_METERS - viewMeters * 0.12, Math.max((lead + tail) / 2, lead - viewMeters * 0.28));
  const target = race.phase === 'LOBBY' || race.phase === 'COUNTDOWN' ? 0 : goal;
  scene.camera += (target - scene.camera) * Math.min(1, dt * 4);
  // easing lags behind a galloping leader: never let them leave the screen
  if (race.phase === 'RACING') scene.camera = Math.max(scene.camera, Math.min(goal, lead - viewMeters * 0.3));

  const anchor = w * 0.5;
  const toScreen = (m: number) => anchor + (m - scene.camera) * pxPerMeter;
  const scroll = scene.camera * pxPerMeter;

  backdrop(ctx, w, horizon, scroll, time);

  const dirt = ctx.createLinearGradient(0, horizon, 0, hgt);
  dirt.addColorStop(0, '#6d4527');
  dirt.addColorStop(1, '#a46a38');
  ctx.fillStyle = dirt;
  ctx.fillRect(0, horizon, w, hgt - horizon);

  // lanes: further ones are narrower
  const count = Math.max(4, race.horses.length);
  const weights = Array.from({ length: count }, (_, i) => 0.7 + (0.6 * i) / Math.max(1, count - 1));
  const total = weights.reduce((a, b) => a + b, 0);
  const top = horizon + 26;
  let y = top;
  const lanes = weights.map(weight => {
    const height = ((trackBottom - top) * weight) / total;
    const lane = { top: y, height, ground: y + height * 0.86 };
    y += height;
    return lane;
  });

  lanes.forEach((lane, i) => {
    if (i % 2) {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(0, lane.top, w, lane.height);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(0, lane.top, w, 1);
  });

  // distance boards every 100 m
  ctx.font = `800 13px ${NAME_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let m = 100; m < TRACK_METERS; m += 100) {
    const x = toScreen(m);
    if (x < -40 || x > w + 40) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(x, top, 2, trackBottom - top);
    ctx.fillStyle = '#111827';
    ctx.fillRect(x - 28, horizon + 2, 56, 20);
    ctx.fillStyle = '#fde68a';
    ctx.fillText(`${TRACK_METERS - m}م`, x, horizon + 13);
  }

  // start gate and chequered finish
  const startX = toScreen(0) + 20;
  if (startX > -20) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(startX + 38, top, 5, trackBottom - top);
  }
  const finishX = toScreen(TRACK_METERS) + 38;
  if (finishX < w + 60) {
    const size = 11;
    for (let row = 0; top + row * size < trackBottom; row++) {
      for (let col = 0; col < 3; col++) {
        ctx.fillStyle = (row + col) % 2 ? '#0b0b0f' : '#ffffff';
        ctx.fillRect(finishX + col * size, top + row * size, size, Math.min(size, trackBottom - top - row * size));
      }
    }
  }

  rail(ctx, w, horizon + 14, scroll * 0.9, 0.7);

  const running = race.phase === 'RACING' || race.phase === 'PODIUM' ? 1 : 0;
  race.horses.forEach((h, i) => {
    const lane = lanes[i];
    // horses behind the camera are pinned to the edge so nobody disappears
    const x = Math.max(46, toScreen(h.x));
    const scale = Math.min(portrait ? 0.75 : 1.05, (lane.height / 88) * (portrait ? 1.1 : 1.3));
    if (running && h.speed > 6 && Math.random() < 0.5) {
      scene.particles.push({ x: x - 34 * scale, y: lane.ground, vx: -80 - Math.random() * 90, vy: -20 - Math.random() * 50, life: 0.5, size: 2 + Math.random() * 4 * scale, color: h.boost > 0 ? '#fbbf24' : '#d6a878' });
    }
    horse(ctx, h, x, lane.ground, scale, running, avatar(scene, h.avatarUrl));

    // name tag behind the horse
    const fontSize = Math.max(11, Math.min(15, lane.height * 0.26));
    ctx.font = `800 ${fontSize}px ${NAME_FONT}`;
    ctx.direction = 'rtl';
    const label = h.name.length > 14 ? `${h.name.slice(0, 13)}…` : h.name;
    const width = ctx.measureText(label).width + 14;
    const left = Math.max(4, x - 62 * scale - width);
    const mid = lane.ground - lane.height * 0.3;
    ctx.fillStyle = 'rgba(6,8,18,0.72)';
    ctx.beginPath();
    ctx.roundRect(left, mid - fontSize * 0.8, width, fontSize * 1.6, 7);
    ctx.fill();
    ctx.fillStyle = h.color;
    ctx.fillRect(left + width - 3, mid - fontSize * 0.5, 3, fontSize);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.fillText(label, left + width / 2, mid + 1);
    if (h.energy > 0) {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(left, mid + fontSize * 0.8 + 1, (width * Math.min(100, h.energy)) / 100, 3);
    }
    ctx.direction = 'inherit';
  });

  // confetti over the podium
  if (race.phase === 'PODIUM' && race.clock < 5) {
    for (let i = 0; i < 4; i++) {
      scene.particles.push({ x: Math.random() * w, y: -8, vx: (Math.random() - 0.5) * 60, vy: 90 + Math.random() * 120, life: 3.5, size: 4 + Math.random() * 5, color: ['#facc15', '#f43f5e', '#38bdf8', '#4ade80', '#c084fc'][i % 5] });
    }
  }

  scene.particles = scene.particles.filter(p => (p.life -= dt) > 0).slice(-700);
  for (const p of scene.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    ctx.globalAlpha = Math.min(1, p.life * 2);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}
