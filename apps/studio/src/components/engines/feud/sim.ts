import { matchAnswer, parseTeam, type Team } from './match';

export type { Team };
export type Phase = 'INTRO' | 'PLAYING' | 'ROUND_END' | 'MATCH_END';

export const INTRO_SECONDS = 25;
export const ROUND_END_SECONDS = 7;
export const MAX_REVEALS_PER_ROUND = 2;
export const GIFT_MIN_COINS = 1000;
export const MVP_BONUS = 300;
export const WIN_BONUS = 100;

export interface Person {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
}

export interface Member extends Person {
  team: Team;
  score: number;
  reveals: number;
}

export interface Card {
  rank: number;
  title: string;
  emoji: string;
  points: number;
  aliases: string[];
  revealed: boolean;
  by?: Member;
  /** revealed by the end-of-round reveal, no team gets the points */
  auto?: boolean;
}

export type Fx =
  | { t: 'reveal'; card: Card; by: Member; points: number; gift?: boolean }
  | { t: 'strike' }
  | { t: 'join'; member: Member }
  | { t: 'tick' }
  | { t: 'auto'; card: Card }
  | { t: 'roundEnd'; winner: Team | 'TIE' | null }
  | { t: 'matchEnd'; winner: Team | 'TIE' }
  | { t: 'award'; member: Member; points: number };

export interface QuestionInput {
  id: string;
  title: string;
  category?: string;
  timeLimitSeconds?: number;
  answers: { rank: number; title: string; emoji?: string; points: number; aliases: string[] }[];
}

export interface Game {
  phase: Phase;
  clock: number;
  qid: string;
  title: string;
  category: string;
  qIndex: number;
  qTotal: number;
  mult: number;
  cards: Card[];
  timeLeft: number;
  timeTotal: number;
  members: Record<string, Member>;
  red: number;
  blue: number;
  roundRed: number;
  roundBlue: number;
  roundReveals: Record<string, number>;
  strikes: number;
  strikeAt: number;
  lastTickSec: number;
  restQueue: number[];
  restClock: number;
  last?: { card: Card; by: Member; at: number };
  endWinner: Team | 'TIE' | null;
  awarded: boolean;
}

export function createGame(): Game {
  return {
    phase: 'INTRO', clock: 0, qid: '', title: '', category: '', qIndex: 0, qTotal: 1, mult: 1,
    cards: [], timeLeft: 0, timeTotal: 45, members: {}, red: 0, blue: 0, roundRed: 0, roundBlue: 0,
    roundReveals: {}, strikes: 0, strikeAt: -9, lastTickSec: -1, restQueue: [], restClock: 0, endWinner: null, awarded: false,
  };
}

export function resetScores(g: Game) {
  g.red = 0; g.blue = 0; g.members = {}; g.awarded = false;
}

export function startQuestion(g: Game, q: QuestionInput, index: number, total: number) {
  g.qid = q.id;
  g.title = q.title;
  g.category = q.category || '';
  g.qIndex = index;
  g.qTotal = Math.max(1, total);
  g.mult = total >= 3 && index === total - 1 ? 2 : 1;
  g.cards = q.answers.map(a => ({ rank: a.rank, title: a.title, emoji: a.emoji || '✨', points: a.points, aliases: a.aliases || [], revealed: false }));
  g.timeTotal = q.timeLimitSeconds && q.timeLimitSeconds > 10 ? Math.min(q.timeLimitSeconds, 90) : 45;
  g.timeLeft = g.timeTotal;
  g.roundRed = 0; g.roundBlue = 0; g.roundReveals = {}; g.restQueue = []; g.endWinner = null;
  g.strikes = 0; g.lastTickSec = -1; g.last = undefined; g.clock = 0;
  if (g.phase !== 'INTRO') g.phase = 'PLAYING';
}

export function beginPlay(g: Game) {
  if (g.phase === 'INTRO') { g.phase = 'PLAYING'; g.clock = 0; }
}

function count(g: Game, team: Team) {
  return Object.values(g.members).filter(m => m.team === team).length;
}

function enter(g: Game, p: Person, want?: Team | null): { m: Member; joined: boolean } {
  const ex = g.members[p.userId];
  if (ex) {
    ex.displayName = p.displayName || ex.displayName;
    ex.avatarUrl = p.avatarUrl || ex.avatarUrl;
    return { m: ex, joined: false };
  }
  const r = count(g, 'RED'), b = count(g, 'BLUE');
  const team: Team = want || (r === b ? (Math.random() < 0.5 ? 'RED' : 'BLUE') : r < b ? 'RED' : 'BLUE');
  const m: Member = { ...p, team, score: 0, reveals: 0 };
  g.members[p.userId] = m;
  return { m, joined: true };
}

function addPoints(g: Game, m: Member, pts: number) {
  m.score += pts;
  if (m.team === 'RED') { g.red += pts; g.roundRed += pts; } else { g.blue += pts; g.roundBlue += pts; }
}

function reveal(g: Game, card: Card, m: Member, gift = false): Fx[] {
  card.revealed = true;
  card.by = m;
  const pts = card.points * g.mult;
  addPoints(g, m, pts);
  m.reveals++;
  g.roundReveals[m.userId] = (g.roundReveals[m.userId] || 0) + 1;
  g.last = { card, by: m, at: g.clock };
  const fx: Fx[] = [{ t: 'reveal', card, by: m, points: pts, gift }, { t: 'award', member: m, points: pts }];
  if (g.cards.every(c => c.revealed)) fx.push(...endRound(g));
  return fx;
}

