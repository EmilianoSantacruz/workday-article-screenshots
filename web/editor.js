'use strict';

const toolHints = {
  select: 'Click to select. Drag over empty space to select multiple objects.',
  crop: 'Drag to crop. Arrow keys fine-tune the corner, including while dragging.',
  arrow: 'Drag from the start to the arrow tip.',
  line: 'Drag to draw a straight line.',
  ellipse: 'Drag to draw a circle. Hold Shift to draw an oval.',
  oval: 'Drag to draw an oval.',
  rectangle: 'Drag to draw a rectangle.',
  triangle: 'Drag to draw a triangle.',
  diamond: 'Drag to draw a diamond.',
  pen: 'Drag to draw freehand.',
  highlight: 'Drag over the area you want to highlight.',
  spotlight: 'Drag over the area to keep unchanged. Adjust the tone outside it.',
  text: 'Click where you want to place the text.',
  step: 'Click to add the next step number.',
  callout: 'Click to add an instruction label with a colored background.',
  erase: 'Drag over an item to replace it with the surrounding background.',
  clone: 'Step 1 of 2 · Drag over the part of the screenshot you want to copy.',
  'cut-out': 'Drag across rows or columns to remove a strip and join the two sides.',
  blur: 'Drag over an area to blur it.',
};

const imageSizeError = 'Use up to 36 megapixels, with a maximum of 16,384 pixels on either side.';
const desktopBorder = Object.freeze({ thickness: 1, color: '#c0c0c0', radius: 0 });
const defaultRed = '#f23c3c';
const defaultRectangleWidth = 6;
const loupeScales = [3, 5, 7, 9, 11, 15, 21, 31, 41];

class CaptureEditor {
  constructor(canvas, stage, onChange, requestText, report) {
    this.canvas = canvas;
    this.stage = stage;
    this.onChange = onChange;
    this.requestText = requestText;
    this.report = report;
    this.tool = 'rectangle';
    this.lastShape = this.tool;
    this.selectedIds = new Set();
    this.colors = { regular: defaultRed, highlight: defaultRed };
    this.regularWidth = 7;
    this.rectangleWidth = defaultRectangleWidth;
    this.radius = 2;
    this.filled = false;
    this.spotlightShape = 'rectangle';
    this.spotlightTone = -60;
    this.cutDirection = 'auto';
    this.spotlightColor = null;
    this.effectSettings = Object.fromEntries([...adjustableEffects].map((tool) => [tool, { shape: 'rectangle', strength: effectDefaults[tool] }]));
    this.zoom = 'fit';
    this.position = 0;
    this.frame = 0;
    this.draft = null;
    this.surface = document.getElementById('canvas-surface');
    this.selectionOverlay = document.getElementById('selection-overlay');
    this.selectionFrame = this.selectionOverlay.querySelector('.selection-frame');
    this.handles = [...this.selectionOverlay.querySelectorAll('[data-resize-handle]')];
    this.resizeHandles = [];
    this.magnifier = new CropMagnifier(document.getElementById('crop-loupe'));
    this.revisions = [{ operations: [], border: null, phoneHeight: null }];
    this.savedRevision = this.revision;
    this.nextId = 0;
    this.loupeLevel = loupeScales.indexOf(11);
    this.loupeScroll = 0;
    new ResizeObserver(() => {
      this.fit();
      this.queueRender();
    }).observe(stage);
    this.surface.addEventListener('pointerdown', (event) => this.start(event));
    this.surface.addEventListener('pointermove', (event) => this.move(event));
    this.surface.addEventListener('pointerup', (event) => this.finish(event));
    for (const type of ['pointercancel', 'lostpointercapture']) {
      this.surface.addEventListener(type, (event) => {
        if (this.draft?.pointer === event.pointerId) this.cancel();
      });
    }
    stage.addEventListener('pointerdown', (event) => {
      if (event.button === 0 && this.selectedIds.size && !this.draft && !this.surface.contains(event.target)) this.deselect();
    });
    this.surface.addEventListener('pointerleave', () => {
      this.hover = null;
      this.loupeScroll = 0;
      this.queueRender(true);
    });
    this.surface.addEventListener('dblclick', (event) => {
      if (event.target.closest('[data-resize-handle]') || event.altKey) return;
      const annotation = this.hit(this.point(event))?.operation;
      if (annotation?.tool !== 'text') return;
      this.requestText((value) => this.editAnnotation(annotation.id, value), annotation);
    });
    stage.addEventListener('scroll', () => {
      if (this.tool !== 'crop') return;
      if (this.hover && !this.cropCursor) {
        const { x, y } = this.hover;
        this.hover.point = this.point({ clientX: x, clientY: y });
      }
      this.queueRender(true);
    });
    canvas.addEventListener('wheel', (event) => this.zoomLoupe(event), { passive: false });
    canvas.addEventListener('gesturestart', (event) => {
      if (this.tool !== 'crop') return;
      event.preventDefault();
      this.loupeGesture = loupeScales[this.loupeLevel];
    }, { passive: false });
    canvas.addEventListener('gesturechange', (event) => {
      if (!this.loupeGesture || this.tool !== 'crop') return;
      event.preventDefault();
      const scale = Math.max(loupeScales[0], this.loupeGesture * event.scale);
      const closest = loupeScales.reduce((best, next) => Math.abs(Math.log(next / scale)) < Math.abs(Math.log(best / scale)) ? next : best);
      this.loupeLevel = loupeScales.indexOf(closest);
      this.queueRender(true);
    }, { passive: false });
    canvas.addEventListener('gestureend', (event) => {
      if (!this.loupeGesture) return;
      event.preventDefault();
      this.loupeGesture = null;
    }, { passive: false });
  }

  get revision() { return this.revisions[this.position]; }
  get changed() { return this.revision !== this.savedRevision; }
  get operations() { return this.revision.operations; }
  get border() { return this.revision.border; }
  get phoneHeight() { return this.revision.phoneHeight; }
  get inset() { return this.border?.thickness || 0; }
  get selected() {
    if (this.selectedIds.size === 1) return this.operations.find((operation) => this.selectedIds.has(operation.id));
  }
  get contentSize() { return this.operations.findLast((operation) => operation.size)?.size || this.original; }
  get outputLayout() { return imageOutputLayout(this.contentSize, this.border, this.phoneHeight); }
  get visibleImage() { return this.outputLayout.visible || { x: 0, y: 0, ...this.contentSize }; }
  get bounds() {
    const { width, height } = this.outputLayout;
    return { width, height };
  }

