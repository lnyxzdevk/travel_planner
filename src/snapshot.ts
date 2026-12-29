import { catOf, dayDate, endText, fmtAmt, hm, linkedCost, mdw, rangeText, type Ev, type Trip } from './model';

export const PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
export const mapHref = (q: string) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
export const memoParts = (memo: string) => memo.split(/(https?:\/\/[^\s]+)/);

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

// 페이지가 막 열렸을 때의 HTML. 저장할 때 이 틀에 데이터만 바꿔 넣음
export function capturePageSrc() {
  const r = document.documentElement.cloneNode(true) as HTMLElement;
  r.querySelectorAll('script:not(#trip-data):not([type=module]),style#claude-scrollbar').forEach(x => x.remove());
  const sn = r.querySelector('#snap'); if (sn) sn.textContent = '';
  return '<!doctype html>\n' + r.outerHTML;
}

function itemHTML(t: Trip, e: Ev, cont: boolean) {
  const c = catOf(e.cat).c;
  const time = cont ? '~ ' + hm(e.end - 1440) : hm(e.start) + ' – ' + endText(e.end);
  const lc = !cont && linkedCost(t, e.id);
  let h = '<li><button type="button" class="li" style="--c:' + c + '"><span class="lt">' + time + '</span><span class="lm"><b>'
    + esc((e.title || '새 일정') + (cont ? ' (전날부터)' : '')) + '</b>' + (e.place ? '<span class="lp">' + esc(e.place) + '</span>' : '') + '</span>'
    + (lc && lc.amount ? '<span class="lc">' + esc(fmtAmt(lc)) + '</span>' : '') + '</button>';
  if (e.place) h += '<a class="maplink" target="_blank" rel="noopener" href="' + esc(mapHref(e.place.trim())) + '">' + PIN + '</a>';
  if (e.memo && !cont) h += '<div class="lmemo" style="--c:' + c + '">'
    + memoParts(e.memo).map((p, i) => (i % 2 ? '<a href="' + esc(p) + '" target="_blank" rel="noopener">' + esc(p) + '</a>' : esc(p))).join('') + '</div>';
  return h + '</li>';
}

// 아이폰 '파일' 미리보기처럼 JS를 안 돌리는 곳에서 보일 일정 목록
export function snapHTML(t: Trip) {
  let h = '<div class="lw"><h1 class="snap-h">' + esc(t.title || '여행') + '</h1><p class="snap-r">' + esc(rangeText(t)) + '</p>';
  for (let d = 0; d < t.days; d++) {
    const prev = t.events.filter(e => e.day === d - 1 && e.end > 1440);
    const evs = t.events.filter(e => e.day === d).sort((a, b) => a.start - b.start || a.end - b.end);
    h += '<section class="lday"><h2><span class="d">' + (d + 1) + '일차</span>' + mdw(dayDate(t, d)) + '</h2>';
    h += !prev.length && !evs.length ? '<p class="lempty">일정 없음</p>'
      : '<ol>' + prev.map(e => itemHTML(t, e, true)).join('') + evs.map(e => itemHTML(t, e, false)).join('') + '</ol>';
    h += '</section>';
  }
  return h + '</div>';
}

// 데이터·제목·미리보기 목록을 바꿔 넣은 새 HTML 파일. 정규식은 첫 일치만 바꾸므로 데이터 스크립트가 코드보다 앞에 있어야 함
export function buildFile(pageSrc: string, t: Trip) {
  const id = 'f' + Date.now().toString(36);
  const data = JSON.stringify(t).replace(/</g, '\\u003c');
  const src = pageSrc
    .replace(/const FILE_ID='[^']*';/, () => "const FILE_ID='" + id + "';")
    .replace(/const EMBEDDED=[\s\S]*?;\nlet saved=null;/, () => 'const EMBEDDED=' + data + ';\nlet saved=null;')
    .replace(/<div id="snap"><\/div>/, () => '<div id="snap">' + snapHTML(t) + '</div>')
    .replace(/<title>[\s\S]*?<\/title>/, () => '<title>' + (t.title || '여행').replace(/[<&]/g, '') + ' 일정</title>');
  return { id, src };
}
