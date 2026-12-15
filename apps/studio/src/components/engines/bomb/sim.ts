/** Bomb Pass simulation: pure state + rules. Rendering lives in scene3d.ts, the HUD in BombPassView.tsx. */
import { getBombDurationForRound, normalizeAnswer } from '@aep/game-engines';

export type Phase = 'INTRO' | 'LOBBY' | 'COUNTDOWN' | 'ACTIVE' | 'EXPLODING' | 'WINNER';
export type BombSound = 'join' | 'tick' | 'danger' | 'pass' | 'impact' | 'boom' | 'shield' | 'fake' | 'freeze' | 'round' | 'win' | 'error' | 'chaos' | 'power';

export type Fx =
  | { kind: 'pass'; bomb: number; from: string; to: string; swap?: boolean }
  | { kind: 'boom'; bomb: number; victim: string }
  | { kind: 'fizzle'; bomb: number; holder: string }
  | { kind: 'shield'; player: string }
  | { kind: 'freeze'; player: string }
  | { kind: 'power'; player: string; power: Power }
  | { kind: 'chaos'; name: ChaosName }
  | { kind: 'spawn'; bomb: number }
  | { kind: 'likes' }
  | { kind: 'crowd' }
  | { kind: 'tick'; danger: boolean; bomb: number }
  | { kind: 'sound'; sound: BombSound };

export type Power = 'shield' | 'freeze' | 'swap';
export type ChaosName = 'DOUBLE' | 'REVERSE' | 'RANDOM' | 'SPEED';

export const CHAOS_TEXT: Record<ChaosName, string> = {
  DOUBLE: '💣💣 قنبلتان! من يحمل الاثنتين ينفجر',
  REVERSE: '🔄 عكس الاتجاه! القنبلة رجعت لمن مرّرها',
  RANDOM: '🎲 تبديل عشوائي! القنبلة قفزت لشخص آخر',
  SPEED: '⚡ تسارع! الفتيل يحترق بضعف السرعة',
};

export interface BPlayer {
  id: string;
  userId: string;
  username: string;
  name: string;
  avatarUrl: string;
  number: number;
  color: string;
  slot: number;
  alive: boolean;
  isBot: boolean;
  shield: number;
  freeze: number;
  swap: number;
  passes: number;
  lastCmd: number;
  botWait: number;
}

export interface BBomb {
  id: number;
  holder: string;
  prev: string | null;
  fuse: number;
  total: number;
  fake: boolean;
  beat: number;
  slowed: number;
  voted: boolean;
  speed: number;
}

export interface Game {
  phase: Phase;
  clock: number;
  auto: boolean;
  introLeft: number;
  lobbyLeft: number | null;
  players: BPlayer[];
  bombs: BBomb[];
  round: number;
  winnerId: string | null;
  out: string[]; // eliminated, first to last
  event: { name: ChaosName; at: number; fired: boolean } | null;
  banner: { text: string; left: number } | null;
  feed: { id: number; text: string }[];
  fakeChance: number;
  chaos: boolean;
  likes: number;
  votes: Set<string>;
  lastVictim: string | null;
  victimName: string;
  fizzled: boolean;
  nextBomb: number;
  feedId: number;
}

export const MAX_PLAYERS = 24;
export const INTRO_SECONDS = 30;
export const LOBBY_SECONDS = 40;
export const WINNER_SECONDS = 14;
export const EXPLODE_SECONDS = 3.6;
export const POINTS = [500, 250, 120];
const LIKES_PER_SECOND = 40;
const VOTES_NEEDED = 5;
const COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#06b6d4', '#3b82f6', '#a855f7', '#ec4899', '#84cc16', '#f97316', '#14b8a6', '#6366f1', '#e11d48'];

export function createGame(phase: Phase = 'INTRO'): Game {
  return {
    phase, clock: 0, auto: true, introLeft: INTRO_SECONDS, lobbyLeft: null,
    players: [], bombs: [], round: 0, winnerId: null, out: [], event: null, banner: null, feed: [],
    fakeChance: 0.12, chaos: true, likes: 0, votes: new Set(), lastVictim: null, victimName: '', fizzled: false,
    nextBomb: 1, feedId: 1,
  };
}

const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
export const alive = (g: Game) => g.players.filter(p => p.alive);
export const byId = (g: Game, id: string | null | undefined) => g.players.find(p => p.id === id);
export const ranking = (g: Game) => {
  const w = byId(g, g.winnerId);
  return [w, ...[...g.out].reverse().map(id => byId(g, id))].filter(Boolean) as BPlayer[];
};

function log(g: Game, text: string) {
  g.feed = [{ id: g.feedId++, text }, ...g.feed].slice(0, 6);
}

function setPhase(g: Game, phase: Phase) {
  g.phase = phase;
  g.clock = 0;
}