  hasExportResampling(layout) {
    if (layout.screen && Math.abs(layout.visible.height - layout.screen.height) >= 1) return true;
    let size = this.original;
    return this.operations.some((operation, index) => {
      if (!operation.size || (operation.tool === 'resize' && this.operations[index + 1]?.tool === 'resize')) return false;
      const resized = operation.tool === 'resize' && (operation.size.width !== size.width || operation.size.height !== size.height);
      size = operation.size;
      return resized;
    });
  }

  colorFor(tool) { return this.colors[tool === 'highlight' ? 'highlight' : 'regular']; }
  get width() { return this.tool === 'rectangle' ? this.rectangleWidth : this.regularWidth; }
  get hint() {
    if (this.selectedIds.size > 1) return 'Drag a selected object to move everything together.';
    if (this.selected) return 'Drag to move. Drag a handle to resize.';
    if (this.tool === 'crop' && this.cropAnchor) return 'Click the second corner or adjust it with the arrow keys, then press Enter.';
    if (this.tool === 'clone' && this.cloneSource) return 'Step 2 of 2 · Move the preview, then click to place the copy.';
    return toolHints[this.tool];
  }

  load(image, name, tool) {
    const width = image.naturalWidth || image.videoWidth || image.width;
    const height = image.naturalHeight || image.videoHeight || image.height;
    if (!validImageSize(width, height)) throw new Error('Invalid image size. ' + imageSizeError);
    this.image = image;
    this.name = name;
    this.original = { width, height };
    this.revisions = [{ operations: [], border: null, phoneHeight: null }];
    this.savedRevision = this.revisions[0];
    this.position = 0;
    this.zoom = 'fit';
    this.colors = { regular: defaultRed, highlight: defaultRed };
    this.regularWidth = 7;
    this.rectangleWidth = defaultRectangleWidth;
    this.radius = 2;
    this.filled = false;
    this.lastShape = 'rectangle';
    this.frameCache = null;
    this.resizeCache = {};
    this.phonePreviewCache = null;
    this.select(tool);
  }

  select(tool) {
    this.draft = null;
    this.selectedIds.clear();
    this.cloneSource = null;
    this.hover = null;
    this.cropCursor = null;
    this.cropAnchor = null;
    this.loupeScroll = 0;
    this.loupeGesture = null;
    this.effectPreview = null;
    this.canvas.removeAttribute('data-object-hover');
    if (shapeTools.has(tool)) this.lastShape = tool;
    this.tool = tool;
    this.update();
  }

  deselect() {
    this.draft = null;
    this.selectedIds.clear();
    this.effectPreview = null;
    this.canvas.removeAttribute('data-object-hover');
    this.update();
  }

  commit(revision) {
    this.draft = null;
    this.cropAnchor = null;
    this.cropCursor = null;
    this.effectPreview = null;
    this.revisions.splice(this.position + 1, this.revisions.length, revision);
    this.position++;
    this.update();
  }

  append(operation) {
    if (operation.size) this.cloneSource = null;
    this.commit({ ...this.revision, operations: [...this.operations, operation] });
  }

  addAnnotation(operation) {
    operation.id = ++this.nextId;
    this.selectedIds = new Set([operation.id]);
    this.tool = 'select';
    this.append(operation);
  }

  addImage(image, center, clone = false) {
    const size = imageSize(image);
    if (!validImageSize(size.width, size.height)) throw new Error('Invalid image size. ' + imageSizeError);
    const scale = Math.min(1, this.contentSize.width / size.width, this.contentSize.height / size.height);
    const width = Math.max(1, Math.round(size.width * scale));
    const height = Math.max(1, Math.round(size.height * scale));
    const x = Math.round(Math.max(0, Math.min(this.contentSize.width - width, center.x - width / 2)));
    const y = Math.round(Math.max(0, Math.min(this.contentSize.height - height, center.y - height / 2)));
    this.tool = 'select';
    this.cloneSource = null;
    this.addAnnotation({ tool: 'image', image, clone, box: { x, y, width, height }, start: { x, y } });
  }

  enlargeClone() {
    const layer = this.layers().find(({ operation }) => operation.id === this.selected?.id);
    if (!layer?.operation.clone) return;
    const { operation, inverse } = layer;
    const { x, y, width, height } = operation.box;
    const max = inverse.transformPoint({ x: this.contentSize.width, y: this.contentSize.height });
    const min = inverse.transformPoint({ x: 0, y: 0 });
    const size = imageSize(operation.image);
    const ratio = Math.min(2, Math.abs(max.x - min.x) / size.width, Math.abs(max.y - min.y) / size.height);
    const nextWidth = size.width * ratio;
    const nextHeight = size.height * ratio;
    const left = Math.max(Math.min(min.x, max.x), Math.min(x + (width - nextWidth) / 2, Math.max(min.x, max.x) - nextWidth));
    const top = Math.max(Math.min(min.y, max.y), Math.min(y + (height - nextHeight) / 2, Math.max(min.y, max.y) - nextHeight));
    this.editAnnotation(operation.id, { start: { x: left, y: top }, box: { x: left, y: top, width: nextWidth, height: nextHeight } });
  }

  editAnnotation(id, changes) {
    const index = this.operations.findIndex((operation) => operation.id === id);
    if (index < 0) return;
    const operation = this.operations[index];
    if (Object.keys(changes).every((key) => operation[key] === changes[key])) return;
    this.commit({ ...this.revision, operations: this.operations.with(index, { ...operation, ...changes }) });
  }

  deleteSelected() {
    if (!this.selectedIds.size) return;
    const operations = this.operations.filter((operation) => !this.selectedIds.has(operation.id));
    this.selectedIds.clear();
    this.commit({ ...this.revision, operations });
  }

  selectAll() {
    this.draft = null;
    this.tool = 'select';
    this.cropAnchor = null;
    this.cropCursor = null;
    this.cloneSource = null;
    const layers = this.layers();
    const visible = this.operations.some(({ tool }) => tool === 'cut-out')
      ? layers.filter((layer) => this.visibleAnnotationBounds(layer))
      : layers;
    this.selectedIds = new Set(visible.map(({ operation }) => operation.id));
    this.update();
  }

  setStyle(key, value) {
    const operation = this.selected;
    if (operation) {
      this.editAnnotation(operation.id, { [key]: value });
    } else if (key === 'color') {
      this.colors[this.tool === 'highlight' ? 'highlight' : 'regular'] = value;
    } else if (key === 'width') {
      if (this.tool === 'rectangle') this.rectangleWidth = value;
      else this.regularWidth = value;
    } else if (key === 'radius') {
      this.radius = value;
    } else {
      this.filled = value;
    }
  }

