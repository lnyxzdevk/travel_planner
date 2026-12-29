import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { CATS, H, MIN_DUR, fixCat, linkedCost, newId, rangeText, todayIndex, type Ev, type Trip } from './model';
import { useTrip, type TripStore } from './store';
import { isApp, isMac, type Host } from './host';
import { buildFile } from './snapshot';
import Calendar from './Calendar';
import Editor, { type EditorApi } from './Editor';
import ListView from './ListView';
import Costs from './Costs';
import Checks from './Checks';

type Tab = 'cal' | 'list' | 'costs' | 'checks';
type ToastState = { msg: string; action?: string; fn?: () => void; sticky?: boolean } | null;

export type Ctx = TripStore & {
  toast(msg: string, action?: string, fn?: () => void, sticky?: boolean): void;
  selected: string | null; setSelected(id: string | null): void;
  editing: string | null; openEditor(id: string, isNew: boolean): void; closeEditor(restore?: boolean): void;
  isNewEdit: () => boolean;
  createAt(day: number, start: number): void; deleteEvent(id: string): void; showEvent(id: string): void;
  doUndo(): void; focusEv(id: string): void; addCost(name: string, cat: string, cur: string, day: number): void;
  calRef: React.RefObject<HTMLElement | null>; editorApi: React.RefObject<EditorApi | null>;
  coarse: boolean; tab: Tab;
};
const C = createContext<Ctx>(null!);
export const useCtx = () => useContext(C);

// 렌더 사이에 바뀐 값도 이벤트 처리기에서 바로 읽도록 ref를 같이 둠
function useStateRef<T>(v: T) {
  const [s, setS] = useState(v); const r = useRef(v);
  return [s, (n: T) => { r.current = n; setS(n); }, r] as const;
}

const MORE_SVG = <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>;

