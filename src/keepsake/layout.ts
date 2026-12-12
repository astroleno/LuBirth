const INKO_TEXT_HEIGHT_RATIO = .053;
const INKO_BOTTOM_MARGIN_RATIO = .03;

export function layoutBirthCard(sourceWidth: number, sourceHeight: number, footerContentHeight: number,
  label?: { height: number; textHeight: number }) {
  if (![sourceWidth, sourceHeight].every(value => Number.isFinite(value) && value > 0)) throw new Error('截图尺寸无效。');
  const width = Math.min(1800, Math.round(sourceWidth));
  const imageHeight = Math.round(width * sourceHeight / sourceWidth);
  const unit = width / 1000, padding = width * .065;
  const maxLabelHeight = Math.ceil(width * INKO_TEXT_HEIGHT_RATIO) * (label ? label.height / label.textHeight : 1);
  const footerHeight = Math.ceil(footerContentHeight + 22 * unit + maxLabelHeight + width * INKO_BOTTOM_MARGIN_RATIO);
  return { width, height: imageHeight + footerHeight, imageHeight, unit, padding,
    contentWidth: width - padding * 2, footerY: imageHeight, footerHeight };
}

/** Keep the original visible label readable on the complete exported image. */
export function layoutInkoLabel(width: number, height: number, label: { width: number; height: number; textHeight: number }) {
  const textHeight = Math.ceil(Math.min(width, height) * INKO_TEXT_HEIGHT_RATIO);
  const ratio = textHeight / label.textHeight;
  const labelWidth = label.width * ratio, labelHeight = label.height * ratio;
  return { x: width * .935 - labelWidth, y: height - width * INKO_BOTTOM_MARGIN_RATIO - labelHeight,
    width: labelWidth, height: labelHeight, textHeight };
}

/** The postcard fits the full photo. A tall phone capture sits beside the inscription. */
export function postcardLayout(sourceWidth: number, sourceHeight: number) {
  const side = sourceHeight > sourceWidth * 1.2;
  const width = Math.max(4, 4 * Math.floor(Math.min(1600, sourceWidth / (side ? .48 : .91)) / 4));
  const height = width * 1.25, margin = width * .045;
  const column = width * (side ? .48 : .91);
  const textX = side ? 2 * margin + column : margin;
  const textWidth = width - textX - margin;
  return { width, height, margin, textX, textWidth, side,
    fitPhoto(textHeight: number, markTop: number) {
      const bottom = markTop - margin * .6;
      const maxHeight = side ? height - 2 * margin : bottom - textHeight - 2 * margin;
      if (maxHeight < height * .28 || textHeight > bottom - margin) {
        throw new Error('文字较多，换成长笺即可保留全部内容。');
      }
      const scale = Math.min(1, column / sourceWidth, maxHeight / sourceHeight);
      const w = sourceWidth * scale, h = sourceHeight * scale;
      const y = side ? (height - h) / 2 : margin;
      const top = side ? margin : y + h + margin;
      return { x: margin + (column - w) / 2, y, w, h, textY: top + (bottom - top - textHeight) / 2 };
    } };
}