  setSpotlight(key, value) {
    if (this.effectPreview) {
      this.effectPreview = null;
      this.queueRender();
    }
    if (this.selected?.tool === 'spotlight') {
      this.editAnnotation(this.selected.id, { [key]: value });
    } else if (key === 'shape') {
      this.spotlightShape = value;
      this.update();
    } else if (key === 'overlayColor') {
      this.spotlightColor = value;
      this.update();
    } else {
      this.spotlightTone = value;
      this.update();
    }
  }

  previewSpotlightTone(tone) {
    if (this.selected?.tool !== 'spotlight') return;
    this.effectPreview = { id: this.selected.id, changes: { tone } };
    this.queueRender();
  }

  setRegionEffect(key, value) {
    const tool = this.selected?.tool || this.tool;
    if (!adjustableEffects.has(tool)) return;
    if (this.effectPreview) {
      this.effectPreview = null;
      this.queueRender();
    }
    if (this.selected) this.editAnnotation(this.selected.id, { [key]: value });
    else {
      this.effectSettings[tool][key] = value;
      this.update();
    }
  }

  previewEffectStrength(strength) {
    if (!adjustableEffects.has(this.selected?.tool)) return;
    this.effectPreview = { id: this.selected.id, changes: { strength } };
    this.queueRender();
  }

  setBorder(thickness, color, radius = this.border?.radius || 0) {
    const { width, height } = this.contentSize;
    if (!Number.isInteger(thickness) || thickness < 0 || thickness > 512
      || !validImageSize(width + 2 * thickness, height + 2 * thickness)) {
      throw new Error('Choose a smaller border. ' + imageSizeError);
    }
    if (!Number.isInteger(radius) || radius < 0 || radius > 512) throw new Error('Choose a corner radius from 0 to 512 px.');
    if (this.inset === thickness && (!thickness || this.border.color === color && (this.border.radius || 0) === radius)) return;
    this.commit({ ...this.revision, border: thickness ? { thickness, color, radius } : null });
  }

  setPhoneHeight(height) {
    const { min, max } = phoneHeightLimits;
    if (height !== null && (!Number.isInteger(height) || height < min || height > max)) {
      throw new Error(`Choose a phone height from ${min} to ${max} px.`);
    }
    if (height === this.phoneHeight) return;
    this.hover = null;
    this.commit({ ...this.revision, phoneHeight: height });
  }

  applyDesktopPreset() {
    const before = this.contentSize;
    const targetHeight = Math.max(1, Math.round(before.width * 9 / 16));
    let operation = null;
    if (before.height > targetHeight) {
      const box = { x: 0, y: Math.floor((before.height - targetHeight) / 2), width: before.width, height: targetHeight };
      operation = { tool: 'crop', box, size: { width: box.width, height: box.height } };
    } else if (before.height < targetHeight) {
      operation = {
        tool: 'pad',
        size: { width: before.width, height: targetHeight },
        offset: { x: 0, y: Math.floor((targetHeight - before.height) / 2) },
        color: '#ffffff',
      };
    }
    const size = operation?.size || before;
    if (!validImageSize(size.width, size.height)
      || !validImageSize(size.width + desktopBorder.thickness * 2, size.height + desktopBorder.thickness * 2)) {
      throw new Error('The Desktop format is too large for this image. ' + imageSizeError);
    }
    const operations = operation ? [...this.operations, operation] : this.operations;
    const { thickness, color, radius } = this.border || {};
    if (!this.phoneHeight && operations === this.operations && thickness === desktopBorder.thickness
      && color === desktopBorder.color && radius === desktopBorder.radius) return;
    this.cloneSource = null;
    this.commit({ operations, border: desktopBorder, phoneHeight: null });
  }

  resize(width, height) {
    const size = { width: width - 2 * this.inset, height: height - 2 * this.inset };
    if (!validImageSize(width, height) || !validImageSize(size.width, size.height)) {
      throw new Error('Leave at least one image pixel between the borders. ' + imageSizeError);
    }
    if (width === this.bounds.width && height === this.bounds.height) return;
    this.append({ tool: 'resize', size, before: this.contentSize });
  }

  transform(tool) {
    const before = this.contentSize;
    const size = tool === 'rotate' ? { width: before.height, height: before.width } : before;
    this.append({ tool, before, size });
  }

  history(delta) {
    const next = this.position + delta;
    if (next < 0 || next >= this.revisions.length) return;
    this.draft = null;
    this.cropCursor = null;
    this.cropAnchor = null;
    this.effectPreview = null;
    this.cloneSource = null;
    this.position = next;
    const ids = new Set(this.operations.map(({ id }) => id));
    this.selectedIds = new Set([...this.selectedIds].filter((id) => ids.has(id)));
    this.update();
  }

  update() {
    this.onChange();
    this.fit();
    this.queueRender();
  }

  fit() {
    if (!this.image) return;
    const layout = this.outputLayout;
    const { width, height, content } = layout;
    const deviceScale = window.devicePixelRatio || 1;
    const sourceZoom = layout.screen ? phoneDetailPixels(layout).height / (height * deviceScale) : 1;
    let zoom = Number(this.zoom);
    if (this.zoom === 'source') zoom = sourceZoom;
    if (this.zoom === 'fit') {
      zoom = Math.max(0.01, Math.min(Math.max(1, sourceZoom), (this.stage.clientWidth - 40) / width, (this.stage.clientHeight - 40) / height));
    }
    this.scale = zoom * content.width / this.contentSize.width;
    this.canvas.style.width = `${Math.max(1, Math.round(width * zoom))}px`;
    this.canvas.style.height = `${Math.max(1, Math.round(height * zoom))}px`;
  }

  viewMapping() {
    const rect = this.canvas.getBoundingClientRect();
    const { width, height, content } = this.outputLayout;
    const scaleX = rect.width / width;
    const scaleY = rect.height / height;
    return {
      rect,
      x: content.x * scaleX,
      y: content.y * scaleY,
      sx: content.width / this.contentSize.width * scaleX,
      sy: content.height / this.contentSize.height * scaleY,
    };
  }

  point(event) {
    const { rect, x, y, sx, sy } = this.viewMapping();
    return { x: (event.clientX - rect.left - x) / sx, y: (event.clientY - rect.top - y) / sy };
  }

  insideImage({ x, y }) {
    const visible = this.visibleImage;
    return x >= visible.x && y >= visible.y && x <= visible.x + visible.width && y <= visible.y + visible.height;
  }

  clamp(point) {
    const { x, y, width, height } = this.visibleImage;
    return { x: Math.max(x, Math.min(x + width, point.x)), y: Math.max(y, Math.min(y + height, point.y)) };
  }

