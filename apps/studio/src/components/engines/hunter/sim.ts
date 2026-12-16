/** Hunter Roulette rules: wheel picks a hunter, the hunter fires a revolver with a real magazine. */
import { normalizeAnswer } from '@aep/game-engines';

export type Phase = 'INTRO' | 'REGISTER' | 'CHARGE' | 'SPIN' | 'PICK' | 'SHOT' | 'RESULT' | 'WINNER';
export type HSound = 'join' | 'tick' | 'spin' | 'chosen' | 'cock' | 'live' | 'blank' | 'shield' | 'revive' | 'win' | 'error' | 'power' | 'skip';
export type Outcome = 'live' | 'blank' | 'shield' | 'selfLive' | 'selfBlank';

export type Fx =
  | { kind: 'chosen'; hunter: string }
  | { kind: 'aim'; hunter: string; target: string | 'self' }
  | { kind: 'shot'; outcome: Outcome; hunter: string; target: string }
  | { kind: 'revive'; player: string }
  | { kind: 'reload' }
  | { kind: 'power'; player: string }
  | { kind: 'sound'; sound: HSound };

export interface HPlayer {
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
  survived: number;
  lastCmd: number;
  picks: number;
}

export interface Game {
  phase: Phase;
  clock: number;
  auto: boolean;
  introLeft: number;
  lobbyLeft: number | null;
  players: HPlayer[];
  removed: HPlayer[];
  hunterId: string | null;
  lastHunter: string | null;
  targetId: string | null; // 'self' allowed
  selfShot: boolean;
  mag: { slots: boolean[]; idx: number; used: Outcome[] };
  wheel: { ids: string[]; index: number; to: number; dur: number } | null;
  charge: number;
  pickLeft: number;
  idleLeft: number;
  hunterSeen: boolean;
  botWait: number;
  slotLive: boolean;
  out: string[];
  winnerId: string | null;
  round: number;
  outcome: Outcome | null;
  feed: { id: number; text: string }[];
  feedId: number;
}

export const MAX_PLAYERS = 40;
export const INTRO_SECONDS = 30;
export const LOBBY_SECONDS = 40;
export const CHARGE_SECONDS = 4;
export const PICK_SECONDS = 50;
export const IDLE_SECONDS = 20;
export const SHOT_SECONDS = 3.6;
export const RESULT_SECONDS = 3.4;
export const WINNER_SECONDS = 14;
export const MAG_SIZE = 6;
export const MAG_LIVE = 4;
export const POINTS = [500, 250, 120];
export const SURVIVALS_FOR_REVIVE = 3;
const COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#06b6d4', '#3b82f6', '#a855f7', '#ec4899', '#84cc16', '#f97316', '#14b8a6', '#6366f1', '#e11d48'];

const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
export const alive = (g: Game) => g.players.filter(p => p.alive);
export const byId = (g: Game, id: string | null | undefined) => g.players.find(p => p.id === id);
export const ranking = (g: Game) => {
  const w = byId(g, g.winnerId);
  return [w, ...[...g.out].reverse().map(id => byId(g, id))].filter(Boolean) as HPlayer[];
};

function newMag(): Game['mag'] {
  const slots = Array.from({ length: MAG_SIZE }, (_, i) => i < MAG_LIVE);
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  return { slots, idx: 0, used: [] };
}

export function createGame(phase: Phase = 'INTRO'): Game {
  return {
    phase, clock: 0, auto: true, introLeft: INTRO_SECONDS, lobbyLeft: null, players: [], removed: [],
    hunterId: null, lastHunter: null, targetId: null, selfShot: false, mag: newMag(), wheel: null, charge: 0,
    pickLeft: 0, idleLeft: 0, hunterSeen: false, botWait: 0, slotLive: false, out: [], winnerId: null, round: 0,
    outcome: null, feed: [], feedId: 1,
  };
}

function log(g: Game, text: string) {
  g.feed = [{ id: g.feedId++, text }, ...g.feed].slice(0, 6);
}
function setPhase(g: Game, phase: Phase) {
  g.phase = phase;
  g.clock = 0;
}

