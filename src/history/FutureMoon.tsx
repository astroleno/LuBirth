import { useEffect, useState } from 'react';
import type { Observation } from './observation';
import { formatCivilDate } from '../utils/formatCivilDate';
import { MoonGlyph } from '../components/experience/MoonGlyph';
import { personalPhase } from './moonPairing';

const forecasts = new WeakMap<Observation, Observation>();

export function FutureMoon({ birth, onObserve }: { birth: Observation; onObserve: (date: Observation) => void }) {
  const [result, setResult] = useState<Observation | null>(() => {
    const cached = forecasts.get(birth);
    return cached && Date.parse(cached.utc) > Date.now() ? cached : null;
  });
  useEffect(() => {
    if (result || Date.parse(birth.utc) >= Date.now()) return;
    // The production script host differs from the page origin. Create the
    // worker from an on-demand module, keeping the entry bundle small.
    let cancelled = false;
    let worker: Worker | undefined;
    import('./lunarForecast.worker?worker&inline').then(({ default: ForecastWorker }) => {
      if (cancelled) return;
      worker = new ForecastWorker();
      worker.onmessage = ({ data }: MessageEvent<Observation | null>) => {
        worker?.terminate();
        if (cancelled || !data) return;
        forecasts.set(birth, data);
        setResult(data);
      };
      worker.onerror = () => worker?.terminate();
      worker.postMessage(birth);
    }).catch(() => worker?.terminate());
    return () => { cancelled = true; worker?.terminate(); };
  }, [birth, result]);
  if (!result || Date.parse(result.utc) <= Date.now()) return null;
  return <button type="button" className="future-moon" onClick={() => onObserve(result)}>
    <MoonGlyph phase={personalPhase(result)} size={42} />
    <span><strong>{result.observer.name} · 未来</strong>
      <span>{formatCivilDate(result.civilDate)}　{result.clock}</span>
    </span>
    <span aria-hidden="true">↗</span>
  </button>;
}
