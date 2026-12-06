// Key(조) 계산 도우미 — 반음 이조, 도수 이름, 키의 기본 코드(Ⅰ~ⅵ)
// 예: transposeKey('G', 2) → 'A'   transposeKey('Bb', 2) → 'C'
const NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const BASES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const mod = (n) => ((n % 12) + 12) % 12;

export const KEYS = [
  'C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B',
  'Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm',
];

export const INTERVALS = ['같은 키', '단2도', '장2도', '단3도', '장3도', '완전4도', '증4도', '완전5도', '단6도', '장6도', '단7도', '장7도'];

/** 'G', 'Bb', 'Am' → { pc, minor, flat } (읽을 수 없으면 null) */
export function parseKey(key) {
  const m = /^([A-Ga-g])([#b]?)(m(?:in)?)?$/.exec(String(key ?? '').trim());
  if (!m) return null;
  const base = BASES[m[1].toUpperCase()];
  const pc = mod(base + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0));
  return { pc, minor: Boolean(m[3]), flat: m[2] === 'b' };
}

export function keyName(pc, { flat = false, minor = false } = {}) {
  return (flat ? NAMES_FLAT : NAMES_SHARP)[mod(pc)] + (minor ? 'm' : '');
}

/** 키를 반음만큼 옮긴다. flat 을 주면 ♭ 표기(예: Db)를 쓴다 */
export function transposeKey(key, semis, opts = {}) {
  const p = parseKey(key);
  if (!p) return key;
  return keyName(p.pc + semis, { flat: opts.flat ?? p.flat, minor: p.minor });
}

/** 두 키 사이 반음 차(0~11) */
export function semitoneDiff(from, to) {
  const a = parseKey(from); const b = parseKey(to);
  if (!a || !b) return 0;
  return mod(b.pc - a.pc);
}

/** 반음 차를 도수 이름으로 (예: 2 → 장2도) */
export function intervalName(semis) {
  return INTERVALS[mod(semis)];
}

/** "G → A (+2, 장2도)" 같은 설명 */
export function keyChangeLabel(original, current) {
  if (!original || !current) return '';
  const o = parseKey(original); const c = parseKey(current);
  if (!o || !c) return '';
  const d = mod(c.pc - o.pc);
  if (d === 0) return `${original} 그대로`;
  return `${original} → ${current} (${d > 6 ? `-${12 - d}` : `+${d}`}반음, ${intervalName(d)})`;
}

/** 이 키에서 많이 쓰는 코드 6개 (장조 Ⅰ ⅱ ⅲ Ⅳ Ⅴ ⅵ / 단조 ⅰ Ⅲ ⅳ ⅴ Ⅵ Ⅶ) */
export function chordSet(key) {
  const p = parseKey(key);
  if (!p) return [];
  const flat = p.flat || ['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb'].includes(String(key).replace(/m$/, ''));
  const name = (semi, minor) => keyName(p.pc + semi, { flat, minor });
  if (p.minor) {
    return [
      { deg: 'ⅰ', chord: name(0, true) }, { deg: 'Ⅲ', chord: name(3) }, { deg: 'ⅳ', chord: name(5, true) },
      { deg: 'ⅴ', chord: name(7, true) }, { deg: 'Ⅵ', chord: name(8) }, { deg: 'Ⅶ', chord: name(10) },
    ];
  }
  return [
    { deg: 'Ⅰ', chord: name(0) }, { deg: 'ⅱ', chord: name(2, true) }, { deg: 'ⅲ', chord: name(4, true) },
    { deg: 'Ⅳ', chord: name(5) }, { deg: 'Ⅴ', chord: name(7) }, { deg: 'ⅵ', chord: name(9, true) },
  ];
}

/** 다음/이전 반음 키 (조 선택기의 ▲▼) */
export function stepKey(key, step) {
  const p = parseKey(key);
  if (!p) return key;
  return keyName(p.pc + step, { flat: p.flat, minor: p.minor });
}
