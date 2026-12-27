import type { NightMemory } from '../../history/nightMemory';

export function PortraitNight({ memory, onRead }: { memory: NightMemory; onRead: () => void }) {
  const { letter, saved, local, persist, choose, unavailable, message } = memory;
  return <div className="portrait-night" aria-label="留在合照里的夜晚">
    {letter ? <button type="button" className="portrait-thread" onClick={onRead} aria-label={'循' + letter.star + '重读' + letter.person + '那一夜'}>
      <span className="portrait-guide"><span aria-hidden="true">✦</span> {letter.star}　{letter.direction} · {letter.altitude}°</span>
      <span className="portrait-verse">{letter.detail}</span>
      <span className="portrait-byline">{letter.byline}　<span>重读 ↗</span></span>
    </button> : <span role="status">{unavailable ? '暂时无法核对这一夜的星位。' : '正在找回那颗星…'}</span>}
    <div className="portrait-actions">
      {saved ? <span role="status">已存本机</span>
        : letter && <button type="button" onClick={persist}>{local ? '替换本机的出生资料与夜晚' : '将出生资料与此夜存到本机'}</button>}
      <button type="button" onClick={() => choose()}>{saved ? '从本机移除' : '不再留住'}</button>
    </div>
    {message && <span className="portrait-alert" role="status">{message}</span>}
  </div>;
}
