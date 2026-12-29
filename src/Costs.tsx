import { useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import {
  BARCATS, CCATS, LOCAL, catsFor, convText, costCatC, costDay, curDec, curList, curName, dayDate, fixCat, fmtAmt, fmtCur, hm,
  mdw, parseAmt, roundAmt, sectionSums, toKRW, won, type Cost, type Cur, type Local,
} from './model';
import { useCtx } from './TripView';

const cssC = (c: string) => ({ '--c': c }) as CSSProperties;

function CostRow({ c }: { c: Cost }) {
  const { t, update, toast, showEvent } = useCtx();
  const [focus, setFocus] = useState(false), [raw, setRaw] = useState('');
  const set = (fn: (x: Cost) => void) => update(d => { const x = d.costs.find(q => q.id === c.id); if (x) fn(x); });
  const day = costDay(t, c);
  const lev = c.ev ? t.events.find(e => e.id === c.ev) : undefined;
  const blurOnEnter = (e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') e.currentTarget.blur(); };
  return (
    <div className={'crow' + (c.paid ? ' paid' : '')} data-id={c.id}>
      <span className="cdot" style={cssC(costCatC(c).c)} />
      <div className="cnamew">
        <input className="cname" value={c.name} placeholder="항목 이름" maxLength={60} aria-label="항목"
          onChange={e => { const v = e.target.value; set(x => { x.name = v; x.autoName = false; }); }} onKeyDown={blurOnEnter} />
        {lev && <button type="button" className="clink" title="일정에서 보기" onClick={() => showEvent(lev.id)}>{'↪ 일정: ' + (lev.title || '새 일정') + ' ' + hm(lev.start)}</button>}
      </div>
      <select className="cday" aria-label="구분" value={day} disabled={!!lev} title={lev ? '연결된 일정의 날짜를 따라가요' : undefined}
        onChange={e => {
          const v = Number(e.target.value); flushSync(() => set(x => { x.day = v; fixCat(x); }));
          document.querySelector('.crow[data-id="' + c.id + '"]')?.scrollIntoView({ block: 'nearest' });
        }}>
        {Array.from({ length: t.days + 1 }, (_, i) => i - 1).map(d => <option key={d} value={d}>{d < 0 ? '공통' : d + 1 + '일차'}</option>)}
      </select>
      <select className="ccat" aria-label="분류" value={c.cat} onChange={e => { const v = e.target.value; set(x => { x.cat = v; x.autoCat = false; }); }}>
        {catsFor(day).map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
      </select>
      <select className="cur" aria-label="통화" value={c.cur} onChange={e => { const v = e.target.value as Cur; set(x => { x.cur = v; x.amount = roundAmt(x.amount, v); }); }}>
        {curList(t.cur).map(v => <option key={v} value={v}>{curName(v)}</option>)}
      </select>
      <label className="cpaid" title="여행 전에 이미 낸 비용이면 체크">
        <input type="checkbox" checked={!!c.paid} aria-label={(c.name || '항목') + ' 이미 결제함'}
          onChange={e => { const v = e.target.checked; set(x => { if (v) x.paid = true; else delete x.paid; }); }} />
        <span>결제함</span>
      </label>
      <div className="amtw">
        <input className="amt" inputMode={curDec(c.cur) ? 'decimal' : 'numeric'} aria-label="금액" placeholder={fmtCur(c.cur, 0)}
          value={focus ? raw : c.amount ? fmtAmt(c) : ''}
          onFocus={e => { const n = e.currentTarget; flushSync(() => { setRaw(c.amount ? String(c.amount) : ''); setFocus(true); }); n.select(); }}
          onBlur={() => setFocus(false)} onKeyDown={blurOnEnter}
          onChange={e => { const r = e.target.value; setRaw(r); const v = parseAmt(r, c.cur); set(x => { x.amount = v; }); }} />
        <div className="conv">{convText(t, c)}</div>
      </div>
      <button className="cdel" aria-label={(c.name || '항목') + ' 삭제'} onClick={() => {
        const i = t.costs.findIndex(x => x.id === c.id); if (i < 0) return;
        update(d => { d.costs.splice(i, 1); });
        toast('“' + (c.name || '항목') + '” 비용을 삭제했어요', '되돌리기', () => update(d => { d.costs.splice(Math.min(i, d.costs.length), 0, { ...c }); }));
      }}>×</button>
    </div>
  );
}

function RateInput() {
  const { t, update } = useCtx();
  const [focus, setFocus] = useState(false), [raw, setRaw] = useState(''), [bad, setBad] = useState(false);
  const L = LOCAL[t.cur];
  return (
    <div className="rg">
      <label htmlFor="rateIn">{L.unit + L.name + ' ='}</label>
      <input id="rateIn" inputMode="decimal" autoComplete="off" placeholder="입력" aria-label={L.unit + L.name + '당 원화 환율'} aria-describedby="rateErr"
        className={bad ? 'bad' : undefined} aria-invalid={bad}
        value={focus ? raw : t.rate ? t.rate.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) : ''}
        onFocus={e => { const n = e.currentTarget; flushSync(() => { setRaw(t.rate ? String(t.rate) : ''); setFocus(true); }); n.select(); }}
        onBlur={() => { setFocus(false); setBad(false); }}
        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        onChange={e => {
          const r = e.target.value; setRaw(r);
          const s = r.replace(/,/g, '').trim(), v = parseFloat(s);
          if (s && !(v > 0 && v < 100000)) { setBad(true); return; }
          setBad(false); update(d => { d.rate = s ? Math.round(v * 100) / 100 : 0; });
        }} />
      <span>원</span>
      <span className="rerr" id="rateErr" hidden={!bad}>0보다 큰 숫자로 입력하세요 (예: 846.74)</span>
      <a className="rlink" href={'https://search.naver.com/search.naver?query=' + encodeURIComponent(L.name + ' 환율')} target="_blank" rel="noopener">{L.name + ' 환율 확인 ↗'}</a>
    </div>
  );
}

export default function Costs() {
  const { t, update, toast, addCost } = useCtx();
  const cs = t.costs, L = LOCAL[t.cur];
  const total = cs.reduce((a, c) => a + toKRW(t, c), 0);
  const tot = sectionSums(t, cs);
  const paid = cs.filter(c => c.paid).reduce((a, c) => a + toKRW(t, c), 0);
  const miss = !t.rate && cs.some(c => c.cur === t.cur && c.amount);
  const sub = (list: Cost[]) => {
    if (!list.length) return null;
    const sm = sectionSums(t, list);
    if (!t.rate && sm[t.cur]) return <>{sm.KRW ? won(sm.KRW) + ' + ' + fmtCur(t.cur, sm[t.cur]) : fmtCur(t.cur, sm[t.cur])}<small>환율 넣으면 원화로 합산</small></>;
    const parts = curList(t.cur).filter(cu => sm[cu]);
    return <>{won(sm.total)}{parts.some(cu => cu !== 'KRW') && <small>{parts.map(cu => fmtCur(cu, sm[cu])).join(' + ')}</small>}</>;
  };
  return (
    <section id="costs" role="tabpanel" aria-labelledby="tab-costs" tabIndex={-1}><div className="cw">
      <div className="sum">
        <div>
          <div className="lbl">{miss ? '비용 합계 (원화 결제만)' : '비용 합계 (원화 환산)'}</div>
          <div className="big">{won(total)}</div>
          <div className="cpaidsum"><span className="pst">이미 결제</span> <b>{won(paid)}</b><span className="sep">·</span>남은 비용 <b>{won(total - paid)}</b></div>
          <div className="rmiss" hidden={!miss}>{miss ? L.name + ' 비용은 환율을 넣으면 합계에 더해져요' : ''}</div>
        </div>
        <div className="side">
          <div>원화 결제 <b>{won(tot.KRW)}</b></div>
          <div>{L.name + ' 결제 '}<b>{fmtCur(t.cur, tot[t.cur])}</b>{t.rate ? ' (≈ ' + won(tot[t.cur] * t.rate / L.unit) + ')' : ''}</div>
        </div>
      </div>
      <div className="rate">
        <div className="rg">
          <label htmlFor="locSel">현지 통화</label>
          <select id="locSel" value={t.cur} onChange={e => {
            const n = e.target.value as Local, k = cs.filter(c => c.cur === t.cur).length;
            if (k) { toast(L.name + ' 비용이 ' + k + '개 있어서 바꿀 수 없어요. 먼저 통화를 바꾸거나 삭제하세요.'); return; }
            update(d => { d.cur = n; d.rate = 0; });
          }}>
            {Object.entries(LOCAL).map(([k, v]) => <option key={k} value={k}>{v.name} ({k})</option>)}
          </select>
        </div>
        <RateInput />
      </div>
      <div className="cbar">
        {BARCATS.map(k => { const s = cs.filter(c => c.cat === k.id).reduce((a, c) => a + toKRW(t, c), 0); return s ? <i key={k.id} style={{ background: k.c, width: (total ? s / total * 100 : 0) + '%' }} title={k.name + ' ' + won(s)} /> : null; })}
      </div>
      <div className="clegend">
        {BARCATS.map(k => { const s = cs.filter(c => c.cat === k.id).reduce((a, c) => a + toKRW(t, c), 0); return s ? <span key={k.id}><i style={{ background: k.c }} />{k.name + ' ' + won(s)}</span> : null; })}
      </div>
      <div className="chead"><span /><span>항목</span><span>구분</span><span>분류</span><span>통화</span><span>결제</span><span>금액</span><span /></div>
      <div className="clist">
        {Array.from({ length: t.days + 1 }, (_, i) => i - 1).map(d => {
          const list = cs.filter(c => costDay(t, c) === d);
          const empty = !list.length;
          return (
            <section key={d} className={'csec' + (d < 0 ? ' common' : '') + (empty && d >= 0 ? ' empty' : '')} data-day={d}>
              <div className="csec-h">
                <span className="t">{d < 0 ? '공통' : d + 1 + '일차'}</span>
                <span className="dt">{d < 0 ? '항공 · 숙소 · 보험처럼 여행 전체에 드는 비용' : mdw(dayDate(t, d))}</span>
                <span className="csub">{sub(list)}</span>
                {empty && d >= 0 && <button type="button" className="csec-hadd" aria-label={d + 1 + '일차 비용 추가'} onClick={() => addCost('', 'etc', t.cur, d)}>+ 비용 추가</button>}
              </div>
              {empty && d < 0 && <div className="csec-empty">아직 공통 비용이 없어요.</div>}
              {list.map(c => <CostRow key={c.id} c={c} />)}
              {d < 0 ? (
                <div className="csec-add">
                  <button onClick={() => addCost('', 'etc', 'KRW', -1)}>+ 비용 추가</button>
                  {CCATS.filter(k => k.id !== 'etc').map(k => <button key={k.id} onClick={() => addCost(k.name, k.id, 'KRW', -1)}>{k.name}</button>)}
                </div>
              ) : !empty && <div className="csec-add"><button onClick={() => addCost('', 'etc', t.cur, d)}>+ 비용 추가</button></div>}
            </section>
          );
        })}
      </div>
    </div></section>
  );
}