export function openRegistration(g: Game) {
  if (g.phase === 'INTRO') setPhase(g, 'REGISTER');
}
export function showIntro(g: Game) {
  if (g.phase === 'REGISTER') {
    setPhase(g, 'INTRO');
    g.introLeft = INTRO_SECONDS;
  }
}

export function join(g: Game, u: { userId: string; username: string; displayName?: string; avatarUrl?: string }, isBot = false): boolean {
  if (g.phase !== 'REGISTER' || g.players.length >= MAX_PLAYERS) return false;
  const userId = String(u.userId || u.username);
  if (g.players.some(p => p.userId === userId) || g.removed.some(p => p.userId === userId)) return false;
  const number = g.players.length + 1;
  g.players.push({
    id: `h${number}-${userId}`, userId, username: u.username || userId, name: u.displayName || u.username || `لاعب ${number}`,
    avatarUrl: u.avatarUrl || '', number, color: COLORS[(number - 1) % COLORS.length], slot: number - 1,
    alive: true, isBot, shield: 0, survived: 0, lastCmd: 0, picks: 0,
  });
  return true;
}

export function start(g: Game): boolean {
  if (g.phase !== 'REGISTER' || g.players.length < 2) return false;
  g.lobbyLeft = null;
  startWheel(g);
  return true;
}

function toWinner(g: Game, fx?: Fx[]) {
  g.winnerId = alive(g)[0]?.id ?? null;
  g.hunterId = g.targetId = null;
  setPhase(g, 'WINNER');
  fx?.push({ kind: 'sound', sound: 'win' });
}

function startWheel(g: Game) {
  const living = alive(g);
  if (living.length <= 1) return toWinner(g);
  g.round++;
  let pool = living.filter(p => p.id !== g.lastHunter);
  if (!pool.length) pool = living;
  const min = Math.min(...pool.map(p => p.picks));
  const weighted: HPlayer[] = [];
  pool.forEach(p => {
    const w = p.picks === min ? 4 : Math.max(1, 4 - (p.picks - min));
    for (let i = 0; i < w; i++) weighted.push(p);
  });
  const hunter = pick(weighted);
  g.hunterId = hunter.id;
  g.targetId = null;
  g.outcome = null;
  const ids = living.map(p => p.id);
  g.wheel = { ids, index: ids.indexOf(hunter.id), to: 0, dur: 0 };
  g.charge = 0;
  setPhase(g, 'CHARGE');
}

function beginSpin(g: Game) {
  const w = g.wheel!;
  const sa = 360 / w.ids.length;
  const jitter = (Math.random() - 0.5) * sa * 0.7;
  w.to = 360 * (4 + Math.round(g.charge * 5)) + (360 - (w.index + 0.5) * sa) + jitter;
  w.dur = 4.2 + g.charge * 2.2;
  setPhase(g, 'SPIN');
}

export const wheelAngle = (g: Game) => {
  if (!g.wheel || g.phase === 'CHARGE') return 0;
  const t = Math.min(1, g.clock / (g.wheel.dur || 1));
  return g.wheel.to * (1 - Math.pow(1 - t, 4));
};

function beginPick(g: Game, fx: Fx[]) {
  const h = byId(g, g.hunterId)!;
  h.picks++;
  g.lastHunter = h.id;
  g.pickLeft = PICK_SECONDS;
  g.idleLeft = IDLE_SECONDS;
  g.hunterSeen = false;
  g.botWait = 3 + Math.random() * 3;
  setPhase(g, 'PICK');
  fx.push({ kind: 'chosen', hunter: h.id }, { kind: 'sound', sound: 'chosen' });
  log(g, `🎯 الصياد: ${h.name}`);
}

function aim(g: Game, target: string | 'self', fx: Fx[]) {
  g.targetId = target;
  g.selfShot = target === 'self';
  g.slotLive = g.mag.slots[g.mag.idx];
  setPhase(g, 'SHOT');
  fx.push({ kind: 'aim', hunter: g.hunterId!, target }, { kind: 'sound', sound: 'cock' });
}

function randomTarget(g: Game) {
  return pick(alive(g).filter(p => p.id !== g.hunterId));
}

