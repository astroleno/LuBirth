import { useEffect, useRef, useState } from 'react';
import type { Observation } from '../../history/observation';
import type { observationStory } from '../../astro/observationStory';
import { canLocate, locateCurrent } from '../../history/currentLocation';
import { journeyStore } from '../../history/journeyStore';
import { MoonGlyph } from './MoonGlyph';
import { formatCivilDate } from '../../utils/formatCivilDate';

export function CurrentMoment({ onResume, observation, story, immersed, expanded, portrait, onLocateMoon, onToggle, hold }: {
  onResume?: () => void; portrait: boolean; onLocateMoon: () => void;
  expanded: boolean; onToggle: () => void;
  observation: Observation; story: ReturnType<typeof observationStory>; immersed: boolean; hold: () => void;
}) {
  const [status, setStatus] = useState<'idle' | 'locating' | 'unavailable'>('idle');
  // A permission prompt can outlive the place caption. Opening the form
  // or moving to the sky cancels the pending camera change.
  const pending = useRef<ReturnType<typeof locateCurrent>>();
  useEffect(() => () => { pending.current = undefined; }, [observation]);
  useEffect(() => {
    if (status !== 'unavailable') return;
    const timer = setTimeout(() => setStatus('idle'), 4200);
    return () => clearTimeout(timer);
  }, [status]);
  const locate = async () => {
    if (status === 'locating') return;
    setStatus('locating');
    const request = pending.current = locateCurrent(true);
    const place = await request;
    if (pending.current !== request) return;
    pending.current = undefined;
    if (place && journeyStore.getSnapshot().current === observation) {
      hold();
      journeyStore.setCurrentPlace(observation, place);
      setStatus('idle');
    } else setStatus('unavailable');
  };
  const date = <>{formatCivilDate(observation.civilDate)} · {observation.clock.slice(0,5)} · {story.name}</>;
  return <div className="experience-observation current-moment">
    <p>此刻 · {observation.observer.name}
      {!immersed && canLocate() && <button type="button" className="current-locate"
        onClick={locate} title="使用当前位置" aria-label="使用当前位置" disabled={status === 'locating'}>
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <circle cx="12" cy="12" r="7.8" /><circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none" />
          <path d="M12 1v5m0 12v5M1 12h5m12 0h5" />
        </svg>
      </button>}
    </p>
    {immersed ? <p>{date}</p> : <button type="button" className="current-phase" onClick={onToggle}
      aria-expanded={expanded} title={expanded ? '收起月相详情' : '查看月相详情'}>
      <MoonGlyph phase={story.phase} size={19} />
      <span>{date}</span>
      <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" aria-hidden="true">
        <path d="M2 8L6 4L10 8" />
      </svg>
    </button>}
    {(immersed || expanded) && <div className="current-moon">
      <div>当地{story.position}{portrait && story.belowHorizon && '，合影展示此刻月相'}</div>
      <div className="current-details">
        {story.light !== story.name && <span>{story.light}</span>}
        {!immersed && <button type="button" onClick={onLocateMoon}>
          查看真实月位 <span aria-hidden="true">↗</span>
        </button>}
      </div>
    </div>}
    {immersed && <small className="immersion-hint">轻点月亮看月况，轻点空白唤回操作</small>}
    {!immersed && onResume && <button className="night-resume" onClick={onResume}>
      <span aria-hidden="true">✦　</span>重温留住的那一夜 <span aria-hidden="true">↗</span>
    </button>}
    {!immersed && status !== 'idle' && <p role="status">{status === 'locating'
      ? '正在获取当前位置…' : '暂时无法定位，仍显示' + observation.observer.name + '。'}</p>}
  </div>;
}
