import { normalizeAnswer } from '@aep/game-engines';

/** Smart answer matching for the survey game: dialect/spelling tolerant, e.g. «كوفي» = «قهوة». */

export interface MatchAnswer {
  rank: number;
  title: string;
  aliases: string[];
  isRevealed: boolean;
}

const MAX_WORDS = 6; // longer chat messages are conversation, not answers

function lev(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    for (let j = 0; j <= b.length; j++) prev[j] = cur[j];
  }
  return prev[b.length];
}

function norm(s: string): string {
  return normalizeAnswer(s || '').trim();
}

/** Score of one candidate against one alias: 3 exact, 2 whole-word phrase, 1 close spelling, 0 none. */
function scoreAlias(candTokens: string[], cand: string, alias: string): number {
  const a = norm(alias);
  if (a.length < 2) return 0;
  if (cand === a) return 3;
  const aTokens = a.split(/\s+/).filter(Boolean);
  if (aTokens.length === 0) return 0;
  // alias appears as whole words inside the message («أكيد قهوة» → قهوة)
  for (let i = 0; i + aTokens.length <= candTokens.length; i++) {
    let ok = true;
    for (let j = 0; j < aTokens.length; j++) if (candTokens[i + j] !== aTokens[j]) { ok = false; break; }
    if (ok) return 2;
  }
  // a typo in a single long word
  if (aTokens.length === 1 && a.length >= 5) {
    const max = a.length >= 8 ? 2 : 1;
    for (const t of candTokens) if (t.length >= 4 && lev(t, a, max) <= max) return 1;
  }
  // same typo tolerance for the whole text of a short phrase
  if (aTokens.length > 1 && a.length >= 8 && lev(cand, a, 2) <= 2) return 1;
  return 0;
}

/** Returns the rank of the best matching hidden answer, or null. */
export function matchAnswer(text: string, answers: MatchAnswer[]): number | null {
  if (!text || !/[\u0600-\u06FFa-zA-Z0-9]/.test(text)) return null;
  const cand = norm(text);
  if (!cand) return null;
  const candTokens = cand.split(/\s+/).filter(Boolean);
  if (candTokens.length === 0 || candTokens.length > MAX_WORDS) return null;
  let best: { rank: number; score: number } | null = null;
  for (const ans of answers) {
    if (ans.isRevealed) continue;
    let s = scoreAlias(candTokens, cand, ans.title);
    for (const al of ans.aliases) {
      if (s === 3) break;
      s = Math.max(s, scoreAlias(candTokens, cand, al));
    }
    if (s > 0 && (!best || s > best.score || (s === best.score && ans.rank < best.rank))) best = { rank: ans.rank, score: s };
  }
  return best ? best.rank : null;
}

export type Team = 'RED' | 'BLUE';

const RED_WORDS = ['احمر', 'الاحمر', 'فريق الاحمر', 'الفريق الاحمر', 'red', 'حمر', 'احمر فريق'];
const BLUE_WORDS = ['ازرق', 'الازرق', 'فريق الازرق', 'الفريق الازرق', 'blue', 'زرق', 'ازرق فريق'];

/** «أحمر» / «ازرق» typed in chat → the team the viewer wants to join. */
export function parseTeam(text: string): Team | null {
  const cand = norm(text);
  if (!cand || cand.split(/\s+/).length > 3) return null;
  if (RED_WORDS.some(w => norm(w) === cand)) return 'RED';
  if (BLUE_WORDS.some(w => norm(w) === cand)) return 'BLUE';
  return null;
}
