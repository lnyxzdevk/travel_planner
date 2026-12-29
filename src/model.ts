// 여행 데이터 모양과 순수 계산. 화면·저장 방식과 무관해서 테스트로 바로 확인함
export const SNAP = 15, MIN_DUR = 15, H = 52;

export type Cat = { id: string; name: string; c: string };
export const CATS: Cat[] = [
  { id: 'move', name: '이동', c: '#2f6bff' },
  { id: 'see', name: '관광', c: '#12a150' },
  { id: 'food', name: '식사', c: '#ff8a00' },
  { id: 'stay', name: '숙소', c: '#8b5cf6' },
  { id: 'shop', name: '쇼핑', c: '#e5367a' },
  { id: 'etc', name: '기타', c: '#6b7280' },
];
export const CCATS: Cat[] = [
  { id: 'air', name: '항공', c: '#0ea5e9' },
  { id: 'stay', name: '숙소', c: '#8b5cf6' },
  { id: 'car', name: '렌터카·교통', c: '#0d9488' },
  { id: 'ins', name: '보험', c: '#4f46e5' },
  { id: 'etc', name: '기타', c: '#6b7280' },
];
export const BARCATS = [...CCATS, ...CATS.filter(k => !CCATS.some(x => x.id === k.id))];
const COST2EV: Record<string, string> = { air: 'move', car: 'move', tour: 'see', ins: 'etc' };
const EV2CC: Record<string, string> = { move: 'car', see: 'etc', food: 'etc', shop: 'etc' };
export const WD = '일월화수목금토';

// 현지 통화. rate는 unit 단위당 원화
export const LOCAL = {
  JPY: { name: '엔', sym: '¥', unit: 100, dec: 0 },
  CNY: { name: '위안', sym: 'CN¥', unit: 1, dec: 2 },
  TWD: { name: '대만달러', sym: 'NT$', unit: 1, dec: 0 },
  HKD: { name: '홍콩달러', sym: 'HK$', unit: 1, dec: 2 },
  THB: { name: '바트', sym: '฿', unit: 1, dec: 2 },
  VND: { name: '동', sym: '₫', unit: 100, dec: 0 },
  SGD: { name: '싱가포르달러', sym: 'S$', unit: 1, dec: 2 },
  EUR: { name: '유로', sym: '€', unit: 1, dec: 2 },
  GBP: { name: '파운드', sym: '£', unit: 1, dec: 2 },
  USD: { name: '달러', sym: '$', unit: 1, dec: 2 },
} as const;
export type Local = keyof typeof LOCAL;
export type Cur = Local | 'KRW';

export type Ev = { id: string; day: number; start: number; end: number; title: string; place: string; cat: string; memo: string };
export type Cost = {
  id: string; name: string; cat: string; autoCat: boolean; cur: Cur; day: number;
  ev?: string; autoName: boolean; paid?: true; amount: number;
};
export type Check = { id: string; text: string; done: boolean };
export type CheckKey = 'prep' | 'want';
export type Trip = {
  title: string; start: string; days: number; events: Ev[]; costs: Cost[];
  cur: Local; rate: number; checks: Record<CheckKey, Check[]>;
};

export const catOf = (id: string) => CATS.find(c => c.id === id) || CATS[5];
export const catsFor = (d: number) => (d < 0 ? CCATS : CATS);
export function fixCat(c: Cost) {
  if (!catsFor(c.day).some(k => k.id === c.cat)) c.cat = c.day < 0 ? EV2CC[c.cat] || 'etc' : COST2EV[c.cat] || 'etc';
}
export const costCatC = (c: Cost) => { const l = catsFor(c.day); return l.find(k => k.id === c.cat) || l.find(k => k.id === 'etc')!; };

export const won = (n: number) => Math.round(n).toLocaleString('ko-KR') + '원';
export const curList = (k: Local): Cur[] => ['KRW', k];
export const normCur = (c: unknown, k: Local): Cur => (curList(k).includes(c as Cur) ? (c as Cur) : 'KRW');
export const curDec = (cu: Cur) => (cu === 'KRW' ? 0 : LOCAL[cu].dec);
export const curName = (cu: Cur) => (cu === 'KRW' ? '₩ 원' : LOCAL[cu].sym + ' ' + LOCAL[cu].name);
// 환율이 비어 있으면(0) 원화 환산에서 빠짐
export const toKRW = (t: Trip, c: Cost) => (c.cur === 'KRW' ? c.amount : (c.amount * t.rate) / LOCAL[c.cur].unit);
export const fmtCur = (cu: Cur, n: number) =>
  cu === 'KRW' ? won(n) : LOCAL[cu].sym + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? LOCAL[cu].dec : 0, maximumFractionDigits: LOCAL[cu].dec });
