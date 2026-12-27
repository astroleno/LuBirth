import { useEffect, useState } from 'react';
import { isHistoryRecordId } from './historyModel';
import { readObservation, type Observation } from './observation';
import type { NightLetter } from './nightLetter';

// Only an explicit second action writes birth information beyond the tab.
// Captions and coordinates of the guiding star are derived, never trusted from disk.
export type NightMark = { birth: Observation; moment: Observation; hip: number; firstId?: string };
export const NIGHT_KEY = 'lubirth.kept-night.v1';
type Scope = 'sessionStorage' | 'localStorage';

export function sameMoment(a: Observation, b: Observation) {
  return a.utc === b.utc && a.civilDate === b.civilDate && a.clock === b.clock
    && a.observer.latitude === b.observer.latitude && a.observer.longitude === b.observer.longitude
    && a.source.kind === b.source.kind && a.source.recordId === b.source.recordId;
}
function sameMark(a?: NightMark, b?: NightMark) {
  return !!a && !!b && a.hip === b.hip && a.firstId === b.firstId && sameMoment(a.birth, b.birth) && sameMoment(a.moment, b.moment);
}
export function readMark(text: string | null): NightMark | undefined {
  if (!text || text.length > 24000) return;
  try {
    const raw = JSON.parse(text);
    const birth = readObservation(raw.birth), moment = readObservation(raw.moment);
    if (birth?.source.kind === 'birth' && moment?.source.kind === 'history'
      && isHistoryRecordId(moment.source.recordId) && Number.isInteger(raw.hip) && raw.hip > 0)
      return { birth, moment, hip: raw.hip, firstId: isHistoryRecordId(raw.firstId) ? raw.firstId : undefined };
  } catch { /* Ignore a corrupt entry without disturbing the rest of the journey. */ }
}
function read(scope: Scope) {
  try { return readMark(window[scope].getItem(NIGHT_KEY)); } catch { return undefined; }
}
function write(scope: Scope, mark?: NightMark) {
  try {
    const storage = window[scope];
    if (mark) storage.setItem(NIGHT_KEY, JSON.stringify(mark));
    else storage.removeItem(NIGHT_KEY);
    return mark ? sameMark(mark, read(scope)) : !storage.getItem(NIGHT_KEY);
  } catch { return false; }
}

export function useNightMemory(birth: Observation | null) {
  const [local, setLocal] = useState(() => read('localStorage'));
  const [tab, setTab] = useState(() => read('sessionStorage'));
  const [message, setMessage] = useState('');
  const [resolved, setResolved] = useState<{ mark: NightMark; letter?: NightLetter }>();
  const active = tab && birth && sameMoment(tab.birth, birth) ? tab
    : local && birth && sameMoment(local.birth, birth) ? local : undefined;
  const saved = sameMark(active, local);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === NIGHT_KEY || event.key === null) setLocal(read('localStorage'));
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  useEffect(() => {
    if (!active) { setResolved(undefined); return; }
    let live = true;
    import('./nightLetter').then(({ nightLetter }) => {
      if (live) setResolved({ mark: active, letter: nightLetter(active) });
    }).catch(() => { if (live) setResolved({ mark: active }); });
    return () => { live = false; };
  }, [active]);
  useEffect(() => setMessage(''), [birth]);
  const choose = (mark?: NightMark) => {
    if (!mark && saved && !sameMark(active, read('localStorage'))) {
      setLocal(read('localStorage'));
      setMessage('本机记录已经改变，未移除其他页的夜晚。');
      return;
    }
    if (!mark && saved && !write('localStorage')) {
      setMessage('未能移除本机记录，请检查浏览器存储权限。');
      return;
    }
    if (!mark && saved) setLocal(undefined);
    const ok = write('sessionStorage', mark);
    setTab(mark);
    setMessage(ok ? '' : mark ? '仅在当前页面留住，可保存纪念卡。' : '本页已移除，未能更新浏览器记录。');
  };
  const persist = () => {
    if (!active) return;
    const previous = read('localStorage');
    if (previous && !sameMark(previous, local) && !sameMark(previous, active)) {
      setLocal(previous);
      setMessage('另一页刚保存了一夜。请再次选择是否替换。');
      return;
    }
    if (write('localStorage', active)) {
      setLocal(active); setMessage('');
    } else setMessage('未能存到本机，请用留念保存图片。');
  };
  const resume = () => { if (local) choose(local); };
  const current = resolved?.mark === active ? resolved : undefined;
  return { active, local, saved, message, choose, persist, resume,
    letter: current?.letter, unavailable: !!current && !current.letter };
}
export type NightMemory = ReturnType<typeof useNightMemory>;
