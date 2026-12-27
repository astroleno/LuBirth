import type { NightLetter } from '../history/nightLetter';
import React from 'react';
import { createPortal } from 'react-dom';
import { journeyStore } from '../history/journeyStore';
import { captureKeepsakeDraft, type KeepsakeDraft } from '../keepsake/draft';
import { captureIsReady, getSceneCapture, holdSceneForPreview, subscribeCaptureStatus } from '../performance/captureStatus';
import './SceneScreenshot.css';

const KeepsakeEditor = React.lazy(() => import('./keepsake/KeepsakeEditor'));

export function SceneScreenshot({ letter, label = '截图', iconOnly = false, unified = false, blocked = false }: { letter?: NightLetter; label?: string; iconOnly?: boolean; unified?: boolean; blocked?: boolean }) {
  const [image, setImage] = React.useState<string | null>(null);
  const [capturePending, setCapturePending] = React.useState(false);
  const [captureError, setCaptureError] = React.useState('');
  const captureReady = React.useSyncExternalStore(subscribeCaptureStatus, captureIsReady, () => false);
  const ready = captureReady && !blocked;
  const mounted = React.useRef(false), capturing = React.useRef(false);
  const [draft, setDraft] = React.useState<KeepsakeDraft | null>(null);
  const [draftError, setDraftError] = React.useState('');
  const [editing, setEditing] = React.useState(false);
  const closeRef = React.useRef<HTMLButtonElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const dialogRef = React.useRef<HTMLDivElement>(null);
  const cardRef = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  React.useEffect(() => {
    if (!image) return;
    const resumeScene = holdSceneForPreview();
    const background = Array.from(dialogRef.current?.parentElement?.children ?? [])
      .filter((element): element is HTMLElement => element instanceof HTMLElement && element !== dialogRef.current)
      .map(element => ({ element, inert: element.inert }));
    background.forEach(({ element }) => { element.inert = true; });
    closeRef.current?.focus();
    return () => {
      resumeScene();
      background.forEach(({ element, inert }) => { element.inert = inert; });
      triggerRef.current?.focus();
    };
  }, [image]);
  React.useLayoutEffect(() => {
    if (image && !editing) cardRef.current?.focus();
  }, [image, editing]);
  React.useEffect(() => {
    if (!image) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      if (editing) setEditing(false);
      else { setImage(null); setDraft(null); }
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [image, editing]);
  const close = () => { setImage(null); setDraft(null); setEditing(false); };
  const capture = async () => {
    if (capturing.current || blocked || !captureIsReady()) return;
    const initial = journeyStore.getSnapshot();
    const renderCapture = getSceneCapture();
      capturing.current = true;
      setCapturePending(true);
      setCaptureError('');
      try {
        const viewport = document.querySelector('.fullscreen-mode .scene-viewport');
        if (viewport) {
          // The 3D canvas resizes after the fullscreen layout change. Avoid saving its old half-height frame.
          let ready = false;
          for (let frame = 0; frame < 120; frame++) {
            const canvas = viewport.querySelector('canvas');
            const target = viewport.getBoundingClientRect();
            const current = canvas?.getBoundingClientRect();
            if (current && Math.abs(current.width - target.width) < 2 && Math.abs(current.height - target.height) < 2) {
              ready = true;
              break;
            }
            await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
            if (!mounted.current) return;
          }
          if (!ready) throw new Error('画面还在调整尺寸，请重试截图。');
        }
        const state = journeyStore.getSnapshot();
        if (!renderCapture || !captureIsReady() || getSceneCapture() !== renderCapture
          || state.current !== initial.current || state.moonPlacement !== initial.moonPlacement) {
          throw new Error('画面正在切换，请在就绪后留念。');
        }
        const captured = renderCapture('original-and-clean');
        const after = journeyStore.getSnapshot();
        if (after.current !== state.current || after.moonPlacement !== state.moonPlacement)
          throw new Error('画面正在切换，请在就绪后留念。');
        if (!captured.original) throw new Error('画面尚未准备好，请稍后重试。');
        try {
          const renderedObservation = (window as any).getLuBirthSpatialState?.() ?? null;
          setDraft(captureKeepsakeDraft({ letter, image: captured.original, cleanImage: captured.clean, observation: state.current, moonPlacement: state.moonPlacement,
            renderedFrameKey: renderedObservation?.renderedEarthFrameKey ?? null, renderedObservation }));
          setDraftError('');
        } catch (reason) { setDraft(null); setDraftError((reason as Error).message); }
        setEditing(false);
        setImage(captured.original);
      } catch (reason) {
        if (mounted.current) setCaptureError(reason instanceof Error ? reason.message : '截图未能完成，请重试。');
      }
      finally { capturing.current = false; if (mounted.current) setCapturePending(false); }
  };
  return <>
    <button ref={triggerRef} className="btn" data-night-card={!!letter || undefined} title={iconOnly ? label : undefined} aria-label={iconOnly ? (capturePending ? '准备截图…' : label) : undefined} style={{ flex: 1 }} disabled={capturePending || !ready} onClick={() => void capture()}>
      {iconOnly ? <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 7h4l1.5-2.5h5L16 7h4a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z" />
        <circle cx="12" cy="13" r="4" />
      </svg> : capturePending ? '准备截图…' : !ready && !unified ? '画面准备中…' : label}</button>
    {captureError && <div className="scene-capture-error" role="status"><span>{captureError}</span><button disabled={capturePending || !ready} onClick={() => void capture()}>重试截图</button><button aria-label="收起截图提示" onClick={() => setCaptureError('')}>×</button></div>}
    {image && createPortal(<div ref={dialogRef} className="screenshot-preview" role="dialog" aria-modal="true" aria-label={unified ? '留住这一刻' : editing ? '制作纪念卡' : '地月截图'} onClick={close} onKeyDown={event => {
      if (event.key !== 'Tab') return;
      const controls = [...event.currentTarget.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),summary')]
        .filter(element => element.getClientRects().length);
      const first = controls[0], last = controls[controls.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }}>
      {(editing || unified) && draft ? <div style={{width:'100%',display:'grid',placeItems:'center',minHeight:0}} onClick={event => event.stopPropagation()}>
        <React.Suspense fallback={<p role="status">正在打开纪念卡…</p>}><KeepsakeEditor draft={draft}
          unified={unified} onBack={() => setEditing(false)} onClose={close} /></React.Suspense>
      </div> : <div className="screenshot-content" onClick={e => e.stopPropagation()}>
        <img src={image} alt="当前地球与月球画面" />
        <p>手机可长按图片保存</p>
        <div className="row" style={{flexWrap:'wrap'}}>
          <a className="btn" href={image} download="LuBirth.png">保存图片</a>
          <button ref={cardRef} className="btn" disabled={!draft} onClick={() => setEditing(true)}>制作纪念卡</button>
          <button ref={closeRef} className="btn" onClick={close}>关闭预览</button>
        </div>
        {draftError && <p role="status" style={{fontSize:12,color:'#c7d0dc',maxWidth:360}}>{draftError}</p>}
      </div>}
    </div>, document.fullscreenElement ?? document.body)}
  </>;
}