export function openLobby(g: Game) {
  if (g.phase === 'INTRO') {
    setPhase(g, 'LOBBY');
    g.lobbyLeft = null;
  }
}

export function showIntro(g: Game) {
  if (g.phase === 'LOBBY') {
    setPhase(g, 'INTRO');
    g.introLeft = INTRO_SECONDS;
  }
}

export function join(g: Game, u: { userId: string; username: string; displayName?: string; avatarUrl?: string }, isBot = false): boolean {
  if (g.phase !== 'LOBBY' || g.players.length >= MAX_PLAYERS) return false;
  const userId = String(u.userId || u.username);
  if (g.players.some(p => p.userId === userId)) return false;
  const number = g.players.length + 1;
  g.players.push({
    id: `p${number}-${userId}`, userId, username: u.username || userId, name: u.displayName || u.username || `لاعب ${number}`,
    avatarUrl: u.avatarUrl || '', number, color: COLORS[(number - 1) % COLORS.length], slot: number - 1,
    alive: true, isBot, shield: 0, freeze: 0, swap: 0, passes: 0, lastCmd: 0, botWait: 0,
  });
  return true;
}

export function start(g: Game): boolean {
  if (g.phase !== 'LOBBY' || g.players.length < 2) return false;
  setPhase(g, 'COUNTDOWN');
  g.lobbyLeft = null;
  return true;
}

function newBomb(g: Game, holder: string, fake: boolean, fuseOverride?: number): BBomb {
  const total = fuseOverride ?? getBombDurationForRound(alive(g).length, 'NORMAL');
  return { id: g.nextBomb++, holder, prev: null, fuse: total, total, fake, beat: 0, slowed: 0, voted: false, speed: 1 };
}

function beginRound(g: Game, fx: Fx[]) {
  const pool = alive(g);
  const candidates = pool.filter(p => p.id !== g.lastVictim);
  const holder = pick(candidates.length ? candidates : pool);
  g.round++;
  g.votes.clear();
  g.bombs = [newBomb(g, holder.id, pool.length > 2 && Math.random() < g.fakeChance)];
  g.event = null;
  g.fizzled = false;
  holder.botWait = 1 + Math.random() * 1.6;
  setPhase(g, 'ACTIVE');
  fx.push({ kind: 'sound', sound: 'round' });
  if (g.chaos && pool.length >= 3 && Math.random() < (pool.length <= 4 ? 0.6 : 0.3)) {
    const options: ChaosName[] = ['REVERSE', 'RANDOM', 'SPEED'];
    if (pool.length >= 4) options.push('DOUBLE', 'DOUBLE');
    const name = pick(options);
    g.event = { name, at: name === 'DOUBLE' ? 0.05 : 0.3 + Math.random() * 0.3, fired: false };
  }
}

function otherAlive(g: Game, notId: string) {
  const heldElsewhere = new Set(g.bombs.map(b => b.holder));
  const free = alive(g).filter(p => p.id !== notId && !heldElsewhere.has(p.id));
  return pick(free.length ? free : alive(g).filter(p => p.id !== notId));
}

function pass(g: Game, bomb: BBomb, to: BPlayer, fx: Fx[], swap = false) {
  const from = byId(g, bomb.holder)!;
  bomb.prev = from.id;
  bomb.holder = to.id;
  from.passes++;
  to.botWait = 0.8 + Math.random() * 1.8;
  if (swap && to.shield > 0) {
    from.shield += to.shield;
    to.shield = 0;
    log(g, `🔀 ${from.name} سرق درع ${to.name}`);
  }
  fx.push({ kind: 'pass', bomb: bomb.id, from: from.id, to: to.id, swap });
  fx.push({ kind: 'sound', sound: 'pass' });
  // two bombs in one pair of hands: instant blast
  if (g.bombs.filter(b => b.holder === to.id).length >= 2) {
    bomb.fuse = 0;
    bomb.fake = false;
    log(g, `💥 ${to.name} استلم القنبلتين!`);
  }
}

function finishRound(g: Game, fx: Fx[], victim: BPlayer | null) {
  g.bombs = [];
  g.event = null;
  g.lastVictim = victim?.id ?? null;
  g.victimName = victim?.name ?? '';
  setPhase(g, 'EXPLODING');
  // survivors sometimes find a power-up
  alive(g).forEach(p => {
    if (p.id === victim?.id || Math.random() > 0.3) return;
    const power: Power = pick(['shield', 'shield', 'freeze', 'swap']);
    p[power]++;
    fx.push({ kind: 'power', player: p.id, power });
  });
}

