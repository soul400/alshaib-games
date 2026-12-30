import { normalizeAnswer } from '@aep/game-engines';
import { SYNONYM_GROUPS } from './lexicon';

/**
 * Smart answer matching for the survey game.
 * Tolerates dialects («كوفي» = «قهوة»), spellings («قهووووة», «گهوة»), typos, Arabizi («gahwa»),
 * word forms («أمشي» ≈ «المشي») and short keyword answers («السير» → «المشي على السير»).
 */

export interface MatchAnswer {
  rank: number;
  title: string;
  aliases: string[];
  isRevealed: boolean;
}

const MAX_WORDS = 6; // longer chat messages are conversation, not answers

/* ───────────── text helpers ───────────── */

const PERSIAN: Record<string, string> = { 'گ': 'ك', 'ڨ': 'ق', 'چ': 'ج', 'پ': 'ب', 'ڤ': 'ف', 'ڪ': 'ك', 'ک': 'ك', 'ی': 'ي', 'ە': 'ه', 'ھ': 'ه' };

/** Normalised chat text: Arabic normalisation + dialect letters + collapsed repeated letters. */
function norm(s: string): string {
  let t = (s || '').replace(/[گڨچپڤڪکیەھ]/g, c => PERSIAN[c] || c).toLowerCase();
  t = normalizeAnswer(t).trim();
  t = t.replace(/([\u0621-\u064Aa-z])\1{2,}/g, '$1$1'); // قهوووة → قهوة (keeps legit doubles)
  return t;
}

/** Aggressive version: any double letter becomes single (ماما = ما) — used only for the stem tier. */
function squash(s: string): string {
  return s.replace(/([\u0621-\u064Aa-z])\1+/g, '$1');
}

const STOP = new Set(['في', 'من', 'على', 'عن', 'الى', 'مع', 'هذا', 'هذه', 'ذا', 'ذي', 'ما', 'لا', 'يا', 'هو', 'هي', 'كل', 'بس', 'اي', 'ايش', 'وش', 'شي', 'شيء', 'اكيد', 'يعني', 'زي', 'مثل', 'كان', 'انا', 'انت', 'احد', 'اللي', 'الي', 'او', 'ثم', 'لو', 'عند', 'بعد', 'قبل', 'حق', 'عشان', 'علشان', 'ليش', 'كيف', 'هل', 'ان', 'انه', 'قد', 'مو', 'مب', 'ليس', 'غير', 'جدا', 'مره', 'واجد', 'وايد', 'هاي', 'هذي', 'ذاك', 'تلك', 'نعم', 'اه', 'اها', 'ايوه', 'اوه', 'والله', 'ياخي', 'يخي']);

/** Pure chat chatter (greetings, praise, filler): such messages only count on an exact answer, never fuzzily. */
const CHATTER = new Set(['سلام', 'عليكم', 'مرحبا', 'هلا', 'اهلا', 'صباح', 'مساء', 'خير', 'نور', 'حلو', 'جميل', 'روعه', 'تمام', 'ممتاز', 'زين', 'طيب', 'الله', 'يعطيك', 'عافيه', 'يسلمو', 'تسلم', 'شكرا', 'مبروك', 'سوال', 'جواب', 'مين', 'فاز', 'ادري', 'يا', 'شباب', 'بنات', 'هههه', 'ههه', 'لايك', 'اشتركوا', 'فولو', 'تحيا', 'شايب', 'مسن', 'حياك', 'يارب', 'ان', 'شاء', 'ماشاءالله', 'ماشاء', 'سبحان', 'الحمدلله', 'حمدلله', 'استغفرالله', 'خلاص', 'ايوا', 'ايوه', 'لا', 'نعم', 'اكيد', 'طبعا', 'صح', 'غلط', 'كذب', 'اصلا', 'بالتوفيق', 'فريق', 'احمر', 'ازرق', 'الاحمر', 'الازرق']);

/** Light Arabic stemmer: strips common prefixes/suffixes while keeping ≥3 letters. */
function stem(w: string): string {
  let t = w;
  if (t.length >= 5 && /^[وبلفك]/.test(t)) t = t.slice(1);
  if (t.length >= 4 && /^[اتين]/.test(t)) t = t.slice(1);
  for (const suf of ['ات', 'ون', 'ين', 'ان', 'ها', 'هم', 'نا', 'ه', 'ي', 'ك']) {
    if (t.length - suf.length >= 3 && t.endsWith(suf)) { t = t.slice(0, -suf.length); break; }
  }
  return squash(t);
}

