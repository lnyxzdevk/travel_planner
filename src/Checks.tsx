import { useState } from 'react';
import { newId, type Check, type CheckKey } from './model';
import { useCtx } from './TripView';

// 체크리스트: 왼쪽 준비할 것, 오른쪽 하고 싶은 것
const CK: { k: CheckKey; name: string; chips: string[] }[] = [
  { k: 'prep', name: '준비할 것', chips: ['여권', '환전', 'eSIM·유심', '충전기·어댑터', '여행자 보험'] },
  { k: 'want', name: '하고 싶은 것', chips: [] },
];

function Column({ g }: { g: typeof CK[number] }) {
  const { t, update, toast } = useCtx();
  const [draft, setDraft] = useState('');
  const list = t.checks[g.k];
  const set = (id: string, fn: (c: Check) => void) => update(d => { const c = d.checks[g.k].find(x => x.id === id); if (c) fn(c); });
  const add = (text: string) => update(d => { d.checks[g.k].push({ id: newId(), text, done: false }); });
  const rest = g.chips.filter(c => !list.some(x => x.text === c));
  return (
    <div className="ckcol">
      <div className="ckh"><h2 id={'ckh-' + g.k}>{g.name}</h2><span>{list.length ? list.filter(x => x.done).length + '/' + list.length : ''}</span></div>
      {list.length ? (
        <ul className="ck" aria-labelledby={'ckh-' + g.k}>
          {list.map((it, i) => (
            <li key={it.id} className={it.done ? 'done' : undefined}>
              <input type="checkbox" checked={it.done} aria-label={(it.text || '항목') + ' 완료'} onChange={e => { const v = e.target.checked; set(it.id, c => { c.done = v; }); }} />
              <input className="ckt" value={it.text} maxLength={80} aria-label={g.name + ' 항목'}
                onChange={e => { const v = e.target.value; set(it.id, c => { c.text = v; }); }}
                onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
              <button type="button" className="cdel" aria-label={(it.text || '항목') + ' 삭제'} onClick={() => {
                update(d => { d.checks[g.k].splice(i, 1); });
                toast('“' + (it.text || '항목') + '” 항목을 삭제했어요', '되돌리기', () => update(d => { const L = d.checks[g.k]; L.splice(Math.min(i, L.length), 0, { ...it }); }));
              }}>×</button>
            </li>
          ))}
        </ul>
      ) : <div className="ckempty">아직 항목이 없어요.</div>}
      <form className="ckadd" onSubmit={e => { e.preventDefault(); const v = draft.trim(); if (v) { add(v); setDraft(''); } }}>
        <input value={draft} maxLength={80} placeholder={g.name + ' 추가'} aria-label={g.name + ' 추가'} onChange={e => setDraft(e.target.value)} />
        <button className="btn">추가</button>
      </form>
      {rest.length > 0 && <div className="csec-add">{rest.map(c => <button key={c} type="button" onClick={() => add(c)}>{'+ ' + c}</button>)}</div>}
    </div>
  );
}

export default function Checks() {
  return (
    <section id="checks" role="tabpanel" aria-labelledby="tab-checks" tabIndex={-1}>
      <div className="ckw">{CK.map(g => <Column key={g.k} g={g} />)}</div>
    </section>
  );
}
