import React from 'react';
import type { BirthStory as Story } from '../../history/birthStories';
import { historyReadings } from '../../history/historyReadings';
import { momentMoon } from '../../history/moonComparison';
import { localMoonLine, moonInterval } from '../../history/moonInterval';
import { observerPlaceLabel } from '../../history/historyModel';
import type { Observation } from '../../history/observation';
import { MoonGlyph } from './MoonGlyph';

function MoonPlace({ moment, name }: { moment: Observation; name: string }) {
  const moon = momentMoon(moment);
  return <div>
    <MoonGlyph phase={moon} size={37} />
    <span>{name}<small>{moon.name} · {localMoonLine(moment).replace(/^月在(?=[东西南北])/, '')}</small></span>
  </div>;
}

export default function BirthStory({ birth, stories, onBack, onEnter, onDetails }: {
  birth: Observation; stories: Story[]; onBack: () => void;
  onEnter: (value: Observation) => void; onDetails: (id: string) => void;
}) {
  const [index, setIndex] = React.useState(0);
  const { record, scene, observation, link } = stories[index];
  const passage = historyReadings[record.id];
  const time = record.time;
  const home = birth.observer.name.replace(/代表点$/, '');
  const clock = observation.clock.slice(0, 5);
  const basis = observation.timeBasis.kind === 'local-mean-solar' ? '地方平太阳时' : '当年时制';
  const timeNote = time.precision === 'date-only' ? '只知日期，取 ' + clock + ' 演示'
    : time.precision === 'window' ? '史载' + (time.scope === 'related' ? '相关' : '') + '时段，取 ' + clock + ' 演示'
    : time.scope === 'event' ? '史载 ' + clock : '按相关钟点 ' + clock + ' 演示';
  return <div className="birth-story">
    <button onClick={onBack} className="story-back">‹ 回到出生题记</button>
    <div aria-live="polite" aria-atomic="true" key={record.id} className="story-reading">
      <h2>{scene.title}</h2>
      <p className="story-line">{scene.line}</p>
      {passage && <p className="story-quote">{passage.quote}<cite>　{passage.author}</cite></p>}
      <div className="story-moons">
        <MoonPlace moment={observation} name={scene.place} />
        <MoonPlace moment={birth} name={home.length <= 4 ? home + ' · 出生时' : '你出生时'} />
      </div>
      {link && <p className="story-link" data-connection={link.kind}>{link.line}</p>}
      <p className="story-span">{moonInterval(birth, observation)}</p>
      <p className="story-details">
        {record.date.status === 'conditional_gregorian_interpretation' ? '暂按公历 ' : '公历 '}
        {observation.civilDate.replace(/-/g, '.').replace(/^0+/, '')} · {observerPlaceLabel(observation.observer)}
        <br />{timeNote} · {basis}
      </p>
    </div>
    <div className="moment-actions">
      <button className="story-enter" onClick={() => onEnter(observation)}>去{scene.place}看天空 →</button>
      <button onClick={() => onDetails(record.id)}>史料与钟点</button>
      {stories.length > 1 && <button onClick={event => {
        event.currentTarget.closest('.birth-story')?.scrollTo(0, 0);
        setIndex((index + 1) % stories.length);
      }}>换一篇</button>}
    </div>
  </div>;
}