/** Phonetic fold: letters that Arabic dialects swap with each other. */
function phon(s: string): string {
  return squash(s.replace(/[قگ]/g, 'ك').replace(/[ثص]/g, 'س').replace(/[ذزض]/g, 'د').replace(/ط/g, 'ت').replace(/[جي]/g, 'ج').replace(/[اوءىه]/g, ''));
}

const AR_BY_LATIN: Array<[string, string]> = [['kh', 'خ'], ['sh', 'ش'], ['th', 'ث'], ['gh', 'غ'], ['ch', 'ش'], ['ph', 'ف'], ['3', 'ع'], ['7', 'ح'], ['5', 'خ'], ['9', 'س'], ['6', 'ت'], ['b', 'ب'], ['t', 'ت'], ['j', 'ج'], ['g', 'ك'], ['d', 'د'], ['r', 'ر'], ['z', 'د'], ['s', 'س'], ['f', 'ف'], ['q', 'ك'], ['k', 'ك'], ['l', 'ل'], ['m', 'م'], ['n', 'ن'], ['p', 'ب'], ['v', 'ف'], ['c', 'ك'], ['x', 'كس']];

/** Arabizi / English word → consonant skeleton comparable with phon() of an Arabic word. */
function latinSkeleton(w: string): string {
  let s = w.toLowerCase();
  let out = '';
  for (let i = 0; i < s.length; ) {
    const two = AR_BY_LATIN.find(([k]) => k.length === 2 && s.startsWith(k, i));
    if (two) { out += two[1]; i += 2; continue; }
    const one = AR_BY_LATIN.find(([k]) => k.length === 1 && s[i] === k);
    if (one) out += one[1];
    i++;
  }
  return phon(out);
}

/** Damerau–Levenshtein (adjacent swaps count as one edit) with a cut-off. */
function lev(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const n = a.length, m = b.length;
  let pp: number[] = [];
  let p = Array.from({ length: m + 1 }, (_, j) => j);
  for (let i = 1; i <= n; i++) {
    const c = [i];
    let rowMin = i;
    for (let j = 1; j <= m; j++) {
      let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, pp[j - 2] + 1);
      c.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    pp = p;
    p = c;
  }
  return p[m];
}

/* ───────────── dialect lexicon ───────────── */

let LEX: Map<string, number> | null = null;

function lexicon(): Map<string, number> {
  if (LEX) return LEX;
  const m = new Map<string, number>();
  SYNONYM_GROUPS.forEach((group, gi) => {
    const seen = new Set<string>();
    for (const w of group) {
      const k = norm(w);
      if (k.length < 2 || seen.has(k)) continue;
      seen.add(k);
      const prev = m.get(k);
      // a word that belongs to two different meanings is ambiguous → never used as a synonym
      if (prev === undefined) m.set(k, gi);
      else if (prev !== gi) m.set(k, -1);
    }
  });
  LEX = m;
  return m;
}

/** Meaning-groups found in a token list (words and 2–3 word phrases). */
function groupsOf(tokens: string[]): Set<number> {
  const lex = lexicon();
  const out = new Set<number>();
  for (let i = 0; i < tokens.length; i++) {
    for (let len = 1; len <= 3 && i + len <= tokens.length; len++) {
      const key = tokens.slice(i, i + len).join(' ');
      const g = lex.get(key);
      if (g !== undefined && g >= 0) out.add(g);
      else if (len === 1) {
        const g2 = lex.get(stem(key));
        if (g2 !== undefined && g2 >= 0) out.add(g2);
      }
    }
  }
  return out;
}

/* ───────────── scoring ───────────── */

interface Profile {
  text: string;
  tokens: string[];
  stems: string[];
  groups: Set<number>;
  phon: string;
}

export function profile(raw: string): Profile | null {
  const text = norm(raw);
  if (text.length < 2) return null;
  const tokens = text.split(/\s+/).filter(Boolean);
  if (!tokens.length) return null;
  const stems = tokens.map(stem);
  return { text, tokens, stems, groups: groupsOf(tokens), phon: phon(text.replace(/\s+/g, '')) };
}

