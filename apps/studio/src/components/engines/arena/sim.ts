/** Arena — "معركة آخر لاعب": pure simulation (no rendering). Chat commands move/jump/punch, hazards knock players off the island. */

export type Phase = 'INTRO' | 'LOBBY' | 'COUNTDOWN' | 'ACTIVE' | 'WINNER';
export type Cmd = 'right' | 'left' | 'center' | 'front' | 'back' | 'jump' | 'punch';
export type ArenaSound = 'join' | 'tick' | 'round' | 'jump' | 'punch' | 'block' | 'shield' | 'revive' | 'thunder' | 'warn' | 'quake' | 'ball' | 'bomb' | 'boom' | 'collapse' | 'fall' | 'win' | 'locate';

export const MAX_PLAYERS = 40;
export const CORE_R = 7;
export const BANDS = 5; // rings of 2 units each around the core → full radius 17
export const FULL_R = CORE_R + BANDS * 2;
export const INTRO_SECONDS = 16;
export const LOBBY_SECONDS = 40;
export const WINNER_SECONDS = 15;
export const POINTS = [500, 250, 120];
export const CMD_LABEL: Record<Cmd, string> = { right: 'يمين', left: 'يسار', center: 'وسط', front: 'أمام', back: 'خلف', jump: 'قفز', punch: 'ضرب' };

const SPEED = 6.6;
const GRAV = 26;
const COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#06b6d4', '#3b82f6', '#a855f7', '#ec4899', '#84cc16', '#f97316', '#14b8a6', '#6366f1', '#e11d48'];

export interface AP {
  id: string; userId: string; username: string; name: string; avatarUrl: string;
  number: number; color: string; costume: number; isBot: boolean;
  alive: boolean; falling: boolean;
  x: number; y: number; z: number; vx: number; vy: number; vz: number; kx: number; kz: number;
  mode: Cmd | ''; modeLeft: number; face: number; stun: number; shield: number;
  punchCd: number; cmdCd: number; lastCmd: Cmd | ''; lastCmdAt: number; locate: number;
  outAt: number; botWait: number; reviveAt: number; hitAt: number;
}

export type Fx =
  | { kind: 'join'; id: string }
  | { kind: 'jump'; id: string }
  | { kind: 'punch'; from: string; to?: string; blocked?: boolean }
  | { kind: 'shield'; id: string }
  | { kind: 'block'; id: string }
  | { kind: 'revive'; id: string }
  | { kind: 'lightning'; id: string }
  | { kind: 'quake'; x: number; z: number; r: number }
  | { kind: 'ballhit'; id: string }
  | { kind: 'bomb_on'; id: string }
  | { kind: 'bomb_pass'; from: string; to: string }
  | { kind: 'bomb_boom'; x: number; z: number }
  | { kind: 'collapse'; k: number }
  | { kind: 'out'; id: string }
  | { kind: 'win'; id: string }
  | { kind: 'locate'; id: string }
  | { kind: 'sound'; sound: ArenaSound };

export interface Quake { x: number; z: number; r: number; left: number; total: number; landed: boolean; landedT: number }
export interface Ball { state: 'warn' | 'roll'; left: number; x: number; z: number; dx: number; dz: number; x0: number; z0: number; len: number; travelled: number; hit: Set<string> }
export interface BombState { holder: string; left: number; total: number }
export interface Collapse { k: number; left: number }
export interface FeedItem { id: number; name: string; color: string; text: string }

export interface Game {
  phase: Phase; clock: number; t: number; auto: boolean; introLeft: number; lobbyLeft: number | null; round: number;
  players: AP[]; feed: FeedItem[]; feedId: number; banner: { text: string; left: number } | null;
  bands: number; radius: number; nextEvent: number; lastCollapseAt: number; stormAt: number;
  quake: Quake | null; ball: Ball | null; bomb: BombState | null; collapse: Collapse | null;
  winnerId: string | null; outCount: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
export const norm = (s: string) => String(s || '').toLowerCase().replace('@', '').trim();

export const alive = (g: Game) => g.players.filter(p => p.alive);
export const byId = (g: Game, id?: string | null) => (id ? g.players.find(p => p.id === id) : undefined);
export const radiusOf = (bands: number) => CORE_R + bands * 2;

export function createGame(phase: Phase = 'INTRO', round = 0): Game {
  return {
    phase, clock: 0, t: 0, auto: true, introLeft: INTRO_SECONDS, lobbyLeft: null, round,
    players: [], feed: [], feedId: 1, banner: null, bands: BANDS, radius: FULL_R,
    nextEvent: 6, lastCollapseAt: 0, stormAt: 0, quake: null, ball: null, bomb: null, collapse: null, winnerId: null, outCount: 0,
  };
}

function setPhase(g: Game, p: Phase) {
  g.phase = p;
  g.clock = 0;
}

export function openLobby(g: Game) { if (g.phase === 'INTRO') setPhase(g, 'LOBBY'); }
export function showIntro(g: Game) { g.introLeft = INTRO_SECONDS; setPhase(g, 'INTRO'); }

function spawnPoint(i: number) {
  const r = 2.4 + (FULL_R - 4.2) * Math.sqrt((i + 0.5) / MAX_PLAYERS);
  const a = i * 2.39996 + 0.6;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r };
}

