import { useEffect, useRef, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { defaultState, normalize, type Trip } from './model';
import { api, appHost, isMac, type TripMeta } from './host';
import TripView from './TripView';

const MENU_SVG = <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>;
const PLUS_SVG = <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>;

// 앱 화면: 왼쪽 여행 목록 + 오른쪽 일정 화면. 여행 하나 = Trips/<id>.json 하나
export default function Shell({ pageSrc }: { pageSrc: string }) {
  const [trips, setTrips] = useState<TripMeta[]>([]);
  const [cur, setCur] = useState<{ id: string; t: Trip } | null>(null);
  const [ready, setReady] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('side-collapsed') === '1');
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const open = async (id: string) => {
    const raw = await api.load(id);
    let d: unknown = null; try { d = JSON.parse(raw); } catch { /* 깨진 파일은 빈 여행으로 */ }
    setCur({ id, t: normalize(d) });
    localStorage.setItem('lastTrip', id);
  };
  const newTrip = async () => {
    const id = crypto.randomUUID().toUpperCase(), t = { ...defaultState(), days: 4 };
    await api.save(id, t);
    setTrips(await api.list());
    setCur({ id, t }); localStorage.setItem('lastTrip', id);
  };
  const importHtml = async () => {
    const id = await api.importHtml();
    if (!id) return;
    setTrips(await api.list()); await open(id);
  };
  const remove = async (id: string) => {
    setMenu(null);
    const tr = trips.find(x => x.id === id);
    if (!(await api.remove(id, tr?.title || ''))) return;
    const l = await api.list(); setTrips(l);
    if (cur?.id === id) { if (l[0]) await open(l[0].id); else setCur(null); }
  };
  const toggle = () => setCollapsed(c => !c);
  useEffect(() => { localStorage.setItem('side-collapsed', collapsed ? '1' : '0'); }, [collapsed]);
  // 고치는 중에 줄이 움직이지 않게 순서는 그대로 두고 이름·날짜만 갱신
  const onSaved = (id: string, t: Trip) => setTrips(l => l.map(x => (x.id === id ? { ...x, title: t.title, start: t.start } : x)));

  const live = useRef({ newTrip, importHtml, toggle }); live.current = { newTrip, importHtml, toggle };
  useEffect(() => {
    (async () => {
      const l = await api.list(); setTrips(l);
      const pick = l.find(x => x.id === localStorage.getItem('lastTrip')) || l[0];
      if (pick) await open(pick.id);
      setReady(true);
    })();
    // 맥 메뉴 명령. 일정 화면 몫(되돌리기·내보내기·인쇄)은 그쪽으로 넘김
    const un = listen<string>('menu', e => {
      const id = e.payload;
      if (id === 'new') live.current.newTrip();
      else if (id === 'import') live.current.importHtml();
      else if (id === 'toggle') live.current.toggle();
      else window.dispatchEvent(new CustomEvent('trip-menu', { detail: id }));
    });
    // 윈도우에는 메뉴 막대가 없어서 단축키를 여기서 받음
    const key = (e: KeyboardEvent) => {
      if (isMac || !e.ctrlKey || e.shiftKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'n') { e.preventDefault(); live.current.newTrip(); }
      else if (k === 'o') { e.preventDefault(); live.current.importHtml(); }
    };
    const down = (e: PointerEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(null); };
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', down, true);
    return () => { un.then(f => f()); document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', down, true); };
  }, []);
  useEffect(() => { menuRef.current?.querySelector('button')?.focus(); }, [menu]);

  const lead = collapsed ? <button className="icon-btn" aria-label="여행 목록 펴기" title={'여행 목록 펴기' + (isMac ? ' (⌃⌘S)' : '')} onClick={toggle}>{MENU_SVG}</button> : null;
  return (
    <div className={'shell' + (collapsed ? ' collapsed' : '')}>
      {!collapsed && (
        <aside className="tripside" aria-label="여행 목록">
          <div className="tripside-h" data-tauri-drag-region>
            <button className="icon-btn" aria-label="여행 목록 접기" title={'여행 목록 접기' + (isMac ? ' (⌃⌘S)' : '')} onClick={toggle}>{MENU_SVG}</button>
          </div>
          <ul>
            {trips.map(tr => (
              <li key={tr.id}>
                <button aria-current={tr.id === cur?.id} title="오른쪽 클릭이나 Delete 키로 휴지통으로 옮길 수 있어요"
                  onClick={() => open(tr.id)}
                  onContextMenu={e => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, id: tr.id }); }}
                  onKeyDown={e => { if (e.key === 'Delete' || (isMac && e.key === 'Backspace' && e.metaKey)) { e.preventDefault(); remove(tr.id); } }}>
                  <span className="st">{tr.title || '이름 없는 여행'}</span>
                  <span className="sd">{tr.start.replaceAll('-', '.')} 출발</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="tripside-f">
            <button className="icon-btn" aria-label="새 여행" title={'새 여행 (' + (isMac ? '⌘N' : 'Ctrl+N') + ')'} onClick={newTrip}>{PLUS_SVG}</button>
          </div>
        </aside>
      )}
      <div className="mainc">
        {cur ? <TripView key={cur.id} initial={cur.t} host={appHost(cur.id, t => onSaved(cur.id, t))} pageSrc={pageSrc} lead={lead} />
          : ready && (
            <>
              {collapsed && <header className="top" data-tauri-drag-region>{lead}</header>}
              <div className="app-empty">
                <button className="btn primary" onClick={newTrip}>새 여행 만들기</button>
              </div>
            </>
          )}
      </div>
      {menu && (
        <div className="ctxmenu" ref={menuRef} role="menu" style={{ left: menu.x, top: menu.y }} onKeyDown={e => { if (e.key === 'Escape') setMenu(null); }}>
          <button role="menuitem" onClick={() => remove(menu.id)}>휴지통으로 이동…</button>
        </div>
      )}
    </div>
  );
}
