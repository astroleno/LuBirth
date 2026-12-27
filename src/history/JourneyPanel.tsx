import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { historyCatalog } from './historyCatalog';
import { historyMoonPhase } from './historyMoonPhase';
import { storyMatches, withinPhaseRange } from './moonPairing';
import { CLOSE_PHASE, momentMoon, phaseDifference } from './moonComparison';
import { phasePercent } from '../astro/moonAppearance';
import { historyScenes } from './historyScenes';
import { historyReadings } from './historyReadings';
import { FutureMoon } from './FutureMoon';
import { MoonGlyph } from '../components/experience/MoonGlyph';
import type { Observation } from './observation';
import { journeyStore, CULTURE_VERSIONS } from './journeyStore';
import { CULTURE_INFO } from './cultureVersions';
import { EARLY_PERIODS, WORLD_PERIOD, historyViewingNeeds, localToday, historyMatchLabel, relationLabel, selectHistory, type HistoryFilter } from './historyRelations';
import ObservationForm, { ObservationSummary } from './ObservationForm';
import HistoricalObservation from './HistoricalObservation';
import { createHistoryDraftCache, personalObservationInitial } from './observationDraft';
import { formatCivilDate } from '../utils/formatCivilDate';

export type JourneyTab = 'history' | 'birth' | 'cultures';
const PAGE_SIZE = 12;
const { records, periods: periodCounts } = historyCatalog;
const QUICK_FILTERS = [['today', '历史上的今天'], ['birthday', '同月同日']] as const;
const FILTERS = [['all', '全部'], ['birth', '人物'], ['event', '事件'], ['season', '相近时节'], ['saved', '收藏']] as const;
const earlyCount = selectHistory(records, { period: EARLY_PERIODS }).length;
const DISCOVER: { filter: HistoryFilter; period: string; label: string; count: number }[] = [
  { filter: 'ready', period: 'all', label: '可直接看', count: selectHistory(records, { filter: 'ready' }).length },
  { filter: 'all', period: EARLY_PERIODS, label: '魏晋至明', count: earlyCount },
  { filter: 'all', period: WORLD_PERIOD, label: '世界资料', count: periodCounts[WORLD_PERIOD] ?? 0 },
];