export function join(g: Game, u: { userId: string; username: string; displayName?: string; avatarUrl?: string }, isBot = false): boolean {
  if (g.phase !== 'LOBBY' || g.players.length >= MAX_PLAYERS) return false;
  const userId = String(u.userId || u.username);
  if (g.players.some(p => p.userId === userId)) return false;
  const i = g.players.length;
  const number = i + 1;
  const s = spawnPoint(i);
  g.players.push({
    id: `a${number}-${userId}`, userId, username: u.username || userId, name: u.displayName || u.username || `لاعب ${number}`, avatarUrl: u.avatarUrl || '',
    number, color: COLORS[i % COLORS.length], costume: i % 7, isBot,
    alive: true, falling: false, x: s.x, y: 0, z: s.z, vx: 0, vy: 0, vz: 0, kx: 0, kz: 0,
    mode: '', modeLeft: 0, face: Math.atan2(-s.x, -s.z), stun: 0, shield: 0, punchCd: 0, cmdCd: 0, lastCmd: '', lastCmdAt: -99, locate: 0,
    outAt: 0, botWait: rand(0.5, 2), reviveAt: -99, hitAt: -99,
  });
  return true;
}

export function start(g: Game): boolean {
  if (g.phase !== 'LOBBY' || g.players.length < 2) return false;
  g.lobbyLeft = null;
  g.round += 1;
  setPhase(g, 'COUNTDOWN');
  return true;
}

function feed(g: Game, p: AP, text: string) {
  g.feed.unshift({ id: g.feedId++, name: p.name, color: p.color, text });
  if (g.feed.length > 8) g.feed.length = 8;
}

function banner(g: Game, text: string, sec = 2.6) { g.banner = { text, left: sec }; }

function parse(text: string): Cmd | 'where' | null {
  const t = text.trim().split(/\s+/)[0] || '';
  const n = t.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[!.،?؟]/g, '');
  if (['يمين', 'right', 'r'].includes(n)) return 'right';
  if (['يسار', 'left', 'l'].includes(n)) return 'left';
  if (['وسط', 'المنتصف', 'نص', 'center', 'c'].includes(n)) return 'center';
  if (['امام', 'قدام', 'فوق', 'up', 'front'].includes(n)) return 'front';
  if (['خلف', 'وراء', 'ورا', 'تحت', 'back', 'down'].includes(n)) return 'back';
  if (['قفز', 'اقفز', 'نط', 'jump', 'j'].includes(n)) return 'jump';
  if (['ضرب', 'اضرب', 'هجوم', 'punch', 'hit'].includes(n)) return 'punch';
  if (['وين', 'وينا', 'وينني', 'موقعي', 'وينى', 'where', 'انا', 'مكاني'].includes(n)) return 'where';
  return null;
}

function nearestEnemy(g: Game, a: AP, range: number): AP | undefined {
  let best: AP | undefined;
  let bs = 1e9;
  for (const o of g.players) {
    if (o === a || !o.alive || o.falling) continue;
    const d = Math.hypot(o.x - a.x, o.z - a.z);
    if (d > range) continue;
    const front = ((o.x - a.x) * Math.sin(a.face) + (o.z - a.z) * Math.cos(a.face)) / (d || 1);
    const s = d - front * 0.9;
    if (s < bs) { bs = s; best = o; }
  }
  return best;
}

function knock(g: Game, p: AP, dx: number, dz: number, power: number, stun: number, hop = 0): boolean {
  if (p.shield > 0) return false;
  const d = Math.hypot(dx, dz) || 1;
  p.kx += (dx / d) * power;
  p.kz += (dz / d) * power;
  p.stun = Math.max(p.stun, stun);
  if (hop && p.y <= 0.05) p.vy = hop;
  p.hitAt = g.t;
  return true;
}

