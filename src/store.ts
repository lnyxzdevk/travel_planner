import { useRef, useState } from 'react';
import { produce } from 'immer';
import { normalize, syncLinked, type Trip } from './model';

// 여행 상태 + 되돌리기 기록. mutate는 화면만, save는 기록·저장까지(끌기 중에는 mutate만 부르고 끝날 때 save)
export function useTrip(initial: Trip, onSave: (t: Trip) => void) {
  const ref = useRef(initial);
  const [t, setT] = useState(initial);
  const hist = useRef<string[]>([]);
  const last = useRef(JSON.stringify(initial));
  const histT = useRef(0);
  const saveCb = useRef(onSave);
  saveCb.current = onSave;

  const set = (n: Trip) => { ref.current = n; setT(n); };
  // 지난 상태의 객체는 얼어 있음. 되살릴 때는 복사본을 넣어야 syncLinked가 고칠 수 있음
  const mutate = (fn: (d: Trip) => void) => set(produce(ref.current, d => { fn(d); syncLinked(d); }));
  // 0.8초 안에 이어진 변경은 되돌리기 한 번으로 묶음
  const save = () => {
    const cur = JSON.stringify(ref.current);
    if (last.current && cur !== last.current) {
      if (Date.now() - histT.current > 800) { hist.current.push(last.current); if (hist.current.length > 100) hist.current.shift(); }
      histT.current = Date.now();
    }
    last.current = cur;
    saveCb.current(ref.current);
  };
  const update = (fn: (d: Trip) => void) => { mutate(fn); save(); };
  // 상태를 통째로 바꿈(되돌리기·다른 탭에서 불러오기)
  const replace = (d: unknown) => { const n = normalize(d); set(n); last.current = JSON.stringify(n); };
  const undo = () => {
    const prev = hist.current.pop();
    if (!prev) return false;
    replace(JSON.parse(prev)); histT.current = 0; saveCb.current(ref.current);
    return true;
  };
  const clearHistory = () => { hist.current = []; };
  return { t, get: () => ref.current, mutate, save, update, replace, undo, clearHistory };
}
export type TripStore = ReturnType<typeof useTrip>;
