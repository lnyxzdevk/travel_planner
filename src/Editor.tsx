import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import { CATS, LOCAL, MIN_DUR, convText, curDec, dayDate, durText, endVal, fmtAmt, hm, linkedCost, mdw, newId, parseAmt, parseTimeText, roundAmt, type Cur } from './model';
import { PIN, mapHref } from './snapshot';
import { useCtx } from './TripView';

export type EditorApi = { commit(): void };
const BAD_TIME = '시간은 9:30, 0930, 오후 3시처럼 입력하세요';
// 새 비용을 넣을 통화. 편집창을 닫았다 열어도 마지막 선택을 기억
let lastCur: 'KRW' | 'LOCAL' = 'LOCAL';

export default function Editor() {
  const x = useCtx();
  const { t, editing, calRef } = x;
  const live = useRef(x); live.current = x;
  const ev = editing ? t.events.find(e => e.id === editing) : undefined;
  const pop = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const [st, setSt] = useState(''), [en, setEn] = useState('');
  const [badS, setBadS] = useState(false), [badE, setBadE] = useState(false);
  const txt = useRef({ st: '', en: '' }); txt.current = { st, en };
  const [curPick, setCurPick] = useState(lastCur);
  const [costFocus, setCostFocus] = useState(false), [costText, setCostText] = useState('');

  useEffect(() => { if (ev) { setSt(hm(ev.start)); setEn(endVal(ev)); } }, [editing, ev?.start, ev?.end]);
  useEffect(() => { setBadS(false); setBadE(false); }, [editing]);

  const cur = () => { const c = live.current; return c.get().events.find(e => e.id === c.editing); };
  const commitStart = (quiet: boolean) => {
    const e = cur(); if (!e) return;
    const text = txt.current.st;
    if (text === hm(e.start)) { setBadS(false); return; }
    const v = parseTimeText(text, false);
    if (v == null) { if (!quiet) { setBadS(true); live.current.toast(BAD_TIME); } setSt(hm(e.start)); return; }
    const dur = e.end - e.start, s = Math.min(v, 1440 - MIN_DUR), en2 = Math.min(2880, s + dur);
    live.current.update(d => { const z = d.events.find(q => q.id === e.id)!; z.start = s; z.end = en2; });
    setBadS(false); setSt(hm(s));
  };
  const commitEnd = (quiet: boolean) => {
    const e = cur(); if (!e) return;
    const text = txt.current.en;
    if (text === endVal(e)) { setBadE(false); return; }
    let v = parseTimeText(text, true);
    if (v == null || v === e.start) {
      if (!quiet) { setBadE(true); live.current.toast(v == null ? BAD_TIME : '끝나는 시간이 시작 시간과 같아요'); }
      setEn(endVal(e)); return;
    }
    if (v < e.start) v += 1440; // 시작보다 이르면 다음날로 봄
    const nv = v;
    live.current.update(d => { d.events.find(q => q.id === e.id)!.end = nv; });
    setBadE(false); setEn(endVal({ ...e, end: nv }));
  };
  useImperativeHandle(x.editorApi, () => ({ commit() { commitStart(true); commitEnd(true); } }));

  const stepTime = (isStart: boolean, delta: number) => {
    const e = cur(); if (!e) return;
    let s = e.start, en2 = e.end;
    if (isStart) { const dur = e.end - e.start; s = Math.max(0, Math.min(1440 - MIN_DUR, 2880 - dur, e.start + delta)); en2 = s + dur; }
    else en2 = Math.max(e.start + MIN_DUR, Math.min(2880, e.end + delta));
    live.current.update(d => { const z = d.events.find(q => q.id === e.id)!; z.start = s; z.end = en2; });
    setSt(hm(s)); setEn(endVal({ ...e, start: s, end: en2 }));
  };

  // 블록 옆(좁으면 아래 시트)에 띄움
  const position = () => {
    const el = pop.current, id = live.current.editing; if (!el || !id) return;
    if (window.innerWidth <= 640) { el.classList.add('sheet'); el.style.left = ''; el.style.top = ''; return; }
    el.classList.remove('sheet');
    const cal = calRef.current; if (!cal) return;
    const evEl = cal.querySelector('.ev[data-id="' + CSS.escape(id) + '"]');
    const r = (evEl || cal).getBoundingClientRect();
    const w = el.offsetWidth, h = el.offsetHeight, W = window.innerWidth, Hh = window.innerHeight;
    let left = r.right + 10; if (left + w > W - 10) left = r.left - w - 10; if (left < 10) left = Math.max(10, Math.min(W - w - 10, r.left));
    el.style.left = left + 'px'; el.style.top = Math.max(10, Math.min(r.top, Hh - h - 10)) + 'px';
  };
  useLayoutEffect(position);
  useEffect(() => {
    const cal = calRef.current;
    const onScroll = () => { if (!pop.current?.classList.contains('sheet')) position(); };
    cal?.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', position);
    return () => { cal?.removeEventListener('scroll', onScroll); window.removeEventListener('resize', position); };
  }, []);
  useEffect(() => {
    if (!editing) return;
    const nw = live.current.isNewEdit();
    if (nw || !live.current.coarse) { titleRef.current?.focus({ preventScroll: true }); if (!nw) titleRef.current?.select(); }
  }, [editing]);

  const onTab = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab' || !pop.current) return;
    const f = [...pop.current.querySelectorAll<HTMLElement>('input,select,textarea,button,a[href]')].filter(n => !(n as HTMLInputElement).disabled && n.offsetParent);
    const a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  };

  const lc = ev ? linkedCost(t, ev.id) : undefined;
  const ecur: Cur = lc ? lc.cur : curPick === 'KRW' ? 'KRW' : t.cur;
  const L = LOCAL[t.cur];
  const setEv = (fn: (e: NonNullable<typeof ev>) => void) => live.current.update(d => { const z = d.events.find(q => q.id === editing); if (z) fn(z); });

  // 시간 칸: 처음 누르면 전체 선택. 마우스를 떼면서 선택이 풀리지 않게 한 번 막음
  const timeInput = (isStart: boolean) => {
    const val = isStart ? st : en, set = isStart ? setSt : setEn, bad = isStart ? badS : badE, setBad = isStart ? setBadS : setBadE;
    const commit = isStart ? commitStart : commitEnd;
    return (
      <input className={'tin' + (bad ? ' bad' : '')} inputMode="numeric" autoComplete="off" maxLength={8} placeholder={isStart ? '09:00' : '10:00'}
        aria-label={isStart ? '시작 시간' : '종료 시간'} value={val}
        onChange={e => { set(e.target.value); setBad(false); }}
        onFocus={e => { e.currentTarget.select(); e.currentTarget.dataset.fresh = '1'; }}
        onMouseUp={e => { if (e.currentTarget.dataset.fresh) { e.preventDefault(); delete e.currentTarget.dataset.fresh; } }}
        onBlur={() => commit(false)}
        onKeyDown={e => {
          const inp = e.currentTarget; delete inp.dataset.fresh;
          if (e.key === 'Enter') { e.preventDefault(); flushSync(() => commit(false)); inp.select(); }
          else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); flushSync(() => { commit(true); stepTime(isStart, (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 60 : 15)); }); inp.select(); }
          else if (e.key === 'Escape') { const z = cur(); if (z) set(isStart ? hm(z.start) : endVal(z)); }
        }} />
    );
  };

  return (
    <div className="pop" id="editor" ref={pop} hidden={!ev} role="dialog" aria-modal="true" aria-label="일정 편집" onKeyDown={onTab}>
      {ev && <>
        <button className="pop-x" type="button" aria-label="닫기" title="닫기 (Esc)" onClick={() => x.closeEditor(true)}>×</button>
        <input className="f-title" ref={titleRef} placeholder="새 일정" aria-label="일정 이름" maxLength={60} value={ev.title}
          onChange={e => { const v = e.target.value; setEv(z => { z.title = v; }); }}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); x.closeEditor(true); } }} />
        <div className="placew">
          <input className="f-place" placeholder="장소 추가" maxLength={60} aria-label="장소" value={ev.place}
            onChange={e => { const v = e.target.value; setEv(z => { z.place = v; }); }}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); x.closeEditor(true); } }} />
          {ev.place.trim() && <a className="maplink" target="_blank" rel="noopener" href={mapHref(ev.place.trim())} title="지도에서 보기"
            aria-label={ev.place.trim() + ' 지도에서 보기 (새 탭)'} dangerouslySetInnerHTML={{ __html: PIN }} />}
        </div>
        <div className="cats">
          {CATS.map(c => (
            <button key={c.id} type="button" aria-pressed={ev.cat === c.id} style={{ '--c': c.c } as CSSProperties} onClick={() => setEv(z => { z.cat = c.id; })}>
              <i />{c.name}
            </button>
          ))}
        </div>
        <div className="row">
          <select aria-label="날짜" value={ev.day} onChange={e => { const v = Number(e.target.value); setEv(z => { z.day = v; }); }}>
            {Array.from({ length: t.days }, (_, i) => <option key={i} value={i}>{i + 1 + '일차 · ' + mdw(dayDate(t, i))}</option>)}
          </select>
          <div className="times">
            {timeInput(true)}<span className="dash">–</span>{timeInput(false)}
            <span className="dur">{durText(ev)}</span>
          </div>
        </div>
        <div className="fcost">
          <span className="lbl">비용</span>
          <div className="seg" role="group" aria-label="통화">
            {([[t.cur, L.name, 'LOCAL'], ['KRW', '원', 'KRW']] as const).map(([cu, label, pick]) => (
              <button key={pick} type="button" aria-pressed={ecur === cu} onClick={() => {
                lastCur = pick; setCurPick(pick);
                if (lc) live.current.update(d => { const c = d.costs.find(q => q.id === lc.id)!; c.cur = cu; c.amount = roundAmt(c.amount, cu); });
              }}>{label}</button>
            ))}
          </div>
          <input id="fCost" inputMode={curDec(ecur) ? 'decimal' : 'numeric'} autoComplete="off" aria-label="비용"
            placeholder={ecur === 'KRW' ? '없음' : LOCAL[ecur].sym + ' 없음'}
            value={costFocus ? costText : lc && lc.amount ? fmtAmt(lc) : ''}
            onFocus={e => { const n = e.currentTarget; flushSync(() => { setCostText(lc && lc.amount ? String(lc.amount) : ''); setCostFocus(true); }); n.select(); }}
            onBlur={() => setCostFocus(false)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
            onChange={e => {
              const raw = e.target.value; setCostText(raw);
              const v = parseAmt(raw, ecur);
              live.current.update(d => {
                const z = d.events.find(q => q.id === ev.id)!, i = d.costs.findIndex(c => c.ev === ev.id);
                if (v > 0) {
                  if (i < 0) d.costs.push({ id: newId(), name: z.title || '새 일정', cat: z.cat, autoCat: true, cur: ecur, day: z.day, ev: z.id, autoName: true, amount: v });
                  else d.costs[i].amount = v;
                } else if (i >= 0) d.costs.splice(i, 1);
              });
            }} />
          <span className="cv">{convText(t, lc)}</span>
        </div>
        <textarea className="f-memo" aria-label="메모" placeholder="메모 (예약번호, 준비물 등)" maxLength={500} value={ev.memo}
          onChange={e => { const v = e.target.value; setEv(z => { z.memo = v; }); }} />
        <div className="pop-foot">
          <button className="del" onClick={() => x.deleteEvent(ev.id)}>일정 삭제</button>
          <button className="btn primary" onClick={() => x.closeEditor(true)}>완료</button>
        </div>
      </>}
    </div>
  );
}