export const fmtAmt = (c: Cost) => fmtCur(c.cur, c.amount);
export const roundAmt = (v: number, cu: Cur) => { const p = 10 ** curDec(cu); return Math.round(v * p) / p; };
export function parseAmt(str: string, cu: Cur) {
  let t = String(str); const dec = curDec(cu);
  if (dec) { t = t.replace(/[^\d.]/g, ''); const i = t.indexOf('.'); if (i >= 0) t = t.slice(0, i + 1) + t.slice(i + 1).replace(/\./g, '').slice(0, dec); }
  else t = t.replace(/[^\d]/g, '');
  return Math.min(1e11, roundAmt(Number(t) || 0, cu));
}
export const convText = (t: Trip, c?: Cost | null) => (c && c.cur !== 'KRW' && c.amount && t.rate ? '≈ ' + won(toKRW(t, c)) : '');

export const clampInt = (v: unknown, a: number, b: number) => { let n = Math.round(Number(v)); if (!isFinite(n)) n = a; return Math.min(b, Math.max(a, n)); };
export const pad = (n: number) => String(n).padStart(2, '0');
export const fmtISO = (d: Date) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const parseISO = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const hm = (m: number) => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
// end는 1440을 넘으면 다음날로 이어짐(최대 2880)
export const endText = (m: number) => (m > 1440 ? '다음날 ' + hm(m - 1440) : hm(m));
export const endVal = (ev: Ev) => hm(ev.end > 1440 ? ev.end - 1440 : ev.end);
export const snap = (m: number) => Math.round(m / SNAP) * SNAP;
export const floorSnap = (m: number) => Math.floor(m / SNAP) * SNAP;
export const newId = () => 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const mdw = (d: Date) => d.getMonth() + 1 + '월 ' + d.getDate() + '일 (' + WD[d.getDay()] + ')';
export const dayDate = (t: Trip, i: number) => { const d = parseISO(t.start); d.setDate(d.getDate() + i); return d; };
export function todayIndex(t: Trip) {
  const n = new Date(); const a = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  return Math.round((a.getTime() - parseISO(t.start).getTime()) / 864e5);
}
export function rangeText(t: Trip) {
  const a = dayDate(t, 0), b = dayDate(t, t.days - 1);
  const f = (d: Date) => d.getMonth() + 1 + '월 ' + d.getDate() + '일';
  return t.days > 1 ? f(a) + ' – ' + (a.getMonth() === b.getMonth() ? b.getDate() + '일' : f(b)) : f(a);
}
export const linkedCost = (t: Trip, id: string) => t.costs.find(c => c.ev === id);
export const costDay = (t: Trip, c: Cost) => (c.day >= t.days ? t.days - 1 : c.day);

export function defaultState(): Trip {
  return { title: '새 여행', start: fmtISO(new Date()), days: 3, events: [], costs: [], cur: 'JPY', rate: 0, checks: { prep: [], want: [] } };
}

// 파일·앱에서 읽은 값은 믿지 않고 모양과 범위를 맞춤
export function normalize(d: any): Trip {
  const s = defaultState();
  if (!d || typeof d !== 'object') return s;
  if (typeof d.title === 'string') s.title = d.title.slice(0, 40);
  if (typeof d.start === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.start)) s.start = d.start;
  if (Number.isInteger(d.days) && d.days >= 1 && d.days <= 21) s.days = d.days;
  if (Array.isArray(d.events)) s.events = d.events.filter((e: any) => e && typeof e.id === 'string').map((e: any) => {
    const o: Ev = {
      id: e.id.slice(0, 40), day: clampInt(e.day, 0, 20), start: clampInt(e.start, 0, 1440 - MIN_DUR), end: clampInt(e.end, MIN_DUR, 2880),
      title: String(e.title || '').slice(0, 60), place: String(e.place || '').slice(0, 60), cat: catOf(e.cat).id, memo: String(e.memo || '').slice(0, 500),
    };
    if (o.end <= o.start) o.end = Math.min(2880, o.start + 60);
    return o;
  });
  if (typeof d.cur === 'string' && d.cur in LOCAL) s.cur = d.cur as Local;
  // 옛 파일의 달러 비용은 usdRate로 원화로 바꿈
  const ur = typeof d.usdRate === 'number' && d.usdRate > 0 && d.usdRate < 100000 ? d.usdRate : NaN;
  if (Array.isArray(d.costs)) s.costs = d.costs
    .map((c: any) => (c && c.cur === 'USD' && s.cur !== 'USD' ? { ...c, cur: 'KRW', amount: Math.round((Number(c.amount) || 0) * ur) } : c))
    .filter((c: any) => c && typeof c.id === 'string')
    .map((c: any) => {
      const cur = normCur(c.cur, s.cur);
      const o: Cost = {
        id: c.id.slice(0, 40), name: String(c.name || '').slice(0, 60), cat: BARCATS.some(k => k.id === c.cat) ? c.cat : 'etc', autoCat: c.autoCat !== false,
        cur, day: clampInt(c.day == null ? -1 : c.day, -1, 20),
        ev: typeof c.ev === 'string' ? c.ev.slice(0, 40) : undefined, autoName: c.autoName === true, paid: c.paid === true || undefined,
        amount: Math.max(0, Math.min(1e11, roundAmt(Number(c.amount) || 0, cur))),
      };
      return o;
    });
  if (typeof d.rate === 'number' && isFinite(d.rate) && d.rate > 0 && d.rate < 100000) s.rate = Math.round(d.rate * 100) / 100;
  s.costs.forEach(fixCat);
  if (d.checks && typeof d.checks === 'object') for (const k of ['prep', 'want'] as const) if (Array.isArray(d.checks[k]))
    s.checks[k] = d.checks[k].filter((x: any) => x && typeof x.id === 'string').slice(0, 300)
      .map((x: any) => ({ id: x.id.slice(0, 40), text: String(x.text || '').slice(0, 80), done: x.done === true }));
  return s;
}

