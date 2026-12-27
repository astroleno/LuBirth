import { gregorianToLunar, lunarDateLabel } from '../../calendar/lunarCalendar';
import React from 'react';
import type { CelestialState, ObserverState } from '../../astro/celestialState';
import { observationStory } from '../../astro/observationStory';
import type { Observation } from '../../history/observation';
import { formatCivilDate } from '../../utils/formatCivilDate';
import { historyReadings } from '../../history/historyReadings';
import { compareMoons, momentMoon } from '../../history/moonComparison';
import type { NightMemory } from '../../history/nightMemory';
import { PortraitNight } from './PortraitNight';
import type { BirthStory as Story } from '../../history/birthStories';
import { historyScenes } from '../../history/historyScenes';
import { skyLinks } from '../../history/skyConnections';
import { moonInterval } from '../../history/moonInterval';
import BirthStory from './BirthStory';
import { MoonGlyph } from './MoonGlyph';

export type CaptionMode = 'open' | 'quiet';

export default function MomentCaption({ memory, onReadNight, observation, birth, stories, onRead, onIntroReady, celestial, observer, portrait, mode, onChange, onSky, onCompare, onReturn, lastComparison, onRevisit }: {
  memory: NightMemory; onReadNight: () => void; observation: Observation; birth?: Observation | null; celestial: CelestialState; observer: ObserverState;
  portrait: boolean; mode: CaptionMode; onChange: (mode: CaptionMode) => void;
  lastComparison?: Observation; onRevisit: (moment: Observation) => void;
  stories?: Story[]; onRead: () => void; onIntroReady: () => void;
  onSky: (guide?: number) => void; onCompare: (recordId?: string) => void; onReturn: () => void;
}) {
  const { phase, light, name, day, position, belowHorizon } = React.useMemo(() => observationStory(celestial, observer), [celestial, observer]);
  const [more, setMore] = React.useState(false);
  const history = observation.source.kind === 'history';
  const forecast = observation.source.kind === 'forecast';
  const open = mode !== 'quiet';
  const [reading, setReading] = React.useState(false);
  React.useEffect(() => { if (!open) setReading(false); }, [open]);
  const kept = observation.source.kind === 'birth' && memory.active;
  const inscription = kept && <PortraitNight memory={memory} onRead={onReadNight} />;
  const invitation = observation.source.kind === 'birth' && stories?.[0];
  React.useEffect(() => {
    if (invitation || history || memory.letter) onIntroReady();
  }, [invitation, history, memory.letter, onIntroReady]);
  const read = () => { setReading(true); setMore(false); onRead(); };
  const historicalId = history && observation.source.recordId;
  const scene = historicalId && historyScenes[historicalId];
  const connection = React.useMemo(() => open && history && birth
    ? compareMoons(momentMoon(birth), momentMoon(observation)) : undefined, [open, history, birth, observation]);
  const [traditional, setTraditional] = React.useState(false);
  const lunar = !history && gregorianToLunar(observation.civilDate);
  const civil = formatCivilDate(observation.civilDate);
  const title = history ? observation.source.label : traditional && lunar ? lunarDateLabel(lunar) : civil;
  const place = observation.observer.name;
  const passage = history && observation.source.recordId ? historyReadings[observation.source.recordId] : undefined;
  const date = observation.civilDate.replace(/-/g, '.').replace(/^0+/, '');
  const span = history && birth ? moonInterval(birth, observation) : undefined;
  const echo = React.useMemo(() => history && birth ? skyLinks(birth, observation)[0] : undefined, [history, birth, observation]);
  const lead = invitation && <button className="moon-invitation" onClick={read}>
    <span>{invitation.invitation}</span>{invitation.scene.title} <span aria-hidden="true">→</span>
  </button>;
  return <section className="moment-caption" data-expanded={open} aria-label={forecast ? '未来的月相' : history ? title : '你出生时的天空'}>
    <div className="moment-intro">
      {history && scene && historicalId ? <><small>{date} · {place} · {observation.clock.slice(0,5)}{history && ' 演示'}</small>
        <p>{scene.arrival ?? passage?.quote ?? scene.line}</p>
        {passage && <cite>{passage.author}《{passage.work}》</cite>}
        {span && <small>{echo?.line ?? span}</small>}
        <button className="intro-sky" onClick={() => onSky(echo?.hip)}>从此地观天 <span aria-hidden="true">→</span></button>
      </> : <>{title}<small>{place}　{observation.clock.slice(0,5)}{forecast ? ' · 推算' : history ? ' · 演示' : ''}</small>
        {inscription || lead}
        {!kept && invitation && invitation.link?.hip && <button className="intro-sky" onClick={() => onSky(invitation.link?.hip)}>
          先看我出生时的{invitation.link.starName} <span aria-hidden="true">↗</span>
        </button>}</>}
    </div>
    {reading && open && invitation && birth && stories ?
      <BirthStory stories={stories} birth={birth} onBack={() => { setReading(false); onChange('open'); }}
        onEnter={onRevisit} onDetails={onCompare} /> : <>
    <button className="moment-toggle" aria-expanded={open} onClick={() => {
      setMore(false); onChange(open ? 'quiet' : 'open');
    }}>
      <MoonGlyph phase={phase} size={22} />
      <span>{title}</span>
      <span className="moment-chevron" aria-hidden="true" />
    </button>
    {!open && inscription}
    {open && <div className="moment-body">
      {inscription}
      {scene && !passage && <p className="moment-passage">{scene.line}</p>}
      {passage && <p className="moment-passage">{passage.quote}　<span>— {passage.author}</span></p>}
      <button className="moment-date" aria-expanded={more} onClick={() => { onChange('open'); setMore(!more); }}>
        {history && <span>{date} · </span>}
        {history && observation.observer.precision === 'representative' ? place.replace(/代表点$/, '') : place}
        <span> · {observation.clock}{history && ' 演示'}</span>
        {!history && <span> · {name}{forecast && ' · 推算'}</span>}
        {belowHorizon && <span>（当地地平线下）</span>}
      </button>
      {lead}
      {span && <p className="moment-span">{span}</p>}
      {connection && <p className="moment-connection">{echo?.line ?? connection.light}</p>}
      {more && <div className="moment-facts">
        {connection && <p>{echo && connection.light + '。'}{connection.comparison}</p>}
        {span && <p>按两地所选时刻之间，月相经过望的次数推算。</p>}
        {historicalId && <button onClick={() => onCompare(historicalId)}>查看史料与钟点 ↗</button>}
        {lunar && <button type="button" className="moment-calendar" onClick={() => setTraditional(value => !value)}>
          {traditional ? civil : lunarDateLabel(lunar)} ⇄
        </button>}
        <p>{history && name + ' · '}{day}，{position}。{belowHorizon && portrait && '合影展示这一刻的月相。'}</p>
        {!connection && name !== light && <p>{light}</p>}
        {history && <p>{place} · {observation.timeSelection.label}</p>}
      </div>}
      <div className="moment-actions">
        <button onClick={() => onSky(echo?.hip)}>{forecast ? '按月位观天' : '从此地观天'}</button>
        {(history || forecast) && <button onClick={onReturn}>回到我的天空</button>}
        {birth && <button onClick={() => onCompare()}>相近月相</button>}
        {!history && !forecast && lastComparison && <button onClick={() => onRevisit(lastComparison)} title={lastComparison.source.label}>
          再看 {Number(lastComparison.civilDate.slice(0, 4))} 年
        </button>}
      </div>
    </div>}
    </>}
  </section>;
}
