import { invoke } from '@tauri-apps/api/core';
import { normalize, type Trip } from './model';

// 파일 안의 <script id="trip-data"> 가 정의함. 저장할 때 이 두 줄을 새 데이터로 바꿔 씀
declare const EMBEDDED: unknown;
declare const FILE_ID: string;

export const KEY = 'trip-cal-offline-v1';
export const isApp = '__TAURI_INTERNALS__' in window;
export const isMac = /Mac/.test(navigator.platform || navigator.userAgent);

export type ExportResult = 'file' | 'download' | null;
// 화면이 저장소에 바라는 것. 브라우저(HTML 파일)와 앱(Tauri)이 각자 구현
export interface Host {
  app: boolean;
  save(t: Trip): void;
  exportFile(src: string, name: string, id: string, t: Trip): Promise<ExportResult>;
  print(): void;
  storageKey?(): string;
}

// 브라우저: 고친 내용은 localStorage에 임시로 두고, 파일로 저장해야 확정
export function browserBoot() {
  let saved: any = null;
  try { saved = JSON.parse(localStorage.getItem(KEY + ':' + FILE_ID) || localStorage.getItem(KEY) || 'null'); } catch { /* 저장소 막힘 */ }
  const mine = !!(saved && saved.base === FILE_ID);
  const initial = normalize(mine ? saved.state : EMBEDDED);
  const unsaved = mine && JSON.stringify(normalize(saved.state)) !== JSON.stringify(normalize(EMBEDDED));
  return { initial, unsaved };
}

export function browserHost(): Host {
  let base = FILE_ID;
  const storageKey = () => KEY + ':' + base;
  const cache = (t: Trip) => { try { localStorage.setItem(storageKey(), JSON.stringify({ base, state: t })); } catch { /* 저장소 막힘 */ } };
  return {
    app: false,
    storageKey,
    save: cache,
    async exportFile(src, name, id, t) {
      const blob = new Blob([src], { type: 'text/html' });
      let ok = false;
      const w = window as any;
      if (w.showSaveFilePicker) {
        try {
          const h = await w.showSaveFilePicker({ suggestedName: name, types: [{ description: 'HTML 파일', accept: { 'text/html': ['.html'] } }] });
          const wr = await h.createWritable(); await wr.write(blob); await wr.close(); ok = true;
        } catch (err: any) { if (err && err.name === 'AbortError') return null; }
      }
      if (!ok) {
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      }
      base = id; cache(t);
      return ok ? 'file' : 'download';
    },
    print: () => window.print(),
  };
}

// 앱: 바뀔 때마다 Rust가 Trips/<id>.json 에 씀
export type TripMeta = { id: string; title: string; start: string };
export const api = {
  list: () => invoke<TripMeta[]>('list_trips'),
  load: (id: string) => invoke<string>('load_trip', { id }),
  save: (id: string, t: Trip) => invoke<void>('save_trip', { id, state: JSON.stringify(t) }),
  remove: (id: string, title: string) => invoke<boolean>('delete_trip', { id, title }),
  importHtml: () => invoke<string | null>('import_html'),
};

export function appHost(id: string, onSaved: (t: Trip) => void): Host {
  return {
    app: true,
    save(t) { api.save(id, t).catch(e => console.error(e)); onSaved(t); },
    async exportFile(src, name) { return (await invoke<boolean>('export_html', { src, name })) ? 'file' : null; },
    print() { invoke('print_page').catch(e => console.error(e)); },
  };
}
