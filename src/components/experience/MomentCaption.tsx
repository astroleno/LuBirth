import { gregorianToLunar, lunarDateLabel } from '../../calendar/lunarCalendar';
import React from 'react';
import type { CelestialState, ObserverState } from '../../astro/celestialState';
import { observationStory } from '../../astro/observationStory';
import type { Observation } from '../../history/observation';
import { formatCivilDate } from '../../utils/formatCivilDate';
import { historyReadings } from '../../history/historyReadings';
import { compareMoons, momentMoon } from '../../history/moonComparison';
import { MoonGlyph } from './MoonGlyph';

export type CaptionMode = 'open' | 'quiet';

export default function MomentCaption({ observation, birth, celestial, observer, portrait, mode, onChange, onSky, onCompare, onReturn, lastComparison, onRevisit }: {
  observation: Observation; birth?: Observation | null; celestial: CelestialState; observer: ObserverState;
  portrait: boolean; mode: CaptionMode; onChange: (mode: CaptionMode) => void;
  lastComparison?: Observation; onRevisit: (moment: Observation) => void;
  onSky: () => void; onCompare: () => void; onReturn: () => void;
}) {
  const { phase, light, name, day, position, belowHorizon } = React.useMemo(() => observationStory(celestial, observer), [celestial, observer]);
  const [more, setMore] = React.useState(false);
  const history = observation.source.kind === 'history';
  const forecast = observation.source.kind === 'forecast';
  const open = mode !== 'quiet';
  const connection = React.useMemo(() => open && history && birth
    ? compareMoons(momentMoon(birth), momentMoon(observation)) : undefined, [open, history, birth, observation]);
  const [traditional, setTraditional] = React.useState(false);
  const lunar = !history && gregorianToLunar(observation.civilDate);
  const civil = formatCivilDate(observation.civilDate);
  const title = history ? observation.source.label : traditional && lunar ? lunarDateLabel(lunar) : civil;
  const place = observation.observer.name;
  const passage = history && observation.source.recordId ? historyReadings[observation.source.recordId] : undefined;
  const date = observation.civilDate.replace(/-/g, '.').replace(/^0+/, '');
  const origin = observation.timeSelection.origin;
  const estimated = history && origin !== 'history-recorded-point';
  return <section className="moment-caption" data-expanded={open} aria-label={forecast ? '未来的月相' : history ? title : '你出生时的天空'}>
    <div className="moment-intro">{title}<small>{place}　{observation.clock.slice(0,5)}{forecast ? ' · 推算' : estimated ? ' · 演示' : ''}</small></div>
    <button className="moment-toggle" aria-expanded={open} onClick={() => {
      setMore(false); onChange(open ? 'quiet' : 'open');
    }}>
      <MoonGlyph phase={phase} size={22} />
      <span>{title}</span>
      <span className="moment-chevron" aria-hidden="true" />
    </button>
    {open && <div className="moment-body">
      {passage && <p className="moment-passage">{passage.quote}　<span>— {passage.author}</span></p>}
      <button className="moment-date" aria-expanded={more} onClick={() => { onChange('open'); setMore(!more); }}>
        {history && <span>{date} · </span>}
        {history && observation.observer.precision === 'representative' ? place.replace(/代表点$/, '') : place}
        <span> · {observation.clock}{estimated && ' 演示'}</span>
        {!history && <span> · {name}{forecast && ' · 推算'}</span>}
        {belowHorizon && <span>（当地地平线下）</span>}
      </button>
      {connection && <p className="moment-connection">{connection.light}</p>}
      {more && <div className="moment-facts">
        {connection && <p>{connection.comparison}</p>}
        {lunar && <button type="button" className="moment-calendar" onClick={() => setTraditional(value => !value)}>
          {traditional ? civil : lunarDateLabel(lunar)} ⇄
        </button>}
        <p>{history && name + ' · '}{day}，{position}。{belowHorizon && portrait && '合影展示这一刻的月相。'}</p>
        {!connection && name !== light && <p>{light}</p>}
        {history && <p>{place} · {observation.timeSelection.label}</p>}
      </div>}
      <div className="moment-actions">
        <button onClick={onSky}>{forecast ? '按月位观天' : '从此地观天'}</button>
        {(history || forecast) && <button onClick={onReturn}>回到我的天空</button>}
        {birth && <button onClick={onCompare}>相近月相</button>}
        {!history && !forecast && lastComparison && <button onClick={() => onRevisit(lastComparison)} title={lastComparison.source.label}>
          再看 {Number(lastComparison.civilDate.slice(0, 4))} 年
        </button>}
      </div>
    </div>}
  </section>;
}
