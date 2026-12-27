import { cardContext, cardSceneImage, matchingHistorySummary, type CardOptions, type KeepsakeDraft } from './draft';
import { loadKeepsakeHistorySummary } from './historySummary';
import { layoutBirthCard, layoutInkoLabel, postcardLayout } from './layout';
import { handwritingAsset, templateUrl } from './templates';
import { writeInkoPngMetadata } from './png-metadata';

import { createCelestialState, createObserverState } from '../astro/celestialState';
import { observationStory } from '../astro/observationStory';

const phaseDescriptions = new WeakMap<KeepsakeDraft, string>();
function phaseDescription(draft: KeepsakeDraft) {
  const saved = phaseDescriptions.get(draft);
  if (saved) return saved;
  const celestial = createCelestialState(draft.observation.utc);
  const { name } = observationStory(celestial, createObserverState(celestial, draft.observation.observer));
  phaseDescriptions.set(draft, name);
  return name;
}

async function lunarDescription(date: string) {
  const { gregorianToLunar, lunarDateLabel } = await import('../calendar/lunarCalendar');
  const lunar = gregorianToLunar(date);
  return lunar ? '农历 ' + lunarDateLabel(lunar) : '';
}

function abortError() { return new DOMException('已取消', 'AbortError'); }
export function loadCardImage(url: string, signal?: AbortSignal, description = '图片'): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(abortError()); return; }
    const image = new Image();
    image.crossOrigin = 'anonymous';
    const cleanup = () => {
      clearTimeout(timer); signal?.removeEventListener('abort', abort);
      image.onload = null; image.onerror = null;
    };
    const abort = () => { cleanup(); image.src = ''; reject(abortError()); };
    const timer = setTimeout(() => { cleanup(); image.src = ''; reject(new Error(`${description}读取超时，请重试；取景已保留。`)); }, 15000);
    image.onload = () => { cleanup(); resolve(image); };
    image.onerror = () => { cleanup(); reject(new Error(`${description}未能读取，请检查连接后重试。`)); };
    signal?.addEventListener('abort', abort, { once: true }); image.src = url;
  });
}
// The frozen portrait does not change while editing or exporting the set.
// Keep only the decoded scene for the lifetime of this draft. A cancelled
// load is never shared with the next edit.
const portraits = new WeakMap<KeepsakeDraft, HTMLImageElement>();
async function portrait(draft: KeepsakeDraft, signal?: AbortSignal) {
  const cached = portraits.get(draft);
  if (cached) return cached;
  const image = await loadCardImage(cardSceneImage(draft), signal, '纪念卡取景');
  signal?.throwIfAborted();
  portraits.set(draft, image);
  return image;
}

