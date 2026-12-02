'use strict';

const annotationFonts = new Map([
  ['system', ['System sans-serif', 'system-ui, sans-serif']],
  ['plex', ['IBM Plex Sans', '"IBM Plex Sans", sans-serif']],
  ['arial', ['Arial', 'Arial, Helvetica, sans-serif']],
  ['georgia', ['Georgia', 'Georgia, serif']],
  ['times', ['Times New Roman', '"Times New Roman", Times, serif']],
  ['courier', ['Courier New', '"Courier New", monospace']],
]);

function annotationTextStyle(operation = {}) {
  return {
    family: 'system', size: 10 + (operation.width || 6) * 3, bold: true, italic: false, underline: false,
    outlineColor: '#ffffff', outlineWidth: 3, ...operation.textStyle,
  };
}

function measureAnnotationText(context, operation) {
  const style = annotationTextStyle(operation);
  const family = annotationFonts.get(style.family)?.[1] || annotationFonts.get('system')[1];
  const font = `${style.italic ? 'italic ' : ''}${style.bold ? '700' : '400'} ${style.size}px ${family}`;
  const lines = operation.text.split('\n');
  context.save();
  context.font = font;
  const widths = lines.map((line) => context.measureText(line).width);
  context.restore();
  const lineHeight = style.size * 1.3;
  const padding = operation.callout ? Math.max(5, Math.round(style.size * 0.4)) : 0;
  return { style, font, lines, widths, lineHeight, padding, width: Math.max(...widths, 1) + padding * 2, height: lineHeight * lines.length + padding * 2 };
}

function drawAnnotationText(context, operation, layout = measureAnnotationText(context, operation)) {
  const { style, font, lines, widths, lineHeight, padding } = layout;
  const { x, y } = operation.start;
  context.save();
  if (operation.callout) {
    context.beginPath();
    context.roundRect(x, y, layout.width, layout.height, Math.min(8, padding));
    context.fillStyle = operation.background;
    context.fill();
  }
  context.font = font;
  context.textAlign = 'left';
  context.textBaseline = 'top';
  context.fillStyle = operation.color;
  context.strokeStyle = style.outlineColor;
  context.lineWidth = style.outlineWidth || 1;
  context.lineJoin = 'round';
  lines.forEach((line, index) => {
    const left = x + padding;
    const top = y + padding + index * lineHeight;
    if (style.outlineWidth) context.strokeText(line, left, top);
    context.fillText(line, left, top);
    if (style.underline && widths[index]) {
      const thickness = Math.max(1, style.size / 16);
      const underline = top + style.size * 1.1;
      if (style.outlineWidth) context.strokeRect(left, underline, widths[index], thickness);
      context.fillRect(left, underline, widths[index], thickness);
    }
  });
  context.restore();
}
