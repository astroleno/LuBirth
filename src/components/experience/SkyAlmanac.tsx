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
import { historyScenes } from '../../history/historyScenes';
import { moonInterval, localMoonLine } from '../../history/moonInterval';
import { sameMoment, type NightMemory } from '../../history/nightMemory';
import type { Night, StarTrail } from '../../history/starTrail';
import { BirthSkyReading, StarPassage, StarSteps } from './StarPassage';
import { sharedGuide, nightStars } from '../../history/skyConnections';
import { momentMoon } from '../../history/moonComparison';
import { MoonGlyph } from './MoonGlyph';
import { formatCivilDate } from '../../utils/formatCivilDate';

export type SkyTrace = 'modern' | 'mansions' | 'clear';

export default function SkyAlmanac({ memory, onPortrait, targetId, origin, birth, anchor, current, observer, trace, onTrace, onYear, onLocate, onTravel, onHome, onNoteTarget, onReadingReady }: {
  memory: NightMemory; onPortrait: () => void; onReadingReady: () => void;
  onNoteTarget: (node: HTMLDivElement | null) => void;
  onHome: (hip: number) => void;
  onTravel: (moment: Observation, hip: number) => void;
  targetId?: string; origin: Observation; birth: Observation | null; anchor?: ObserverState; current: Observation; observer: ObserverState;
  trace: SkyTrace; onTrace: (mode: SkyTrace) => void;
  onYear: (observation: Observation, moonAbove: boolean, guide?: number) => void; onLocate: (guide?: number) => void;
}) {
  // The reading may arrive after the sky on a slow connection. The
  // immersive timer ignores this notification after any user gesture.
  useEffect(onReadingReady, [onReadingReady]);
  const [years, setYears] = useState<Observation[]>([]);
  const historical = origin.source.kind === 'history';
  const historicalView = current.source.kind === 'history';
  const comparison = historical && birth;
  const guide = useMemo(() => comparison ? sharedGuide(comparison, origin) : undefined, [comparison, origin]);
  // The first view fixes the route. Comparing to birth or changing time
  // within the route must never silently choose another guide.
  const [entry] = useState(() => {
    const hip = targetId?.startsWith('hip:') ? Number(targetId.slice(4)) : undefined;
    const pin = memory.active;
    const firstId = pin && hip === pin.hip && sameMoment(pin.moment, origin) ? pin.firstId : undefined;
    return { origin, hip, firstId };
  });
  const [route, setTrail] = useState<StarTrail>();
  const [returned, setReturned] = useState(false);
  useEffect(() => {
    if (!birth || !nightStars(birth).length || entry.origin.source.kind === 'forecast') return;
    let live = true;
    import('../../history/starTrail').then(({ starTrail }) => {
      if (live) setTrail(starTrail(birth, entry.origin, entry.hip, entry.firstId));
    }).catch(() => { /* The two original skies remain available offline. */ });
    return () => { live = false; };
  }, [entry, birth]);
  const trail = historical || current.source.kind === 'birth' ? route : undefined;
  const index = trail && historical ? trail.nights.findIndex(n => n.record.id === origin.source.recordId) : -1;
  const night = trail?.nights[index];
  const home = returned && !historical && current.source.kind === 'birth';
  const mark = memory.active;
  const saved = mark && trail?.star.hip === mark.hip
    ? trail.nights.find(n => sameMoment(n.observation, mark.moment)) : undefined;
  const carried = saved ?? trail?.nights[0];
  const hip = trail?.star.hip ?? (current.source.kind === 'birth' ? entry.hip : undefined);
  const pinned = hip === undefined ? undefined : nightStars(current).find(s => s.hip === hip);
  const star = pinned ?? (historicalView ? guide?.other : guide?.birth);
  const tracking = !!star && targetId === 'hip:' + star.hip;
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
  const transition = (change: () => void) => {
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      change();
      return;
    }
    // Only the sky participates. Dates, controls and audio stay live.
    document.startViewTransition(() => flushSync(change));
  };
  const compare = (moment: Observation) => {
    if (historical ? moment === current : moment.utc === current.utc) return;
    transition(() => onYear(moment, momentMoon(moment).horizon.visibility !== 'below', tracking ? star.hip : undefined));
  };
  const visit = (next: Night) => {
    if (trail) transition(() => {
      setReturned(false);
      onTravel(next.observation, trail.star.hip);
    });
  };
  const returnHome = () => {
    if (trail) transition(() => {
      setReturned(true);
      onHome(trail.star.hip);
    });
  };
  const otherStar = historical && trail && nightStars(origin).find(s => s.hip === trail.star.hip);
  const difference = otherStar && trail ? Math.abs(trail.star.altitudeDeg - otherStar.altitudeDeg)
    : guide ? Math.abs(guide.birth.altitudeDeg - guide.other.altitudeDeg) : undefined;
  const echo = trail && night && trail.echo(night);
  const moon = observer.moon;
  const visible = apparentHorizonDisk(moon).visibility !== 'below';
  const constellation = useMemo(() => {
    const area = iauConstellation(moon.directionEqj);
    return SKY_SYSTEMS.modern.items.find(item => item.id === 'CON modern ' + area.symbol)?.name ?? area.name;
  }, [moon]);
  const separation = anchor && current.utc !== birth?.utc && visible && apparentHorizonDisk(anchor.moon).visibility !== 'below'
    ? angleDegrees(anchor.moon.direction, moon.direction) : null;
  const time = current.clock.slice(0, 5);
  const label = historicalView ? '演示' : current.source.kind === 'forecast' ? '推算' : '';
  return <>
    <div className="sky-switch" data-sky-obstruction role="group" aria-label="星图">
      {([['modern','星座'], ['mansions','二十八宿'], ['clear','留白']] as const).map(([value, name]) =>
        <button key={value} onClick={() => onTrace(value)} aria-pressed={trace === value}>{name}</button>)}
    </div>
    {trail && birth && !historicalView && tracking && <BirthSkyReading
      trail={trail} birth={birth} returned={home} night={(home ? carried : night) ?? trail.nights[0]} />}
    {night && echo && historicalView && <StarPassage echo={echo} saved={saved === night} stored={saved === night && memory.saved}
      onPortrait={onPortrait} onSave={() => {
        if (birth && trail) memory.choose(saved === night ? undefined : { birth, moment: origin, hip: trail.star.hip, firstId: trail.nights[0].record.id });
      }} onNoteTarget={onNoteTarget} key={night.record.id} night={night} moment={origin} />}
    <section className="sky-almanac" data-trail={!!trail || undefined} data-pair={comparison ? true : undefined} data-sky-obstruction aria-label="此地观天">
      <div className="sky-epoch" data-tracking={tracking || undefined} aria-live="polite">
        <p>{lunar ? lunarDateLabel(lunar) : historicalView
          ? historyScenes[origin.source.recordId ?? '']?.title ?? origin.source.label
          : comparison ? '你出生时的天空' : formatCivilDate(current.civilDate)}</p>
        <p>{current.observer.name}　{(lunar || historical) && current.civilDate.replace(/-/g, '.') + '　'}{time}{label && ' · ' + label}</p>
        {comparison && visible && <span className="sky-direction">{localMoonLine(current)} · </span>}
        <button disabled={!visible} onClick={() => onLocate()} aria-label={visible ? '定位月亮' : '月亮在地平线下'}>
          {visible ? (trace === 'modern' ? '月在' + constellation : '仰角 ' + moon.altitudeDeg.toFixed(1) + '°') : '月亮在地平线下'}
          {visible && ' ↗'}
        </button>
        {star && <button className="sky-guide" aria-pressed={tracking} aria-label={'定位' + star.name}
          onClick={() => onLocate(star.hip)}>
          {star.name}{tracking ? ' · 仰角 ' + Math.round(star.altitudeDeg) + '°' : ' ↗'}
        </button>}
        {separation !== null && <span>距出生月位 {separation.toFixed(2)}°</span>}
      </div>
      {comparison && <div className="sky-pair" role="group" aria-label="对照两地天空">
        {[origin, comparison].map(moment => <button key={moment.source.kind} aria-pressed={current === moment}
          onClick={() => compare(moment)}>
          <MoonGlyph phase={momentMoon(moment)} size={26} />
          {moment === comparison ? '我出生时' : Number(origin.civilDate.slice(0, 4)) + ' 年'}
        </button>)}
        <p>{tracking && difference !== undefined
          ? historicalView && echo ? echo.line : star.name + '在两地的仰角相差 ' + difference.toFixed(1) + '°'
          : moonInterval(comparison, origin)}</p>
      </div>}
      {trail && birth && carried && <StarSteps inStory={historicalView} trail={trail} index={index} visit={visit}
        home={home} carried={carried} birth={birth} onHome={returnHome} />}
      {!historical && !home && years.length > 1 && <div className="sky-years" role="group" aria-label="同地月位对照">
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