export default function JourneyPanel({ active = true, initialTab = 'history', pairedEntry = false, initialRecordId, onClose, onObserve, onCulture, embedded = false, activeTab, onTabChange }: {
  active?: boolean; pairedEntry?: boolean; initialRecordId?: string; initialTab?: JourneyTab; onClose: () => void; onObserve: (value: Observation) => void; onCulture: () => void;
  embedded?: boolean; activeTab?: JourneyTab; onTabChange?: (tab: JourneyTab) => void;
}) {
  const state = useSyncExternalStore(journeyStore.subscribe, journeyStore.getSnapshot);
  const [localTab, setLocalTab] = useState<JourneyTab>(initialTab), [query, setQuery] = useState(''), [filter, setFilter] = useState<HistoryFilter>('all');
  const tab = activeTab ?? localTab;
  const setTab = (next: JourneyTab) => { if (activeTab === undefined) setLocalTab(next); onTabChange?.(next); };
  const [period, setPeriod] = useState('all'), [selectedId, setSelectedId] = useState<string | null>(initialRecordId ?? null);
  const [paired, setPaired] = useState(pairedEntry);
  const [similarMoonPhase, setSimilarMoonPhase] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const panel = useRef<HTMLElement>(null), scroll = useRef<HTMLDivElement>(null);
  const filterTrigger = useRef<HTMLButtonElement>(null), search = useRef<HTMLInputElement>(null);
  const selected = records.find(record => record.id === selectedId);
  const scene = selected && historyScenes[selected.id];
  const readingPassage = selected && historyReadings[selected.id];
  const referenceMoon = state.birth && (paired || similarMoonPhase) ? momentMoon(state.birth) : null;
  const birthMoon = paired ? referenceMoon : null;
  const [draftCache] = useState(() => {
    try { return createHistoryDraftCache(window.sessionStorage); } catch { return createHistoryDraftCache(); }
  });
  const positions = useRef(new Map<string, number>()), returnTarget = useRef<string | null>(null);
  const returnIndex = useRef(0);
  const focusPeriod = useRef(false);
  const readingKey = tab + ':' + (selected ? selected.id + ':' + selected.provenance.recordHash : 'directory');
  const reading = useRef(readingKey);
  const scrollHost = () => (embedded ? scroll.current?.closest('.experience-panel-content') : scroll.current) as HTMLElement | null;
  const navigate = (next: string | null) => {
    const host = scrollHost();
    if (host) positions.current.set(reading.current, host.scrollTop);
    if (next === null) returnTarget.current = selectedId;
    else returnIndex.current = Math.max(0, matches.findIndex(record => record.id === next));
    draftCache.flush(); setSelectedId(next);
  };
  const today = localToday();
  const matches = useMemo(() => {
    if (paired && state.birth) return storyMatches(records, state.birth);
    const ranked = selectHistory(records, { query, filter, period, birth: state.birth, favorites: state.favorites,
      today, similarMoonPhase, moonLimit: records.length });
    return similarMoonPhase && state.birth ? withinPhaseRange(ranked, momentMoon(state.birth)) : ranked;
  },
    [paired, query, filter, period, state.birth, state.favorites, today, similarMoonPhase]);
  // Search the complete set, but only project and mount the visible batch of Moons.
  const pageKey = JSON.stringify([paired, query, filter, period, similarMoonPhase, today, state.birth?.utc]);
  const [page, setPage] = useState(() => ({
    key: pageKey, limit: PAGE_SIZE,
  }));
  const limit = pageKey === page.key ? page.limit : PAGE_SIZE;
  const shown = matches.slice(0, limit);
  const more = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const target = more.current;
    if (!target || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) setPage({ key: pageKey, limit: limit + PAGE_SIZE });
    }, { root: scrollHost(), rootMargin: '0px 0px 240px' });
    observer.observe(target);
    return () => observer.disconnect();
  }, [pageKey, matches.length, limit, selectedId, tab, embedded]);
  React.useLayoutEffect(() => {
    if (pairedEntry && embedded) {
      const host = scrollHost();
      if (host) host.scrollTop = 0;
    }
  }, [pairedEntry, embedded]);
  const filtered = similarMoonPhase || filter !== 'all' || period !== 'all' || !!query.trim();
  const disclosureFiltersActive = similarMoonPhase || period !== 'all' || (filter !== 'all' && !QUICK_FILTERS.some(([key]) => key === filter));
  const selectDirectory = (nextFilter: HistoryFilter, nextPeriod: string) => {
    setPaired(false); setFilter(nextFilter); setPeriod(nextPeriod); setQuery('');
  };
  const closeFilters = () => {
    setFiltersOpen(false);
    filterTrigger.current?.focus();
  };
  const clearFilters = () => {
    setSimilarMoonPhase(false);
    selectDirectory('all', 'all');
    scrollHost()?.scrollTo({ top: 0 });
    search.current?.focus({ preventScroll: true });
  };
  const browsePeriod = (next: string) => {
    navigate(null);
    returnTarget.current = null;
    focusPeriod.current = true;
    positions.current.set(tab + ':directory', 0);
    setFiltersOpen(true);
    selectDirectory('all', next);
  };
  useEffect(() => {
    const flush = () => draftCache.flush();
    window.addEventListener('pagehide', flush);
    return () => { window.removeEventListener('pagehide', flush); draftCache.dispose(); };
  }, [draftCache]);
  useEffect(() => {
    if (embedded) return;
    const prior = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Tab') {
        const items = [...(panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),a[href],summary,[tabindex="0"]') || [])]
          .filter(item => item.getClientRects().length);
        if (!items.length) return;
        const first = items[0], last = items[items.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && (document.activeElement === last || document.activeElement === panel.current)) { event.preventDefault(); first.focus(); }
      }
    };
    panel.current?.addEventListener('keydown', key);
    const current = panel.current;
    return () => { current?.removeEventListener('keydown', key); if (prior && document.contains(prior)) prior.focus(); };
  }, [embedded]);
  React.useLayoutEffect(() => {
    const host = scrollHost();
    if (!host) return;
    const remember = () => {
      if (panel.current?.getClientRects().length) positions.current.set(reading.current, host.scrollTop);
    };
    host.addEventListener('scroll', remember, { passive: true });
    return () => host.removeEventListener('scroll', remember);
  }, [embedded]);
  React.useLayoutEffect(() => {
    const changed = reading.current !== readingKey;
    reading.current = readingKey;
    const host = scrollHost();
    if (host) host.scrollTop = positions.current.get(readingKey) ?? 0;
    if (!changed) return;
    if (!selectedId && focusPeriod.current) {
      panel.current?.querySelector<HTMLElement>('#history-period')?.focus({ preventScroll: true });
      focusPeriod.current = false;
    } else if (!selectedId && returnTarget.current) {
      const neighbor = matches[Math.min(returnIndex.current, matches.length - 1)];
      const targets = [document.getElementById('history-record-'+returnTarget.current),
        neighbor ? document.getElementById('history-record-'+neighbor.id) : null,
        search.current, filterTrigger.current, panel.current];
      targets.find(target => target && target.getClientRects().length)?.focus({ preventScroll: true });
      returnTarget.current = null;
    } else panel.current?.focus({ preventScroll: true });
  }, [readingKey, selectedId, embedded]);
  const outdated = state.current.source.kind === 'history' && records.find(record => record.id === state.current.source.recordId)?.provenance.recordHash !== state.current.source.recordHash;
  const Root = embedded ? 'section' : 'aside';
  return <Root ref={panel} className={embedded ? 'journey-content' : 'journey-panel'} role={embedded ? undefined : 'dialog'} aria-modal={embedded ? undefined : true} aria-labelledby={embedded ? undefined : 'journey-title'} tabIndex={-1}
    onKeyDown={event => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing) return;
      if (tab === 'history' && selected) {
        event.preventDefault(); event.stopPropagation(); navigate(null);
      } else if (tab === 'history' && filtersOpen) {
        event.preventDefault(); event.stopPropagation(); closeFilters();
      } else if (!embedded) {
        event.preventDefault(); event.stopPropagation(); onClose();
      }
    }}>
    {!embedded && <><header className="journey-heading"><div><p>LuBirth · 与古人同望</p><h2 id="journey-title">{tab === 'birth' ? '我的出生时刻' : tab === 'cultures' ? '古人的星空' : '古今同月'}</h2></div>
      <button onClick={onClose} aria-label="关闭古今同月面板">×</button></header>
    <nav className="journey-tabs" aria-label="联动内容">{([['history','人物与日期'],['cultures','古星图'],['birth','我的出生']] as const).map(([value,label]) =>
      <button key={value} aria-current={tab === value ? 'page' : undefined} onClick={() => setTab(value)}>{label}</button>)}</nav></>}
    <div className="journey-scroll" ref={scroll}>
      {state.storageWarning && <p className="journey-hint" role="status">{state.storageWarning}</p>}
      {outdated && <p className="journey-notice">这条资料已更新。当前画面保留你之前选择的演示参数，请重新打开记录核对日期与地点。</p>}
      {tab === 'birth' && <><ObservationSummary observation={personalObservationInitial(state)} />
        {(state.current.source.kind === 'history' || state.current.source.kind === 'forecast') && <button className="journey-secondary" onClick={() => journeyStore.returnToPersonal()}>{state.birth ? '回到我的出生时刻' : '回到此前天空'}</button>}
        <ObservationForm initial={personalObservationInitial(state)} onSave={value => journeyStore.setBirth(value)} />
        <p className="journey-hint">出生时间地点只用于当前浏览器会话，不会发送给资料来源网站。</p></>}
      {tab === 'cultures' && <><p className="journey-intro">保留此时、此地，换一种理解星空的方式。</p>
        <div className="journey-cultures">{CULTURE_VERSIONS.map(id => <article key={id} data-selected={state.culture === id || undefined}>
          <p className="journey-eyebrow">{CULTURE_INFO[id].era}</p><h3>{CULTURE_INFO[id].name}</h3><p>{CULTURE_INFO[id].description}</p>
          <div className="journey-inline-actions"><button onClick={() => { journeyStore.setCulture(id); onCulture(); }}>{state.culture === id ? '观看这一视角' : '用这一视角观看'}</button>
            <a href={CULTURE_INFO[id].source} target="_blank" rel="noreferrer">版本依据 ↗</a></div><small>{CULTURE_INFO[id].author}</small>
        </article>)}</div>
        <div className="journey-source-note"><h3>唐代敦煌星图</h3><p>可阅读原图与历史说明。它尚未建立独立逐星映射，陈卓体系也不能冒充它的完整数字复刻。</p>
          <a href="https://idp.bl.uk/discover/learning/chinese-astronomy/articles/the-chinese-sky/the-dunhuang-star-atlas/" target="_blank" rel="noreferrer">国际敦煌项目 · 查看史料 ↗</a></div></>}
      {tab === 'history' && (selected ? <>
        <div className="journey-detail-toolbar"><button onClick={() => navigate(null)}>← {birthMoon ? '返回相近月相' : '返回目录'}</button>
          <button aria-pressed={state.favorites.includes(selected.id)} onClick={() => journeyStore.toggleFavorite(selected.id)}>{state.favorites.includes(selected.id) ? '已收藏 ✓' : '收藏'}</button></div>
        <p className="journey-eyebrow">{selected.kind === 'birth' ? '人物出生' : '历史事件'} · {selected.period}</p><h3 className="journey-record-title">{selected.name}</h3>
        {relationLabel(selected, state.birth) && <p className="journey-relation">{relationLabel(selected, state.birth)}</p>}
        {scene && !readingPassage && <blockquote className="journey-passage">
          <p>{scene.line}</p>
          <cite><a href={scene.retellingUrl ?? selected.sources[scene.source ?? 0].url} target="_blank" rel="noreferrer">据史料转述 · 查看出处 ↗</a></cite>
        </blockquote>}
        {readingPassage && <blockquote className="journey-passage">
          <p>{readingPassage.quote}</p>
          <cite><a href={selected.sources[0].url} target="_blank" rel="noreferrer">{readingPassage.author}《{readingPassage.work}》 ↗</a></cite>
        </blockquote>}
        <HistoricalObservation key={selected.id+selected.provenance.recordHash} record={selected}
          initialDraft={draftCache.get(selected, state.current)} onDraftChange={draft => draftCache.set(selected, draft)}
          onObserve={onObserve} onCulture={() => setTab('cultures')} />
        {periodCounts[selected.period] > 1 && <button type="button" className="journey-text-action journey-related"
          onClick={() => browsePeriod(selected.period)}>浏览{selected.period}资料 ↗</button>}
      </> : <>
        {birthMoon && state.birth ? <div className="moon-pairing">
          <div className="journey-detail-toolbar">
            <button onClick={clearFilters}>← 全部古今资料</button>
          </div>
          <h3 className="journey-record-title">相近月相</h3>
          <div className="moon-pairing-birth"><MoonGlyph phase={birthMoon} size={54} />
            <div><strong>你出生时的{birthMoon.name}</strong>
              <p>{formatCivilDate(state.birth.civilDate)} · 受光 {phasePercent(birthMoon.illumination)}</p>
            </div>
          </div>
          <p className="journey-hint">从新月到下一次新月为 360°。同是{birthMoon.cycleAngleDeg < 180 ? '盈月' : '亏月'}，相差不超过 {CLOSE_PHASE}°。{birthMoon.horizon.moonUpAtNight && '优先看太阳在地平线下、月亮在天上的时刻。'}</p>
        </div> : <>
        <label className="journey-sr-only" htmlFor="history-search">搜索人物、事件、地点、年代或出处</label>
        <input ref={search} id="history-search" type="search" placeholder="搜人名、原文、地点或日期" value={query} onChange={e => setQuery(e.target.value)} />
        <div className="journey-filter-bar" role="group" aria-label="筛选古今资料">
          {QUICK_FILTERS.map(([key, name]) => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>{name}</button>)}
          <button ref={filterTrigger} type="button" className="journey-filter-trigger"
            aria-expanded={filtersOpen} aria-controls="history-filter-options" data-active={disclosureFiltersActive || undefined}
            onClick={() => filtersOpen ? closeFilters() : setFiltersOpen(true)}>筛选</button>
        </div>
        <div className="journey-filter-options" id="history-filter-options" hidden={!filtersOpen}>
          <div className="journey-discover" role="group" aria-label="快速浏览">
            {DISCOVER.map(item => <button key={item.label} type="button"
              aria-pressed={!query.trim() && filter === item.filter && period === item.period}
              onClick={() => selectDirectory(item.filter, item.period)}>{item.label}<small>{item.count}</small></button>)}
          </div>
          <div className="journey-filters" role="group" aria-label="资料分类">
            {FILTERS.map(([key, name]) => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>{name}</button>)}
          </div>
          <div className="journey-filters" role="group" aria-label="月相筛选">
            <button type="button" aria-pressed={similarMoonPhase} onClick={() => setSimilarMoonPhase(value => !value)}>与我出生那天月相相近</button>
          </div>
          <div className="journey-list-heading"><label className="journey-sr-only" htmlFor="history-period">年代与地区</label><select id="history-period" value={period} onChange={e => setPeriod(e.target.value)}>
            <option value="all">全部年代与地区</option>
            <option value={EARLY_PERIODS}>魏晋至明 · {earlyCount}</option>
            {Object.entries(periodCounts).map(([name,count]) => <option key={name} value={name}>{name} · {count}</option>)}</select></div>
          <p className="journey-coverage">{historyCatalog.count} 条资料，覆盖 {historyCatalog.monthDays} 个公历月日</p>
        </div>
        {similarMoonPhase && <p className="journey-hint">{state.birth
          ? `按日月黄经差比较月相进度，满一轮为 360°。只看盈亏方向相同、相差不超过 ${CLOSE_PHASE}° 的事件。`
          : <>先填写出生时刻。<button className="journey-text-action" onClick={() => setTab('birth')}>填写出生信息 ↗</button></>}</p>}
        {filter === 'birthday' || filter === 'season' ? <p className="journey-hint">{state.birth ? filter === 'birthday' ? '按公历月日匹配。' : '公历生日前后 14 天。' : '先填写出生时刻。'}{!state.birth && !similarMoonPhase && <button className="journey-text-action" onClick={() => setTab('birth')}>填写出生信息 ↗</button>}</p>
          : filter === 'today' ? <p className="journey-hint">今天 · {today}</p> : null}
        <div className="journey-results-heading">
          <div className="journey-results-summary">
            <p className="journey-list-count" role="status">{matches.length} 条结果</p>
            {shown.some(record => historyMoonPhase(record).estimated) && <span>月相含估算</span>}
          </div>
          {filtered && <button type="button" className="journey-text-action" onClick={clearFilters}>清除筛选</button>}
        </div>
        </>}
        <div className={'journey-records' + (birthMoon ? ' moon-pairing-rows' : '')}>{shown.map(record => {
          const needs = historyViewingNeeds(record);
          const preparation = needs.place && needs.clock ? '选地点和钟点' : needs.place ? '选地点' : needs.clock ? '选钟点' : '可直接看';
          const matchLabel = query.trim() ? historyMatchLabel(record, query) : undefined;
          const relation = relationLabel(record, state.birth);
          const phase = historyMoonPhase(record);
          return <button key={record.id} id={'history-record-'+record.id} onClick={() => navigate(record.id)}>
            <span className="journey-record-name">{record.name}<span className="journey-record-condition">{preparation}</span></span>
            <span className="journey-record-date">
              <span className="journey-record-meta">{formatCivilDate(record.date.iso)} · {record.period}{!birthMoon && (record.kind === 'birth' ? ' · 出生' : ' · 事件')}</span>
              <span className="journey-record-phase" title={phase.label}>
                <MoonGlyph phase={phase} size={birthMoon ? 42 : 18} />
                <span className="journey-sr-only">{phase.label}</span>
              </span>
            </span>
            {birthMoon && historyScenes[record.id] && <span className="journey-scene-line">{historyScenes[record.id].line}</span>}
            {referenceMoon && <span className="journey-pair-light">{phase.name} · 受光 {phasePercent(phase.illumination)} · {phaseDifference(referenceMoon, phase)}</span>}
            {referenceMoon && phase.horizon && <span className="journey-record-meta">
              {phase.clock} {phase.estimated ? '演示' : '史载'} · {phase.horizon.moonUpAtNight ? '太阳在地平线下，月在天上'
                : phase.horizon.visibility === 'below' ? '月在地平线下' : phase.horizon.visibility === 'partial' ? '月面部分露出' : '日月同在天上'}
            </span>}
            {!birthMoon && <span className="journey-record-meta">{record.place.original}</span>}
            {matchLabel && <span className="journey-record-source">{matchLabel}</span>}
            {relation && <span className="journey-relation">{relation}</span>}
          </button>;
        })}</div>
        {active && birthMoon && state.birth && <FutureMoon key={state.birth.utc + ':' + state.birth.observer.latitude + ':' + state.birth.observer.longitude}
          birth={state.birth} onObserve={onObserve} />}
        {shown.length < matches.length && <button className="journey-text-action journey-more" ref={more}
          onClick={() => setPage({ key: pageKey, limit: limit + PAGE_SIZE })}>查看更多 · 还剩 {matches.length - shown.length} 条</button>}
        {!matches.length && (!similarMoonPhase || state.birth) && <p className="journey-empty">{similarMoonPhase || birthMoon ? '当前筛选下暂无月相相近的事件。' : filter === 'today' ? '这一天暂未收录资料。可以浏览全部人物与事件。' : filter === 'saved' ? '收藏感兴趣的人物或事件，稍后从这里继续。' : '没有符合条件的记录，试试其他关键词或年代。'}</p>}
        {birthMoon && <button className="journey-text-action journey-more"
          onClick={() => { clearFilters(); setSimilarMoonPhase(true); }}>查看全部相近月相 →</button>}

      </>)}
    </div>
  </Root>;
}