export function chat(g: Game, p: Person, text: string): Fx[] {
  text = (text || '').trim();
  if (!text || (g.phase !== 'PLAYING' && g.phase !== 'INTRO')) return [];
  const fx: Fx[] = [];
  const team = parseTeam(text);
  const known = g.members[p.userId];
  if (team) {
    if (!known) { const { m } = enter(g, p, team); fx.push({ t: 'join', member: m }); }
    else if (known.team !== team && known.reveals === 0) { known.team = team; fx.push({ t: 'join', member: known }); }
    return fx;
  }
  if (g.phase !== 'PLAYING') return [];
  const rank = matchAnswer(text, g.cards.map(c => ({ rank: c.rank, title: c.title, aliases: c.aliases, isRevealed: c.revealed })));
  if (rank === null) {
    if (text.split(/\s+/).length <= 4 && g.clock - g.strikeAt > 1.6) { g.strikeAt = g.clock; g.strikes++; fx.push({ t: 'strike' }); }
    return fx;
  }
  const { m, joined } = enter(g, p);
  if (joined) fx.push({ t: 'join', member: m });
  if ((g.roundReveals[m.userId] || 0) >= MAX_REVEALS_PER_ROUND) return fx;
  const card = g.cards.find(c => c.rank === rank)!;
  fx.push(...reveal(g, card, m));
  return fx;
}

/** A gift above 1000 coins reveals the best hidden answer for the sender's team. */
export function gift(g: Game, p: Person, coins: number): Fx[] {
  if (g.phase !== 'PLAYING' || coins <= GIFT_MIN_COINS) return [];
  const card = g.cards.filter(c => !c.revealed).sort((a, b) => a.rank - b.rank)[0];
  if (!card) return [];
  const { m, joined } = enter(g, p);
  const fx: Fx[] = joined ? [{ t: 'join', member: m }] : [];
  fx.push(...reveal(g, card, m, true));
  return fx;
}

/** Host reveal (no team gets points). */
export function hostReveal(g: Game, rank: number): Fx[] {
  const card = g.cards.find(c => c.rank === rank);
  if (!card || card.revealed || g.phase !== 'PLAYING') return [];
  card.revealed = true; card.auto = true;
  const fx: Fx[] = [{ t: 'auto', card }];
  if (g.cards.every(c => c.revealed)) fx.push(...endRound(g));
  return fx;
}

export function hostEnd(g: Game): Fx[] {
  return g.phase === 'PLAYING' ? endRound(g) : [];
}

function endRound(g: Game): Fx[] {
  if (g.phase !== 'PLAYING') return [];
  g.phase = 'ROUND_END';
  g.clock = 0;
  g.restQueue = g.cards.filter(c => !c.revealed).map(c => c.rank);
  g.restClock = 0.7;
  g.endWinner = g.roundRed === g.roundBlue ? (g.roundRed === 0 ? null : 'TIE') : g.roundRed > g.roundBlue ? 'RED' : 'BLUE';
  return [{ t: 'roundEnd', winner: g.endWinner }];
}

export function winnerOf(g: Game): Team | 'TIE' {
  return g.red === g.blue ? 'TIE' : g.red > g.blue ? 'RED' : 'BLUE';
}

export function ranking(g: Game): Member[] {
  return Object.values(g.members).filter(m => m.score > 0).sort((a, b) => b.score - a.score);
}

export function finishMatch(g: Game): Fx[] {
  if (g.phase === 'MATCH_END') return [];
  g.phase = 'MATCH_END';
  g.clock = 0;
  const w = winnerOf(g);
  const fx: Fx[] = [{ t: 'matchEnd', winner: w }];
  if (!g.awarded) {
    g.awarded = true;
    const top = ranking(g)[0];
    if (top) fx.push({ t: 'award', member: top, points: MVP_BONUS });
    if (w !== 'TIE') {
      Object.values(g.members).filter(m => m.team === w && m.score > 0 && m !== top).slice(0, 30)
        .forEach(m => fx.push({ t: 'award', member: m, points: WIN_BONUS }));
    }
  }
  return fx;
}

/** Advance the clock. `autoNext` becomes true when the round summary is over. */
export function step(g: Game, dt: number): { fx: Fx[]; autoNext: boolean } {
  const fx: Fx[] = [];
  let autoNext = false;
  g.clock += dt;
  if (g.phase === 'INTRO') {
    if (g.clock >= INTRO_SECONDS) beginPlay(g);
  } else if (g.phase === 'PLAYING') {
    g.timeLeft = Math.max(0, g.timeLeft - dt);
    const sec = Math.ceil(g.timeLeft);
    if (sec <= 5 && sec > 0 && sec !== g.lastTickSec) { g.lastTickSec = sec; fx.push({ t: 'tick' }); }
    if (g.timeLeft <= 0) fx.push(...endRound(g));
  } else if (g.phase === 'ROUND_END') {
    if (g.restQueue.length) {
      g.restClock -= dt;
      if (g.restClock <= 0) {
        const rank = g.restQueue.shift()!;
        const c = g.cards.find(x => x.rank === rank);
        if (c && !c.revealed) { c.revealed = true; c.auto = true; fx.push({ t: 'auto', card: c }); }
        g.restClock = 0.45;
      }
    } else if (g.clock >= ROUND_END_SECONDS) autoNext = true;
  }
  return { fx, autoNext };
}
