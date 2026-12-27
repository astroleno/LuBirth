import React, { useState } from 'react';
import type { Night, StarTrail } from '../../history/starTrail';
import { historyReadings } from '../../history/historyReadings';
import type { Observation } from '../../history/observation';
import { atRecordSite, observerPlaceLabel } from '../../history/historyModel';

type Echo = ReturnType<StarTrail['echo']>;
const year = (night: Night) => Number(night.observation.civilDate.slice(0, 4));
function height(altitude: number) {
  if (Math.abs(altitude) < .5) return '近地平线';
  return (altitude < 0 ? '地平线下 ' : '') + Math.round(Math.abs(altitude)) + '°';
}

export function StarPassage({ night, moment, onNoteTarget, echo, saved, stored, onSave, onPortrait }: {
  night: Night; moment: Observation; onNoteTarget: (node: HTMLDivElement | null) => void;
  onPortrait: () => void; echo: Echo; saved: boolean; stored: boolean; onSave: () => void;
}) {
  const { record, scene } = night;
  const [expanded, setExpanded] = useState(false);
  const quote = historyReadings[record.id];
  const source = record.sources[scene.source ?? 0];
  const line = quote ? quote.quote : scene.line;
  const continuation = quote ? scene.line : scene.arrival;
  const note = moment.timeBasis.kind === 'local-mean-solar' ? '地方平太阳时' : '按所选时制换算';
  const sameSite = atRecordSite(record, moment.observer);
  return <aside className="star-passage" aria-label="星下题记" data-sky-obstruction data-expanded={expanded || undefined}>
    <div className="passage-lines" aria-live="polite">
      <p>{line}</p>
      {continuation && <p className="passage-tail">{continuation}</p>}
      <p className="passage-echo" aria-label="与你的联系">{echo.home.line}</p>
    </div>
    <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {quote ? quote.author + '《' + quote.work + '》' : '据史料转述'}　{expanded ? '收起 －' : <>{continuation && <span className="passage-more">续读与</span>}出处<span className="with-moon">与月位</span> ＋</>}
    </button>
    <span className="passage-save"><button type="button" aria-pressed={saved} onClick={onSave}
      aria-label={stored ? '从本机移除这一夜' : saved ? '取消留住这一夜' : '留住这一夜，陪我回到出生时'}>
      <span aria-hidden="true">{saved ? '✦' : '✧'}</span> {stored ? '从本机移除' : saved ? '已留此夜' : '留住此夜'}
    </button></span>
    {saved && <button type="button" className="passage-portrait" onClick={onPortrait}>带回合照 <span aria-hidden="true">↗</span></button>}
    <div ref={onNoteTarget} className="passage-moon" hidden={!expanded} />
    {expanded && <div className="passage-sources">
      <p>{record.name}</p>
      <p>{record.date.original} · {record.date.status === 'conditional_gregorian_interpretation' && '暂按公历 '}
        {moment.civilDate} · {observerPlaceLabel(moment.observer)}{!sameSite && '（自选观测点）'}</p>
      <p>{moment.timeSelection.label} {note}。星位按演示时刻推算，未计天气与遮挡。</p>
      <a href={scene.retellingUrl ?? source.url} target="_blank" rel="noreferrer">阅读出处 ↗</a>
      {scene.retellingUrl && scene.retellingUrl !== source.url &&
        <a href={source.url} target="_blank" rel="noreferrer">日期依据 ↗</a>}
      <p className="passage-calc">换到你出生的同一刻，{echo.home.place} · {echo.home.light}，太阳仰角 {Math.round(echo.home.sun)}°，引路星{echo.home.altitude < -.5 ? '在' : echo.home.altitude >= .5 ? '仰角 ' : ''}{height(echo.home.altitude)}。星位是推算值，白昼也会标出。</p>
      <p>留住一夜，带回出生合照。可在合照上选择存到本机。</p>
    </div>}
  </aside>;
}

// The observer stays at the exact birth instant. The second clock is
// only a local, derived reading and never changes the rendered scene.
export function BirthSkyReading({ trail, birth, night, returned }: {
  trail: StarTrail; birth: Observation; night: Night; returned: boolean;
}) {
  const { memory, meeting, home } = trail.echo(night);
  const location = birth.observer.name.length <= 7 ? birth.observer.name : '出生地';
  if (returned) return <aside className="birth-sky-reading star-homecoming" data-sky-obstruction aria-label="回到出生时">
    <div aria-live="polite">
      <small>{year(night)} · {home.place}　{home.image}</small>
      <p>回到{location}，{birth.clock.slice(0, 5)}。<br />这一刻，你来到人间。</p>
      <p className="home-line">{home.line.replace(/^你出生(?:的那一刻|时)，/, '')}</p>
    </div>
    {!home.sameSite && <div className="home-angles">
      <div>{trail.star.name} · 此刻两地的仰角</div>
      <div className="star-hours">
        <span>{home.place}　{height(home.altitude)}</span><i aria-hidden="true" />
        <span>出生地　{height(trail.star.altitudeDeg)}</span>
      </div>
    </div>}
  </aside>;
  return <aside className="birth-sky-reading" aria-label="出生时的星光" data-sky-obstruction>
    <p aria-live="polite">{memory}</p>
    {meeting && <div className="star-hours" aria-label="出生地的星高推算">
      <span>出生时 {birth.clock.slice(0, 5)}　{Math.round(trail.star.altitudeDeg)}°</span>
      <i aria-hidden="true" />
      <span>约 {meeting.clock}　{Math.round(meeting.altitude)}°</span>
    </div>}
  </aside>;
}

export function StarSteps({ trail, index, visit, inStory, birth, carried, home, onHome }: {
  inStory: boolean; home: boolean; birth: Observation; carried: Night; onHome: () => void;
  trail: StarTrail; index: number; visit: (night: Night) => void;
}) {
  const previous = trail.nights[index - 1], next = trail.nights[index + 1];
  const last = !next && !home;
  const destination = next ?? trail.nights[0];
  const place = atRecordSite(destination.record, destination.observation.observer) ? destination.scene.place : '自选地点';
  const clock = birth.clock.slice(0, 5);
  const preview = last ? '带着' + trail.echo(carried).home.image + '回去'
    : inStory ? trail.bridges[index] : destination.scene.title;
  return <nav className="star-steps" aria-label={'沿' + trail.star.name + '读往事'}>
    {home && carried !== destination
      ? <button type="button" className="step-back" onClick={() => visit(carried)}>‹ 重读所留</button>
      : previous && <button type="button" className="step-back" onClick={() => visit(previous)}
        aria-label={'上一夜，' + previous.scene.title}>‹ 上一夜</button>}
    <button type="button" className="step-on" data-return={last || undefined}
      onClick={last ? onHome : () => visit(destination)}
      aria-label={last ? '沿' + trail.star.name + '回到我出生时，' + clock
        : (home ? '再读首夜，' : '沿' + trail.star.name + '去') + destination.scene.title + (inStory ? '，' + preview : '')}>
      <span>{last ? '回到我出生时' : home ? '再读首夜' : '循' + trail.star.name}</span>
      <span className="star-destination">{last ? clock : year(destination) + ' · ' + place} {home ? '↶' : '→'}</span>
      <small className="star-thread">{preview}</small>
    </button>
  </nav>;
}
