// Which planet day it is and whether it is night, in a given time zone.
// Used by the server and by the static build, so both agree on the day.

export function localParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t).value;
  return { y: get('year'), m: get('month'), d: get('day'), hh: Number(get('hour')), mm: Number(get('minute')) };
}

// e.g. "2026-12-13". A new day starts at changeoverHour, local time.
export function dayKeyFor(date, { timeZone, changeoverHour }) {
  const p = localParts(new Date(date.getTime() - changeoverHour * 3600e3), timeZone);
  return `${p.y}-${p.m}-${p.d}`;
}

export function isNight(date, { timeZone, night }) {
  if (!night || !night.enabled) return false;
  const { hh, mm } = localParts(date, timeZone);
  const now = hh * 60 + mm;
  const toMin = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  const a = toMin(night.start), b = toMin(night.end);
  return a <= b ? now >= a && now < b : now >= a || now < b;
}