function explode(g: Game, bomb: BBomb, fx: Fx[]) {
  const holder = byId(g, bomb.holder)!;
  if (bomb.fake) {
    g.fizzled = true;
    fx.push({ kind: 'fizzle', bomb: bomb.id, holder: holder.id }, { kind: 'sound', sound: 'fake' });
    log(g, `😏 قنبلة وهمية! نجا ${holder.name}`);
    finishRound(g, fx, null);
    return;
  }
  if (holder.shield > 0) {
    holder.shield--;
    fx.push({ kind: 'shield', player: holder.id }, { kind: 'sound', sound: 'shield' });
    log(g, `🛡️ درع ${holder.name} صدّ الانفجار!`);
    const to = otherAlive(g, holder.id);
    bomb.fuse = bomb.total = 4;
    bomb.beat = 0;
    bomb.slowed = 0;
    pass(g, bomb, to, fx);
    return;
  }
  holder.alive = false;
  g.out.push(holder.id);
  fx.push({ kind: 'boom', bomb: bomb.id, victim: holder.id }, { kind: 'sound', sound: 'boom' });
  log(g, `💥 انفجرت القنبلة في ${holder.name}`);
  finishRound(g, fx, holder);
}

const FREEZE = ['تجميد', 'وقف', 'freeze', 'stop', 'جليد'];
const SHIELD = ['درع', 'shield', 'حمايه', 'حماية'];
const BOOM = ['فجر', 'فجّر', 'boom'];

const digits = (s: string) => s.replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));