// 일정에 연결된 비용의 날짜·이름·분류를 일정에 맞춤. 상태를 바꿀 때마다 부름
export function syncLinked(t: Trip) {
  for (const c of t.costs) {
    if (!c.ev) continue;
    const ev = t.events.find(e => e.id === c.ev);
    if (!ev) { delete c.ev; c.autoName = false; continue; }
    c.day = ev.day;
    if (c.autoName) c.name = ev.title || '새 일정';
    if (c.autoCat !== false) c.cat = ev.cat;
    fixCat(c);
  }
}

// 겹치는 일정을 나란히 놓을 칸 번호(col)와 칸 수(n)
export function layoutDay<T extends { id: string; start: number; end: number }>(evs: T[]) {
  evs = evs.slice().sort((a, b) => a.start - b.start || b.end - a.end);
  const pos: Record<string, { col: number; n: number }> = {};
  let cl: T[] = [], end = -1; const clusters: T[][] = [];
  for (const e of evs) { if (cl.length && e.start >= end) { clusters.push(cl); cl = []; } cl.push(e); end = Math.max(end, e.end); }
  if (cl.length) clusters.push(cl);
  for (const c of clusters) {
    const ends: number[] = [];
    for (const e of c) { let k = ends.findIndex(x => x <= e.start); if (k < 0) { k = ends.length; ends.push(e.end); } else ends[k] = e.end; pos[e.id] = { col: k, n: 0 }; }
    for (const e of c) pos[e.id].n = ends.length;
  }
  return pos;
}

// "9:30", "0930", "오후 3시", "3pm" 같은 입력을 분으로. 못 읽으면 null
export function parseTimeText(str: string, isEnd: boolean): number | null {
  let t = String(str).trim().replace(/\s+/g, '');
  if (!t) return null;
  let pm: boolean | null = null;
  if (/^(오후|pm|PM|p)/.test(t)) { pm = true; t = t.replace(/^(오후|pm|PM|p)/, ''); }
  else if (/^(오전|am|AM|a)/.test(t)) { pm = false; t = t.replace(/^(오전|am|AM|a)/, ''); }
  if (/(pm|PM)$/.test(t)) { pm = true; t = t.replace(/(pm|PM)$/, ''); } else if (/(am|AM)$/.test(t)) { pm = false; t = t.replace(/(am|AM)$/, ''); }
  t = t.replace(/시반$/, ':30').replace(/시/g, ':').replace(/분$/, '').replace(/[.\-h]/g, ':').replace(/:$/, '');
  let h: number, m: number;
  if (t.includes(':')) { const [a, b] = t.split(':'); if (!/^\d{1,2}$/.test(a) || !/^\d{0,2}$/.test(b)) return null; h = +a; m = b ? +b : 0; }
  else if (/^\d{1,2}$/.test(t)) { h = +t; m = 0; }
  else if (/^\d{3}$/.test(t)) { h = +t[0]; m = +t.slice(1); }
  else if (/^\d{4}$/.test(t)) { h = +t.slice(0, 2); m = +t.slice(2); }
  else return null;
  if (pm === true && h < 12) h += 12;
  if (pm === false && h === 12) h = 0;
  if (m > 59 || h > 24 || (h === 24 && m > 0)) return null;
  const v = h * 60 + m;
  if (v === 1440 && !isEnd) return null;
  return v;
}

export function durText(ev: Ev) {
  const d = ev.end - ev.start, h = Math.floor(d / 60), m = d % 60;
  return (ev.end > 1440 ? '다음날 · ' : '') + (h ? h + '시간' : '') + (h && m ? ' ' : '') + (m ? m + '분' : '');
}

export function sectionSums(t: Trip, list: Cost[]) {
  const r: Record<string, number> = { total: list.reduce((a, c) => a + toKRW(t, c), 0) };
  for (const cu of curList(t.cur)) r[cu] = roundAmt(list.filter(c => c.cur === cu).reduce((a, c) => a + c.amount, 0), cu);
  return r;
}