  layers() {
    const identity = new DOMMatrix();
    let pieces = [{ matrix: identity, inverse: identity, clip: this.visibleImage }];
    const layers = [];
    for (let index = this.operations.length - 1; index >= 0; index--) {
      const operation = this.operations[index];
      if (operation.tool === 'cut-out') {
        // Reverse each surviving strip independently so annotations remain editable across the join.
        const strips = keptStrips(operation);
        pieces = pieces.flatMap((piece) => strips.flatMap(({ source, dx, dy }) => {
          const clip = intersectBoxes(piece.clip, { ...source, x: source.x + dx, y: source.y + dy });
          if (!clip) return [];
          const matrix = piece.matrix.translate(dx, dy);
          return [{ matrix, inverse: matrix.inverse(), clip: { ...clip, x: clip.x - dx, y: clip.y - dy } }];
        }));
      } else if (operation.size) {
        const transform = transformFor(operation);
        const inverse = transform.inverse();
        pieces = pieces.map((piece) => {
          const matrix = piece.matrix.multiply(transform);
          return { matrix, inverse: matrix.inverse(), clip: mapBox(piece.clip, inverse) };
        });
      } else {
        const primary = pieces.find(({ clip }) => pointInBox(operation.start, clip)) || pieces[0];
        if (primary) layers.push({ ...primary, operation, pieces });
      }
    }
    return layers;
  }

  hit(point) {
    const context = this.canvas.getContext('2d');
    return this.layers().find(({ operation, pieces }) => pieces.some(({ inverse, clip }) => {
      const originalPoint = inverse.transformPoint(point);
      const tolerance = 6 / this.scale * Math.max(Math.hypot(inverse.a, inverse.b), Math.hypot(inverse.c, inverse.d));
      return pointInBox(originalPoint, clip) && hitsAnnotation(context, operation, originalPoint, tolerance);
    }));
  }

  start(event) {
    if (!this.image || event.button !== 0 || this.draft) return;
    const point = this.point(event);
    const handleElement = event.target.closest('[data-resize-handle]');
    const handle = handleElement && this.handleOwner === this.selected?.id && this.resizeHandles[Number(handleElement.dataset.resizeHandle)];
    const preciseCrop = this.tool === 'crop' && (this.cropCursor || this.cropAnchor);
    if (!handle && !preciseCrop && !this.insideImage(point)) {
      this.deselect();
      return;
    }

    const layer = handle ? this.layers().find(({ operation }) => operation.id === this.selected?.id)
      : !preciseCrop && (this.tool === 'select' || !event.altKey) && this.hit(point);
    if (layer) {
      const clickTool = ['text', 'callout', 'step'].includes(this.tool) || (this.tool === 'clone' && this.cloneSource);
      if (!handle && this.tool !== 'select' && !clickTool && !event.shiftKey) {
        this.beginDrawing(event, point);
        this.draft.pendingLayer = layer;
        this.draft.press = { x: event.clientX, y: event.clientY };
        return;
      }
      const { id } = layer.operation;
      this.tool = 'select';
      this.cloneSource = null;
      this.cropCursor = null;
      this.cropAnchor = null;
      if (event.shiftKey && !handle) {
        if (!this.selectedIds.delete(id)) this.selectedIds.add(id);
      } else {
        if (!this.selectedIds.has(id)) this.selectedIds = new Set([id]);
        const { sx, sy } = this.viewMapping();
        const scale = { x: 1 / sx, y: 1 / sy };
        const layers = this.layers().filter(({ operation }) => this.selectedIds.has(operation.id));
        this.surface.setPointerCapture(event.pointerId);
        this.draft = {
          moving: true, layers, handle, scale, clientX: event.clientX, clientY: event.clientY,
          delta: { x: 0, y: 0 }, pointer: event.pointerId,
        };
      }
      this.update();
      return;
    }

    if (!event.shiftKey || this.tool !== 'select') this.deselect();
    if (this.tool === 'select') {
      this.surface.setPointerCapture(event.pointerId);
      this.draft = { tool: 'marquee', start: point, end: point, pointer: event.pointerId };
      return;
    }
    if (this.tool === 'clone' && this.cloneSource) {
      this.addImage(this.cloneSource.image, point, true);
      return;
    }

    const style = { color: this.colorFor(this.tool), width: this.width, filled: this.filled, radius: this.radius };
    if (this.tool === 'text' || this.tool === 'callout') {
      const image = this.image;
      const initial = this.tool === 'callout'
        ? { ...style, callout: true, color: '#ffffff', textStyle: { outlineWidth: 0 } }
        : style;
      this.requestText((text) => {
        if (this.image === image) this.addAnnotation({ tool: 'text', start: point, ...style, ...text });
      }, initial);
      return;
    }
    if (this.tool === 'step') {
      const number = 1 + this.operations.reduce((max, item) => Math.max(max, item.number || 0), 0);
      this.addAnnotation({ tool: 'step', start: point, number, ...style });
      return;
    }
    this.beginDrawing(event, point);
  }

  beginDrawing(event, point) {
    this.surface.setPointerCapture(event.pointerId);
    const style = { color: this.colorFor(this.tool), width: this.width, filled: this.filled };
    const start = this.tool === 'ellipse' ? { x: Math.round(point.x), y: Math.round(point.y) } : point;
    this.draft = { tool: this.tool, start, end: start, pointer: event.pointerId, ...style };
    if (this.tool === 'crop') {
      const hover = this.hover && Math.hypot(event.clientX - this.hover.x, event.clientY - this.hover.y) < 1.25;
      const pixel = this.cropPixel(this.cropCursor || (hover ? this.hover.point : point));
      const raw = this.cropPixel(point);
      this.draft.start = this.cropAnchor || pixel;
      this.draft.end = pixel;
      this.draft.rawEnd = raw;
      this.draft.cropOffset = { x: 0, y: 0 };
      this.draft.press = { x: event.clientX, y: event.clientY };
    }
    if (this.tool === 'spotlight') {
      this.draft.shape = this.spotlightShape;
      this.draft.tone = this.spotlightTone;
      this.draft.overlayColor = this.spotlightColor;
      this.draft.imageSize = this.contentSize;
    }
    if (adjustableEffects.has(this.tool)) Object.assign(this.draft, this.effectSettings[this.tool]);
    if (this.tool === 'pen') this.draft.points = [point];
  }

