'use strict';

const rasterFormats = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };

function canvasBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob?.type === type) resolve(blob);
      else reject(new Error('This browser could not encode the selected format.'));
    }, type, quality);
  });
}

function whiteBackground(canvas) {
  const context = canvas.getContext('2d');
  context.save();
  context.globalCompositeOperation = 'destination-over';
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.restore();
}

function exportScreenshot(canvas, format) {
  if (format === 'svg') {
    const { width, height } = canvas;
    const image = canvas.toDataURL('image/png');
    const markup = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><image width="${width}" height="${height}" href="${image}"/></svg>`;
    return Promise.resolve(new Blob([markup], { type: 'image/svg+xml' }));
  }
  if (format === 'pdf' || format === 'jpg') whiteBackground(canvas);
  if (format === 'pdf') return screenshotPdf(canvas);
  const type = rasterFormats[format];
  if (!type) throw new Error('Unknown export format.');
  return canvasBlob(canvas, type, 0.97);
}

async function screenshotPdf(canvas) {
  const jpeg = await canvasBlob(canvas, 'image/jpeg', 0.97);
  const { width, height } = canvas;
  const pageWidth = width * 0.75;
  const pageHeight = height * 0.75;
  const draw = `q\n${pageWidth} 0 0 ${pageHeight} 0 0 cm\n/Screenshot Do\nQ\n`;
  const objects = [
    ['<< /Type /Catalog /Pages 2 0 R >>'],
    ['<< /Type /Pages /Kids [3 0 R] /Count 1 >>'],
    [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Screenshot 4 0 R >> >> /Contents 5 0 R >>`],
    [`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.size} >>\nstream\n`, jpeg, '\nendstream'],
    [`<< /Length ${draw.length} >>\nstream\n`, draw, 'endstream'],
  ];
  const parts = ['%PDF-1.4\n', new Uint8Array([37, 226, 227, 207, 211, 10])];
  let offset = parts[0].length + parts[1].length;
  const offsets = objects.map((object, index) => {
    const start = offset;
    const pieces = [`${index + 1} 0 obj\n`, ...object, '\nendobj\n'];
    parts.push(...pieces);
    // The strings here are ASCII, so their length is their byte count.
    for (const piece of pieces) offset += typeof piece === 'string' ? piece.length : piece.size;
    return start;
  });
  const rows = offsets.map((start) => `${String(start).padStart(10, '0')} 00000 n \n`).join('');
  parts.push(`xref\n0 6\n0000000000 65535 f \n${rows}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
