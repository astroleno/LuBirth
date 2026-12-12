import { flushSync } from 'react-dom';
import { useEffect, useMemo, useState } from 'react';
import type { ObserverState } from '../../astro/celestialState';
import { angleDegrees } from '../../astro/referenceFrames';
import { apparentHorizonDisk } from '../../astro/apparentHorizon';
import { iauConstellation } from '../../astro/iauConstellations';
import { gregorianToLunar, lunarDateLabel } from '../../calendar/lunarCalendar';
import { lunarReunion } from '../../calendar/lunarReunion';
import { SKY_SYSTEMS } from '../../spikes/sky/skyCultures';
import type { Observation } from '../../history/observation';
import { formatCivilDate } from '../../utils/formatCivilDate';

export type SkyTrace = 'modern' | 'mansions' | 'clear';

export default function SkyAlmanac({ origin, birth, anchor, current, observer, trace, onTrace, onYear, onLocate }: {
  origin: Observation; birth: Observation | null; anchor?: ObserverState; current: Observation; observer: ObserverState;
  trace: SkyTrace; onTrace: (mode: SkyTrace) => void;
  onYear: (observation: Observation) => void; onLocate: () => void;
}) {
  const [years, setYears] = useState<Observation[]>([]);
  const historical = origin.source.kind === 'history';
  const lunar = !historical && gregorianToLunar(current.civilDate);
  useEffect(() => {
    if (!birth || historical) return;
    let cancelled = false;
    const moments = [birth];
    if (origin.source.kind === 'forecast') moments.push(origin);
    Promise.all(([-1, 1] as const).map(dir => lunarReunion(birth, dir).catch(() => null))).then(results => {
      if (cancelled) return;
      for (const moment of results) if (moment) moments.push(moment);
      setYears(moments.sort((a, b) => a.utc.localeCompare(b.utc)));
    });
    return () => { cancelled = true; };
  }, [birth, historical, origin]);
  const compare = (moment: Observation) => {
    if (moment.utc === current.utc) return;
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onYear(moment);
      return;
    }
    // Only the sky participates. Dates, controls and audio stay live.
    document.startViewTransition(() => flushSync(() => onYear(moment)));
  };
  const moon = observer.moon;
  const visible = apparentHorizonDisk(moon).visibility !== 'below';
  const constellation = useMemo(() => {
    const area = iauConstellation(moon.directionEqj);
    return SKY_SYSTEMS.modern.items.find(item => item.id === 'CON modern ' + area.symbol)?.name ?? area.name;
  }, [moon]);
  const separation = anchor && current.utc !== birth?.utc && visible && apparentHorizonDisk(anchor.moon).visibility !== 'below'
    ? angleDegrees(anchor.moon.direction, moon.direction) : null;
  const time = current.clock.slice(0, 5);
  const label = historical ? '演示' : current.source.kind === 'forecast' ? '推算' : '';
  return <>
    <div className="sky-switch" data-sky-obstruction role="group" aria-label="星图">
      {([['modern','星座'], ['mansions','二十八宿'], ['clear','留白']] as const).map(([value, name]) =>
        <button key={value} onClick={() => onTrace(value)} aria-pressed={trace === value}>{name}</button>)}
    </div>
    <section className="sky-almanac" data-sky-obstruction aria-label="此地观天">
      <div className="sky-epoch" aria-live="polite">
        <p>{lunar ? lunarDateLabel(lunar) : historical ? origin.source.label : formatCivilDate(current.civilDate)}</p>
        <p>{current.observer.name}　{(lunar || historical) && current.civilDate.replace(/-/g, '.') + '　'}{time}{label && ' · ' + label}</p>
        <button disabled={!visible} onClick={onLocate} aria-label={visible ? '定位月亮' : '月亮在地平线下'}>
          {visible ? (trace === 'modern' ? '月在' + constellation : '仰角 ' + moon.altitudeDeg.toFixed(1) + '°') : '月亮在地平线下'}
          {visible && ' ↗'}
        </button>
        {separation !== null && <span>距出生月位 {separation.toFixed(2)}°</span>}
      </div>
      {years.length > 1 && <div className="sky-years" role="group" aria-label="同地月位对照">
        {years.map(moment => {
          const year = Number(moment.civilDate.slice(0, 4));
          const role = moment.source.kind === 'birth' ? '出生' : moment.source.kind === 'forecast' ? '相近月相' : moment.source.label;
          return <button key={moment.utc} onClick={() => compare(moment)} aria-pressed={moment.utc === current.utc}>
            {year}<small>{role}</small>
          </button>;
        })}
      </div>}
    </section>
  </>;
}