function doPunch(g: Game, a: AP, fx: Fx[]) {
  if (a.punchCd > 0) return;
  a.punchCd = 0.9;
  const t = nearestEnemy(g, a, 3.6);
  if (!t) { fx.push({ kind: 'punch', from: a.id }); return; }
  const dx = t.x - a.x;
  const dz = t.z - a.z;
  a.face = Math.atan2(dx, dz);
  if (t.shield > 0) {
    fx.push({ kind: 'punch', from: a.id, to: t.id, blocked: true }, { kind: 'block', id: t.id });
    const d = Math.hypot(dx, dz) || 1;
    a.kx -= (dx / d) * 6;
    a.kz -= (dz / d) * 6;
    return;
  }
  knock(g, t, dx, dz, 15, 0.55, 4);
  const d = Math.hypot(dx, dz) || 1;
  a.kx += (dx / d) * 3.5;
  a.kz += (dz / d) * 3.5;
  fx.push({ kind: 'punch', from: a.id, to: t.id });
  if (g.bomb && g.bomb.holder === a.id) {
    g.bomb.holder = t.id;
    fx.push({ kind: 'bomb_pass', from: a.id, to: t.id });
    feed(g, a, '💣 مرّر القنبلة!');
  }
}

export function chat(g: Game, userId: string, text: string): Fx[] {
  const p = g.players.find(x => x.userId === userId);
  const cmd = parse(text);
  const fx: Fx[] = [];
  if (!p || !cmd || g.phase === 'INTRO') return fx;
  if (cmd === 'where') {
    p.locate = 6;
    fx.push({ kind: 'locate', id: p.id }, { kind: 'sound', sound: 'locate' });
    return fx;
  }
  if (g.phase !== 'ACTIVE' || !p.alive || p.falling || p.cmdCd > 0) return fx;
  p.cmdCd = 0.28;
  p.lastCmd = cmd;
  p.lastCmdAt = g.t;
  if (cmd === 'jump') {
    if (p.y <= 0.05 && p.stun <= 0) { p.vy = 10.5; fx.push({ kind: 'jump', id: p.id }); }
  } else if (cmd === 'punch') {
    doPunch(g, p, fx);
  } else {
    p.mode = cmd;
    p.modeLeft = cmd === 'center' ? 1.7 : 1.0;
  }
  return fx;
}

function lightning(g: Game, t: AP, fx: Fx[]) {
  if (!t.alive || t.falling) return;
  t.shield = 0;
  const d = Math.hypot(t.x, t.z) || 1;
  const sx = d < 1 ? rand(-1, 1) : t.x;
  const sz = d < 1 ? rand(-1, 1) : t.z;
  knock(g, t, sx, sz, 20, 1.2, 7);
  for (const o of g.players) {
    if (o === t || !o.alive || o.falling) continue;
    const dd = Math.hypot(o.x - t.x, o.z - t.z);
    if (dd < 3) knock(g, o, o.x - t.x, o.z - t.z, 11, 0.6, 4);
  }
  fx.push({ kind: 'lightning', id: t.id }, { kind: 'sound', sound: 'thunder' });
}

function revive(g: Game, p: AP, fx: Fx[]) {
  const a = rand(0, Math.PI * 2);
  const r = rand(0, Math.min(5, g.radius - 3));
  Object.assign(p, { alive: true, falling: false, x: Math.cos(a) * r, z: Math.sin(a) * r, y: 0, vx: 0, vy: 0, vz: 0, kx: 0, kz: 0, stun: 0, shield: 6, mode: '', modeLeft: 0, reviveAt: g.t, outAt: 0 });
  fx.push({ kind: 'revive', id: p.id }, { kind: 'sound', sound: 'revive' });
  feed(g, p, '✨ عاد للمعركة!');
}

export function gift(g: Game, ids: string[], coins: number): Fx[] {
  const fx: Fx[] = [];
  if (g.phase !== 'ACTIVE') return fx;
  const want = ids.map(norm).filter(Boolean);
  const p = g.players.find(x => [x.userId, x.username, x.name].some(v => want.includes(norm(v))));
  if (!p) return fx;
  if (!p.alive) {
    if (coins >= 100) revive(g, p, fx);
    return fx;
  }
  if (p.falling) return fx;
  p.shield = coins >= 1000 ? 10 : 15;
  fx.push({ kind: 'shield', id: p.id }, { kind: 'sound', sound: 'shield' });
  feed(g, p, '🌹 درع حماية');
  if (coins >= 1000) {
    const others = alive(g).filter(o => o !== p && !o.falling);
    if (others.length) {
      const t = pick(others);
      lightning(g, t, fx);
      feed(g, p, `⚡ صاعقة على ${t.name}`);
      banner(g, `⚡ صاعقة من ${p.name}`);
    }
  }
  return fx;
}