  move(event) {
    const draft = this.draft?.pointer === event.pointerId ? this.draft : null;
    if (draft?.pendingLayer) {
      if (Math.hypot(event.clientX - draft.press.x, event.clientY - draft.press.y) < 3) return;
      draft.pendingLayer = null;
    }
    const cropDrag = this.draft?.tool === 'crop' && this.draft.pointer === event.pointerId;
    if (this.image && (this.tool === 'crop' || this.tool === 'clone')) {
      const hadCursor = Boolean(this.cropCursor);
      if (!cropDrag && (!this.cropPointerOrigin || Math.hypot(event.clientX - this.cropPointerOrigin.x, event.clientY - this.cropPointerOrigin.y) >= 3)) {
        this.cropCursor = null;
      }
      const point = this.point(event);
      this.hover = cropDrag || this.insideImage(point) ? { point, x: event.clientX, y: event.clientY } : null;
      this.queueRender(this.tool === 'crop' && !cropDrag && !hadCursor && !this.cropAnchor);
    }
    if (this.draft?.pointer !== event.pointerId) {
      const canSelect = this.image && !this.cropCursor && !this.cropAnchor && (this.tool === 'select' || !event.altKey);
      const point = canSelect && this.point(event);
      this.canvas.toggleAttribute('data-object-hover', Boolean(point && this.insideImage(point) && this.hit(point)));
      return;
    }
    if (this.draft.moving) {
      const { scale, clientX, clientY } = this.draft;
      this.draft.delta = { x: (event.clientX - clientX) * scale.x, y: (event.clientY - clientY) * scale.y };
      this.draft.shift = event.shiftKey;
    } else {
      const point = this.clamp(this.point(event));
      if (cropDrag) {
        const { cropOffset } = this.draft;
        const press = this.draft.press;
        if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) < 1.25) return;
        this.draft.press = null;
        this.draft.rawEnd = this.cropPixel(point);
        const { x, y } = this.draft.rawEnd;
        this.draft.end = this.cropPixel({ x: x + cropOffset.x, y: y + cropOffset.y });
        if (this.cropCursor) this.cropCursor = this.draft.end;
      } else {
        this.draft.end = point;
      }
      if ((this.draft.tool === 'ellipse' || this.draft.shape === 'ellipse') && !event.shiftKey) {
        const { x, y } = this.draft.end;
        this.draft.end = circleEnd(this.draft.start, { x: Math.round(x), y: Math.round(y) }, this.contentSize);
      }
      const points = this.draft.points;
      if (points && Math.hypot(points.at(-1).x - this.draft.end.x, points.at(-1).y - this.draft.end.y) >= 0.5) {
        points.push(this.draft.end);
      }
    }
    this.queueRender();
  }

  finish(event) {
    if (this.draft?.pointer !== event.pointerId) return;
    const crop = this.draft.tool === 'crop' && !this.draft.pendingLayer;
    const nearHover = crop && this.hover && Math.hypot(event.clientX - this.hover.x, event.clientY - this.hover.y) < 1.25;
    if (!nearHover) this.move(event);
    const { pointer, pendingLayer, press, ...operation } = this.draft;
    this.cancel();
    if (pendingLayer) {
      this.select('select');
      this.selectedIds.add(pendingLayer.operation.id);
      this.update();
      return;
    }
    if (operation.moving) {
      const { layers, delta, handle, shift } = operation;
      if (Math.hypot(delta.x, delta.y) >= 0.05) this.commitMoves(layers, delta, handle, shift);
      return;
    }
    const { start, end, points, tool } = operation;
    if (tool === 'marquee') {
      const box = selectionBox(start, end);
      if (Math.hypot(end.x - start.x, end.y - start.y) * this.scale >= 3) {
        for (const layer of this.layers()) {
          const bounds = this.visibleAnnotationBounds(layer);
          if (bounds && bounds.x < box.x + box.width && bounds.x + bounds.width > box.x
            && bounds.y < box.y + box.height && bounds.y + bounds.height > box.y) {
            this.selectedIds.add(layer.operation.id);
          }
        }
        this.update();
      }
      return;
    }
    if (tool === 'arrow' || tool === 'line' || tool === 'pen') {
      if ((points?.length || 0) > 1 || Math.hypot(end.x - start.x, end.y - start.y) >= 2) this.addAnnotation(operation);
      return;
    }
    if (tool === 'crop') {
      if (this.cropAnchor || start.x !== end.x || start.y !== end.y) {
        this.applyCrop(cropPixelBox(start, end));
      } else {
        this.cropAnchor = end;
        this.cropCursor = end;
        this.cropPointerOrigin = { x: event.clientX, y: event.clientY };
        this.update();
      }
      return;
    }
    if (tool === 'cut-out') {
      const cut = this.cutStrip(start, end);
      if (cut) this.applyCutOut(cut);
      return;
    }
    if (Math.abs(end.x - start.x) < 2 || Math.abs(end.y - start.y) < 2) return;
    operation.box = selectionBox(start, end);
    if (tool === 'erase') {
      operation.imageSize = this.contentSize;
      if (!canErase(operation.box, operation.imageSize)) {
        this.report(new Error('Leave some surrounding background for Smart Erase to sample.'));
        return;
      }
    }
    if (tool === 'clone') {
      const { x, y, width, height } = operation.box;
      const patch = document.createElement('canvas');
      resizeCanvas(patch, operation.box);
      patch.getContext('2d').drawImage(this.frameFor(), x, y, width, height, 0, 0, width, height);
      this.cloneSource = { box: operation.box, image: patch };
      this.update();
      return;
    }
    this.addAnnotation(operation);
  }

  movedLayers(layers, delta, handle, shift) {
    return layers.map((layer) => {
      const { a, b, c, d } = layer.inverse;
      const ownDelta = { x: a * delta.x + c * delta.y, y: b * delta.x + d * delta.y };
      const operation = handle
        ? resizeAnnotation(layer.operation, handle, ownDelta, shift)
        : translateAnnotation(layer.operation, ownDelta);
      return { ...layer, operation };
    });
  }

  commitMoves(layers, delta, handle, shift) {
    const moved = this.movedLayers(layers, delta, handle, shift);
    if (moved.some(({ operation }) => operation.tool === 'erase' && !canErase(operation.box, operation.imageSize))) {
      this.report(new Error('Leave some surrounding background for Smart Erase to sample.'));
      return;
    }
    const changes = new Map(moved.map(({ operation }) => [operation.id, operation]));
    this.commit({ ...this.revision, operations: this.operations.map((operation) => changes.get(operation.id) || operation) });
  }

  nudge(x, y) {
    const layers = this.layers().filter(({ operation }) => this.selectedIds.has(operation.id));
    if (layers.length) this.commitMoves(layers, { x, y });
  }

  cancel() {
    if (!this.draft) return;
    if (this.draft.tool === 'crop') this.cropCursor = null;
    this.draft = null;
    this.queueRender();
  }

  cancelSelection() {
    if (this.draft) this.cancel();
    else if (this.selectedIds.size) this.deselect();
    else if (this.cropAnchor || this.cropCursor) {
      this.cropAnchor = null;
      this.cropCursor = null;
      this.update();
    }
    else if (this.cloneSource) {
      this.cloneSource = null;
      this.update();
    }
  }

  queueRender(loupeOnly = false) {
    if (!this.image) return;
    this.previewDirty ||= !loupeOnly;
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      const redraw = this.previewDirty;
      this.previewDirty = false;
      if (redraw) this.renderPreview();
      this.renderLoupe();
    });
  }

  frameFor() {
    if (this.frameCache?.operations !== this.operations) {
      this.frameCache = { operations: this.operations, frame: drawImageOperations(this.image, this.original, this.operations, true, this.resizeCache) };
    }
    return this.frameCache.frame;
  }

  renderPreview() {
    const moving = this.draft?.moving ? this.draft : null;
    const visibleMove = moving && Math.hypot(moving.delta.x, moving.delta.y) >= 0.05;
    const selected = visibleMove
      ? this.movedLayers(moving.layers, moving.delta, moving.handle, moving.shift)
      : this.selectedIds.size ? this.layers().filter(({ operation }) => this.selectedIds.has(operation.id)) : [];
    const changes = new Map();
    if (visibleMove) for (const { operation } of selected) changes.set(operation.id, operation);
    const preview = this.effectPreview;
    if (preview) {
      const operation = this.operations.find(({ id }) => id === preview.id);
      if (operation) changes.set(preview.id, { ...operation, ...preview.changes });
    }
    const frame = changes.size
      ? drawImageOperations(this.image, this.original, this.operations.map((operation) => changes.get(operation.id) || operation), false, this.resizeCache)
      : this.frameFor();
    const layout = this.outputLayout;
    let pixels = layout;
    if (layout.screen) {
      const displayed = this.canvas.getBoundingClientRect();
      const density = Math.min(window.devicePixelRatio || 1, phoneHeightLimits.max / displayed.height);
      pixels = {
        width: Math.max(1, Math.round(displayed.width * density)),
        height: Math.max(1, Math.round(displayed.height * density)),
      };
      if (!this.draft && !preview && !this.cropAnchor && !this.cropCursor && !this.cloneSource) {
        this.paintFittedPhone(frame, layout, pixels);
        this.showSelection(selected);
        return;
      }
      const detail = phoneDetailPixels(layout);
      if (detail.height > pixels.height) pixels = detail;
    }
    paintOutput(this.canvas, frame, layout, this.border, (context) => this.paintPreview(context, layout, moving), pixels);
    this.showSelection(selected);
  }

  paintFittedPhone(frame, layout, pixels) {
    const key = `${layout.height}:${pixels.width}:${pixels.height}`;
    if (this.phonePreviewCache?.frame !== frame || this.phonePreviewCache.key !== key) {
      const canvas = document.createElement('canvas');
      paintPhoneResampled(canvas, frame, layout, pixels);
      this.phonePreviewCache = { frame, key, canvas };
    }
    resizeCanvas(this.canvas, pixels);
    const context = this.canvas.getContext('2d');
    context.clearRect(0, 0, pixels.width, pixels.height);
    context.drawImage(this.phonePreviewCache.canvas, 0, 0);
  }

  paintPreview(context, layout, moving) {
    context.save();
    context.translate(layout.content.x, layout.content.y);
    const { width, height } = this.contentSize;
    context.scale(layout.content.width / width, layout.content.height / height);
    context.beginPath();
    context.rect(0, 0, width, height);
    context.clip();
    if (this.draft && !moving && !this.draft.pendingLayer) {
      const draft = this.draft;
      const box = draft.tool === 'crop' ? cropPixelBox(draft.start, draft.end) : selectionBox(draft.start, draft.end);
      if (draft.tool === 'cut-out') {
        const cut = this.cutStrip(draft.start, draft.end);
        if (cut) {
          context.fillStyle = '#d2484460';
          context.fillRect(cut.box.x, cut.box.y, cut.box.width, cut.box.height);
          this.drawRegionPreview(context, cut.box, false);
        }
      } else if (draft.tool === 'marquee') {
        context.fillStyle = '#0072ce22';
        context.fillRect(box.x, box.y, box.width, box.height);
        this.drawRegionPreview(context, box, false);
      } else if (draft.tool === 'crop' || draft.tool === 'clone' || regionEffects.has(draft.tool)) {
        this.drawRegionPreview(context, box, draft.tool === 'crop', draft.shape);
      } else {
        drawAnnotation(context, { ...draft, box });
      }
    }
    if (this.tool === 'crop') {
      if (this.cropAnchor && this.draft?.tool !== 'crop') this.drawRegionPreview(context, this.keyboardCropBox(), true);
      if (this.cropCursor) {
        const { x, y } = this.cropCursor;
        const arm = 5 / this.scale;
        context.setLineDash([]);
        context.beginPath();
        context.moveTo(x + 0.5 - arm, y + 0.5);
        context.lineTo(x + 0.5 + arm, y + 0.5);
        context.moveTo(x + 0.5, y + 0.5 - arm);
        context.lineTo(x + 0.5, y + 0.5 + arm);
        context.strokeStyle = '#fff';
        context.lineWidth = 3 / this.scale;
        context.stroke();
        context.strokeStyle = '#002e5d';
        context.lineWidth = 1 / this.scale;
        context.stroke();
      }
    }
    if (this.tool === 'clone' && this.cloneSource) this.drawClonePreview(context);
    context.restore();
  }

  drawRegionPreview(context, box, shaded, shape = 'rectangle') {
    const { x, y, width, height } = box;
    if (shaded) {
      context.fillStyle = '#002e5d79';
      context.beginPath();
      context.rect(0, 0, this.contentSize.width, this.contentSize.height);
      context.rect(x, y, width, height);
      context.fill('evenodd');
    }
    context.strokeStyle = '#0062b8';
    context.lineWidth = 2 / this.scale;
    context.setLineDash([6 / this.scale, 4 / this.scale]);
    if (width && height) {
      context.beginPath();
      traceShape(context, shape, box);
      context.stroke();
    }
  }

  visibleAnnotationBounds({ operation, pieces }) {
    const ink = annotationInkBounds(this.canvas.getContext('2d'), operation);
    const boxes = pieces.flatMap(({ matrix, clip }) => {
      const visible = intersectBoxes(ink, clip);
      return visible ? [mapBox(visible, matrix)] : [];
    });
    return boxes.length ? boundsOf(boxes.flatMap(boxCorners)) : null;
  }

  showSelection(layers) {
    const boxes = layers.map((layer) => this.visibleAnnotationBounds(layer)).filter(Boolean);
    this.selectionOverlay.hidden = !boxes.length;
    this.resizeHandles = [];
    this.handleOwner = layers.length === 1 ? layers[0].operation.id : null;
    if (!boxes.length) return;
    const { x, y, sx, sy } = this.viewMapping();
    // A screen-space gap keeps the frame and handles clear of the painted pixels at every zoom.
    const gap = 7;
    const left = x + Math.min(...boxes.map((box) => box.x)) * sx - gap;
    const top = y + Math.min(...boxes.map((box) => box.y)) * sy - gap;
    const right = x + Math.max(...boxes.map((box) => box.x + box.width)) * sx + gap;
    const bottom = y + Math.max(...boxes.map((box) => box.y + box.height)) * sy + gap;
    this.selectionFrame.style.left = `${left}px`;
    this.selectionFrame.style.top = `${top}px`;
    this.selectionFrame.style.width = `${right - left}px`;
    this.selectionFrame.style.height = `${bottom - top}px`;
    if (layers.length === 1) this.resizeHandles = annotationHandles(this.canvas.getContext('2d'), layers[0].operation);
    this.handles.forEach((element, index) => {
      const handle = this.resizeHandles[index];
      element.hidden = !handle;
      if (!handle) return;
      const { matrix, operation } = layers[0];
      const point = matrix.transformPoint(handle.point);
      const other = matrix.transformPoint(handle.endpoint ? operation[handle.endpoint === 'start' ? 'end' : 'start'] : handle.anchor);
      const dx = point.x - other.x;
      const dy = point.y - other.y;
      const x = !dx ? (left + right) / 2 : dx < 0 ? left : right;
      const y = !dy ? (top + bottom) / 2 : dy < 0 ? top : bottom;
      element.style.left = `${x}px`;
      element.style.top = `${y}px`;
      element.style.cursor = handle.endpoint ? 'crosshair' : dx * dy >= 0 ? 'nwse-resize' : 'nesw-resize';
    });
  }

  drawClonePreview(context) {
    const { box, image } = this.cloneSource;
    const unit = 1 / this.scale;
    context.save();
    context.fillStyle = '#ffffff';
    context.strokeStyle = '#0072ce';
    context.lineWidth = 2 * unit;
    context.strokeStyle = '#ffffff';
    context.strokeRect(box.x, box.y, box.width, box.height);
    context.strokeStyle = '#0072ce';
    context.setLineDash([6 * unit, 3 * unit]);
    context.strokeRect(box.x, box.y, box.width, box.height);
    context.setLineDash([]);
    context.font = `bold ${12 * unit}px system-ui`;
    context.textBaseline = 'top';
    context.fillStyle = '#002e5d';
    context.fillRect(box.x, Math.max(0, box.y - 19 * unit), 49 * unit, 19 * unit);
    context.fillStyle = '#ffffff';
    context.fillText('Source', box.x + 4 * unit, Math.max(0, box.y - 19 * unit) + 2 * unit);
    if (this.hover) {
      const { width, height } = box;
      const { x, y } = this.clamp(this.hover.point);
      const left = Math.round(Math.max(0, Math.min(this.contentSize.width - width, x - width / 2)));
      const top = Math.round(Math.max(0, Math.min(this.contentSize.height - height, y - height / 2)));
      context.globalAlpha = 0.75;
      context.drawImage(image, left, top);
      context.globalAlpha = 1;
      context.strokeRect(left, top, width, height);
    }
    context.restore();
  }

  cropPixel(point = this.cropCursor || (this.draft?.tool === 'crop' ? this.draft.end : this.hover?.point)) {
    const { x, y, width, height } = this.visibleImage;
    return {
      x: Math.max(Math.floor(x), Math.min(Math.ceil(x + width) - 1, Math.floor(point?.x ?? x + width / 2))),
      y: Math.max(Math.floor(y), Math.min(Math.ceil(y + height) - 1, Math.floor(point?.y ?? y + height / 2))),
    };
  }

  cropPixelPosition() {
    const pixel = this.cropPixel();
    const { rect, x, y, sx, sy } = this.viewMapping();
    return {
      x: rect.left + x + (pixel.x + 0.5) * sx,
      y: rect.top + y + (pixel.y + 0.5) * sy,
    };
  }

  moveCropCursor(dx, dy) {
    if (this.draft?.tool === 'crop') {
      const { end, rawEnd } = this.draft;
      const target = this.cropPixel({ x: end.x + dx, y: end.y + dy });
      this.draft.end = target;
      this.draft.cropOffset = { x: target.x - rawEnd.x, y: target.y - rawEnd.y };
      this.cropCursor = target;
      this.queueRender();
      return;
    }
    const { x, y } = this.cropPixel();
    if (!this.cropCursor) this.cropPointerOrigin = this.hover;
    this.cropCursor = this.cropPixel({ x: x + dx, y: y + dy });
    const position = this.cropPixelPosition();
    const viewport = this.stage.getBoundingClientRect();
    this.stage.scrollLeft += position.x - Math.max(viewport.left + 12, Math.min(viewport.right - 12, position.x));
    this.stage.scrollTop += position.y - Math.max(viewport.top + 12, Math.min(viewport.bottom - 12, position.y));
    this.queueRender();
  }

  keyboardCropBox() {
    return cropPixelBox(this.cropAnchor, this.cropPixel());
  }

  setCropCorner() {
    if (this.cropAnchor) {
      this.applyCrop(this.keyboardCropBox());
    } else {
      if (!this.cropCursor) this.cropPointerOrigin = this.hover;
      this.cropCursor = this.cropPixel();
      this.cropAnchor = this.cropCursor;
      this.update();
    }
  }

  applyCrop(box) {
    this.hover = null;
    this.append({ tool: 'crop', box, size: { width: box.width, height: box.height } });
  }

  cutStrip(first, last) {
    const dx = Math.abs(last.x - first.x);
    const dy = Math.abs(last.y - first.y);
    if (Math.max(dx, dy) * this.scale < 3) return null;
    const axis = this.cutDirection === 'auto' ? (dx > dy ? 'x' : 'y') : this.cutDirection;
    const start = Math.round(Math.min(first[axis], last[axis]));
    const end = Math.round(Math.max(first[axis], last[axis]));
    if (start === end) return null;
    const before = this.contentSize;
    return { tool: 'cut-out', axis, start, end, before, box: stripBox(axis, start, end, before) };
  }

  applyCutOut({ box, ...cut }) {
    const width = cut.before.width - (cut.axis === 'x' ? box.width : 0);
    const height = cut.before.height - (cut.axis === 'y' ? box.height : 0);
    if (!width || !height) {
      this.report(new Error('Leave at least one row or column of the image.'));
      return;
    }
    this.append({ ...cut, size: { width, height } });
  }

  zoomLoupe(event) {
    if (!this.image || this.tool !== 'crop' || this.loupeGesture || !event.deltaY) return;
    const point = this.point(event);
    if (!this.cropCursor && this.draft?.tool !== 'crop' && !this.insideImage(point)) return;
    event.preventDefault();
    if (!this.cropCursor) this.hover = { point, x: event.clientX, y: event.clientY };
    const scroll = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 120 : 1);
    if (Math.sign(this.loupeScroll) !== Math.sign(scroll)) this.loupeScroll = 0;
    this.loupeScroll += scroll;
    const threshold = event.ctrlKey ? 12 : 40;
    if (Math.abs(this.loupeScroll) >= threshold) {
      this.loupeLevel = Math.max(0, Math.min(loupeScales.length - 1, this.loupeLevel - Math.sign(scroll)));
      this.loupeScroll = 0;
    }
    this.queueRender(true);
  }

  renderLoupe() {
    const virtual = this.tool === 'crop' && Boolean(this.cropCursor);
    this.canvas.toggleAttribute('data-virtual-crop-cursor', virtual);
    if (this.tool !== 'crop' || !(this.hover || this.cropCursor || this.cropAnchor)) {
      this.magnifier.hide();
      return;
    }
    const box = this.draft?.tool === 'crop' && !this.draft.pendingLayer ? cropPixelBox(this.draft.start, this.draft.end)
      : this.cropAnchor ? this.keyboardCropBox() : null;
    this.magnifier.show({
      frame: this.frameFor(),
      pixel: this.cropPixel(),
      position: virtual || !this.hover ? this.cropPixelPosition() : this.hover,
      unit: loupeScales[this.loupeLevel],
      box,
    });
  }

  outputCanvas() {
    const output = document.createElement('canvas');
    const layout = this.outputLayout;
    const frame = this.frameFor();
    if (layout.screen) paintPhoneResampled(output, frame, layout);
    else paintOutput(output, frame, layout, this.border);
    if (this.hasExportResampling(layout)) enhanceFineDetail(output, layout.screen || layout.content);
    return output;
  }

  exportPng() { return canvasBlob(this.outputCanvas(), 'image/png'); }
}

