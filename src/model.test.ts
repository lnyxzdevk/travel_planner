import { describe, expect, it } from 'vitest';
import { normalize, parseAmt, parseTimeText, layoutDay } from './model';
import { buildFile } from './snapshot';

describe('normalize', () => {
  it('잘못된 값은 기본값으로, 범위 밖 값은 잘라냄', () => {
    const t = normalize({ title: 'x'.repeat(50), days: 99, events: [{ id: 'a', day: 30, start: 2000, end: 10, cat: 'nope' }], costs: [{ id: 'c', cat: 'tour', day: -1, amount: '1200', cur: 'KRW' }] });
    expect(t.title.length).toBe(40);
    expect(t.days).toBe(3);
    expect(t.events[0]).toMatchObject({ day: 20, start: 1425, end: 1485, cat: 'etc' });
    expect(t.costs[0]).toMatchObject({ cat: 'etc', amount: 1200, day: -1 });
  });
  it('저장했다 다시 읽어도 같음', () => {
    const t = normalize({ title: '삿포로', start: '2026-12-20', days: 5, cur: 'JPY', rate: 900.5, events: [{ id: 'e1', day: 1, start: 600, end: 1500, title: 'a', cat: 'food' }], costs: [{ id: 'c1', ev: 'e1', cur: 'JPY', amount: 3200, paid: true }] });
    expect(normalize(JSON.parse(JSON.stringify(t)))).toEqual(t);
  });
});

describe('입력 해석', () => {
  it('시간', () => {
    expect(parseTimeText('9:30', false)).toBe(570);
    expect(parseTimeText('0930', false)).toBe(570);
    expect(parseTimeText('오후 3시', false)).toBe(900);
    expect(parseTimeText('3시반', false)).toBe(210);
    expect(parseTimeText('24:00', true)).toBe(1440);
    expect(parseTimeText('24:00', false)).toBeNull();
    expect(parseTimeText('25', false)).toBeNull();
  });
  it('금액', () => {
    expect(parseAmt('¥3,200', 'JPY')).toBe(3200);
    expect(parseAmt('12.345', 'USD')).toBe(12.34);
    expect(parseAmt('1.5', 'KRW')).toBe(15);
  });
  it('겹치는 일정은 나란히', () => {
    const p = layoutDay([{ id: 'a', start: 0, end: 60 }, { id: 'b', start: 30, end: 90 }, { id: 'c', start: 120, end: 150 }]);
    expect(p).toEqual({ a: { col: 0, n: 2 }, b: { col: 1, n: 2 }, c: { col: 0, n: 1 } });
  });
});

describe('buildFile', () => {
  // 코드 안에도 같은 글자가 있어서, 데이터 스크립트(앞쪽)만 바뀌어야 함
  const page = `<!doctype html>\n<html><head><title>여행템플릿 일정</title><script id="trip-data">const FILE_ID='old';\nconst EMBEDDED={"title":"x"};\nlet saved=null;</script>`
    + `<script type="module">const a="const FILE_ID='"+id+"';";const b=/<div id="snap"><\\/div>/;const c="const EMBEDDED="+d+";\\nlet saved=null;"</script></head>`
    + `<body><div id="root"><div id="snap"></div></div></body></html>`;
  it('데이터·제목·미리보기만 바꿈', () => {
    const t = normalize({ title: '삿포로 <4박>', start: '2026-12-20', days: 1, events: [{ id: 'e', day: 0, start: 60, end: 120, title: '</script>' }] });
    const { id, src } = buildFile(page, t);
    expect(src).toContain("const FILE_ID='" + id + "';");
    expect(src).toContain(`const a="const FILE_ID='"+id+"';"`);
    expect(src).toContain('const c="const EMBEDDED="+d+";\\nlet saved=null;"');
    expect(src).toContain('<title>삿포로 4박> 일정</title>');
    const data = src.match(/const EMBEDDED=(.*?);\nlet saved=null;/)![1];
    expect(data).not.toContain('</script>');
    expect(normalize(JSON.parse(data))).toEqual(t);
    expect(src).toMatch(/<div id="snap"><div class="lw"><h1 class="snap-h">삿포로 &lt;4박&gt;<\/h1>/);
    expect(src).toContain('&lt;/script&gt;');
  });
});