// ───────── hazards ─────────
function startQuake(g: Game) {
  const pool = alive(g);
  const c = pool.length ? pick(pool) : null;
  const x = (c?.x ?? 0) + rand(-2, 2);
  const z = (c?.z ?? 0) + rand(-2, 2);
  g.quake = { x, z, r: 6.2, left: 2.6, total: 2.6, landed: false, landedT: 0 };
  banner(g, '🪨 ضربة زلزال! اقفز أو ابتعد');
}

function startBall(g: Game) {
  const pool = alive(g);
  const c = pool.length ? pick(pool) : null;
  const a = rand(0, Math.PI * 2);
  const dx = Math.cos(a);
  const dz = Math.sin(a);
  const px = c?.x ?? 0;
  const pz = c?.z ?? 0;
  const dot = px * dx + pz * dz;
  const cx = px - dx * dot;
  const cz = pz - dz * dot;
  const reach = g.radius + 4.5;
  g.ball = { state: 'warn', left: 2.0, x: cx - dx * reach, z: cz - dz * reach, dx, dz, x0: cx - dx * reach, z0: cz - dz * reach, len: reach * 2, travelled: 0, hit: new Set() };
  banner(g, '⚙️ كرة حديدية قادمة! اقفز');
}

function startBomb(g: Game) {
  const pool = alive(g).filter(p => !p.falling);
  if (pool.length < 3) return;
  const h = pick(pool);
  g.bomb = { holder: h.id, left: 6.5, total: 6.5 };
  banner(g, `💣 القنبلة عند ${h.name} — اضرب لتمرّرها`);
}

function startCollapse(g: Game) {
  if (g.bands <= 0) return;
  g.collapse = { k: g.bands - 1, left: 4 };
  banner(g, '⚠️ انهيار الحافة! توجّه للوسط', 3.2);
}

function pickEvent(g: Game) {
  if (g.bands > 0 && !g.collapse && g.t > 20 && g.t - g.lastCollapseAt > 24) return startCollapse(g);
  const opts: ((g: Game) => void)[] = [];
  if (!g.quake) opts.push(startQuake, startQuake);
  if (!g.ball) opts.push(startBall, startBall);
  if (!g.bomb && alive(g).length >= 3) opts.push(startBomb);
  if (!g.collapse && g.bands > 0 && g.t > 14 && g.t - g.lastCollapseAt > 14) opts.push(startCollapse);
  if (opts.length) pick(opts)(g);
}

// ───────── bots ─────────
function botAct(g: Game, p: AP, fx: Fx[]) {
  const r = Math.hypot(p.x, p.z);
  let cmd: Cmd;
  if (r > g.radius - 3.2 && Math.random() < 0.8) cmd = 'center';
  else cmd = pick<Cmd>(['right', 'left', 'front', 'back', 'punch', 'punch', 'jump', 'center']);
  if (g.ball?.state === 'roll' || (g.quake && !g.quake.landed)) if (Math.random() < 0.5) cmd = 'jump';
  p.cmdCd = 0;
  fx.push(...chat(g, p.userId, CMD_LABEL[cmd]));
}

function eliminate(g: Game, p: AP, fx: Fx[]) {
  p.alive = false;
  p.outAt = g.t + (g.outCount++) * 1e-4;
  fx.push({ kind: 'out', id: p.id });
  feed(g, p, '💥 سقط من الجزيرة');
  if (g.bomb?.holder === p.id) g.bomb = null;
}

