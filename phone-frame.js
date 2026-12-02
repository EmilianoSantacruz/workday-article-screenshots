'use strict';

const defaultPhoneHeight = 600;
const phoneHeightLimits = { min: 160, max: 4096 };
const phoneFrameImage = document.getElementById('phone-frame-art');

// The display extends slightly under the supplied frame's antialiased inner edge.
const phoneArtwork = {
  width: 1356,
  height: 2790,
  screen: { x: 42, y: 34, width: 1268, height: 2722, radius: 200 },
};
const phoneScreenRatio = phoneArtwork.screen.width / phoneArtwork.screen.height;

function phoneFrameLayout(image, height) {
  const unit = height / phoneArtwork.height;
  const width = Math.round(phoneArtwork.width * unit);
  const left = (width - phoneArtwork.width * unit) / 2;
  const screen = {
    x: left + phoneArtwork.screen.x * unit,
    y: phoneArtwork.screen.y * unit,
    width: phoneArtwork.screen.width * unit,
    height: phoneArtwork.screen.height * unit,
    radius: phoneArtwork.screen.radius * unit,
  };
  const imageRatio = image.width / image.height;
  const visibleWidth = imageRatio > phoneScreenRatio ? image.height * phoneScreenRatio : image.width;
  const visibleHeight = imageRatio < phoneScreenRatio ? image.width / phoneScreenRatio : image.height;
  const scale = screen.height / visibleHeight;
  const visible = {
    x: (image.width - visibleWidth) / 2,
    y: (image.height - visibleHeight) / 2,
    width: visibleWidth,
    height: visibleHeight,
  };
  const content = {
    x: screen.x - visible.x * scale,
    y: screen.y - visible.y * scale,
    width: image.width * scale,
    height: image.height * scale,
  };
  return { width, height, content, screen, visible, left };
}

function drawPhoneFrame(context, image, { height, screen, visible, left }, paintPreview) {
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.save();
  context.beginPath();
  context.roundRect(screen.x, screen.y, screen.width, screen.height, screen.radius);
  context.clip();
  context.fillStyle = '#000';
  context.fillRect(screen.x, screen.y, screen.width, screen.height);
  const { a, d } = context.getTransform();
  // At native size, keep fine screenshot pixels intact despite fractional frame offsets.
  context.imageSmoothingEnabled = Math.abs(screen.width * a - visible.width) >= 1
    || Math.abs(screen.height * d - visible.height) >= 1;
  context.drawImage(image, visible.x, visible.y, visible.width, visible.height, screen.x, screen.y, screen.width, screen.height);
  paintPreview?.(context);
  context.restore();
  context.drawImage(phoneFrameImage, left, 0, height * phoneArtwork.width / phoneArtwork.height, height);
}

function phoneDetailPixels(layout) {
  const height = Math.min(phoneHeightLimits.max, Math.ceil(layout.height * layout.visible.height / layout.screen.height));
  return { width: Math.max(1, Math.round(layout.width * height / layout.height)), height };
}

function paintPhoneResampled(target, frame, layout, pixels = layout) {
  const detail = phoneDetailPixels(layout);
  if (detail.height <= pixels.height || detail.width <= pixels.width) {
    paintOutput(target, frame, layout, null, null, pixels);
    return;
  }
  const native = document.createElement('canvas');
  paintOutput(native, frame, layout, null, null, detail);
  const source = native.getContext('2d').getImageData(0, 0, detail.width, detail.height);
  native.width = 0;
  resizeCanvas(target, pixels);
  const context = target.getContext('2d');
  const output = context.createImageData(pixels.width, pixels.height);
  downsamplePhoneImage(source, output);
  context.putImageData(output, 0, 0);
}

function phoneFilterWeights(inputSize, outputSize) {
  const scale = inputSize / outputSize;
  // Lanczos-3 weights, widened for reduction to avoid aliasing.
  return Array.from({ length: outputSize }, (_, index) => {
    const center = (index + 0.5) * scale - 0.5;
    const first = Math.max(0, Math.ceil(center - 3 * scale));
    const last = Math.min(inputSize - 1, Math.floor(center + 3 * scale));
    const weights = new Float32Array(last - first + 1);
    let sum = 0;
    for (let tap = 0; tap < weights.length; tap++) {
      const angle = Math.PI * (first + tap - center) / scale;
      const weight = angle === 0 ? 1 : Math.sin(angle) * Math.sin(angle / 3) / (angle * angle / 3);
      weights[tap] = weight;
      sum += weight;
    }
    for (let tap = 0; tap < weights.length; tap++) weights[tap] /= sum;
    return { first, weights };
  });
}

function filterPhoneRow(source, row, columns) {
  const filtered = new Float32Array(columns.length * 4);
  for (let x = 0; x < columns.length; x++) {
    const { first, weights } = columns[x];
    const target = x * 4;
    let sample = (row * source.width + first) * 4;
    for (const weight of weights) {
      // Filtering premultiplied colors keeps the transparent corners free of fringes.
      const alpha = source.data[sample + 3];
      const colorWeight = weight * alpha / 255;
      filtered[target] += colorWeight * source.data[sample];
      filtered[target + 1] += colorWeight * source.data[sample + 1];
      filtered[target + 2] += colorWeight * source.data[sample + 2];
      filtered[target + 3] += weight * alpha;
      sample += 4;
    }
  }
  return filtered;
}

function downsamplePhoneImage(source, output) {
  const columns = phoneFilterWeights(source.width, output.width);
  const rows = phoneFilterWeights(source.height, output.height);
  const cache = new Map();
  const filtered = new Float32Array(output.width * 4);
  for (let y = 0; y < output.height; y++) {
    const { first, weights } = rows[y];
    for (const row of cache.keys()) if (row < first) cache.delete(row);
    filtered.fill(0);
    for (let tap = 0; tap < weights.length; tap++) {
      const row = first + tap;
      if (!cache.has(row)) cache.set(row, filterPhoneRow(source, row, columns));
      const samples = cache.get(row);
      for (let i = 0; i < filtered.length; i++) filtered[i] += weights[tap] * samples[i];
    }
    const start = y * filtered.length;
    for (let i = 0; i < filtered.length; i += 4) {
      const alpha = filtered[i + 3];
      if (alpha <= 0.5) continue;
      const colorScale = 255 / alpha;
      output.data[start + i] = filtered[i] * colorScale;
      output.data[start + i + 1] = filtered[i + 1] * colorScale;
      output.data[start + i + 2] = filtered[i + 2] * colorScale;
      output.data[start + i + 3] = alpha;
    }
  }
}