function containsSeq(hay: string[], needle: string[]): boolean {
  if (!needle.length) return false;
  for (let i = 0; i + needle.length <= hay.length; i++) {
    let ok = true;
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) { ok = false; break; }
    if (ok) return true;
  }
  return false;
}

const isLatin = (s: string) => /^[a-z0-9]+$/.test(s);

/** Score of the viewer message against one alias: 3 exact, 2.5 word-form, 2 phrase/synonym, 1 typo, 0.5 sound-alike. */
export function scoreAlias(c: Profile, a: Profile): number {
  if (c.text === a.text) return 3;
  if (squash(c.text) === squash(a.text)) return 3;
  if (c.tokens.every(t => CHATTER.has(t) || STOP.has(t))) return 0;
  if (c.stems.join(' ') === a.stems.join(' ')) return 2.5;
  // alias appears as whole words inside the message («أكيد قهوة» → قهوة)
  if (a.tokens.join('').length >= 3 && containsSeq(c.tokens, a.tokens)) return 2;
  if (a.stems.join('').length >= 4 && containsSeq(c.stems, a.stems)) return 2;
  // same meaning in another dialect
  if (a.groups.size && c.groups.size) {
    for (const g of c.groups) if (a.groups.has(g)) return 2;
  }
  // a typo
  const al = a.text.replace(/\s+/g, ''), cl = c.text.replace(/\s+/g, '');
  if (al.length >= 5 && cl.length >= 4) {
    const max = al.length >= 8 ? 2 : 1;
    // short words: only a same-length slip (swapped / wrong letter) and never in the first letter
    const ok = (t: string) => {
      if (al.length >= 8) return lev(t, al, max) <= max;
      return t[0] === al[0] && (t.length === al.length || (al.length >= 6 && Math.abs(t.length - al.length) === 1)) && lev(t, al, 1) <= 1;
    };
    if (a.tokens.length === 1) {
      for (const t of c.tokens) if (t.length >= 4 && ok(t)) return 1;
    }
    if (ok(cl)) return 1;
  }
  // sounds alike (dialect letter swaps, Arabizi)
  if (a.phon.length >= 3 && c.tokens.length <= 3) {
    if (a.phon.length >= 4 && c.phon === a.phon && cl.length >= 5) return 0.5;
    for (const t of c.tokens) {
      if (a.phon.length >= 4 && isLatin(t) && t.length >= 4 && latinSkeleton(t) === a.phon) return 0.5;
      if (a.tokens.length === 1 && al.length >= 4 && t.length >= 4 && t[0] === al[0] && phon(t) === a.phon) return 0.5;
    }
  }
  return 0;
}

/** Returns the rank of the best matching hidden answer, or null. */
export function matchAnswer(text: string, answers: MatchAnswer[]): number | null {
  if (!text || !/[\u0600-\u06FFa-zA-Z0-9]/.test(text)) return null;
  const cand = profile(text);
  if (!cand || cand.tokens.length > MAX_WORDS) return null;

  const profs = answers.map(ans => {
    const list = [ans.title, ...(ans.aliases || [])].map(profile).filter((p): p is Profile => !!p);
    return { ans, list };
  });

  // unique-keyword index: a content word that appears in only one answer of this question identifies it
  const owners = new Map<string, Set<number>>();
  for (const { ans, list } of profs) {
    for (const p of list) for (const s of p.stems) {
      if (s.length < 4 || STOP.has(s)) continue;
      if (!owners.has(s)) owners.set(s, new Set());
      owners.get(s)!.add(ans.rank);
    }
  }
  const keyScore = new Map<number, number>();
  for (const s of cand.stems) {
    if (s.length < 4 || STOP.has(s) || CHATTER.has(s)) continue;
    const o = owners.get(s);
    if (o && o.size === 1) keyScore.set([...o][0], 1.5);
  }

  let best: { rank: number; score: number } | null = null;
  for (const { ans, list } of profs) {
    if (ans.isRevealed) continue;
    let s = keyScore.get(ans.rank) || 0;
    for (const p of list) {
      if (s === 3) break;
      s = Math.max(s, scoreAlias(cand, p));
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