export function wrapCardText(context: Pick<CanvasRenderingContext2D, 'measureText'>, text: string, width: number) {
  const lines: string[] = [];
  let line = '';
  for (const character of Array.from(text)) {
    if (character === '\n' || (line && context.measureText(line + character).width > width)) {
      lines.push(line); line = character === '\n' ? '' : character;
    } else line += character;
  }
  if (line) lines.push(line);
  return lines;
}
// Short Chinese inscriptions read better if the two halves meet at a
// pause. Keep degree values, names and the year intact in the narrow column.
export function verseLines(context: Pick<CanvasRenderingContext2D, 'measureText'>, text: string, width: number) {
  const size = (s: string) => context.measureText(s).width;
  if (size(text) <= width) return [text];
  let best = Infinity, lines: string[] | undefined;
  const chars = Array.from(text);
  for (let i = 1; i < chars.length; i++) {
    const a = chars.slice(0,i).join('').trim(), b = chars.slice(i).join('').trim();
    if (!a || !b || /^[，。、？！°]/.test(b) || /[0-9]$/.test(a)) continue;
    const left = size(a), right = size(b);
    if (left > width || right > width) continue;
    const score = Math.abs(left - right) + (/[，。？！·]$/.test(a) ? 0 : width);
    if (score < best) { best = score; lines = [a, b]; }
  }
  return lines ?? wrapCardText(context, text, width);
}
export async function composeBirthCard(draft: KeepsakeDraft, options: CardOptions, signal?: AbortSignal): Promise<Blob> {
  const asset = handwritingAsset(options.templateId);
  if (!asset) throw new Error('手写模板尚未准备好，原始截图仍可保存。');
  signal?.throwIfAborted();
  const [scene, handwriting, label, historySummary, lunar] = await Promise.all([
    portrait(draft, signal), loadCardImage(templateUrl(asset.card), signal, '手写寄语'),
    loadCardImage(templateUrl(asset.label.path), signal, '卡片标识'),
    matchingHistorySummary(draft.observation, draft.historySummary) ?? loadKeepsakeHistorySummary(draft.observation).catch(() => undefined),
    options.showLunar && draft.observation.source.kind === 'birth' ? lunarDescription(draft.observation.civilDate) : '',
  ]);
  signal?.throwIfAborted();
  const canvas = document.createElement('canvas');
  try {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('当前浏览器暂时不能合成图片。');
    const information = cardContext(draft, options, historySummary);
    const base = layoutBirthCard(draft.sourceWidth, draft.sourceHeight, 0);
    const print = options.layout === 'print' ? postcardLayout(draft.sourceWidth, draft.sourceHeight) : null;
    const contentWidth = print?.textWidth ?? base.contentWidth;
    const unit = print ? print.width / 1000 * (print.side ? .71 : 1) : base.unit;
    const font = "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif";
    const serif = "'Songti SC', 'STSong', 'Noto Serif CJK SC', 'SimSun', serif";
    const scale = Number.isFinite(options.textScale) ? Math.min(1.2, Math.max(.8, options.textScale)) : 1;
    const position = Number.isFinite(options.textPosition) ? Math.min(1, Math.max(0, options.textPosition)) : .5;
    const [inkX, inkY, inkWidth, inkHeight] = asset.inkRect;
    const ratio = Math.min(contentWidth * .96 / inkWidth, 118 * unit * scale / inkHeight);
    const wordWidth = inkWidth * ratio, wordHeight = inkHeight * ratio;
    const center = (print?.textX ?? base.padding) + contentWidth / 2;
    // Measure with the exact output fonts before sizing and painting the canvas.
    const lines: { text: string; style: string; color: string; y: number }[] = [];
    let y = 0;
    function paragraph(text: string, style: string, color: string, leading: number, gap: number, wrap = wrapCardText) {
      if (!text) return;
      context!.font = style;
      y += gap * unit;
      for (const line of wrap(context!, text, contentWidth)) {
        lines.push({ text: line, style, color, y });
        y += leading * unit;
      }
    }
    paragraph(information.heading, `500 ${29 * unit}px ${serif}`, '#645b4d', 41, 0);
    const inkTop = y + 17 * unit;
    y = inkTop + wordHeight;
    paragraph(information.details[0], `600 ${41 * unit}px ${serif}`, '#203840', 56, 28);
    for (const detail of [lunar, ...information.details.slice(1), options.showPhase ? phaseDescription(draft) : '']) {
      paragraph(detail, `${30 * unit}px ${font}`, '#445b5e', 43, 2);
    }
    const letter = options.showNight && draft.letter;
    const threadY = y + 29 * unit;
    if (letter) {
      // Separate the birth sky from the person's story. In particular,
      // an altitude printed here always belongs to the birth observer.
      const heading = print?.side ? letter.star + '　' + letter.direction + ' · ' + letter.altitude + '°' : letter.sky;
      paragraph(heading, `500 ${32 * unit}px ${serif}`, '#805328', 44, 55, verseLines);
      paragraph(letter.echo, `${29 * unit}px ${serif}`, '#735331', 42, 3, verseLines);
      paragraph(letter.detail, `500 ${34 * unit}px ${serif}`, '#233d46', 49, 18, verseLines);
      paragraph(letter.byline, `${27 * unit}px ${serif}`, '#76624d', 41, 10, verseLines);
    }
    paragraph(options.dedication?.trim(), `500 ${35 * unit}px ${serif}`, '#2f4647', 51, 24);
    paragraph(information.signature && '— ' + information.signature, `${28 * unit}px ${serif}`, '#4d5752', 42, 10);
    // The portrait composition hint belongs in the editor, outside the inscription.
    paragraph(information.inscriptionNotes.join('　'), `${24 * unit}px ${font}`, '#666860', 36, 16);
    const top = 42 * unit;
    const layout = layoutBirthCard(draft.sourceWidth, draft.sourceHeight, y + top, asset.label);
    canvas.width = print?.width ?? layout.width;
    canvas.height = print?.height ?? layout.height;
    const mark = layoutInkoLabel(canvas.width, canvas.height, asset.label);
    const photo = print?.fitPhoto(y, mark.y) ?? { x: 0, y: 0, w: layout.width, h: layout.imageHeight, textY: layout.footerY + top };
    context.fillStyle = '#f4efe5'; context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(scene, photo.x, photo.y, photo.w, photo.h);
    if (letter) {
      context.save();
      context.translate(center, photo.textY + threadY);
      context.scale(unit, unit);
      const span = Math.min(200, contentWidth / unit / 3);
      const ink = context.createLinearGradient(-span, 0, span, 0);
      ink.addColorStop(0, '#a5783800'); ink.addColorStop(.5, '#aa7d42'); ink.addColorStop(1, '#a5783800');
      context.fillStyle = ink;
      context.fillRect(-span, -1, span - 19, 2); context.fillRect(19, -1, span - 19, 2);
      context.beginPath();
      context.moveTo(0, -17); context.quadraticCurveTo(1, -2, 14, 0);
      context.quadraticCurveTo(1, 2, 0, 17); context.quadraticCurveTo(-1, 2, -14, 0);
      context.quadraticCurveTo(-1, -2, 0, -17); context.fill();
      context.restore();
    }
    context.textAlign = 'center';
    context.textBaseline = 'top';
    for (const line of lines) {
      context.fillStyle = line.color; context.font = line.style;
      context.fillText(line.text, center, photo.textY + line.y);
    }
    context.drawImage(handwriting, inkX, inkY, inkWidth, inkHeight,
      (print?.textX ?? base.padding) + (contentWidth - wordWidth) * position, photo.textY + inkTop, wordWidth, wordHeight);
    context.drawImage(label, mark.x, mark.y, mark.width, mark.height);
    signal?.throwIfAborted();
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value)
      : reject(new Error('图片未能保存，请重试。')), 'image/png'));
    signal?.throwIfAborted();
    return await writeInkoPngMetadata(blob, asset.metadata);
  } finally { canvas.width = 1; canvas.height = 1; }
}