function findTarget(g: Game, query: string, self: BPlayer): { target?: BPlayer; error?: string } {
  const q = digits(query).replace(/^[@＠#]/, '').replace(/^(تمرير|مرر|pass|رقم)\s*/i, '').trim();
  if (!q) return { error: 'حدد اللاعب' };
  const living = alive(g);
  let t: BPlayer | undefined;
  if (/^\d+$/.test(q)) t = living.find(p => p.number === Number(q));
  if (!t) {
    const nq = normalizeAnswer(q);
    t = living.find(p => normalizeAnswer(p.name) === nq || normalizeAnswer(p.username) === nq);
    if (!t && nq.length >= 2) t = living.find(p => normalizeAnswer(p.name).includes(nq) || normalizeAnswer(p.username).includes(nq));
  }
  if (!t) return { error: 'لاعب غير موجود' };
  if (t.id === self.id) return { error: 'لا تمرّرها لنفسك!' };
  return { target: t };
}

/** A chat message while a round is running. Returns effects for sounds and visuals. */
export function chat(g: Game, userId: string, text: string): Fx[] {
  const fx: Fx[] = [];
  if (g.phase !== 'ACTIVE') return fx;
  const raw = text.trim();
  const lower = raw.toLowerCase();
  const player = g.players.find(p => p.userId === userId);

  if (BOOM.includes(lower) || BOOM.includes(normalizeAnswer(raw))) {
    g.votes.add(userId);
    if (g.votes.size >= VOTES_NEEDED) {
      const b = g.bombs.find(x => !x.voted);
      if (b) {
        b.voted = true;
        b.fuse = Math.max(0.8, b.fuse - 2);
        fx.push({ kind: 'crowd' });
        log(g, '🔥 الجمهور سرّع القنبلة!');
      }
    }
    return fx;
  }
  if (!player || !player.alive) return fx;
  const bomb = g.bombs.find(b => b.holder === player.id);
  if (!bomb) return fx;
  const now = Date.now();
  if (now - player.lastCmd < 700) return fx;
  player.lastCmd = now;

  if (FREEZE.includes(lower) || FREEZE.includes(normalizeAnswer(raw))) {
    if (player.freeze <= 0) return [{ kind: 'sound', sound: 'error' }];
    player.freeze--;
    bomb.fuse += 3.5;
    bomb.total = Math.max(bomb.total, bomb.fuse);
    fx.push({ kind: 'freeze', player: player.id }, { kind: 'sound', sound: 'freeze' });
    log(g, `❄️ ${player.name} جمّد الوقت`);
    return fx;
  }
  if (SHIELD.includes(lower) || SHIELD.includes(normalizeAnswer(raw))) {
    return [{ kind: 'sound', sound: player.shield > 0 ? 'shield' : 'error' }];
  }
  const isSwap = /^(بدل|swap)\s+/i.test(raw);
  if (isSwap && player.swap <= 0) return [{ kind: 'sound', sound: 'error' }];
  const { target } = findTarget(g, isSwap ? raw.replace(/^(بدل|swap)\s+/i, '') : raw, player);
  if (!target) return [{ kind: 'sound', sound: 'error' }];
  if (isSwap) player.swap--;
  pass(g, bomb, target, fx, isSwap);
  log(g, `🧨 ${player.name} ← ${target.name}`);
  return fx;
}

export function like(g: Game, count: number): Fx[] {
  if (g.phase !== 'ACTIVE') return [];
  g.likes += count;
  const fx: Fx[] = [];
  while (g.likes >= LIKES_PER_SECOND) {
    g.likes -= LIKES_PER_SECOND;
    const b = g.bombs.find(x => x.slowed < 3);
    if (!b) break;
    b.slowed++;
    b.fuse += 1;
    fx.push({ kind: 'likes' });
  }
  return fx;
}

export function gift(g: Game, userId: string): Fx[] {
  if (g.phase !== 'ACTIVE' && g.phase !== 'LOBBY') return [];
  const living = alive(g);
  if (!living.length) return [];
  const own = living.find(p => p.userId === userId);
  const p = own || pick(living);
  const power: Power = pick(['shield', 'shield', 'freeze', 'swap']);
  p[power]++;
  log(g, `🎁 ${p.name} حصل على ${power === 'shield' ? 'درع 🛡️' : power === 'freeze' ? 'تجميد ❄️' : 'تبديل 🔀'}`);
  return [{ kind: 'power', player: p.id, power }, { kind: 'sound', sound: 'power' }];
}

function fireChaos(g: Game, fx: Fx[]) {
  const ev = g.event!;
  ev.fired = true;
  const bomb = g.bombs[0];
  const holder = byId(g, bomb.holder)!;
  if (ev.name === 'DOUBLE') {
    const other = otherAlive(g, holder.id);
    const b2 = newBomb(g, other.id, false, bomb.total + 1);
    other.botWait = 1 + Math.random();
    g.bombs.push(b2);
    fx.push({ kind: 'spawn', bomb: b2.id });
  } else if (ev.name === 'REVERSE') {
    const back = byId(g, bomb.prev);
    if (back && back.alive) pass(g, bomb, back, fx);
    else pass(g, bomb, otherAlive(g, holder.id), fx);
  } else if (ev.name === 'RANDOM') {
    pass(g, bomb, otherAlive(g, holder.id), fx);
  } else {
    g.bombs.forEach(b => (b.speed = 2));
  }
  g.banner = { text: CHAOS_TEXT[ev.name], left: 3.2 };
  fx.push({ kind: 'chaos', name: ev.name }, { kind: 'sound', sound: 'chaos' });
}

export function step(g: Game, dt: number): Fx[] {
  const fx: Fx[] = [];
  const prevClock = g.clock;
  g.clock += dt;
  if (g.banner && (g.banner.left -= dt) <= 0) g.banner = null;

  switch (g.phase) {
    case 'INTRO':
      g.introLeft -= dt;
      if (g.auto && g.introLeft <= 0) openLobby(g);
      break;
    case 'LOBBY':
      if (!g.auto) g.lobbyLeft = null;
      else if (g.players.length >= 2) {
        if (g.lobbyLeft === null) g.lobbyLeft = LOBBY_SECONDS;
        if ((g.lobbyLeft -= dt) <= 0) start(g);
      }
      break;
    case 'COUNTDOWN':
      if (Math.floor(g.clock) !== Math.floor(prevClock)) fx.push({ kind: 'sound', sound: 'tick' });
      if (g.clock >= 3) beginRound(g, fx);
      break;
    case 'ACTIVE': {
      for (const b of [...g.bombs]) {
        if (g.phase !== 'ACTIVE') break;
        b.fuse -= dt * b.speed;
        const ratio = Math.max(0, b.fuse / b.total);
        const interval = 0.2 + 0.8 * ratio;
        b.beat -= dt;
        if (b.beat <= 0) {
          b.beat = interval;
          fx.push({ kind: 'tick', danger: b.fuse < 3, bomb: b.id });
        }
        const holder = byId(g, b.holder)!;
        if (holder.isBot && (holder.botWait -= dt) <= 0 && b.fuse > 0.4) {
          const t = otherAlive(g, holder.id);
          if (t) {
            if (holder.freeze > 0 && b.fuse < 2.5) {
              holder.freeze--;
              b.fuse += 3.5;
              fx.push({ kind: 'freeze', player: holder.id }, { kind: 'sound', sound: 'freeze' });
            }
            pass(g, b, t, fx);
          }
        }
      }
      if (g.event && !g.event.fired && g.bombs[0]) {
        const b = g.bombs[0];
        if ((b.total - b.fuse) / b.total >= g.event.at) fireChaos(g, fx);
      }
      const gone = g.bombs.find(b => b.fuse <= 0);
      if (gone) explode(g, gone, fx);
      break;
    }
    case 'EXPLODING':
      if (g.clock >= EXPLODE_SECONDS) {
        const living = alive(g);
        if (living.length <= 1) {
          g.winnerId = living[0]?.id ?? null;
          setPhase(g, 'WINNER');
          fx.push({ kind: 'sound', sound: 'win' });
        } else beginRound(g, fx);
      }
      break;
    default:
      break;
  }
  return fx;
}
