import type { CSSProperties } from 'react';
import { catOf, dayDate, endText, fmtAmt, hm, linkedCost, mdw, type Ev } from './model';
import { PIN, mapHref, memoParts } from './snapshot';
import { useCtx } from './TripView';

// 날짜별 목록. 인쇄할 때는 일정표 대신 이 목록이 나감
export default function ListView() {
  const { t, showEvent } = useCtx();
  const item = (e: Ev, cont: boolean) => {
    const c = { '--c': catOf(e.cat).c } as CSSProperties, lc = !cont && linkedCost(t, e.id);
    return (
      <li key={e.id + (cont ? '~' : '')}>
        <button type="button" className="li" style={c} onClick={() => showEvent(e.id)}>
          <span className="lt">{cont ? '~ ' + hm(e.end - 1440) : hm(e.start) + ' – ' + endText(e.end)}</span>
          <span className="lm"><b>{(e.title || '새 일정') + (cont ? ' (전날부터)' : '')}</b>{e.place && <span className="lp">{e.place}</span>}</span>
          {lc && lc.amount ? <span className="lc">{fmtAmt(lc)}</span> : null}
        </button>
        {e.place.trim() && <a className="maplink" target="_blank" rel="noopener" href={mapHref(e.place.trim())} title="지도에서 보기"
          aria-label={e.place.trim() + ' 지도에서 보기 (새 탭)'} dangerouslySetInnerHTML={{ __html: PIN }} />}
        {e.memo && !cont && (
          <div className="lmemo" style={c} onClick={ev => { if (!(ev.target as Element).closest('a')) showEvent(e.id); }}>
            {memoParts(e.memo).map((p, i) => (i % 2 ? <a key={i} href={p} target="_blank" rel="noopener">{p}</a> : p))}
          </div>
        )}
      </li>
    );
  };
  return (
    <section id="list" role="tabpanel" aria-labelledby="tab-list" tabIndex={-1}>
      <div className="lw">
        {Array.from({ length: t.days }, (_, d) => {
          const prev = t.events.filter(e => e.day === d - 1 && e.end > 1440);
          const evs = t.events.filter(e => e.day === d).sort((a, b) => a.start - b.start || a.end - b.end);
          return (
            <section className="lday" key={d}>
              <h2><span className="d">{d + 1 + '일차'}</span>{mdw(dayDate(t, d))}</h2>
              {!prev.length && !evs.length ? <p className="lempty">일정 없음</p>
                : <ol>{prev.map(e => item(e, true))}{evs.map(e => item(e, false))}</ol>}
            </section>
          );
        })}
      </div>
    </section>
  );
}