export function step(g: Game, dt: number): Fx[] {
  const fx: Fx[] = [];
  g.clock += dt;
  if (g.banner && (g.banner.left -= dt) <= 0) g.banner = null;
  for (const p of g.players) {
    if (p.locate > 0) p.locate -= dt;
    if (p.cmdCd > 0) p.cmdCd -= dt;
    if (p.punchCd > 0) p.punchCd -= dt;
  }

  if (g.phase === 'INTRO') {
    if (g.auto && g.clock >= g.introLeft) openLobby(g);
    return fx;
  }
  if (g.phase === 'LOBBY') {
    // players idle in place and breathe
    if (g.auto && g.players.length >= 2) {
      if (g.lobbyLeft === null) g.lobbyLeft = LOBBY_SECONDS;
      g.lobbyLeft -= dt;
      if (g.players.length >= MAX_PLAYERS) g.lobbyLeft = Math.min(g.lobbyLeft, 5);
      if (g.lobbyLeft <= 0) start(g);
    } else if (g.players.length < 2) g.lobbyLeft = null;
    return fx;
  }
  if (g.phase === 'COUNTDOWN') {
    const before = Math.ceil(3 - (g.clock - dt));
    const now = Math.ceil(3 - g.clock);
    if (now !== before && now > 0) fx.push({ kind: 'sound', sound: 'tick' });
    if (g.clock >= 3) {
      setPhase(g, 'ACTIVE');
      g.t = 0;
      g.nextEvent = 6;
      fx.push({ kind: 'sound', sound: 'round' });
      banner(g, '⚔️ ابدأ المعركة!', 1.8);
    }
    return fx;
  }
  if (g.phase === 'WINNER') return fx;

  // ───── ACTIVE ─────
  g.t += dt;
  const list = g.players;

  // events
  g.nextEvent -= dt;
  if (g.nextEvent <= 0) {
    pickEvent(g);
    g.nextEvent = g.t > 60 ? rand(5, 8) : rand(7.5, 11.5);
  }
  if (g.t > 150) {
    g.stormAt -= dt;
    if (g.stormAt <= 0) {
      g.stormAt = 2.6;
      const pool = alive(g).filter(p => !p.falling);
      if (pool.length > 1) { lightning(g, pick(pool), fx); if (!g.banner) banner(g, '⚡ عاصفة الصواعق!'); }
    }
  }

  if (g.quake) {
    const q = g.quake;
    if (!q.landed) {
      q.left -= dt;
      if (q.left <= 0) {
        q.landed = true;
        for (const p of list) {
          if (!p.alive || p.falling || p.y > 0.9) continue;
          const d = Math.hypot(p.x - q.x, p.z - q.z);
          if (d > q.r) continue;
          if (!knock(g, p, p.x - q.x || rand(-1, 1), p.z - q.z || rand(-1, 1), 17 * (1 - (d / q.r) * 0.4), 0.9, 6)) fx.push({ kind: 'block', id: p.id });
        }
        fx.push({ kind: 'quake', x: q.x, z: q.z, r: q.r }, { kind: 'sound', sound: 'quake' });
      }
    } else if ((q.landedT += dt) > 1.4) g.quake = null;
  }

  if (g.ball) {
    const b = g.ball;
    if (b.state === 'warn') {
      b.left -= dt;
      if (b.left <= 0) { b.state = 'roll'; fx.push({ kind: 'sound', sound: 'ball' }); }
    } else {
      const sp = 13;
      b.travelled += sp * dt;
      b.x = b.x0 + b.dx * b.travelled;
      b.z = b.z0 + b.dz * b.travelled;
      for (const p of list) {
        if (!p.alive || p.falling || p.y > 0.9 || b.hit.has(p.id)) continue;
        if (Math.hypot(p.x - b.x, p.z - b.z) > 2.2) continue;
        b.hit.add(p.id);
        const side = (p.x - b.x) * -b.dz + (p.z - b.z) * b.dx >= 0 ? 1 : -1;
        const hitOk = knock(g, p, -b.dz * side + b.dx * 0.5, b.dx * side + b.dz * 0.5, 17, 0.9, 5);
        fx.push(hitOk ? { kind: 'ballhit', id: p.id } : { kind: 'block', id: p.id });
      }
      if (b.travelled > b.len) g.ball = null;
    }
  }

  if (g.bomb) {
    const h = byId(g, g.bomb.holder);
    g.bomb.left -= dt;
    if (!h || !h.alive) g.bomb = null;
    else if (g.bomb.left <= 0) {
      for (const p of list) {
        if (!p.alive || p.falling) continue;
        const d = Math.hypot(p.x - h.x, p.z - h.z);
        if (d > 6) continue;
        const dx = p.x - h.x || rand(-1, 1);
        const dz = p.z - h.z || rand(-1, 1);
        if (!knock(g, p, dx, dz, p === h ? 14 : 18 * (1 - (d / 6) * 0.45), 1.0, 7)) fx.push({ kind: 'block', id: p.id });
      }
      fx.push({ kind: 'bomb_boom', x: h.x, z: h.z }, { kind: 'sound', sound: 'boom' });
      g.bomb = null;
    }
  }

  if (g.collapse) {
    g.collapse.left -= dt;
    if (g.collapse.left <= 0) {
      const k = g.collapse.k;
      g.bands = k;
      g.radius = radiusOf(g.bands);
      g.lastCollapseAt = g.t;
      g.collapse = null;
      fx.push({ kind: 'collapse', k }, { kind: 'sound', sound: 'collapse' });
    }
  }

  // players
  for (const p of list) {
    if (!p.alive) continue;
    if (p.isBot && !p.falling) {
      p.botWait -= dt;
      if (p.botWait <= 0) { p.botWait = rand(0.7, 1.9); botAct(g, p, fx); }
    }
    if (p.shield > 0) p.shield -= dt;
    if (p.stun > 0) p.stun -= dt;

    let tx = 0;
    let tz = 0;
    if (!p.falling && p.stun <= 0 && p.modeLeft > 0) {
      p.modeLeft -= dt;
      switch (p.mode) {
        case 'right': tx = 1; break;
        case 'left': tx = -1; break;
        case 'front': tz = -1; break;
        case 'back': tz = 1; break;
        case 'center': {
          const d = Math.hypot(p.x, p.z);
          if (d > 1.3) { tx = -p.x / d; tz = -p.z / d; }
          break;
        }
        default: break;
      }
    }
    const k = Math.min(1, 10 * dt);
    p.vx += (tx * SPEED - p.vx) * k;
    p.vz += (tz * SPEED - p.vz) * k;
    const decay = Math.exp(-2.3 * dt);
    p.kx *= decay;
    p.kz *= decay;
    p.x += (p.vx + p.kx) * dt;
    p.z += (p.vz + p.kz) * dt;
    p.vy -= GRAV * dt;
    p.y += p.vy * dt;
    if (!p.falling && p.y <= 0) { p.y = 0; p.vy = 0; }
    const sp = Math.hypot(p.vx + p.kx, p.vz + p.kz);
    if (sp > 0.6 && !p.falling) p.face = Math.atan2(p.vx + p.kx, p.vz + p.kz);
    if (!p.falling && p.y <= 0.02 && Math.hypot(p.x, p.z) > g.radius + 0.3) {
      p.falling = true;
      p.mode = '';
      fx.push({ kind: 'sound', sound: 'fall' });
    }
    if (p.falling && p.y < -16) eliminate(g, p, fx);
  }

  // soft body separation
  const live = list.filter(p => p.alive && !p.falling);
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i];
      const b = live[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 1.21 || Math.abs(a.y - b.y) > 1.2) continue;
      const d = Math.sqrt(d2) || 0.001;
      const push = (1.1 - d) / 2;
      const nx = d < 0.01 ? 1 : dx / d;
      const nz = d < 0.01 ? 0 : dz / d;
      a.x -= nx * push; a.z -= nz * push;
      b.x += nx * push; b.z += nz * push;
    }
  }

  // end of round
  const left = alive(g);
  if (left.length <= 1) {
    const w = left[0] || [...list].sort((a, b) => b.outAt - a.outAt)[0];
    if (w) {
      g.winnerId = w.id;
      g.bomb = null; g.ball = null; g.quake = null; g.collapse = null;
      setPhase(g, 'WINNER');
      fx.push({ kind: 'win', id: w.id }, { kind: 'sound', sound: 'win' });
    }
  }
  return fx;
}

/** Winner first, then by elimination time (latest out = better). */
export function ranking(g: Game): AP[] {
  return [...g.players].sort((a, b) => {
    if (a.id === g.winnerId) return -1;
    if (b.id === g.winnerId) return 1;
    return (b.alive ? 1e9 : b.outAt) - (a.alive ? 1e9 : a.outAt);
  });
}

// ───────── host tools ─────────
export function removePlayer(g: Game, id: string) {
  const i = g.players.findIndex(p => p.id === id);
  if (i < 0) return;
  g.players.splice(i, 1);
  if (g.bomb?.holder === id) g.bomb = null;
}

export function manualEvent(g: Game, kind: 'quake' | 'ball' | 'bomb' | 'collapse') {
  if (g.phase !== 'ACTIVE') return;
  if (kind === 'quake' && !g.quake) startQuake(g);
  else if (kind === 'ball' && !g.ball) startBall(g);
  else if (kind === 'bomb' && !g.bomb) startBomb(g);
  else if (kind === 'collapse' && !g.collapse) startCollapse(g);
}
