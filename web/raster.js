'use strict';

const imageLimit = 16384;
const shapeTools = new Set(['ellipse', 'oval', 'rectangle', 'rounded-rectangle', 'triangle', 'diamond']);
const styledTools = new Set(['arrow', 'line', 'pen', 'text', 'step', 'highlight', ...shapeTools]);
const regionEffects = new Set(['erase', 'pixelate', 'blur']);
const adjustableEffects = new Set(['blur']);
const effectDefaults = { blur: 7, pixelate: 12 };

function validImageSize(width, height) {
  return Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0
    && width <= imageLimit && height <= imageLimit && width * height <= 36_000_000;
}

function selectionBox(start, end) {
  const x = Math.floor(Math.min(start.x, end.x));
  const y = Math.floor(Math.min(start.y, end.y));
  return {
    x, y,
    width: Math.ceil(Math.max(start.x, end.x)) - x,
    height: Math.ceil(Math.max(start.y, end.y)) - y,
  };
}

function transformFor(operation) {
  switch (operation.tool) {
    case 'crop': return new DOMMatrix().translate(-operation.box.x, -operation.box.y);
    case 'pad': return new DOMMatrix().translate(operation.offset.x, operation.offset.y);
    case 'resize': return new DOMMatrix().scale(operation.size.width / operation.before.width, operation.size.height / operation.before.height);
    case 'rotate': return new DOMMatrix([0, 1, -1, 0, operation.before.height, 0]);
    case 'flip': return new DOMMatrix([-1, 0, 0, 1, operation.before.width, 0]);
    default: return new DOMMatrix();
  }
}

function resizeCanvas(canvas, { width, height }) {
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
}

function stripBox(axis, start, end, { width, height }) {
  return axis === 'x'
    ? { x: start, y: 0, width: end - start, height }
    : { x: 0, y: start, width, height: end - start };
}

function keptStrips({ axis, start, end, before }) {
  const length = axis === 'x' ? before.width : before.height;
  const shift = start - end;
  return [
    { source: stripBox(axis, 0, start, before), dx: 0, dy: 0 },
    { source: stripBox(axis, end, length, before), dx: axis === 'x' ? shift : 0, dy: axis === 'y' ? shift : 0 },
  ].filter(({ source }) => source.width && source.height);
}

function resizeRaster(source, context) {
  const { width, height } = context.canvas;
  const filteredWidth = Math.min(source.width, width);
  const filteredHeight = Math.min(source.height, height);
  if (filteredWidth === source.width && filteredHeight === source.height) {
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(source, 0, 0, width, height);
    return;
  }
  // Reduce first when an unlocked resize also enlarges the other axis.
  const intermediate = filteredWidth === width && filteredHeight === height ? null : document.createElement('canvas');
  if (intermediate) resizeCanvas(intermediate, { width: filteredWidth, height: filteredHeight });
  const reduction = intermediate?.getContext('2d') || context;
  const input = source.getContext('2d').getImageData(0, 0, source.width, source.height);
  const output = reduction.createImageData(filteredWidth, filteredHeight);
  filterRaster(input, output);
  reduction.putImageData(output, 0, 0);
  if (intermediate) {
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(intermediate, 0, 0, width, height);
    intermediate.width = 0;
  }
}

