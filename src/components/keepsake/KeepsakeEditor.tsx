import React from 'react';
import { composeBirthCard } from '../../keepsake/compose';
import { cardSceneImage, initialCardOptions, type CardOptions, type KeepsakeDraft } from '../../keepsake/draft';
import { handwritingAsset, KEEPSAKE_TEMPLATES } from '../../keepsake/templates';
import { createCardZip } from '../../keepsake/zip';
import { isInLunarRange } from '../../calendar/lunarRange';
import './keepsake.css';

type ImageResult = { url: string; blob: Blob; options: CardOptions; draftId: string };
const aborted = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';
export default function KeepsakeEditor({ draft, onBack, onClose, unified = false }: {
  draft: KeepsakeDraft; onBack: () => void; onClose: () => void; unified?: boolean;
}) {
  const [format, setFormat] = React.useState<'original' | 'card'>(unified && !draft.letter ? 'original' : 'card');
  const [options, setOptions] = React.useState(() => initialCardOptions(draft));
  const [image, setImage] = React.useState<ImageResult | null>(null);
  const current = image?.options === options && image.draftId === draft.id ? image : null;
  // Keep the previous frame during edits, but never offer it for saving.
  const fullImage = format === 'original' ? draft.sceneImage : current?.url;
  React.useEffect(() => () => { if (image) URL.revokeObjectURL(image.url); }, [image]);
  const [error, setError] = React.useState(''), [working, setWorking] = React.useState(false);
  const [retryToken, setRetryToken] = React.useState(0), [batchError, setBatchError] = React.useState('');
  const [batchProgress, setBatchProgress] = React.useState(0), [zip, setZip] = React.useState<string | null>(null);
  const focus = React.useRef<HTMLButtonElement>(null), batch = React.useRef<AbortController | null>(null);
  const zipUrl = React.useRef<string | null>(null);
  const prepared = !!handwritingAsset(options.templateId);
  const allPrepared = KEEPSAKE_TEMPLATES.every(template => !!handwritingAsset(template.id));
  React.useEffect(() => {
    focus.current?.focus();
    return () => {
      batch.current?.abort(); batch.current = null;
      if (zipUrl.current) URL.revokeObjectURL(zipUrl.current);
    };
  }, []);
  React.useEffect(() => {
    const controller = new AbortController();
    setError('');
    if (format === 'original') {
      batch.current?.abort(); batch.current = null; setBatchProgress(0); setWorking(false);
      return () => controller.abort();
    }
    if (!prepared || current) { setWorking(false); return () => controller.abort(); }
    setWorking(true);
    // Coalesce slider/typing changes; one settled preview owns one temporary URL.
    const timer = setTimeout(() => {
      void composeBirthCard(draft, options, controller.signal).then(blob => {
        if (controller.signal.aborted) return;
        setImage({ url: URL.createObjectURL(blob), blob, options, draftId: draft.id });
      }).catch(reason => { if (!controller.signal.aborted && !aborted(reason)) setError((reason as Error).message); })
        .finally(() => { if (!controller.signal.aborted) setWorking(false); });
    }, 120);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [draft, options, prepared, format, retryToken, current]);
  React.useEffect(() => {
    if (zipUrl.current) URL.revokeObjectURL(zipUrl.current);
    zipUrl.current = null;
    setZip(null);
    setBatchError('');
  }, [draft, options]);
  const update = <K extends keyof CardOptions>(key: K, value: CardOptions[K]) => setOptions(previous => ({ ...previous, [key]: value }));
  const saveAll = async () => {
    if (batch.current) return;
    const controller = new AbortController(); batch.current = controller;
    setBatchProgress(1); setBatchError('');
    try {
      const files = [];
      for (let index = 0; index < KEEPSAKE_TEMPLATES.length; index++) {
        controller.signal.throwIfAborted(); setBatchProgress(index + 1);
        const template = KEEPSAKE_TEMPLATES[index];
        files.push({ name: `LuBirth-${template.text}-${draft.observation.civilDate}.png`,
          blob: current?.options.templateId === template.id ? current.blob
            : await composeBirthCard(draft, { ...options, templateId: template.id }, controller.signal) });
      }
      const blob = await createCardZip(files, controller.signal); controller.signal.throwIfAborted();
      if (zipUrl.current) URL.revokeObjectURL(zipUrl.current);
      zipUrl.current = URL.createObjectURL(blob); setZip(zipUrl.current);
    } catch (reason) { if (!controller.signal.aborted && !aborted(reason)) setBatchError((reason as Error).message); }
    finally { if (batch.current === controller) { batch.current = null; setBatchProgress(0); } }
  };
  return <div className={'keepsake-editor' + (unified ? ' is-unified' : '')}>
    <header className="keepsake-heading">{unified ? <nav className="keepsake-format" aria-label="留念格式">
      <button ref={focus} aria-pressed={format === 'original'} onClick={() => setFormat('original')}>原图</button>
      <button aria-pressed={format === 'card'} onClick={() => setFormat('card')}>纪念卡</button>
    </nav> : <button ref={focus} className="btn" onClick={onBack}>← 返回截图</button>}
      <div>{!unified && <p>LuBirth · 留住这一刻</p>}<h2>{unified ? '留住这一刻' : '制作纪念卡'}</h2></div><button className="btn" onClick={onClose}>关闭</button></header>
    <div className="keepsake-workspace">
      <section className="keepsake-preview" aria-label="纪念卡预览" aria-busy={working}>
        {format === 'original' ? <img src={draft.sceneImage} alt="已冻结的地月截图" />
          : image && image.draftId === draft.id && !error && prepared ? <img src={image.url}
              aria-hidden={!current} style={current ? undefined : { pointerEvents: 'none', WebkitTouchCallout: 'none' }}
              alt={KEEPSAKE_TEMPLATES.find(template => template.id === image.options.templateId)!.text + ' · 地月纪念卡'} />
          : <><img src={cardSceneImage(draft)} alt="已保留的纪念卡取景" /><p role="status">{error ? '纪念卡合成失败，取景已保留。' : !prepared ? '这套手写模板暂不可用，可选择其他寄语或保存原图。' : '正在合成纪念卡…'}</p></>}
      </section>
      <div className="keepsake-side"><section className="keepsake-controls" aria-label="纪念卡设置">
        {format === 'card' ? <><fieldset disabled={batchProgress > 0}><legend>选择寄语</legend>
          {draft.letter && <label className="keepsake-night">
            <input type="checkbox" checked={options.showNight} onChange={e => update('showNight', e.target.checked)} />
            <span>印上{draft.letter.star}与{draft.letter.person}的那一夜</span>
          </label>}
          <div className="keepsake-templates">{KEEPSAKE_TEMPLATES.map(template => <label key={template.id}>
            <input type="radio" name="keepsake-template" value={template.id} checked={options.templateId === template.id}
              onChange={() => update('templateId', template.id)} /><span>{template.text}<small>{template.description}</small></span>
          </label>)}</div>
          <div className="keepsake-layout" role="group" aria-label="卡片构图">
            <button type="button" aria-pressed={options.layout === 'scroll'} onClick={() => update('layout','scroll')}>长笺</button>
            <button type="button" aria-pressed={options.layout === 'print'} onClick={() => update('layout','print')}>明信片 · 4∶5</button>
          </div>
          <div className="keepsake-fields">
            <label><input type="checkbox" checked={options.showPhase} onChange={event => update('showPhase', event.target.checked)} />月相</label>
            {draft.observation.source.kind === 'birth' && isInLunarRange(draft.observation.civilDate)
              && <label><input type="checkbox" checked={options.showLunar} onChange={event => update('showLunar', event.target.checked)} />农历</label>}
            <label><input type="checkbox" checked={options.showClock} onChange={event => update('showClock', event.target.checked)} />钟点</label>
            <label><input type="checkbox" checked={options.showPlace} onChange={event => update('showPlace', event.target.checked)} />地点</label>
            <label className="keepsake-signature">写给对方的话<input type="text" maxLength={48} value={options.dedication} placeholder="愿你每次抬头，都有月光相伴"
              onChange={event => update('dedication', event.target.value)} /></label>
            <label className="keepsake-signature">署名 · 可选<input type="text" maxLength={32} value={options.signature} placeholder="爱你的爸爸妈妈"
              onChange={event => update('signature', event.target.value)} /></label>
          </div>
          <details className="keepsake-adjustments"><summary>调整文字</summary>
            <label>文字大小<input type="range" min=".8" max="1.2" step=".05" value={options.textScale} onChange={event => update('textScale', Number(event.target.value))} /></label>
            <label>左右位置<input type="range" min="0" max="1" step=".05" value={options.textPosition} onChange={event => update('textPosition', Number(event.target.value))} /></label>
          </details>
        </fieldset>
        <p className="keepsake-note">本机合成{draft.moonPlacement === 'portrait' && ' · 月球按合影构图'}</p>
        {draft.observation.source.kind === 'history' && <p className="keepsake-note">历史日期以原记为先。</p>}
        </>
          : <p className="keepsake-note">原图保留当前取景</p>}
      </section>
        <div className="keepsake-downloads">
          {format === 'card' && error && <p className="keepsake-error" role="alert">{error}</p>}
          {format === 'original' ? <a className="btn btn-primary" href={draft.sceneImage} download="LuBirth.png">保存原图</a>
            : current && !working && !batchProgress ? <a className="btn btn-primary" href={current.url}
            download={`LuBirth-${KEEPSAKE_TEMPLATES.find(template => template.id === current.options.templateId)!.text}-${draft.observation.civilDate}.png`}>保存 PNG</a>
            : error && !working ? <button className="btn btn-primary" onClick={() => { setError(''); setWorking(true); setRetryToken(value => value + 1); }}>重试纪念卡</button>
            : <button className="btn btn-primary" disabled>{working ? '正在合成…' : '保存 PNG'}</button>}
          {format === 'card' && (error || !prepared) && <a className="btn" href={draft.sceneImage} download="LuBirth.png">保存原图</a>}
          {format === 'card' && (zip && current ? <a className="btn" href={zip} download={`LuBirth-三套纪念卡-${draft.observation.civilDate}.zip`}>保存三套 ZIP</a>
            : <button className="btn" disabled={!allPrepared || !current || working || !!error || !!batchProgress} onClick={saveAll}>{batchError ? '重试导出三套' : '导出三套'}</button>)}
          {format === 'card' && batchError && <p className="keepsake-error" role="alert">三套导出未完成：{batchError} 当前纪念卡仍可单独保存。</p>}
          {batchProgress > 0 && <><p role="status">正在准备第 {batchProgress} / 3 张</p><button className="btn" onClick={() => batch.current?.abort()}>取消</button></>}
          {fullImage && <p className="keepsake-note"><a href={fullImage} target="_blank" rel="noreferrer">查看大图</a> · 手机上可长按预览图片保存</p>}
        </div>
      </div>
    </div>
  </div>;
}
