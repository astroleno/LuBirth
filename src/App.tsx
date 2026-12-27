import React from 'react';
import type { EarthViewState } from './SimpleTest';
import { EarthScene } from './EarthScene';
import LocalAudioPlayer from './components/LocalAudioPlayer';
import LoadingOverlay from './components/LoadingOverlay';
import { useMobileLayout } from './performance/renderProfile';
import { useNightMemory, sameMoment } from './history/nightMemory';
import { journeyStore, type MoonPlacement } from './history/journeyStore';
import { observerPlaceLabel } from './history/historyModel';
import type { Observation } from './history/observation';
import type { SkyViewState } from './spikes/sky/main';
import { personalObservationInitial } from './history/observationDraft';
import { observationSky } from './astro/observationSky';
import type { SkyTrace } from './components/experience/SkyAlmanac';
import { apparentHorizonDisk } from './astro/apparentHorizon';
import { moonBearingText, observationStory } from './astro/observationStory';
import { CurrentMoment } from './components/experience/CurrentMoment';
import { useMomentDissolve } from './components/experience/useMomentDissolve';
import { useImmersiveFade } from './components/experience/useImmersiveFade';
import type { BirthStory } from './history/birthStories';
import type { CaptionMode } from './components/experience/MomentCaption';
import { createViewTransfer, observationKey } from './history/viewBridge';
import type { ViewTransfer } from './history/viewBridge';
import { SpatialValidationProbe } from './performance/SpatialValidationProbe';
import type { EarthPresentationQuality } from './performance/RenderRuntime';
import { SceneScreenshot } from './components/SceneScreenshot';
import { ExperiencePanel } from './components/experience/ExperiencePanel';
import { ViewBoundary } from './components/experience/ViewBoundary';
import { CulturePicker } from './components/experience/CulturePicker';
import { AstronomicalCalendar } from './components/experience/AstronomicalCalendar';
import type { EarthUIActions, ExperiencePanelKind, SceneSection, SceneUIHost } from './components/experience/SceneUI';
import { assetUrl } from './utils/assetUrl';
import { logger } from './utils/logger';
import { formatCivilDate } from './utils/formatCivilDate';
import { moonlitHaze, skyLight } from './spikes/sky/skyLight';
import { lunarShadow } from './astro/lunarShadow';
import './history/journey.css';
import './components/experience/experience.css';

// A second Vite import can skip a stylesheet that the first import is
// still fetching. Warm-up and React.lazy must await the same CSS and JS.
let skyModule: Promise<typeof import('./spikes/sky/main')> | undefined;
const loadSky = () => skyModule ??= import('./spikes/sky/main');
const SkyView = React.lazy(loadSky);
const ObservationForm = React.lazy(() => import('./history/ObservationForm'));
const loadHistory = () => import('./history/JourneyPanel');
const JourneyPanel = React.lazy(loadHistory);
function prepare(load: () => Promise<unknown>) {
  // Only after the visitor starts exploring. Never compete with the first scene.
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (!document.hidden && !connection?.saveData && !connection?.effectiveType?.includes('2g')) void load().catch(() => {});
}

const SkyAlmanac = React.lazy(() => import('./components/experience/SkyAlmanac'));
const MomentCaption = React.lazy(() => import('./components/experience/MomentCaption'));