export default function TripView(p: { initial: Trip; host: Host; pageSrc: string; unsaved?: boolean; lead?: ReactNode }) {
  const { host } = p;
  const [unsaved, setUnsaved] = useState(!!p.unsaved);
  const [savedAt, setSavedAt] = useState('');
  const store = useTrip(p.initial, t => { host.save(t); if (!host.app) setUnsaved(true); });
  const { t, get, mutate, update } = store;
  const [selected, setSelected, selRef] = useStateRef<string | null>(null);
  const [editing, setEditing, editRef] = useStateRef<string | null>(null);
  const [tab, setTabS] = useState<Tab>(() => { try { const v = localStorage.getItem('trip-tab'); if (v === 'list' || v === 'costs' || v === 'checks') return v; } catch { /* */ } return 'cal'; });
  const [more, setMore] = useState(false);
  const [toastS, setToast] = useState<ToastState>(null);
  const toastT = useRef<number>(0);
  const fresh = useRef<{ id: string; snap: string } | null>(null);
  const isNew = useRef(false);
  const calRef = useRef<HTMLElement>(null);
  const editorApi = useRef<EditorApi>(null);
  const coarse = useRef(matchMedia('(pointer:coarse)').matches).current;

  const toast: Ctx['toast'] = (msg, action, fn, sticky) => {
    setToast({ msg, action, fn, sticky });
    clearTimeout(toastT.current);
    if (!sticky) toastT.current = window.setTimeout(() => setToast(null), 4500);
  };
  const hideToast = () => { setToast(null); clearTimeout(toastT.current); };

  // 다시 그리면서 블록이 바뀐 칸으로 옮겨질 수 있어 같은 일정에 포커스를 되돌림(스크린리더가 바뀐 시간을 읽음)
  const focusEv = (id: string) => {
    flushSync(() => { }); // 앞서 바꾼 상태를 화면에 먼저 반영
    const n = calRef.current?.querySelector<HTMLElement>('.ev:not(.cont)[data-id="' + CSS.escape(id) + '"]');
    if (n) { n.focus({ preventScroll: true }); n.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  };

  const openEditor = (id: string, nw: boolean) => {
    if (!get().events.some(e => e.id === id)) return;
    if (!nw) fresh.current = null;
    isNew.current = nw;
    setEditing(id);
  };
  const closeEditor = (restore?: boolean) => {
    const id = editRef.current; if (!id) return;
    editorApi.current?.commit();
    setEditing(null);
    const cur = get(), ev = cur.events.find(e => e.id === id), f = fresh.current;
    fresh.current = null;
    // 새로 만들고 아무것도 안 고친 일정은 지움
    if (ev && f && f.id === id && JSON.stringify(ev) === f.snap && !linkedCost(cur, id)) {
      mutate(d => { d.events = d.events.filter(e => e.id !== id); });
      if (selRef.current === id) setSelected(null);
      return;
    }
    update(d => { const e = d.events.find(x => x.id === id); if (e && !e.title.trim()) e.title = '새 일정'; });
    if (restore === true && ev) focusEv(id);
  };
  const createAt = (day: number, start: number) => {
    start = Math.max(0, Math.min(1440 - MIN_DUR, start)); // 늦은 밤이면 다음날로 이어짐
    const ev: Ev = { id: newId(), day, start, end: start + 60, title: '', place: '', cat: 'see', memo: '' };
    mutate(d => { d.events.push(ev); });
    setSelected(ev.id); openEditor(ev.id, true);
    fresh.current = { id: ev.id, snap: JSON.stringify(ev) };
  };
  const deleteEvent = (id: string) => {
    const cur = get(), i = cur.events.findIndex(e => e.id === id); if (i < 0) return;
    const removed = cur.events[i], lc = linkedCost(cur, id), ci = lc ? cur.costs.indexOf(lc) : -1;
    update(d => { d.events.splice(i, 1); if (lc) d.costs.splice(ci, 1); });
    if (editRef.current === id) { fresh.current = null; setEditing(null); }
    if (selRef.current === id) setSelected(null);
    toast('“' + (removed.title || '새 일정') + '” 일정' + (lc ? '과 연결된 비용' : '') + '을 삭제했어요', '되돌리기', () =>
      update(d => { d.events.push({ ...removed }); if (lc) d.costs.splice(Math.min(ci, d.costs.length), 0, { ...lc }); }));
  };
  const doUndo = () => { if (store.undo()) toast('되돌렸어요'); else toast('더 되돌릴 변경이 없어요'); };

  const setTab = (n: Tab) => {
    if (editRef.current) closeEditor();
    setTabS(n);
    try { localStorage.setItem('trip-tab', n); } catch { /* */ }
  };
  // 다른 탭에서 일정 하나를 일정표에 띄워 편집
  const showEvent = (id: string) => {
    const ev = get().events.find(e => e.id === id); if (!ev) return;
    flushSync(() => { setTab('cal'); setSelected(id); });
    const cal = calRef.current; if (!cal) return;
    cal.scrollTop = Math.max(0, ev.start * H / 60 - 90);
    const col = cal.querySelectorAll<HTMLElement>('.col')[ev.day]; if (col) cal.scrollLeft = Math.max(0, col.offsetLeft - 60);
    openEditor(id, false);
  };
  const addCost: Ctx['addCost'] = (name, cat, cu, day) => {
    const id = newId();
    flushSync(() => update(d => { d.costs.push({ id, name: name || '', cat: cat || 'etc', autoCat: true, cur: cu === d.cur ? d.cur : 'KRW', day, amount: 0, autoName: false }); fixCat(d.costs[d.costs.length - 1]); }));
    const row = document.querySelector<HTMLElement>('.crow[data-id="' + id + '"]');
    if (row) { row.scrollIntoView({ block: 'nearest' }); (row.querySelector<HTMLElement>(name ? '.amt' : '.cname'))?.focus(); }
  };

  const addEvent = () => {
    if (tab === 'costs') { addCost('', 'etc', 'KRW', -1); return; }
    if (tab === 'list') flushSync(() => setTab('cal'));
    const cur = get(), ti = todayIndex(cur), day = ti >= 0 && ti < cur.days ? ti : 0;
    const evs = cur.events.filter(e => e.day === day);
    let start = 600;
    if (evs.length) { start = Math.ceil(Math.max(...evs.map(e => e.end)) / 30) * 30; if (start > 1380) start = 600; }
    const cal = calRef.current;
    if (cal) {
      cal.scrollTop = Math.max(0, start * H / 60 - 90);
      const col = cal.querySelectorAll<HTMLElement>('.col')[day]; if (col) cal.scrollLeft = Math.max(0, col.offsetLeft - 60);
    }
    createAt(day, start);
  };

  const saveFile = async () => {
    if (editRef.current) closeEditor();
    const cur = get();
    const { id, src } = buildFile(p.pageSrc, cur);
    const name = (cur.title || '여행일정').replace(/[\\/:*?"<>|]/g, '').trim() + '.html';
    const r = await host.exportFile(src, name, id, cur);
    if (!r) return;
    if (host.app) { toast('“' + name + '” 파일로 내보냈어요'); return; }
    const now = new Date(); setSavedAt(String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0'));
    setUnsaved(false);
    if (r === 'file') toast('“' + name + '” 파일에 저장했어요');
    else toast('“' + name + '” 파일을 다운로드했어요. 다음부터는 이 파일을 열어서 쓰세요. 지금 연 파일에는 반영되지 않아요.', '확인', () => { }, true);
  };
  const print = () => { setMore(false); if (editRef.current) closeEditor(); if (host.app) host.print(); else window.print(); };

  // 최신 처리기를 전역 이벤트에서 쓰려고 ref에 담음
  const live = useRef({ saveFile, print, doUndo, closeEditor });
  live.current = { saveFile, print, doUndo, closeEditor };

  useEffect(() => { document.title = (t.title || '여행') + ' 일정'; }, [t.title]);
  // 일정표 첫 스크롤(자식 effect)보다 먼저 붙어야 해서 layout effect
  useLayoutEffect(() => { document.body.dataset.tab = tab; }, [tab]);
  useEffect(() => { document.body.classList.toggle('more-open', more); }, [more]);

  useEffect(() => {
    const down = (e: PointerEvent) => {
      const el = e.target as Element;
      if (editRef.current && !el.closest('#editor') && !el.closest('#toast')) live.current.closeEditor();
      if (!el.closest('#moreMenu,#moreBtn')) setMore(false);
      if (!el.closest('#toast')) setToast(s => (s && !s.sticky ? null : s));
    };
    const key = (e: KeyboardEvent) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '');
      const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (e.key === 'Escape') {
        setToast(null);
        if (document.body.classList.contains('more-open')) setMore(false);
        else if (editRef.current) live.current.closeEditor(true);
        else if (selRef.current) setSelected(null);
      }
      // 맥 앱은 메뉴(편집 › 되돌리기)가 ⌘Z를 받음
      else if (mod && !e.shiftKey && !e.altKey && k === 'z' && !typing && !editRef.current && !(isApp && isMac)) { e.preventDefault(); live.current.doUndo(); }
      else if (mod && k === 's') { e.preventDefault(); if (host.app) toast('고친 내용은 자동으로 저장돼요'); else live.current.saveFile(); }
      else if (host.app && !isMac && mod && k === 'p') { e.preventDefault(); live.current.print(); }
      else if (host.app && !isMac && mod && e.shiftKey && k === 'e') { e.preventDefault(); live.current.saveFile(); }
    };
    const beforeUnload = (e: BeforeUnloadEvent) => { if (unsavedRef.current) { e.preventDefault(); e.returnValue = ''; } };
    const beforePrint = () => { if (editRef.current) live.current.closeEditor(); };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('keydown', key);
    window.addEventListener('beforeunload', beforeUnload);
    window.addEventListener('beforeprint', beforePrint);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('keydown', key);
      window.removeEventListener('beforeunload', beforeUnload);
      window.removeEventListener('beforeprint', beforePrint);
    };
  }, []);
  const unsavedRef = useRef(unsaved); unsavedRef.current = unsaved;

  // 같은 파일을 연 다른 탭이 저장하면 알려줌. 그냥 두면 마지막에 고친 탭이 덮어씀
  useEffect(() => {
    if (host.app || !host.storageKey) return;
    const on = (e: StorageEvent) => {
      if (e.key !== host.storageKey!() || !e.newValue) return;
      toast('다른 탭에서 이 여행을 고쳤어요', '불러오기', () => {
        let d: any = null; try { d = JSON.parse(localStorage.getItem(host.storageKey!()) || 'null'); } catch { /* */ }
        if (!d || !d.state) return;
        setEditing(null); setSelected(null); fresh.current = null;
        store.replace(d.state); store.clearHistory(); setUnsaved(true);
      });
    };
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }, []);

  // 앱 메뉴(맥)에서 오는 명령
  useEffect(() => {
    if (!host.app) return;
    const on = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (id === 'export') live.current.saveFile();
      else if (id === 'print') live.current.print();
      else if (id === 'undo') {
        const a = document.activeElement;
        if (a && /INPUT|TEXTAREA/.test(a.tagName)) document.execCommand('undo');
        else if (!editRef.current) live.current.doUndo();
      }
    };
    window.addEventListener('trip-menu', on);
    return () => window.removeEventListener('trip-menu', on);
  }, []);

  useEffect(() => { if (p.unsaved) toast('파일에 저장하지 않은 변경을 이어서 보여주고 있어요', '파일로 저장', () => live.current.saveFile()); }, []);

  const ctx: Ctx = {
    ...store, toast, selected, setSelected, editing, openEditor, closeEditor, isNewEdit: () => isNew.current,
    createAt, deleteEvent, showEvent, doUndo, focusEv, addCost, calRef, editorApi, coarse, tab,
  };

  const days = t.days;
  const saveLabel = host.app ? 'HTML로 내보내기' : unsaved ? '파일로 저장 •' : savedAt ? '저장됨 ' + savedAt : '파일로 저장';
  const saveTitle = host.app ? '가족에게 보낼 파일 만들기 · 고친 내용은 자동 저장돼요'
    : (unsaved ? '저장 안 된 변경 있음 · ' : savedAt ? '마지막 저장 ' + savedAt + ' · ' : '') + 'Ctrl+S / ⌘S';
  const TABS: [Tab, string][] = [['cal', '일정'], ['list', '목록'], ['costs', '비용'], ['checks', '체크리스트']];

  return (
    <C.Provider value={ctx}>
      <header className="top" data-tauri-drag-region>
        {p.lead}
        <input id="title" className="trip-title" aria-label="여행 이름" placeholder="여행 이름" maxLength={40} value={t.title}
          onChange={e => { const v = e.target.value; update(d => { d.title = v; }); }}
          onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        <span id="range" className="range">{rangeText(t)}</span>
        <div className="tabs" role="tablist" aria-label="보기 전환"
          onKeyDown={e => {
            const i = TABS.findIndex(([k]) => k === tab);
            const j = ({ ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: TABS.length - 1 } as Record<string, number>)[e.key]; if (j == null) return;
            e.preventDefault(); const n = TABS[(j + TABS.length) % TABS.length][0]; flushSync(() => setTab(n));
            document.getElementById('tab-' + n)?.focus();
          }}>
          {TABS.map(([k, label]) => (
            <button key={k} role="tab" id={'tab-' + k} aria-controls={k} aria-selected={tab === k} tabIndex={tab === k ? 0 : -1} onClick={() => setTab(k)}>{label}</button>
          ))}
        </div>
        <div className="spacer" />
        <div className="ctrl">
          <button id="moreBtn" className={'btn more-btn' + (!host.app && unsaved ? ' unsaved' : '')} aria-label="여행 설정과 저장" aria-expanded={more} aria-controls="moreMenu" onClick={() => setMore(!more)}>{MORE_SVG}</button>
          <div className="more" id="moreMenu">
            <input id="start" className="date-in" type="date" aria-label="출발일" value={t.start}
              onChange={e => { const v = e.target.value; if (v) update(d => { d.start = v; }); }} />
            <div className="stepper" role="group" aria-label="여행 일수">
              <button aria-label="하루 줄이기" onClick={() => {
                if (days <= 1) return;
                const last = days - 1;
                if (t.events.some(e => e.day === last)) { toast(last + 1 + '일차에 일정이 있어서 줄일 수 없어요. 먼저 옮기거나 삭제하세요.'); return; }
                if (t.costs.some(c => c.day === last)) { toast(last + 1 + '일차에 비용이 있어서 줄일 수 없어요. 먼저 다른 날로 옮기거나 삭제하세요.'); return; }
                update(d => { d.days--; });
              }}>−</button>
              <span aria-live="polite">{days + '일'}</span>
              <button aria-label="하루 늘리기" onClick={() => {
                if (days >= 21) { toast('최대 21일까지 만들 수 있어요'); return; }
                flushSync(() => update(d => { d.days++; }));
                const c = calRef.current; if (c) c.scrollLeft = c.scrollWidth;
              }}>+</button>
            </div>
            <span className="sr" aria-live="polite">{!host.app && unsaved ? '저장 안 된 변경 있음' : ''}</span>
            <button id="printBtn" className="btn" title="Ctrl+P / ⌘P" onClick={print}>인쇄</button>
            <button id="saveBtn" className={'btn' + (!host.app && unsaved ? ' unsaved' : '')} title={saveTitle} onClick={() => { setMore(false); saveFile(); }}>{saveLabel}</button>
          </div>
          {tab !== 'checks' && <button id="addBtn" className="btn primary" onClick={addEvent}>{tab === 'costs' ? '비용 추가' : '일정 추가'}</button>}
        </div>
      </header>
      <div className="legend" id="legend">
        {CATS.map(c => <span key={c.id}><i style={{ background: c.c }} />{c.name}</span>)}
        <span className={'help ' + (coarse ? 'touch' : 'mouse')}>
          {coarse ? '빈 칸을 탭하면 일정 추가, 길게 눌러 옮기기, 선택 후 점을 끌어 시간 조절'
            : '빈 칸을 드래그하거나 더블클릭해서 추가, 끌어서 옮기기, 선택한 일정의 점을 끌어 시간 조절 · ⌘Z/Ctrl+Z 되돌리기'}
        </span>
      </div>
      <p id="kbdHelp" className="sr">Enter로 편집, 위아래 방향키로 15분 이동(Shift는 1시간), 좌우 방향키로 하루 이동, Alt 또는 Option과 위아래 방향키로 끝나는 시간 조절, Delete로 삭제</p>
      <ListView />
      <Checks />
      <Costs />
      <div className="cal-empty" hidden={t.events.length > 0}>
        <div><b>아직 일정이 없어요</b><span>빈 칸을 끌거나 더블클릭해서 추가할 수도 있어요</span>
          <button type="button" className="btn primary" onClick={addEvent}>첫 일정 추가</button></div>
      </div>
      <Calendar />
      <Editor />
      <div className="toast" id="toast" hidden={!toastS} role="status">
        <span>{toastS?.msg}</span>
        {toastS?.action && <button onClick={() => { const fn = toastS.fn; hideToast(); fn?.(); }}>{toastS.action}</button>}
      </div>
    </C.Provider>
  );
}
