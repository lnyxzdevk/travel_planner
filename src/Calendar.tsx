import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { H, MIN_DUR, SNAP, WD, catOf, dayDate, endText, floorSnap, fmtAmt, hm, layoutDay, linkedCost, newId, snap, todayIndex, type Ev } from './model';
import { useCtx } from './TripView';

type Seg = { id: string; start: number; end: number; ev: Ev; cont?: boolean };
type Drag = {
  type: 'move' | 'resize-t' | 'resize-b' | 'create'; id: string | null; pid: number; x0: number; y0: number;
  offset?: number; orig?: { day: number; start: number; end: number }; day?: number; anchor?: number;
  active: boolean; touch?: boolean; timer?: number;
};
type Tap = { pid: number; x: number; y: number; t: number; day: number; min: number; wasEditing: boolean };

const cssVar = (o: Record<string, string | number>) => o as CSSProperties;

export default function Calendar() {
  const x = useCtx();
  const { t, calRef } = x;
  const live = useRef(x); live.current = x;
  const inner = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const tap = useRef<Tap | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick(n => n + 1), 60000); return () => clearInterval(i); }, []);

  const cols = () => [...(inner.current?.querySelectorAll<HTMLElement>('.col') || [])];
  const pointToSlot = (cx: number, cy: number) => {
    let best = 0, bd = Infinity, rect: DOMRect | null = null;
    cols().forEach((c, i) => { const r = c.getBoundingClientRect(); const d = cx < r.left ? r.left - cx : cx > r.right ? cx - r.right : 0; if (d < bd) { bd = d; best = i; rect = r; } });
    return { day: best, min: (cy - (rect as DOMRect | null ?? { top: 0 }).top) / H * 60 };
  };
  const autoScroll = (cx: number, cy: number) => {
    const cal = calRef.current; if (!cal) return;
    const r = cal.getBoundingClientRect(), e = 40, headH = cal.querySelector<HTMLElement>('.dh')?.offsetHeight || 0;
    if (cy < r.top + headH + e) cal.scrollTop -= 12; else if (cy > r.bottom - e) cal.scrollTop += 12;
    const gw = cal.querySelector<HTMLElement>('.gutter')?.offsetWidth || 0;
    if (cx < r.left + gw + e) cal.scrollLeft -= 12; else if (cx > r.right - e) cal.scrollLeft += 12;
  };
  const bodyDragClass = () => {
    const d = drag.current;
    document.body.classList.toggle('dragging', !!(d && d.active && d.type === 'move'));
    document.body.classList.toggle('resizing', !!(d && d.active && d.type !== 'move'));
  };

  // 처음 열면 첫 일정(없으면 오전 8시) 즈음으로 스크롤. 탭 표시(body data-tab)는 부모의 layout effect가 먼저 붙임
  useEffect(() => {
    const cal = calRef.current; if (!cal) return;
    const starts = live.current.get().events.map(e => e.start);
    const first = starts.length ? Math.min(...starts) : 480;
    cal.scrollTop = Math.max(0, Math.floor(Math.min(first, 480) / 60) * H - 10);
  }, []);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = drag.current; if (!d || e.pointerId !== d.pid) return;
      const c = live.current;
      const dist = Math.hypot(e.clientX - d.x0, e.clientY - d.y0);
      if (!d.active) {
        if (d.touch) { if (dist > 8) { clearTimeout(d.timer); drag.current = null; } return; }
        if (dist < 4) return;
        d.active = true;
        if (d.type === 'create') {
          const ev: Ev = { id: newId(), day: d.day!, start: d.anchor!, end: d.anchor! + SNAP * 2, title: '', place: '', cat: 'see', memo: '' };
          c.mutate(s => { s.events.push(ev); }); d.id = ev.id;
        }
        c.setSelected(d.id); setDragId(d.id); bodyDragClass();
      }
      autoScroll(e.clientX, e.clientY);
      const p = pointToSlot(e.clientX, e.clientY);
      c.mutate(s => {
        const ev = s.events.find(v => v.id === d.id); if (!ev) return;
        if (d.type === 'move') {
          const o = d.orig!, dur = o.end - o.start, a = snap(p.day * 1440 + p.min - d.offset!);
          const day = Math.max(0, Math.min(s.days - 1, Math.floor(a / 1440)));
          const st = Math.max(0, Math.min(1440 - MIN_DUR, 2880 - dur, a - day * 1440));
          ev.day = day; ev.start = st; ev.end = st + dur;
        } else if (d.type === 'resize-b') {
          ev.end = Math.min(2880, Math.max(ev.start + MIN_DUR, snap((p.day - ev.day) * 1440 + p.min)));
        } else if (d.type === 'resize-t') {
          ev.start = Math.max(0, Math.min(ev.end - MIN_DUR, 1440 - MIN_DUR, snap((p.day - ev.day) * 1440 + p.min)));
        } else {
          const m = Math.max(0, Math.min(1440, snap(p.min)));
          if (m > d.anchor!) { ev.start = d.anchor!; ev.end = Math.max(d.anchor! + MIN_DUR, m); }
          else { ev.start = Math.min(m, d.anchor!); ev.end = d.anchor! + SNAP; }
        }
      });
    };
    const end = (e: PointerEvent, cancel: boolean) => {
      const c = live.current;
      const tp = tap.current;
      if (tp && e.pointerId === tp.pid) {
        tap.current = null;
        if (!cancel && Math.hypot(e.clientX - tp.x, e.clientY - tp.y) < 10 && Date.now() - tp.t < 500) {
          if (tp.wasEditing) c.setSelected(null);
          else c.createAt(tp.day, floorSnap(tp.min));
        }
        return;
      }
      const d = drag.current; if (!d || e.pointerId !== d.pid) return;
      clearTimeout(d.timer);
      drag.current = null; bodyDragClass(); setDragId(null);
      const id = d.id!;
      if (d.active) {
        if (cancel && d.type !== 'create') c.mutate(s => { const ev = s.events.find(v => v.id === id); if (ev) Object.assign(ev, d.orig); });
        if (d.type === 'create' && !cancel) c.openEditor(id, true);
        else if (d.type === 'create' && cancel) c.mutate(s => { s.events = s.events.filter(v => v.id !== id); });
        else {
          c.save();
          const o = d.orig!, ev = c.get().events.find(v => v.id === id);
          if (!cancel && ev && (o.day !== ev.day || o.start !== ev.start || o.end !== ev.end))
            c.toast(d.type === 'move' ? '일정을 옮겼어요' : '시간을 바꿨어요', '되돌리기', c.doUndo);
        }
      } else if (!cancel && d.type !== 'create' && d.id) {
        c.setSelected(id); c.openEditor(id, false);
      }
    };
    const up = (e: PointerEvent) => end(e, false), cancel = (e: PointerEvent) => end(e, true);
    const touchMove = (e: TouchEvent) => { if (drag.current?.active) e.preventDefault(); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    document.addEventListener('touchmove', touchMove, { passive: false });
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      document.removeEventListener('touchmove', touchMove);
    };
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button > 0) return;
    const c = live.current, target = e.target as HTMLElement;
    const evEl = target.closest<HTMLElement>('.ev');
    if (evEl) {
      const ev = c.get().events.find(v => v.id === evEl.dataset.id); if (!ev) return;
      const cl = target.classList;
      const type = cl.contains('rz-b') ? 'resize-b' : cl.contains('rz-t') ? 'resize-t' : 'move';
      const p = pointToSlot(e.clientX, e.clientY);
      const d: Drag = {
        type, id: ev.id, pid: e.pointerId, x0: e.clientX, y0: e.clientY, offset: p.day * 1440 + p.min - (ev.day * 1440 + ev.start),
        orig: { day: ev.day, start: ev.start, end: ev.end }, active: false, touch: e.pointerType === 'touch',
      };
      drag.current = d;
      if (d.touch) {
        d.timer = window.setTimeout(() => {
          if (drag.current !== d) return;
          d.active = true; live.current.setSelected(d.id); setDragId(d.id); navigator.vibrate?.(10); bodyDragClass();
        }, 330);
      } else e.preventDefault();
      return;
    }
    if (!target.closest('.col')) return;
    const p = pointToSlot(e.clientX, e.clientY);
    if (e.pointerType === 'touch') {
      tap.current = { pid: e.pointerId, x: e.clientX, y: e.clientY, t: Date.now(), day: p.day, min: p.min, wasEditing: !!c.editing || !!c.selected };
      return;
    }
    e.preventDefault();
    if (c.selected) c.setSelected(null);
    drag.current = { type: 'create', pid: e.pointerId, x0: e.clientX, y0: e.clientY, day: p.day, anchor: floorSnap(p.min), active: false, id: null };
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const c = live.current;
    const el = (e.target as HTMLElement).closest?.<HTMLElement>('.ev'), ev = el && c.get().events.find(v => v.id === el.dataset.id);
    if (!ev) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); c.setSelected(ev.id); c.openEditor(ev.id, false); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); c.deleteEvent(ev.id); return; }
    const k = ({ ArrowUp: -1, ArrowDown: 1, ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>)[e.key]; if (!k) return;
    e.preventDefault();
    const step = (e.shiftKey ? 60 : SNAP) * k, horiz = e.key === 'ArrowLeft' || e.key === 'ArrowRight', alt = e.altKey;
    c.update(s => {
      const v = s.events.find(z => z.id === ev.id)!, dur = v.end - v.start;
      if (horiz) v.day = Math.max(0, Math.min(s.days - 1, v.day + k));
      else if (alt) v.end = Math.max(v.start + MIN_DUR, Math.min(2880, v.end + step));
      else { const st = Math.max(0, Math.min(1440 - MIN_DUR, 2880 - dur, v.start + step)); v.start = st; v.end = st + dur; }
    });
    c.setSelected(ev.id); c.focusEv(ev.id);
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('.ev') || !target.closest('.col')) return;
    const p = pointToSlot(e.clientX, e.clientY);
    live.current.createAt(p.day, floorSnap(p.min));
  };

  const evBlock = (g: Seg, p?: { col: number; n: number }) => {
    const e = g.ev, isDrag = dragId === e.id, sel = x.selected === e.id;
    const title = e.title || '새 일정', dur = g.end - g.start;
    const lc = linkedCost(t, e.id), money = lc && lc.amount ? fmtAmt(lc) : '';
    const lastSpill = !g.cont && e.end > 1440 && e.day === t.days - 1;
    const cls = 'ev' + (g.cont ? ' cont' : '') + (sel ? ' sel' : '') + (isDrag ? ' dragging' : '') + (dur <= 20 ? ' tiny' : '') + (lastSpill ? ' spill' : '');
    const style = cssVar({
      '--c': catOf(e.cat).c, top: g.start * H / 60 + 1 + 'px', height: Math.max(16, (g.end - g.start) * H / 60 - 2) + 'px',
      ...(p && !isDrag ? { left: 'calc(' + (p.col / p.n * 100) + '% + 1px)', width: 'calc(' + (100 / p.n) + '% - 4px)' } : { left: '1px', width: 'calc(100% - 4px)' }),
    });
    // 이어진 조각은 같은 일정의 반복이라 키보드·스크린리더에서 뺌
    const a11y = g.cont ? { tabIndex: -1, 'aria-hidden': true as const }
      : { tabIndex: 0, role: 'button', 'aria-describedby': 'kbdHelp', 'aria-label': title + ', ' + (e.day + 1) + '일차 ' + hm(e.start) + '부터 ' + endText(e.end) + '까지' + (e.place ? ', ' + e.place : '') };
    return (
      <div key={e.id + (g.cont ? '~' : '')} className={cls} data-id={e.id} style={style} title={dur <= 40 ? title + ' · ' + hm(e.start) + ' – ' + endText(e.end) : undefined} {...a11y}>
        <div className="ev-t">{g.cont ? title + ' (이어서)' : title}
          {dur <= 40 && <small>{g.cont ? '~' + hm(g.end) : hm(e.start)}</small>}
          {dur <= 40 && money && <small>{money}</small>}
        </div>
        {dur > 40 && <div className="ev-s">{g.cont ? '~ ' + hm(g.end) : <>{hm(e.start)}<span className="te">{' – ' + endText(e.end)}</span>{money ? ' · ' + money : ''}</>}</div>}
        {dur >= 75 && e.place && <div className="ev-s">{e.place}</div>}
        {sel && !g.cont && <div className="rz rz-t" />}
        {/* 마지막 날은 이어질 칸이 없으니 아래 끝을 점선으로 표시하고 여기서 끝 조절 */}
        {sel && (g.cont || e.end <= 1440 || lastSpill) && <div className="rz rz-b" />}
      </div>
    );
  };

  const ti = todayIndex(t), now = new Date();
  const days = Array.from({ length: t.days }, (_, i) => i);
  return (
    <main id="cal" ref={calRef as React.RefObject<HTMLElement>} role="tabpanel" aria-labelledby="tab-cal" onPointerDown={onPointerDown} onKeyDown={onKeyDown} onDoubleClick={onDoubleClick}>
      <div className="inner" ref={inner} style={cssVar({ '--days': t.days })}>
        <div className="corner" />
        {days.map(i => {
          const d = dayDate(t, i), wd = d.getDay();
          return (
            <div key={'h' + i} className={'dh' + (i === ti ? ' today' : '') + (wd === 0 || wd === 6 ? ' wkend' : '') + (wd === 0 ? ' sun' : wd === 6 ? ' sat' : '')} style={{ gridRow: 1, gridColumn: i + 2 }}>
              <span className="n">{d.getDate()}</span>
              <span className="w">{(i === 0 || d.getDate() === 1 ? d.getMonth() + 1 + '월 ' : '') + WD[wd] + '요일'}</span>
              <span className="d">{i + 1 + '일차'}</span>
            </div>
          );
        })}
        <div className="gutter" style={{ gridRow: 2, gridColumn: 1 }}>
          {Array.from({ length: 23 }, (_, k) => k + 1).map(h => <span key={h} style={{ top: h * H + 'px' }}>{(h < 12 ? '오전 ' : '오후 ') + (h % 12 === 0 ? 12 : h % 12) + '시'}</span>)}
        </div>
        {days.map(d => {
          const wd = dayDate(t, d).getDay();
          const segs: Seg[] = [];
          for (const e of t.events) {
            if (e.day === d) segs.push({ id: e.id, start: e.start, end: Math.min(e.end, 1440), ev: e });
            else if (e.day === d - 1 && e.end > 1440) segs.push({ id: e.id, start: 0, end: e.end - 1440, ev: e, cont: true });
          }
          const pos = layoutDay(segs);
          return (
            <div key={'c' + d} className={'col' + (wd === 0 || wd === 6 ? ' wkend' : '')} style={{ gridRow: 2, gridColumn: d + 2 }} data-day={d}>
              {segs.map(g => evBlock(g, pos[g.id]))}
              {d === ti && <div className="now" style={{ top: (now.getHours() * 60 + now.getMinutes()) * H / 60 + 'px' }} />}
            </div>
          );
        })}
      </div>
    </main>
  );
}