function lanczosWeights(inputSize, outputSize) {
  if (inputSize === outputSize) return Array.from({ length: outputSize }, (_, first) => ({ first, weights: [1] }));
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

function filterRasterRow(source, row, columns) {
  const filtered = new Float32Array(columns.length * 4);
  for (let x = 0; x < columns.length; x++) {
    const { first, weights } = columns[x];
    const target = x * 4;
    let red = 0, green = 0, blue = 0, opacity = 0;
    let sample = (row * source.width + first) * 4;
    for (const weight of weights) {
      // Filtering premultiplied colors keeps the transparent corners free of fringes.
      const alpha = source.data[sample + 3];
      const colorWeight = weight * alpha / 255;
      red += colorWeight * source.data[sample];
      green += colorWeight * source.data[sample + 1];
      blue += colorWeight * source.data[sample + 2];
      opacity += weight * alpha;
      sample += 4;
    }
    filtered[target] = red;
    filtered[target + 1] = green;
    filtered[target + 2] = blue;
    filtered[target + 3] = opacity;
  }
  return filtered;
}

function filterRaster(source, output) {
  const columns = lanczosWeights(source.width, output.width);
  const rows = lanczosWeights(source.height, output.height);
  const cache = new Map();
  const filtered = new Float32Array(output.width * 4);
  for (let y = 0; y < output.height; y++) {
    const { first, weights } = rows[y];
    for (const row of cache.keys()) if (row < first) cache.delete(row);
    filtered.fill(0);
    for (let tap = 0; tap < weights.length; tap++) {
      const row = first + tap;
      const samples = cache.get(row) || filterRasterRow(source, row, columns);
      if (row >= (rows[y + 1]?.first ?? source.height)) cache.set(row, samples);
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

function drawImageOperations(image, original, operations, qualityResize = false, resizeCache) {
  // Alternate between two canvases for operations that change the image geometry.
  let frame = document.createElement('canvas');
  let spare = document.createElement('canvas');
  const lastResize = resizeCache ? operations.findLastIndex(({ tool }) => tool === 'resize') : -1;
  const checkpoint = resizeCache?.checkpoint;
  const cached = checkpoint?.image === image && checkpoint.prefix.length === lastResize + 1
    && checkpoint.prefix.every((operation, index) => operation === operations[index]);
  const base = cached ? checkpoint.frame : image;
  resizeCanvas(frame, cached ? base : original);
  frame.getContext('2d').drawImage(base, 0, 0);
  for (let index = cached ? lastResize + 1 : 0; index < operations.length; index++) {
    const operation = operations[index];
    // Resample uninterrupted resize runs once, directly from the earlier pixels.
    if (operation.tool === 'resize' && operations[index + 1]?.tool === 'resize') continue;
    if (operation.size) {
      resizeCanvas(spare, operation.size);
      const context = spare.getContext('2d');
      context.clearRect(0, 0, spare.width, spare.height);
      context.save();
      if (operation.tool === 'cut-out') {
        for (const { source, dx, dy } of keptStrips(operation)) {
          const { x, y, width, height } = source;
          context.drawImage(frame, x, y, width, height, x + dx, y + dy, width, height);
        }
      } else if (operation.tool === 'resize' && qualityResize) {
        resizeRaster(frame, context);
      } else {
        if (operation.tool === 'pad') {
          context.fillStyle = operation.color;
          context.fillRect(0, 0, spare.width, spare.height);
        }
        const transform = operation.tool === 'resize'
          ? new DOMMatrix().scale(operation.size.width / frame.width, operation.size.height / frame.height)
          : transformFor(operation);
        context.setTransform(transform);
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = 'high';
        context.drawImage(frame, 0, 0);
      }
      context.restore();
      [frame, spare] = [spare, frame];
      // Reuse the resized pixels when annotations added after the resize change.
      if (qualityResize && index === lastResize && frame.width * frame.height <= 4_000_000) {
        let resized = frame;
        if (index < operations.length - 1) {
          resized = document.createElement('canvas');
          resizeCanvas(resized, frame);
          resized.getContext('2d').drawImage(frame, 0, 0);
        }
        resizeCache.checkpoint = { image, prefix: operations.slice(0, index + 1), frame: resized };
      }
    } else {
      drawAnnotation(frame.getContext('2d'), operation);
    }
  }
  spare.width = 0;
  return frame;
}

function imageOutputLayout(size, border, phoneHeight) {
  if (phoneHeight) return phoneFrameLayout(size, phoneHeight);
  const thickness = border?.thickness || 0;
  return {
    width: size.width + thickness * 2,
    height: size.height + thickness * 2,
    content: { ...size, x: thickness, y: thickness },
  };
}

function paintOutput(target, frame, layout, border, paintPreview, pixels = layout) {
  resizeCanvas(target, pixels);
  const context = target.getContext('2d');
  context.clearRect(0, 0, target.width, target.height);
  context.save();
  if (layout.screen) {
    context.scale(pixels.width / layout.width, pixels.height / layout.height);
    drawPhoneFrame(context, frame, layout, paintPreview);
    context.restore();
    return;
  }
  const thickness = layout.content.x;
  if (border?.radius) {
    context.beginPath();
    context.roundRect(0, 0, target.width, target.height, border.radius);
    context.clip();
  }
  if (thickness) {
    context.fillStyle = border.color;
    context.fillRect(0, 0, target.width, thickness);
    context.fillRect(0, thickness + frame.height, target.width, thickness);
    context.fillRect(0, thickness, thickness, frame.height);
    context.fillRect(thickness + frame.width, thickness, thickness, frame.height);
  }
  context.drawImage(frame, thickness, thickness);
  context.restore();
  paintPreview?.(context);
}

function annotationBounds(context, operation) {
  const { tool, start, end, width, points } = operation;
  if (operation.box) return operation.box;
  if (tool === 'step') {
    const radius = (10 + width * 1.6) * (operation.glyphScale || 1);
    return { x: start.x - radius, y: start.y - radius, width: radius * 2, height: radius * 2 };
  }
  if (tool === 'text') {
    const layout = measureAnnotationText(context, operation);
    const scale = operation.glyphScale || 1;
    return { x: start.x, y: start.y, width: layout.width * scale, height: layout.height * scale };
  }
  if (points) {
    const bounds = { left: start.x, right: start.x, top: start.y, bottom: start.y };
    for (const point of points) {
      bounds.left = Math.min(bounds.left, point.x);
      bounds.right = Math.max(bounds.right, point.x);
      bounds.top = Math.min(bounds.top, point.y);
      bounds.bottom = Math.max(bounds.bottom, point.y);
    }
    return { x: bounds.left, y: bounds.top, width: bounds.right - bounds.left, height: bounds.bottom - bounds.top };
  }
  return selectionBox(start, end);
}

function hitsAnnotation(context, operation, point, tolerance) {
  const { tool, start, end, points, width } = operation;
  const margin = tolerance + (styledTools.has(tool) ? width / 2 : 0);
  if (tool === 'arrow' || tool === 'line') {
    return distanceToSegment(point, start, end) <= margin
      || (tool === 'arrow' && arrowhead(operation).some((tip) => distanceToSegment(point, tip, end) <= margin));
  }
  const box = annotationBounds(context, operation);
  if (point.x < box.x - margin || point.y < box.y - margin
    || point.x > box.x + box.width + margin || point.y > box.y + box.height + margin) return false;
  if (shapeTools.has(tool) || tool === 'spotlight' || adjustableEffects.has(tool)) {
    const path = new Path2D();
    traceShape(path, operation.shape || (shapeTools.has(tool) ? tool : 'rectangle'), { ...box, radius: operation.radius });
    context.save();
    context.lineWidth = margin * 2;
    const hit = context.isPointInPath(path, point.x, point.y) || context.isPointInStroke(path, point.x, point.y);
    context.restore();
    return hit;
  }
  if (points) return points.some((next, i) => i > 0 && distanceToSegment(point, points[i - 1], next) <= margin);
  return true;
}

function annotationInkBounds(context, operation) {
  const { tool, start, end, width, glyphScale = 1 } = operation;
  let box = annotationBounds(context, operation);
  let padding = 0;
  if (tool === 'arrow') {
    const points = [start, end, ...arrowhead(operation)];
    const left = Math.min(...points.map(({ x }) => x));
    const top = Math.min(...points.map(({ y }) => y));
    box = { x: left, y: top, width: Math.max(...points.map(({ x }) => x)) - left, height: Math.max(...points.map(({ y }) => y)) - top };
  }
  if (tool === 'text') {
    const textStyle = annotationTextStyle(operation);
    padding = (textStyle.outlineWidth / 2 + (textStyle.italic ? textStyle.size / 5 : 0)) * glyphScale;
  } else if (tool === 'step') {
    padding = glyphScale;
  } else if (tool === 'arrow' || tool === 'line' || tool === 'pen' || (shapeTools.has(tool) && !operation.filled)) {
    padding = width / 2;
  }
  return { x: box.x - padding, y: box.y - padding, width: box.width + padding * 2, height: box.height + padding * 2 };
}

function distanceToSegment(point, start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared ? Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared)) : 0;
  return Math.hypot(point.x - start.x - t * dx, point.y - start.y - t * dy);
}

function arrowhead({ start, end, width }) {
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  const size = Math.min(Math.hypot(end.x - start.x, end.y - start.y) * 0.65, Math.max(13, 3.2 * width));
  return [angle - Math.PI / 6, angle + Math.PI / 6].map((direction) => ({
    x: end.x - size * Math.cos(direction),
    y: end.y - size * Math.sin(direction),
  }));
}

function drawAnnotation(context, operation) {
  const { tool, start, end, width, color, box, points } = operation;
  if (tool === 'image') {
    context.save();
    context.imageSmoothingQuality = 'high';
    context.drawImage(operation.image, box.x, box.y, box.width, box.height);
    context.restore();
    return;
  }
  if (regionEffects.has(tool)) {
    drawRegionEffect(context, operation);
    return;
  }
  context.save();
  context.fillStyle = color;
  context.strokeStyle = color;
  context.lineWidth = width;
  context.lineJoin = 'round';
  context.lineCap = 'round';
  if (operation.glyphScale) {
    context.translate(start.x, start.y);
    context.scale(operation.glyphScale, operation.glyphScale);
    context.translate(-start.x, -start.y);
  }

  if (tool === 'arrow' || tool === 'line' || tool === 'pen') {
    context.beginPath();
    context.moveTo(start.x, start.y);
    for (const point of points || [end]) context.lineTo(point.x, point.y);
    if (tool === 'arrow') {
      const [left, right] = arrowhead(operation);
      context.moveTo(left.x, left.y);
      context.lineTo(end.x, end.y);
      context.lineTo(right.x, right.y);
    }
    context.stroke();
  } else if (tool === 'step') {
    const radius = 10 + width * 1.6;
    context.beginPath();
    context.arc(start.x, start.y, radius, 0, Math.PI * 2);
    context.fill();
    context.lineWidth = 2;
    context.strokeStyle = '#fff';
    context.stroke();
    context.fillStyle = '#fff';
    context.font = `bold ${radius * 1.05}px system-ui`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(operation.number, start.x, start.y, radius * 1.65);
  } else if (tool === 'text') {
    drawAnnotationText(context, operation);
  } else if (tool === 'spotlight') {
    context.globalAlpha = Math.abs(operation.tone) / 100;
    context.fillStyle = operation.overlayColor || (operation.tone < 0 ? '#000' : '#fff');
    context.beginPath();
    context.rect(0, 0, operation.imageSize.width, operation.imageSize.height);
    traceShape(context, operation.shape, { ...box, radius: operation.radius });
    context.fill('evenodd');
  } else if (shapeTools.has(tool)) {
    context.beginPath();
    traceShape(context, tool, { ...box, radius: operation.radius });
    if (operation.filled) context.fill();
    else context.stroke();
  } else {
    if (tool === 'highlight') context.globalAlpha = 0.42;
    context.fillRect(box.x, box.y, box.width, box.height);
  }
  context.restore();
}

function traceShape(context, tool, { x, y, width, height, radius = 2 }) {
  const middleX = x + width / 2;
  const middleY = y + height / 2;
  switch (tool) {
    case 'ellipse':
    case 'oval':
      context.moveTo(x + width, middleY);
      context.ellipse(middleX, middleY, width / 2, height / 2, 0, 0, Math.PI * 2);
      break;
    case 'rectangle':
      context.roundRect(x, y, width, height, Math.min(Math.max(0, radius), width / 4, height / 4));
      break;
    case 'rounded-rectangle':
      context.roundRect(x, y, width, height, Math.min(16, width / 4, height / 4));
      break;
    case 'triangle':
      context.moveTo(middleX, y);
      context.lineTo(x + width, y + height);
      context.lineTo(x, y + height);
      context.closePath();
      break;
    case 'diamond':
      context.moveTo(middleX, y);
      context.lineTo(x + width, middleY);
      context.lineTo(middleX, y + height);
      context.lineTo(x, middleY);
      context.closePath();
      break;
  }
}

function drawRegionEffect(context, { tool, box, shape = 'rectangle', strength = effectDefaults[tool] }) {
  const source = context.canvas;
  const left = Math.floor(box.x);
  const top = Math.floor(box.y);
  const right = Math.ceil(box.x + box.width);
  const bottom = Math.ceil(box.y + box.height);
  const x = Math.max(0, left);
  const y = Math.max(0, top);
  const width = Math.min(source.width, right) - x;
  const height = Math.min(source.height, bottom) - y;
  if (width <= 0 || height <= 0) return;
  if (tool === 'erase') {
    eraseRegion(context, { x, y, width, height });
    return;
  }

  const patch = document.createElement('canvas');
  patch.width = tool === 'pixelate' ? Math.ceil(width / strength) : width;
  patch.height = tool === 'pixelate' ? Math.ceil(height / strength) : height;
  const patchContext = patch.getContext('2d');
  if (tool === 'blur') {
    drawBlurPatch(patchContext, source, { x, y, width, height }, strength);
  } else {
    patchContext.imageSmoothingQuality = 'high';
    patchContext.drawImage(source, x, y, width, height, 0, 0, patch.width, patch.height);
  }
  context.save();
  context.beginPath();
  traceShape(context, shape, box);
  context.clip();
  context.imageSmoothingEnabled = false;
  context.globalCompositeOperation = 'copy';
  context.drawImage(patch, x, y, width, height);
  context.restore();
}

function drawBlurPatch(context, source, { x, y, width, height }, strength) {
  if ('filter' in context) {
    context.filter = `blur(${strength}px)`;
    context.drawImage(source, -x, -y);
    return;
  }
  // Browsers without Canvas filters can smooth the region via a small intermediate image.
  const left = Math.max(0, x - 2 * strength);
  const top = Math.max(0, y - 2 * strength);
  const sampleWidth = Math.min(source.width, x + width + 2 * strength) - left;
  const sampleHeight = Math.min(source.height, y + height + 2 * strength) - top;
  const reduced = document.createElement('canvas');
  reduced.width = Math.max(1, Math.round(sampleWidth / (strength * 2)));
  reduced.height = Math.max(1, Math.round(sampleHeight / (strength * 2)));
  const reducedContext = reduced.getContext('2d');
  reducedContext.imageSmoothingQuality = 'high';
  reducedContext.drawImage(source, left, top, sampleWidth, sampleHeight, 0, 0, reduced.width, reduced.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(reduced, left - x, top - y, sampleWidth, sampleHeight);
}

function eraseRegion(context, { x, y, width, height }) {
  const { width: canvasWidth, height: canvasHeight } = context.canvas;
  // Sample only the pixels outside the selected area.
  const left = x > 0 ? context.getImageData(x - 1, y, 1, height).data : null;
  const right = x + width < canvasWidth ? context.getImageData(x + width, y, 1, height).data : null;
  const top = y > 0 ? context.getImageData(x, y - 1, width, 1).data : null;
  const bottom = y + height < canvasHeight ? context.getImageData(x, y + height, width, 1).data : null;
  const edges = [left, right, top, bottom].filter(Boolean);
  if (!edges.length) return;
  const rgba = edges[0].slice(0, 4);
  if (edges.every((edge) => edge.every((byte, index) => byte === rgba[index % 4]))) {
    context.save();
    context.clearRect(x, y, width, height);
    context.fillStyle = `rgba(${rgba[0]}, ${rgba[1]}, ${rgba[2]}, ${rgba[3] / 255})`;
    context.fillRect(x, y, width, height);
    context.restore();
    return;
  }

  const result = context.createImageData(width, height);
  for (let row = 0; row < height; row++) {
    const v = (row + 1) / (height + 1);
    const dy = Math.min(top ? row + 1 : Infinity, bottom ? height - row : Infinity);
    for (let col = 0; col < width; col++) {
      const u = (col + 1) / (width + 1);
      const dx = Math.min(left ? col + 1 : Infinity, right ? width - col : Infinity);
      const horizontalWeight = (top || bottom) ? dx === Infinity ? 0 : dy / (dx + dy) : 1;
      for (let channel = 0; channel < 4; channel++) {
        const sideIndex = row * 4 + channel;
        const rowIndex = col * 4 + channel;
        const fromLeft = (left || right)?.[sideIndex] ?? 0;
        const fromTop = (top || bottom)?.[rowIndex] ?? 0;
        const horizontal = fromLeft + ((right?.[sideIndex] ?? fromLeft) - fromLeft) * u;
        const vertical = fromTop + ((bottom?.[rowIndex] ?? fromTop) - fromTop) * v;
        result.data[(row * width + col) * 4 + channel] = horizontal * horizontalWeight + vertical * (1 - horizontalWeight);
      }
    }
  }
  context.putImageData(result, x, y);
}

function enhanceFineDetail(canvas, box) {
  const x = Math.ceil(box.x);
  const y = Math.ceil(box.y);
  const width = Math.floor(box.x + box.width) - x;
  const height = Math.floor(box.y + box.height) - y;
  if (width < 3 || height < 3) return;
  const context = canvas.getContext('2d');
  const output = context.getImageData(x, y, width, height);
  const { data } = output;
  const stride = width * 4;
  // Retain fractional luminance so faint antialiased strokes do not round away.
  const luminance = new Uint16Array(width * height);
  for (let p = 0, i = 0; p < luminance.length; p++, i += 4) {
    luminance[p] = (54 * data[i] + 183 * data[i + 1] + 19 * data[i + 2]) >> 4;
  }
  for (let row = 1; row < height - 1; row++) {
    for (let col = 1; col < width - 1; col++) {
      const p = row * width + col;
      const i = p * 4;
      if (data[i + 3] !== 255 || data[i - 1] !== 255 || data[i + 7] !== 255
        || data[i - stride - 1] !== 255 || data[i - stride + 3] !== 255 || data[i - stride + 7] !== 255
        || data[i + stride - 1] !== 255 || data[i + stride + 3] !== 255 || data[i + stride + 7] !== 255) continue;
      const center = luminance[p];
      const left = luminance[p - 1], right = luminance[p + 1];
      const above = luminance[p - width], below = luminance[p + width];
      const topLeft = luminance[p - width - 1], topRight = luminance[p - width + 1];
      const bottomLeft = luminance[p + width - 1], bottomRight = luminance[p + width + 1];
      const low = Math.min(center, left, right, above, below, topLeft, topRight, bottomLeft, bottomRight);
      const high = Math.max(center, left, right, above, below, topLeft, topRight, bottomLeft, bottomRight);
      const range = (high - low) / 16;
      if (range < 10) continue;
      // A narrow Gaussian keeps the sharpened edge within the antialiased stroke.
      const blur = 0.4356 * center + 0.1122 * (left + right + above + below)
        + 0.0289 * (topLeft + topRight + bottomLeft + bottomRight);
      const edge = (center - blur) / 16;
      if (Math.abs(edge) < 1) continue;
      const darkest = Math.min(data[i], data[i + 1], data[i + 2]);
      const lightest = Math.max(data[i], data[i + 1], data[i + 2]);
      const saturation = lightest - darkest;
      const gain = 0.6 * Math.max(0.4, 1 - saturation / 128);
      const limit = Math.min(15, range * 0.18);
      const margin = Math.min(4, range * 0.04);
      const lower = Math.max(-limit, (low - center) / 16 - margin, -darkest);
      const upper = Math.min(limit, (high - center) / 16 + margin, 255 - lightest);
      const adjust = Math.round(Math.max(lower, Math.min(upper, edge * gain)));
      data[i] += adjust;
      data[i + 1] += adjust;
      data[i + 2] += adjust;
    }
  }
  context.putImageData(output, x, y);
}