export default function App() {
  const mobile = useMobileLayout();
  const state = React.useSyncExternalStore(journeyStore.subscribe, journeyStore.getSnapshot);
  const memory = useNightMemory(state.birth);
  const forPortrait = state.current.source.kind === 'birth' && !!memory.active && sameMoment(memory.active.birth, state.current);
  const [view, setView] = React.useState<'earth' | 'sky'>(() => new URLSearchParams(location.search).get('scene') === 'sky' ? 'sky' : 'earth');
  const [panel, setPanel] = React.useState<ExperiencePanelKind | null>(() => new URLSearchParams(location.search).get('history') === '1' ? 'history' : null);
  const [birthOpened, setBirthOpened] = React.useState(false);
  const [caption, setCaption] = React.useState<CaptionMode>('quiet');
  const [lastComparison, setLastComparison] = React.useState<Observation>();
  const [pairingRequest, setPairingRequest] = React.useState<{ key: number; recordId?: string }>({ key: 0 });
  const [invitations, setInvitations] = React.useState<{ birth: Observation; stories: BirthStory[] }>();
  const stories = invitations && invitations.birth === state.birth ? invitations.stories : undefined;
  const [historyOpened, setHistoryOpened] = React.useState(panel === 'history');
  const [controlsHost, setControlsHost] = React.useState<HTMLDivElement | null>(null);
  const [passageNotes, setPassageNotes] = React.useState<HTMLDivElement | null>(null);
  const [skyImmersed, setSkyImmersed] = React.useState(false);
  const [appFullscreen, setAppFullscreen] = React.useState(false);
  const [musicHost, setMusicHost] = React.useState<HTMLSpanElement | null>(null);
  const appRoot = React.useRef<HTMLDivElement>(null), exploreButton = React.useRef<HTMLButtonElement>(null);
  const immersionButton = React.useRef<HTMLButtonElement>(null);
  const earthActions = React.useRef<EarthUIActions | null>(null), lastPanel = React.useRef<ExperiencePanelKind>(panel || 'birth');
  const registerEarthUI = React.useCallback((actions: EarthUIActions | null) => { earthActions.current = actions; }, []);
  const [earthHidden, setEarthHidden] = React.useState(false);
  const [initialEarthOpening] = React.useState(view === 'earth');
  const [earthOpeningComplete, setEarthOpeningComplete] = React.useState(false);
  const [earthPresented, setEarthPresented] = React.useState<{ observation: Observation; quality: EarthPresentationQuality } | null>(null);
  const [showAligning, setShowAligning] = React.useState(false);
  const finishEarthOpening = React.useCallback(() => setEarthOpeningComplete(true), []);
  React.useEffect(() => {
    const birth = state.birth;
    if (!birth || state.current.source.kind !== 'birth' || stories || (initialEarthOpening && !earthOpeningComplete)) return;
    let live = true;
    // Keep the catalog out of the landing bundle. It can arrive during the portrait flight.
    import('./history/birthStories').then(({ birthStories }) => {
      if (live) setInvitations({ birth, stories: birthStories(birth) });
    }).catch(() => { /* Keep the birthday and manual archive available offline. */ });
    return () => { live = false; };
  }, [state.birth, state.current.source.kind, stories, initialEarthOpening, earthOpeningComplete]);
  const opening = initialEarthOpening && view === 'earth' && !earthOpeningComplete;
  const [transfer, setTransfer] = React.useState<ViewTransfer | undefined>();
  const [earthTransfer, setEarthTransfer] = React.useState<ViewTransfer | undefined>();
  const activeEarthTransfer = earthTransfer?.observationKey === observationKey(state.current) ? earthTransfer : undefined;
  const earthPending = view === 'earth' && (earthPresented?.observation !== state.current || !!activeEarthTransfer);
  const { cover, hold, revealSky } = useMomentDissolve(view === 'earth', earthPending);
  React.useEffect(() => {
    if (!earthPending || opening) { setShowAligning(false); return; }
    const timer = setTimeout(() => setShowAligning(true), 350);
    return () => clearTimeout(timer);
  }, [earthPending, opening]);
  const onEarthPresented = React.useCallback((observation: Observation, quality: EarthPresentationQuality) => {
    if (journeyStore.getSnapshot().current === observation) setEarthPresented({ observation, quality });
  }, []);
  const [trace, setTrace] = React.useState<SkyTrace>('clear');
  const [comparison, setComparison] = React.useState<Observation>();
  const almanac = view === 'sky' && skyImmersed && !panel && state.current.source.kind !== 'example';
  React.useEffect(() => {
    if (!almanac) { setComparison(undefined); setTrace('clear'); }
  }, [almanac]);
  const observation = almanac && comparison ? comparison : state.current;
  const { celestial, observer } = observationSky(observation);
  const birthSky = almanac && state.birth && state.current.source.kind !== 'history'
    ? observationSky(state.birth).observer : undefined;
  const daylight = skyLight(observer.sun.altitudeDeg).daylight;
  const moonlight = React.useMemo(() => moonlitHaze(observer.moon.altitudeDeg, observer.phaseFraction, lunarShadow(celestial)),
    [observer, celestial]);
  const forecast = state.current.source.kind === 'forecast';
  const scope = forecast ? 'forecast' : state.current.source.kind === 'history' ? 'history' : 'personal';
  const [skyMoon, setSkyMoon] = React.useState<MoonPlacement>('physical');
  const skyPlacement = almanac ? 'physical' : skyMoon;
  const earthViews = React.useRef<Partial<Record<typeof scope, EarthViewState>>>({});
  const skyViews = React.useRef<Partial<Record<typeof scope, SkyViewState>>>({});
  const saveEarthView = React.useCallback((value: EarthViewState) => { earthViews.current[scope] = value; setEarthHidden(value.uiHidden); }, [scope]);
  const saveSkyView = React.useCallback((value: SkyViewState) => { skyViews.current[scope] = value; }, [scope]);
  const closePanel = React.useCallback(() => setPanel(null), []);
  const openPanel = React.useCallback((next: ExperiencePanelKind) => {
    if (next === 'birth') setBirthOpened(true);
    if (next === 'history') setHistoryOpened(true);
    if (view === 'earth') earthActions.current?.setImmersed(false);
    else setSkyImmersed(false);
    lastPanel.current = next; setPanel(next);
  }, [view]);
  React.useEffect(() => {
    if (view !== 'earth' || opening || earthPending) return;
    const reading = !panel && caption === 'open';
    if (reading || panel === 'sky') prepare(loadSky);
    if ((panel === 'birth' || (reading && scope === 'personal')) && state.birth && !historyOpened) prepare(loadHistory);
  }, [panel, state.birth, historyOpened, caption, scope, view, opening, earthPending]);
  const showPairing = React.useCallback((recordId?: string) => {
    setPairingRequest(previous => ({ key: previous.key + 1, recordId }));
    openPanel('history');
  }, [openPanel]);
  const toggleMoment = React.useCallback(() => {
    setCaption(mode => mode === 'quiet' ? 'open' : 'quiet');
  }, []);
  const openScenePanel = React.useCallback((next: SceneSection) => openPanel(next), [openPanel]);
  const sceneUI = React.useMemo<SceneUIHost>(() => ({ target: controlsHost,
    section: panel === 'sky' || panel === 'appearance' ? panel : null, open: openScenePanel, close: closePanel }),
    [controlsHost, panel, openScenePanel, closePanel]);
  const setImmersed = React.useCallback((value: boolean) => {
    if (value) { setPanel(null); setCaption('quiet'); }
    if (view === 'earth') {
      setEarthHidden(value);
      earthActions.current?.setImmersed(value);
    }
    else setSkyImmersed(value);
  }, [view]);
  const immersed = view === 'earth' ? earthHidden : skyImmersed;
  const nowExpanded = view === 'earth' && !immersed && state.current.source.kind === 'example' && caption === 'open';
  const revealCaption = React.useCallback((moment: boolean) => setCaption(moment ? 'open' : 'quiet'), []);
  const { markMoon, revealMoment, onIntroReady } = useImmersiveFade(appRoot, immersed && !panel && !opening && !earthPending, view, revealCaption);
  const presentSky = React.useCallback<typeof revealSky>(capture => {
    revealSky(capture);
    onIntroReady();
  }, [revealSky, onIntroReady]);
  const promptBirth = !panel && lastPanel.current === 'birth' && !state.birth && state.current.source.kind === 'example';
  React.useEffect(() => {
    if ((!immersed && !nowExpanded) || panel) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('.screenshot-preview')) return;
      event.preventDefault();
      if (nowExpanded) setCaption('quiet');
      else setImmersed(false);
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [immersed, nowExpanded, panel, setImmersed]);
  React.useEffect(() => {
    if (immersed && (document.activeElement === document.body || document.activeElement?.closest('#experience-panel'))) immersionButton.current?.focus();
  }, [immersed]);
  const consumeEarthTransfer = React.useCallback((applied: ViewTransfer) => {
    setEarthTransfer(pending => pending === applied ? undefined : pending);
  }, []);
  const enterComparison = React.useCallback((observation: Observation) => {
    if (view === 'earth' || earthViews.current[scope]?.quality !== 'battery') hold();
    if (observation.source.kind === 'forecast') {
      journeyStore.showForecast(observation);
    } else journeyStore.enterHistory(observation);
    setLastComparison(observation);
    setEarthPresented(null);
    setEarthTransfer(createViewTransfer(observation, 'birth-point'));
    setCaption('quiet');
    setEarthHidden(true); setPanel(null); setView('earth');
  }, [view, hold, scope]);
  const saveBirth = React.useCallback((observation: Observation) => {
    setLastComparison(undefined);
    journeyStore.setBirth(observation); setEarthTransfer(createViewTransfer(observation, 'birth-point'));
    setEarthPresented(null);
    setCaption('quiet');
    setEarthHidden(true); setPanel(null); setView('earth');
  }, []);
  const enterSky = React.useCallback((guide?: number) => {
    if (view === 'sky') return;
    hold();
    setSkyImmersed(earthHidden);
    setSkyMoon('physical');
    const followMoon = apparentHorizonDisk(observer.moon).visibility !== 'below';
    const resume = !earthHidden && skyViews.current[scope] && transfer?.observationKey === observationKey(state.current);
    setTransfer(resume ? createViewTransfer(state.current, 'navigation')
      : guide ? createViewTransfer(state.current, 'locate-target', 'hip:' + guide)
      : forecast || followMoon ? createViewTransfer(state.current, 'locate-target', 'body:moon')
      : createViewTransfer(state.current, 'birth-point'));
    setPanel(null); setView('sky');
  }, [view, earthHidden, state.current, forecast, observer, hold, scope, transfer]);
  const revisitNight = () => {
    if (!memory.active || !memory.letter) return;
    const { moment, hip } = memory.active;
    hold();
    setComparison(undefined);
    setLastComparison(moment);
    setSkyMoon('physical');
    setTransfer(createViewTransfer(moment, 'locate-target', 'hip:' + hip));
    journeyStore.enterHistory(moment);
    setEarthHidden(true); setSkyImmersed(true); setPanel(null); setView('sky');
  };
  const birthPortrait = () => {
    if (!state.birth) return;
    if (earthViews.current[scope]?.quality !== 'battery') hold();
    setComparison(undefined);
    journeyStore.returnToPersonal();
    setEarthTransfer(createViewTransfer(state.birth, 'birth-point'));
    setEarthPresented(null);
    setCaption('quiet');
    setEarthHidden(true); setPanel(null); setView('earth');
  };
  const locateMoon = React.useCallback(() => {
    hold();
    setSkyImmersed(earthHidden);
    setSkyMoon('physical');
    const target = createViewTransfer(state.current, 'locate-target', 'body:moon');
    if (state.current.source.kind === 'example' && apparentHorizonDisk(observer.moon).visibility !== 'below') {
      target.framing = 'close';
    }
    setTransfer(target);
    setPanel(null); setView('sky');
  }, [earthHidden, state.current, observer, hold]);
  const showEarth = React.useCallback(() => {
    if (view === 'earth') return;
    if (earthViews.current[scope]?.quality !== 'battery') hold();
    if (almanac && scope === 'history' && comparison === state.birth) {
      const personal = earthViews.current.personal;
      if (personal) earthViews.current.personal = { ...personal, uiHidden: true };
      journeyStore.returnToPersonal();
    } else journeyStore.setMoonPlacement('portrait');
    setEarthPresented(null);
    setPanel(null); setView('earth');
  }, [view, hold, scope, almanac, comparison, state.birth]);
  const returnToPersonal = React.useCallback(() => {
    if (view === 'earth') {
      hold();
      const personal = earthViews.current.personal;
      if (personal) earthViews.current.personal = { ...personal, uiHidden: earthHidden };
    }
    setEarthPresented(null);
    setEarthTransfer(undefined);
    setCaption('open');
    journeyStore.returnToPersonal();
  }, [view, earthHidden, hold]);
  const showMoment = view === 'earth' && !panel && !opening && !earthPending;
  const hasMoment = showMoment && state.current.source.kind !== 'example';
  const nowStory = React.useMemo(() => state.current.source.kind === 'example'
    ? observationStory(celestial, observer) : null, [state.current, celestial, observer]);
  const fullscreen = React.useCallback(async () => {
    if (appFullscreen) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      setAppFullscreen(false); return;
    }
    setImmersed(true); setAppFullscreen(true);
    if (document.fullscreenEnabled) await appRoot.current?.requestFullscreen().catch(() => {});
  }, [appFullscreen, setImmersed]);
  React.useEffect(() => {
    const changed = () => { setAppFullscreen(document.fullscreenElement === appRoot.current); };
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);
  React.useEffect(() => {
    (window as any).__luBirthJourney = { state, view, panel, scope, transfer,
      get earthView() { return earthViews.current[scope]; },
      get skyView() { return skyViews.current[scope]; },
      celestialKey: celestial.key, observerKey: observer.key };
  }, [state, view, panel, scope, earthHidden, celestial, observer, transfer]);
  const [assetStatus, setAssetStatus] = React.useState('');
  React.useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const update = (event: Event) => {
      clearTimeout(timer);
      const status = (event as CustomEvent<string>).detail;
      if (status === 'idle' || status === 'ready') { setAssetStatus(''); return; }
      if (status === 'loading') {
        timer = setTimeout(() => setAssetStatus('正在加载月球地形…'), 1600);
        return;
      }
      setAssetStatus('月球地形加载失败，已保留基础月球');
      timer = setTimeout(() => setAssetStatus(''), 5000);
    };
    window.addEventListener('lubirth:moon-terrain', update);
    const failed = () => {
      clearTimeout(timer);
      setAssetStatus('部分细节未能加载，已保留基础画面');
      timer = setTimeout(() => setAssetStatus(''), 5000);
    };
    window.addEventListener('lubirth:asset-error', failed);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('lubirth:moon-terrain', update);
      window.removeEventListener('lubirth:asset-error', failed);
    };
  }, []);
  React.useEffect(() => {
    logger.log('[App] mounted - using SimpleTest scene');
  }, []);

  // 使用 SimpleTest 组件作为主场景
  return (
    <div ref={appRoot} className="journey-app experience-app" data-experience-root data-view={view} data-composing={earthPending || undefined}
      style={view === 'sky' ? { '--sky-daylight': daylight } as React.CSSProperties : undefined}
      data-has-birth={!!state.birth || undefined} data-story={state.current.source.kind === 'birth' || state.current.source.kind === 'history' || undefined}
      data-opening={opening || undefined} data-panel={panel || undefined} data-immersed={immersed || undefined} data-history={state.current.source.kind === 'history' || undefined}>
      {import.meta.env.DEV && new URLSearchParams(location.search).get('spatialtest') === '1' && <SpatialValidationProbe />}
      {/* The opening belongs to landing directly on Earth. */}
      {initialEarthOpening && <div hidden={view !== 'earth'}><LoadingOverlay
        durationMs={12000}
        minShowMs={0}
        fadeMs={mobile ? 800 : 940}
        prewarmFrames={1}
        presentationReady={!earthPending}
        appearanceReady={earthPresented?.quality === 'textured'}
        onComplete={finishEarthOpening}
      /></div>}
      <div className="journey-scene" {...(opening ? { inert: '' } : {})} aria-hidden={opening || undefined}>
        <ViewBoundary key={view} earth={view === 'earth'} onBack={() => {
          if (view === 'earth') window.location.reload();
          else { showEarth(); setPanel(null); }
        }}>
          <div className="experience-world" {...(earthPending ? { inert: '' } : {})} aria-hidden={earthPending || undefined}>
            <React.Suspense fallback={<div className="journey-loading" role="status">正在打开{view === 'sky' ? '星空' : '地月'}…</div>}>
              {view === 'earth' ? <EarthScene observation={state.current} initialState={earthViews.current[scope]} onStateChange={saveEarthView}
                openingCover={opening} onMomentTap={showMoment ? (immersed ? markMoon : toggleMoment) : undefined}
                entryTransfer={activeEarthTransfer} onEntryTransferConsumed={consumeEarthTransfer}
                celestial={celestial} observerState={observer} cultureVersion={state.culture}
                moonPlacement={state.moonPlacement} onMoonPlacementChange={journeyStore.setMoonPlacement} onEnterSky={() => enterSky()} onLocateMoon={locateMoon}
                chrome={sceneUI} onUIReady={registerEarthUI} onPresented={onEarthPresented} />
                : <SkyView passageNotes={passageNotes} onPresented={presentSky} immersed={skyImmersed} trace={almanac ? trace : undefined} observation={observation}
                  birthSky={birthSky} cultureVersion={state.culture} onCultureChange={journeyStore.setCulture}
                  celestial={celestial} moonPlacement={skyPlacement} onMoonPlacementChange={setSkyMoon} entryTransfer={transfer}
                  onEditObservation={() => openPanel('birth')} initialState={skyViews.current[scope]} onStateChange={saveSkyView} chrome={sceneUI} />}
            </React.Suspense>
          </div>
          {earthPending && showAligning && !opening && <p className="experience-aligning" role="status">正在对齐地月…</p>}
        </ViewBoundary>
        <div ref={cover} className="moment-dissolve" aria-hidden="true" />
      </div>
      <div className="experience-chrome" {...(opening ? { inert: '' } : {})} aria-hidden={opening || undefined}>
      <header className={'experience-toolbar' + (immersed ? ' is-immersed' : '')} data-sky-obstruction>
        {!immersed && <><span className="experience-brand">LuBirth</span>
          <nav aria-label="观看方式" className="experience-views">
            <button aria-current={view === 'earth' ? 'page' : undefined} onClick={showEarth}>地月</button>
            <button aria-current={view === 'sky' ? 'page' : undefined} onPointerEnter={() => prepare(loadSky)} onFocus={() => prepare(loadSky)} onClick={() => enterSky()}>观天</button>
          </nav></>}
        <div className="experience-toolbar-actions">
          {!immersed && <button ref={exploreButton} className={promptBirth ? 'experience-enter-time' : undefined}
            aria-expanded={!!panel} aria-controls="experience-panel"
            onClick={() => panel ? closePanel() : openPanel(lastPanel.current)}>{promptBirth ? '填写时刻' : '探索'}</button>}
          <span className="immersion-music" ref={setMusicHost} hidden={!immersed} />
          {immersed && view === 'sky' && <button onClick={showEarth} aria-label="← 地月" title="返回地月">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" /></svg>
          </button>}
          {view === 'earth' && <SceneScreenshot label="留念" iconOnly={immersed} unified
            letter={forPortrait ? memory.letter : undefined}
            blocked={earthPending || (forPortrait && !memory.letter && !memory.unavailable)} />}
          <button ref={immersionButton} aria-keyshortcuts={immersed ? 'Escape' : undefined}
            data-sound-entry={!immersed || undefined} aria-label={immersed ? '退出沉浸' : '沉浸'}
            title={immersed ? '退出沉浸 (Esc)' : undefined} onClick={() => setImmersed(!immersed)}>
            {immersed ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" /></svg> : '沉浸'}
          </button>
        </div>
      </header>
      {hasMoment && <React.Suspense fallback={null}>
        <MomentCaption memory={memory} onReadNight={revisitNight} key={observer.key} birth={state.birth} observation={state.current} celestial={celestial} observer={observer}
          stories={stories} onRead={revealMoment} onIntroReady={onIntroReady} portrait={state.moonPlacement === 'portrait'} mode={caption} lastComparison={lastComparison} onRevisit={enterComparison} onChange={setCaption} onSky={enterSky} onCompare={showPairing} onReturn={returnToPersonal} />
      </React.Suspense>}
      {almanac && <React.Suspense fallback={null}>
        <SkyAlmanac memory={memory} onPortrait={birthPortrait} onReadingReady={onIntroReady} onNoteTarget={setPassageNotes} targetId={transfer?.targetId} origin={state.current} birth={state.birth} anchor={birthSky} current={observation} observer={observer}
          onHome={hip => {
            if (!state.birth) return;
            setComparison(undefined);
            setSkyMoon('physical');
            setTransfer(createViewTransfer(state.birth, 'locate-target', 'hip:' + hip));
            journeyStore.returnToPersonal();
          }}
          onTravel={(moment, hip) => {
            setComparison(undefined);
            setLastComparison(moment);
            setSkyMoon('physical');
            setTransfer(createViewTransfer(moment, 'locate-target', 'hip:' + hip));
            journeyStore.enterHistory(moment);
          }}
          trace={trace} onTrace={setTrace} onYear={(moment, moonAbove, guide) => {
            setComparison(moment);
            if (guide || (scope === 'history' && moonAbove))
              setTransfer(createViewTransfer(moment, 'locate-target', guide ? 'hip:' + guide : 'body:moon'));
          }}
          onLocate={guide => setTransfer(createViewTransfer(observation, 'locate-target', guide ? 'hip:' + guide : 'body:moon'))} />
      </React.Suspense>}
      {showMoment && nowStory && <CurrentMoment onResume={memory.local ? () => {
          if (!memory.local) return;
          memory.resume(); hold(); saveBirth(memory.local.birth);
        } : undefined} observation={state.current} story={nowStory} immersed={immersed}
        portrait={state.moonPlacement === 'portrait'} onLocateMoon={locateMoon}
        expanded={nowExpanded} onToggle={toggleMoment} hold={hold} />}
      {!panel && !immersed && view === 'sky' && <div className="experience-observation" data-sky-obstruction>
        <p>{state.current.source.kind === 'example' ? '此刻 · ' + state.current.observer.name : state.current.source.label}</p>
        <p>{formatCivilDate(state.current.civilDate)} · {state.current.clock.slice(0,5)}{state.current.source.kind !== 'example'
          && ' · ' + observerPlaceLabel(state.current.observer)}</p>
        {(skyPlacement === 'portrait' || transfer?.targetId === 'body:moon') && <small className="experience-moon-bearing">
          {moonBearingText(observer.moon)}</small>}
        {skyPlacement === 'physical' && transfer?.framing && <button type="button" className="experience-moon-zoom"
          onClick={() => setTransfer({ ...transfer, framing: transfer.framing === 'close' ? 'wide' : 'close' })}>
          {transfer.framing === 'close' ? '看周围星空' : '对准月亮'}
        </button>}
        {scope !== 'personal' && <>{!forecast && <small>{state.current.timeSelection.origin === 'event-default-20' ? '默认当地 20:00 演示' : '所选当地时刻演示'}</small>}
          <button onClick={returnToPersonal}>{state.birth ? '回到我的出生时刻' : '回到此前天空'} ↗</button></>}
      </div>}
      <ExperiencePanel active={panel} onChange={openPanel} onClose={closePanel} onHost={setControlsHost} scene={view} returnFocus={exploreButton}>
        {birthOpened && <section hidden={panel !== 'birth'}>
          {scope !== 'personal' && <button className="journey-text-action" onClick={() => {
            returnToPersonal(); closePanel();
          }}>{state.birth ? '回到我的出生时刻' : '回到此前天空'} ↗</button>}
          <React.Suspense fallback={<p role="status">正在打开出生信息…</p>}>
            <ObservationForm active={panel === 'birth' && !opening} initial={personalObservationInitial(state)} onSave={saveBirth} submitLabel="查看出生合照" />
          </React.Suspense>
        </section>}
        {historyOpened && <section hidden={panel !== 'history'}><React.Suspense fallback={<p role="status">正在打开古今资料…</p>}>
          <JourneyPanel key={pairingRequest.key} initialRecordId={pairingRequest.recordId} active={panel === 'history'} pairedEntry={pairingRequest.key > 0 && !!state.birth} embedded activeTab="history" onTabChange={next => openPanel(next === 'cultures' ? 'sky' : next)}
            onClose={closePanel} onObserve={enterComparison} onCulture={closePanel} />
        </React.Suspense></section>}
        {panel === 'sky' && <><CulturePicker value={state.culture} onChange={journeyStore.setCulture} />
          {view === 'earth' && <button className="journey-primary" onClick={() => { enterSky(); openPanel('sky'); }}>从此地观天 ↗</button>}
          <AstronomicalCalendar utc={state.current.utc} observation={state.current} /></>}
        <div className="experience-shared-settings" hidden={panel !== 'appearance'}>
          <div className="experience-inline-actions"><button data-sound-entry onClick={() => setImmersed(true)}>沉浸观看</button>
            <button data-sound-entry onClick={() => void fullscreen()}>{appFullscreen ? '退出全屏' : '全屏观看'}</button></div>
          <div className="experience-audio"><span>环境音乐</span>
            <LocalAudioPlayer basePath={assetUrl('bgm/')} tracks={[{ title: 'Epic Mountain - The Egg', file: 'Epic Mountain - The Egg.mp3', artist: 'Epic Mountain' }]}
              compact portal={musicHost} playOnFirstInteraction={mobile ? 'entry' : true}
              brightness={daylight + (1 - daylight) * .4 * moonlight} />
          </div>
        </div>
      </ExperiencePanel>
      {assetStatus && !immersed && !panel && <div className="asset-status" role="status">{assetStatus}</div>}
      </div>
    </div>
  );
}