function cropPixelBox(first, last) {
  return {
    x: Math.min(first.x, last.x),
    y: Math.min(first.y, last.y),
    width: Math.abs(first.x - last.x) + 1,
    height: Math.abs(first.y - last.y) + 1,
  };
}

function imageSize(image) {
  return { width: image.naturalWidth || image.width, height: image.naturalHeight || image.height };
}

function circleEnd(start, end, bounds) {
  const xDirection = Math.sign(end.x - start.x) || 1;
  const yDirection = Math.sign(end.y - start.y) || 1;
  const radius = Math.min(
    Math.max(Math.abs(end.x - start.x), Math.abs(end.y - start.y)),
    xDirection > 0 ? bounds.width - start.x : start.x,
    yDirection > 0 ? bounds.height - start.y : start.y,
  );
  return { x: start.x + xDirection * radius, y: start.y + yDirection * radius };
}

function boxCorners({ x, y, width, height }) {
  return [{ x, y }, { x: x + width, y }, { x: x + width, y: y + height }, { x, y: y + height }];
}

function boundsOf(points) {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

function mapBox(box, matrix) {
  return boundsOf(boxCorners(box).map((point) => matrix.transformPoint(point)));
}

function intersectBoxes(a, b) {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const width = Math.min(a.x + a.width, b.x + b.width) - x;
  const height = Math.min(a.y + a.height, b.y + b.height) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : null;
}

function pointInBox(point, { x, y, width, height }) {
  return point && point.x >= x && point.y >= y && point.x < x + width && point.y < y + height;
}

function annotationHandles(context, operation) {
  if (operation.tool === 'arrow' || operation.tool === 'line') {
    return ['start', 'end'].map((endpoint) => ({ endpoint, point: operation[endpoint] }));
  }
  const box = annotationBounds(context, operation);
  const { x, y } = box;
  const right = x + Math.max(1, box.width);
  const bottom = y + Math.max(1, box.height);
  return [
    [x, y, right, bottom], [right, y, x, bottom],
    [right, bottom, x, y], [x, bottom, right, y],
  ].map(([px, py, ax, ay]) => ({ point: { x: px, y: py }, anchor: { x: ax, y: ay }, box }));
}

function resizeAnnotation(operation, handle, delta, shift) {
  const { point, endpoint, anchor, box } = handle;
  const target = { x: point.x + delta.x, y: point.y + delta.y };
  if (endpoint) return { ...operation, [endpoint]: target };
  const oldWidth = Math.max(1, box.width);
  const oldHeight = Math.max(1, box.height);
  const signX = Math.sign(point.x - anchor.x);
  const signY = Math.sign(point.y - anchor.y);
  let width = Math.max(1, (target.x - anchor.x) * signX);
  let height = Math.max(1, (target.y - anchor.y) * signY);
  const glyph = operation.tool === 'text' || operation.tool === 'step';
  if (glyph || (operation.tool === 'image' ? !shift : shift)) {
    const factor = Math.max(1 / Math.min(oldWidth, oldHeight),
      (width * oldWidth + height * oldHeight) / (oldWidth ** 2 + oldHeight ** 2));
    width = oldWidth * factor;
    height = oldHeight * factor;
  }
  const x = anchor.x - (signX < 0 ? width : 0);
  const y = anchor.y - (signY < 0 ? height : 0);
  const map = (p) => ({ x: x + (p.x - box.x) * width / oldWidth, y: y + (p.y - box.y) * height / oldHeight });
  const updated = { ...operation, start: map(operation.start) };
  if (operation.end) updated.end = map(operation.end);
  if (operation.points) updated.points = operation.points.map(map);
  if (operation.box) updated.box = { x, y, width, height };
  if (glyph) updated.glyphScale = (operation.glyphScale || 1) * width / oldWidth;
  return updated;
}

function canErase(box, size) {
  return Math.floor(box.x) > 0 || Math.floor(box.y) > 0
    || Math.ceil(box.x + box.width) < size.width || Math.ceil(box.y + box.height) < size.height;
}

function translateAnnotation(operation, { x, y }) {
  const translate = (point) => ({ x: point.x + x, y: point.y + y });
  const moved = { ...operation, start: translate(operation.start) };
  if (operation.end) moved.end = translate(operation.end);
  if (operation.points) moved.points = operation.points.map(translate);
  if (operation.box) {
    moved.box = { ...operation.box, x: operation.box.x + x, y: operation.box.y + y };
  }
  return moved;
}