function resolve(g: Game, fx: Fx[]) {
  const hunter = byId(g, g.hunterId)!;
  const live = g.slotLive;
  let outcome: Outcome;
  let victim = '';
  if (g.selfShot) {
    victim = hunter.id;
    if (live) {
      outcome = 'selfLive';
      hunter.alive = false;
      g.out.push(hunter.id);
      log(g, `💥 ${hunter.name} أطلق على نفسه وخرج`);
    } else {
      outcome = 'selfBlank';
      hunter.shield++;
      log(g, `😮‍💨 ${hunter.name} نجا وحصل على درع`);
    }
  } else {
    const t = byId(g, g.targetId)!;
    victim = t.id;
    if (live) {
      if (t.shield > 0) {
        t.shield--;
        outcome = 'shield';
        log(g, `🛡️ درع ${t.name} صدّ الرصاصة`);
      } else {
        outcome = 'live';
        t.alive = false;
        g.out.push(t.id);
        log(g, `💥 ${hunter.name} أصاب ${t.name}`);
      }
    } else {
      outcome = 'blank';
      t.shield++;
      t.survived++;
      log(g, `💨 فارغة! نجا ${t.name} وأخذ درعاً`);
      if (t.survived >= SURVIVALS_FOR_REVIVE) {
        t.survived = 0;
        const dead = g.out.map(id => byId(g, id)).filter((p): p is HPlayer => !!p);
        if (dead.length) {
          const back = pick(dead);
          back.alive = true;
          g.out = g.out.filter(id => id !== back.id);
          fx.push({ kind: 'revive', player: back.id }, { kind: 'sound', sound: 'revive' });
          log(g, `✨ ${t.name} نجا 3 مرات وأحيا ${back.name}`);
        }
      }
    }
  }
  g.outcome = outcome;
  g.mag.used.push(outcome);
  g.mag.idx++;
  fx.push({ kind: 'shot', outcome, hunter: hunter.id, target: victim });
  fx.push({ kind: 'sound', sound: outcome === 'live' || outcome === 'selfLive' ? 'live' : outcome === 'shield' ? 'shield' : 'blank' });
  if (g.mag.idx >= MAG_SIZE) {
    g.mag = newMag();
    fx.push({ kind: 'reload' });
    log(g, '🔄 إعادة تعبئة المسدس');
  }
  setPhase(g, 'RESULT');
}

const digits = (s: string) => s.replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));

