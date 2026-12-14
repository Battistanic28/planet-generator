// Generated planet names: 2-3 syllables stitched together, with flavour by type.

const SETS = {
  soft: {
    start: ['a', 'e', 'i', 'o', 'u', 'el', 'ar', 've', 'lo', 'mi', 'sa', 'na', 'li', 'ta', 'ny', 'sy', 'qua', 'ise', 'ora', 'tha', 'mae', 'ila', 'wen', 'ri', 'ce', 'fa', 'ho', 'lu'],
    mid: ['la', 'ri', 'ne', 'va', 'mi', 'lo', 'sa', 'ra', 'li', 'no', 'ae', 'ya', 'ma', 'le'],
    end: ['a', 'ia', 'ea', 'is', 'el', 'en', 'on', 'ys', 'ara', 'ine', 'ora', 'elle', 'una', 'il', 'ae', 'ith'],
  },
  neutral: {
    start: ['ka', 've', 'lo', 'tha', 'mi', 'zor', 'el', 'ar', 'sy', 'dra', 'ny', 'or', 'va', 'te', 'ri', 'ul', 'ce', 'bra', 'fen', 'ho', 'ix', 'ju', 'ky', 'mor', 'nev', 'os', 'pra', 'sel', 'tor', 'ura', 'xan', 'yl', 'zel', 'cal', 'dun', 'gal'],
    mid: ['la', 'ri', 'do', 'ne', 'va', 'ra', 'mi', 'lo', 'sa', 'ke', 'ru', 'ta', 've', 'no', 'ga', 'tu'],
    end: ['ra', 'n', 'th', 'on', 'ia', 'us', 'ar', 'is', 'ex', 'um', 'or', 'yx', 'ane', 'ix', 'os', 'ur', 'ion', 'ax', 'en', 'eth'],
  },
  harsh: {
    start: ['kr', 'gr', 'dr', 'vr', 'zh', 'kh', 'tor', 'mor', 'brak', 'gul', 'dak', 'vor', 'zar', 'skor', 'thra', 'ug', 'ash', 'ob', 'kul', 'gor', 'rax', 'drul', 'xer', 'ka'],
    mid: ['a', 'o', 'u', 'ak', 'or', 'ug', 'ra', 'ka', 'zu', 'do', 'ma'],
    end: ['ax', 'ok', 'oth', 'uk', 'ar', 'ix', 'og', 'um', 'ash', 'or', 'ek', 'us', 'ath', 'rax', 'yx'],
  },
};

const BLOCKLIST = /(kill|dead|die|nazi|anus|rape|cum|fag|sex|piss|shit|fuk|fuc|cock|dick|tit|ass)/i;
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

function looksOk(name) {
  if (name.length < 4 || name.length > 10) return false;
  if (/[^aeiouy]{3}/i.test(name)) return false; // awkward consonant clusters
  if (/[aeiou]{3}/i.test(name)) return false;
  if (/(.)\1\1/i.test(name)) return false;
  if (BLOCKLIST.test(name)) return false;
  return true;
}

export function makePlanetName(rng, style = 'neutral', { designation = true } = {}) {
  const set = SETS[style] || SETS.neutral;
  for (let attempt = 0; attempt < 50; attempt++) {
    let name = rng.pick(set.start);
    if (rng.chance(0.55)) name += rng.pick(set.mid);
    name += rng.pick(set.end);
    if (looksOk(name)) {
      const suffix = designation && rng.chance(0.55) ? ` ${rng.pick(ROMAN)}` : '';
      return name[0].toUpperCase() + name.slice(1) + suffix;
    }
  }
  return 'Nameless';
}
