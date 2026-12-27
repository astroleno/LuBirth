import React, { useState } from 'react';
import type { Night, StarTrail } from '../../history/starTrail';
import { historyReadings } from '../../history/historyReadings';
import type { Observation } from '../../history/observation';
import { observerPlaceLabel } from '../../history/historyModel';

export function StarPassage({ night, moment, onNoteTarget }: {
  night: Night; moment: Observation; onNoteTarget: (node: HTMLDivElement | null) => void;
}) {
  const { record, scene } = night;
  const [expanded, setExpanded] = useState(false);
  const quote = historyReadings[record.id];
  const source = record.sources[scene.source ?? 0];
  const line = quote ? quote.quote : scene.line;
  const continuation = quote ? scene.line : scene.arrival;
  const note = moment.timeBasis.kind === 'local-mean-solar' ? '地方平太阳时' : '按所选时制换算';
  const sameSite = moment.observer.longitude === night.record.place.observer?.longitude
    && moment.observer.latitude === night.record.place.observer.latitude;
  return <aside className="star-passage" aria-label="星下题记" data-sky-obstruction data-expanded={expanded || undefined}>
    <div className="passage-lines" aria-live="polite">
      <p>{line}</p>
      {continuation && <p className="passage-tail">{continuation}</p>}
    </div>
    <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {quote ? quote.author + '《' + quote.work + '》' : '据史料转述'}　{expanded ? '收起 －' : <>出处<span className="with-moon">与月位</span> ＋</>}
    </button>
    <div ref={onNoteTarget} className="passage-moon" hidden={!expanded} />
    {expanded && <div className="passage-sources">
      <p>{record.name}</p>
      <p>{record.date.original} · {record.date.status === 'conditional_gregorian_interpretation' && '暂按公历 '}
        {moment.civilDate} · {observerPlaceLabel(moment.observer)}{!sameSite && '（自选观测点）'}</p>
      <p>{moment.timeSelection.label} {note}。星位按演示时刻推算，未计天气与遮挡。</p>
      <a href={scene.retellingUrl ?? source.url} target="_blank" rel="noreferrer">阅读出处 ↗</a>
      {scene.retellingUrl && scene.retellingUrl !== source.url &&
        <a href={source.url} target="_blank" rel="noreferrer">日期依据 ↗</a>}
    </div>}
  </aside>;
}

export function StarSteps({ trail, index, visit }: {
  trail: StarTrail; index: number; visit: (night: Night) => void;
}) {
  const previous = trail.nights[index - 1], next = trail.nights[index + 1];
  const year = (night: Night) => Number(night.observation.civilDate.slice(0, 4));
  const destination = next ?? trail.nights[0];
  return <nav className="star-steps" aria-label={'沿' + trail.star.name + '读往事'}>
    {previous && <button type="button" className="step-back" onClick={() => visit(previous)}
      aria-label={'上一夜，' + previous.scene.title}>‹ 上一夜</button>}
    <button type="button" className="step-on" onClick={() => visit(destination)}
      aria-label={(next ? '沿' + trail.star.name + '去' : '回到首夜，') + destination.scene.title}>
      <span>{next ? '循' + trail.star.name : '回到首夜'}</span>
      <span>{year(destination)} · {destination.scene.place}　{next ? '→' : '↶'}</span>
    </button>
  </nav>;
}