function parseTarget(g: Game, text: string, hunter: HPlayer): string | null {
  const raw = digits(text.trim()).replace(/^[@＠#]/, '');
  const n = normalizeAnswer(raw);
  if (['انا', 'نفسي', 'me', 'self'].includes(n)) return 'self';
  const living = alive(g).filter(p => p.id !== hunter.id);
  let t: HPlayer | undefined;
  const num = raw.match(/^(?:رقم\s*)?(\d+)$/);
  if (num) t = living.find(p => p.number === Number(num[1]));
  if (!t && n.length >= 2) {
    t = living.find(p => normalizeAnswer(p.name) === n || normalizeAnswer(p.username) === n);
    if (!t) t = living.find(p => normalizeAnswer(p.name).includes(n) || normalizeAnswer(p.username).includes(n));
  }
  return t?.id ?? null;
}

/** A chat message while the hunter is choosing. */
export function chat(g: Game, userId: string, text: string): Fx[] {
  if (g.phase !== 'PICK') return [];
  const hunter = byId(g, g.hunterId);
  if (!hunter || hunter.userId !== userId) return [];
  g.hunterSeen = true;
  const now = Date.now();
  if (now - hunter.lastCmd < 600) return [];
  hunter.lastCmd = now;
  const target = parseTarget(g, text, hunter);
  if (!target) return [{ kind: 'sound', sound: 'error' }];
  const fx: Fx[] = [];
  aim(g, target, fx);
  return fx;
}

/** The host clicks a victim, or the hunter's own gun. */
export function hostPick(g: Game, target: string | 'self'): Fx[] {
  if (g.phase !== 'PICK') return [];
  if (target !== 'self' && (!byId(g, target)?.alive || target === g.hunterId)) return [];
  const fx: Fx[] = [];
  aim(g, target, fx);
  return fx;
}

export function like(g: Game, count: number) {
  if (g.phase === 'CHARGE') g.charge = Math.min(1, g.charge + count / 120);
}

export const GIFT_MIN_COINS = 1000;

/** Only a gift worth more than 1000 coins gives a shield. */
export function gift(g: Game, userId: string, coins: number): Fx[] {
  if (!(coins > GIFT_MIN_COINS)) return [];
  if (g.phase === 'REGISTER' || g.phase === 'INTRO' || g.phase === 'WINNER') return [];
  const living = alive(g);
  if (!living.length) return [];
  const p = living.find(x => x.userId === userId) || pick(living);
  p.shield++;
  log(g, `🎁 ${p.name} حصل على درع 🛡️`);
  return [{ kind: 'power', player: p.id }, { kind: 'sound', sound: 'power' }];
}

/** Host removes a player who has left the live. */
export function removePlayer(g: Game, id: string): boolean {
  const p = byId(g, id);
  if (!p || g.phase === 'WINNER') return false;
  if (g.phase === 'REGISTER') {
    g.players = g.players.filter(x => x.id !== id);
    g.players.forEach((x, i) => { x.number = i + 1; x.slot = i; });
    return true;
  }
  const wasActive = [g.hunterId, g.targetId].includes(id);
  p.alive = false;
  g.out = g.out.filter(x => x !== id);
  g.players = g.players.filter(x => x.id !== id);
  g.removed.push(p);
  log(g, `🚫 تم حذف ${p.name}`);
  if (alive(g).length <= 1) {
    toWinner(g);
  } else if (wasActive && ['CHARGE', 'SPIN', 'PICK', 'SHOT'].includes(g.phase)) {
    startWheel(g);
  } else if (g.phase === 'CHARGE' || g.phase === 'SPIN') {
    startWheel(g);
  }
  return true;
}

export function restorePlayer(g: Game, id: string): boolean {
  const p = g.removed.find(x => x.id === id);
  if (!p || g.phase === 'WINNER') return false;
  g.removed = g.removed.filter(x => x.id !== id);
  p.alive = true;
  g.players.push(p);
  return true;
}

export function step(g: Game, dt: number): Fx[] {
  const fx: Fx[] = [];
  g.clock += dt;
  switch (g.phase) {
    case 'INTRO':
      g.introLeft -= dt;
      if (g.auto && g.introLeft <= 0) openRegistration(g);
      break;
    case 'REGISTER':
      if (!g.auto) g.lobbyLeft = null;
      else if (g.players.length >= 2) {
        if (g.lobbyLeft === null) g.lobbyLeft = LOBBY_SECONDS;
        if ((g.lobbyLeft -= dt) <= 0) start(g);
      }
      break;
    case 'CHARGE':
      if (g.clock >= CHARGE_SECONDS) beginSpin(g);
      break;
    case 'SPIN':
      if (g.clock >= g.wheel!.dur) beginPick(g, fx);
      break;
    case 'PICK': {
      const hunter = byId(g, g.hunterId);
      if (!hunter || !hunter.alive) return (startWheel(g), fx);
      g.pickLeft -= dt;
      if (hunter.isBot) {
        if ((g.botWait -= dt) <= 0) aim(g, Math.random() < 0.08 ? 'self' : randomTarget(g).id, fx);
      } else {
        if (!g.hunterSeen && (g.idleLeft -= dt) <= 0) {
          log(g, `⏭️ تخطي الصياد ${hunter.name} (غائب)`);
          fx.push({ kind: 'sound', sound: 'skip' });
          startWheel(g);
        } else if (g.pickLeft <= 0) {
          log(g, '⏱️ انتهى الوقت — ضحية عشوائية');
          aim(g, randomTarget(g).id, fx);
        }
      }
      break;
    }
    case 'SHOT':
      if (g.clock >= SHOT_SECONDS) resolve(g, fx);
      break;
    case 'RESULT':
      if (g.clock >= RESULT_SECONDS) startWheel(g);
      break;
    default:
      break;
  }
  return fx;
}
