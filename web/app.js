'use strict';

const icons = {
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a2.9 2.9 0 1 1 4.9 2.1c-1.5 1.1-2 1.4-2 2.6m0 2.8v.1"/>',
  screen: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8m-4-4v4"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  crop: '<path d="M6 3v14a1 1 0 0 0 1 1h14M3 6h14a1 1 0 0 1 1 1v14"/>',
  arrow: '<path d="M5 19 19 5m-8 0h8v8"/>',
  line: '<path d="M5 19 19 5"/>',
  ellipse: '<circle cx="12" cy="12" r="8"/>',
  oval: '<ellipse cx="12" cy="12" rx="9" ry="6"/>',
  rectangle: '<rect x="3" y="6" width="18" height="12"/>',
  'rounded-rectangle': '<rect x="3" y="6" width="18" height="12" rx="3"/>',
  triangle: '<path d="M12 4 21 20H3Z"/>',
  diamond: '<path d="m12 3 9 9-9 9-9-9Z"/>',
  'insert-image': '<rect x="3" y="4" width="16" height="16" rx="2"/><path d="m3 17 5-5 4 4 3-3M16 7h6m-3-3v6"/><circle cx="8" cy="8.5" r="1"/>',
  pen: '<path d="m4 16-1 5 5-1L20 8l-4-4Zm10-10 4 4"/>',
  highlight: '<path d="m14 4 6 6-7 7-6-6zm-7 7-2 5 3 3 5-2M4 21h9"/>',
  spotlight: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="12" cy="12" r="4"/><path d="m4 9 5-5m6 16 5-5"/>',
  text: '<path d="M5 6V4h14v2m-7-2v16m-3 0h6"/>',
  step: '<circle cx="12" cy="12" r="8.5"/><path d="m10 10 2-2v8m-2 0h4"/>',
  redact: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 12h10" stroke-width="4"/>',
  erase: '<path d="m3 15 10-10a2 2 0 0 1 3 0l4 4a2 2 0 0 1 0 3l-7 7H7Zm5-5 9 9m-4 0h8"/>',
  clone: '<path d="M4 20h16v-4H4zm5-4v-4a4 4 0 1 1 6 0v4m-9 5h12"/>',
  blur: '<path d="M12 3c2 3 6 6.8 6 10.5a6 6 0 0 1-12 0C6 9.8 10 6 12 3Z"/><path d="M9 14a3 3 0 0 0 3 3"/>',
  pixelate: '<path d="M4 4h5v5H4zm6 6h5v5h-5zm6 6h4v4h-4zm0-12h4v4h-4zM4 16h4v4H4z"/>',
  border: '<rect x="3" y="3" width="18" height="18" rx="1"/><rect x="7" y="7" width="10" height="10" rx=".5"/>',
  resize: '<path d="M14 4h6v6M4 14v6h6m10-16-6 6M4 20l6-6"/><path d="M4 10V5a1 1 0 0 1 1-1h5m4 16h5a1 1 0 0 0 1-1v-5" opacity=".6"/>',
  rotate: '<path d="M4 11a8 8 0 1 1 3 7M4 5v6h6"/>',
  flip: '<path d="M12 3v18m-3-4H3l6-10zm6 0h6L15 7z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>',
  undo: '<path d="M8 6 4 10l4 4M4 10h10a5 5 0 0 1 0 10"/>',
  redo: '<path d="m16 6 4 4-4 4m4-4H10a5 5 0 0 0 0 10"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  cursor: '<path d="m4 3 15 9-7 2-2 7z" fill="currentColor" stroke="white" stroke-width="1.6"/>',
};

function renderIcon(item, name = item.dataset.icon) {
  item.setAttribute('aria-hidden', 'true');
  item.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
}
for (const item of document.querySelectorAll('[data-icon]')) renderIcon(item);

const get = (id) => document.getElementById(id);
const desktop = window.workdayDesktop;
const stage = get('stage');
const canvas = get('canvas');
const sourceDialog = get('source-dialog');
const textDialog = get('text-dialog');
const borderDialog = get('border-dialog');
const resizeDialog = get('resize-dialog');
const toolButtons = document.querySelectorAll('[data-tool]');
const toolNames = new Map([...toolButtons].map((button) => [button.dataset.tool, button.getAttribute('aria-label')]));
const shapeMenu = get('shapes');
const shapeOptions = get('shape-options');
const shapeButtons = [...shapeOptions.querySelectorAll('[data-shape]')];
for (const button of shapeButtons) toolNames.set(button.dataset.shape, button.getAttribute('aria-label'));
const captureButtons = document.querySelectorAll('[data-capture]');
const shortcutTools = { v: 'select', c: 'crop', a: 'arrow', l: 'line', e: 'ellipse', r: 'rectangle', p: 'pen', h: 'highlight', o: 'spotlight', t: 'text', n: 'step', s: 'erase', b: 'redact' };
const arrowKeys = { arrowleft: [-1, 0], arrowup: [0, -1], arrowright: [1, 0], arrowdown: [0, 1] };
const captureLimits = { width: { max: imageLimit }, height: { max: imageLimit } };
const mac = /Mac/.test(navigator.platform);
const modifier = mac ? '⌘' : 'Ctrl';
const captureShortcut = mac ? 'Control + Shift + ⌘ + 4' : 'Win + Shift + S';
const formatNames = { png: 'PNG', jpg: 'JPEG', webp: 'WebP', svg: 'SVG', pdf: 'PDF' };
let toastTimer;
let textCallback;
const textButtons = [...textDialog.querySelectorAll('[data-text-style]')];
let previewFrame = 0;
let busy = false;
let exporting = false;
let dragDepth = 0;
let sourceRequest = 0;

function notify(message) {
  clearTimeout(toastTimer);
  get('toast').textContent = message;
  toastTimer = setTimeout(() => { get('toast').textContent = ''; }, 6200);
}

function report(error) {
  const message = error?.message?.replace(/^Error invoking remote method '[^']+': Error: /, '');
  notify(message || 'Could not complete this action.');
}

for (const [value, [label]] of annotationFonts) get('text-font').add(new Option(label, value));

function requestText(callback, initial = {}) {
  textCallback = callback;
  get('text-title').textContent = initial.text ? 'Edit text' : 'Add text';
  get('text-submit').textContent = initial.text ? 'Save text' : 'Add';
  const style = annotationTextStyle(initial);
  get('annotation-text').value = initial.text || '';
  get('text-font').value = style.family;
  get('text-size').value = style.size;
  get('text-color').value = initial.color || defaultRed;
  get('text-outline-color').value = style.outlineColor;
  get('text-outline-width').value = style.outlineWidth;
  for (const button of textButtons) button.setAttribute('aria-pressed', String(style[button.dataset.textStyle]));
  textDialog.showModal();
  get('annotation-text').focus();
  queueTextPreview();
}

function readTextFormat() {
  const textStyle = {
    family: get('text-font').value,
    size: Math.max(8, Math.min(160, get('text-size').valueAsNumber || 28)),
    outlineColor: get('text-outline-color').value,
    outlineWidth: Math.max(0, Math.min(16, get('text-outline-width').valueAsNumber || 0)),
  };
  for (const button of textButtons) textStyle[button.dataset.textStyle] = button.getAttribute('aria-pressed') === 'true';
  return { text: get('annotation-text').value.trim(), color: get('text-color').value, textStyle };
}

function queueTextPreview() {
  if (previewFrame) return;
  previewFrame = requestAnimationFrame(() => {
    previewFrame = 0;
    if (!textDialog.open) return;
    const sample = readTextFormat();
    sample.text ||= 'Sample text';
    sample.start = { x: 0, y: 0 };
    const canvas = get('text-preview');
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, canvas.width, canvas.height);
    const layout = measureAnnotationText(context, sample);
    const scale = Math.min(1, (canvas.width - 24) / layout.width, (canvas.height - 24) / layout.height);
    context.save();
    context.translate(12, 9);
    context.scale(scale, scale);
    drawAnnotationText(context, sample, layout);
    context.restore();
  });
}

function spotlightValue(tone) {
  return tone ? `${Math.abs(tone)}% ${tone < 0 ? 'darker' : 'lighter'}` : 'Unchanged';
}

function updateShapeMenu(tool, selection) {
  const spotlight = tool === 'spotlight';
  const shape = spotlight ? selection?.shape ?? editor.spotlightShape : editor.tool;
  const icon = shapeTools.has(shape) ? shape : 'ellipse';
  if (get('shape-icon').dataset.icon !== icon) {
    get('shape-icon').dataset.icon = icon;
    renderIcon(get('shape-icon'));
  }
  shapeMenu.dataset.active = Boolean(editor.image && (spotlight || shapeTools.has(editor.tool)));
  const label = spotlight ? 'Spotlight shape' : 'Shapes';
  shapeMenu.title = label;
  shapeMenu.setAttribute('aria-label', label);
  for (const button of shapeButtons) button.setAttribute('aria-pressed', String(button.dataset.shape === shape));
}

const editor = new CaptureEditor(canvas, stage, sync, requestText, report);
const quickColors = [
  ['Red', defaultRed], ['Orange', '#f97316'], ['Yellow', '#facc15'], ['Green', '#15803d'],
  ['Blue', '#0062b8'], ['Purple', '#7e22ce'], ['Black', '#141414'], ['White', '#ffffff'],
  ['Silver', workdayBorder.color],
];
function createSwatches(container, onPick) {
  const swatches = quickColors.map(([name, color]) => {
    const button = document.createElement('button');
    button.className = 'swatch';
    button.type = 'button';
    button.title = name;
    button.setAttribute('aria-label', name);
    button.style.backgroundColor = color;
    button.addEventListener('click', () => onPick(color));
    container.append(button);
    return { button, color };
  });
  return (selected) => {
    for (const { button, color } of swatches) button.setAttribute('aria-pressed', String(color === selected));
  };
}
const syncAnnotationSwatches = createSwatches(get('swatches'), (color) => {
  editor.setStyle('color', color);
  sync();
});
const borderColor = get('border-color');
const syncBorderSwatches = createSwatches(get('border-swatches'), (color) => {
  borderColor.value = color;
  syncBorderSwatches(color);
});
borderColor.addEventListener('input', () => syncBorderSwatches(borderColor.value));

function sync() {
  const loaded = Boolean(editor.image);
  get('empty').hidden = loaded;
  get('canvas-wrap').hidden = !loaded;
  for (const button of toolButtons) {
    button.disabled = !loaded;
    button.setAttribute('aria-pressed', String(loaded && button.dataset.tool === editor.tool));
  }
  const selection = editor.selected;
  const tool = selection?.tool || editor.tool;
  const styled = loaded && styledTools.has(tool);
  const fillable = shapeTools.has(tool);
  shapeMenu.disabled = !loaded;
  updateShapeMenu(tool, selection);
  const selectedName = tool === 'image' ? (selection?.clone ? 'Clone' : 'Image') : toolNames.get(tool);
  get('properties').hidden = !loaded;
  get('property-title').textContent = selection ? `${selectedName} selected` : selectedName;
  get('color-property').hidden = !styled;
  get('color').disabled = !styled;
  const color = selection?.color || editor.colorFor(tool);
  get('color').value = color;
  get('swatches').hidden = !styled;
  syncAnnotationSwatches(color);
  get('stroke-property').hidden = !styled || tool === 'highlight' || tool === 'text';
  get('stroke').disabled = get('stroke-property').hidden;
  get('stroke').value = selection?.width || editor.width;
  get('fill-property').hidden = !fillable;
  get('fill').checked = selection ? Boolean(selection.filled) : Boolean(editor.filled);
  get('spotlight-controls').hidden = tool !== 'spotlight';
  const tone = selection?.tone ?? editor.spotlightTone;
  get('spotlight-tone').value = tone;
  get('spotlight-value').textContent = spotlightValue(tone);
  get('selection-actions').hidden = !selection;
  get('edit-text').hidden = selection?.tool !== 'text';
  get('enlarge-clone').hidden = !selection?.clone;
  canvas.dataset.selection = Boolean(selection);
  canvas.dataset.tool = editor.tool;
  for (const action of ['border', 'resize', 'rotate', 'flip', 'insert-image', 'workday-preset']) get(action).disabled = !loaded;
  get('undo').disabled = editor.position === 0;
  get('redo').disabled = editor.position >= editor.revisions.length - 1;
  get('copy').disabled = !loaded || exporting || (!desktop && !navigator.clipboard?.write);
  get('save').disabled = !loaded || exporting;
  get('export-format').disabled = !loaded || exporting;
  get('save-label').textContent = `Save ${formatNames[get('export-format').value]}`;
  get('zoom').disabled = !loaded;
  get('zoom').value = editor.zoom;
  get('tool-hint').textContent = loaded ? editor.hint : '';
  const meta = get('file-meta');
  meta.textContent = loaded ? `${editor.name} · ${editor.bounds.width} × ${editor.bounds.height} px` : 'No image';
  meta.title = meta.textContent;
}

function canReplace() {
  return !editor.changed || window.confirm('Replace this image? You have changes you have not exported.');
}

function setBusy(value) {
  busy = value;
  for (const button of captureButtons) button.disabled = value;
}

async function decodeImage(url) {
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    return image;
  } catch {
    throw new Error('Could not open this image. Try a valid PNG, JPG, or WebP file.');
  }
}

async function openFile(file) {
  if (!file || busy || !canReplace()) return;
  const url = URL.createObjectURL(file);
  setBusy(true);
  try {
    editor.load(await decodeImage(url), file.name || 'Pasted image', 'ellipse');
  } catch (error) {
    report(error);
  } finally {
    URL.revokeObjectURL(url);
    setBusy(false);
  }
}

async function insertImage(file) {
  if (!file || !editor.image || busy) return;
  const documentImage = editor.image;
  const url = URL.createObjectURL(file);
  try {
    const image = await decodeImage(url);
    if (documentImage === editor.image) {
      editor.addImage(image, { x: editor.contentSize.width / 2, y: editor.contentSize.height / 2 });
    }
  } catch (error) {
    report(error);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function pasteScreenshot() {
  if (busy) return;
  try {
    let image;
    if (desktop) {
      const bytes = await desktop.readScreenshot();
      if (bytes) image = new Blob([bytes], { type: 'image/png' });
    } else if (navigator.clipboard?.read) {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((candidate) => candidate.startsWith('image/'));
        if (type) {
          image = await item.getType(type);
          break;
        }
      }
    }
    if (image) await openFile(image);
    else notify(`Capture with ${captureShortcut}, then press ${modifier} + V here or use Open image.`);
  } catch {
    notify(`Press ${modifier} + V to paste a screenshot, or use Open image.`);
  }
}

function namedCapture() {
  const date = new Date();
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return 'screenshot-' + local.toISOString().slice(0, 19).replace(/[T:]/g, '-');
}

function loadCapture(image) {
  editor.load(image, namedCapture(), 'crop');
  canvas.focus({ preventScroll: true });
}

async function showSources() {
  const request = ++sourceRequest;
  const list = get('source-list');
  get('source-title').textContent = 'Choose a display';
  const message = document.createElement('p');
  message.textContent = 'Looking for available sources…';
  list.replaceChildren(message);
  sourceDialog.showModal();
  try {
    const sources = await desktop.sources();
    if (request !== sourceRequest || !sourceDialog.open) return;
    if (sources.length === 0) {
      message.textContent = 'No displays found.';
      return;
    }
    list.replaceChildren(...sources.map((source) => {
      const button = document.createElement('button');
      button.className = 'source';
      if (source.thumbnail) {
        const image = new Image();
        image.src = source.thumbnail;
        image.alt = '';
        button.append(image);
      }
      const label = document.createElement('span');
      label.textContent = source.name;
      button.append(label);
      button.addEventListener('click', async () => {
        sourceDialog.close();
        setBusy(true);
        try {
          await desktop.beginCapture(source.id);
          try {
            loadCapture(await captureFrame(await desktopStream()));
          } finally {
            await desktop.endCapture();
          }
        } catch (error) {
          report(error);
        } finally {
          setBusy(false);
        }
      });
      return button;
    }));
    list.querySelector('button').focus();
  } catch (error) {
    if (request !== sourceRequest || !sourceDialog.open) return;
    sourceDialog.close();
    report(error);
  }
}

async function desktopStream() {
  let expired = false;
  let timeout;
  const request = navigator.mediaDevices.getDisplayMedia({
    video: captureLimits,
    audio: false,
  });
  try {
    return await Promise.race([
      request.then((stream) => {
        if (expired) stream.getTracks().forEach((track) => track.stop());
        return stream;
      }),
      new Promise((_, reject) => {
        timeout = setTimeout(() => {
          expired = true;
          reject(new Error('The capture source did not respond.'));
        }, 8000);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}

async function captureFrame(stream) {
  let timeout;
  const video = document.createElement('video');
  try {
    const surface = stream.getVideoTracks()[0]?.getSettings().displaySurface;
    if (surface && surface !== 'monitor') throw new Error('Choose Entire Screen in the capture picker.');
    video.muted = true;
    video.srcObject = stream;
    await Promise.race([
      video.play(),
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error('No image arrived from the selected source.')), 5000);
      }),
    ]);
    if (!video.videoWidth || !video.videoHeight || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      throw new Error('No image arrived from the selected source.');
    }
    const frame = document.createElement('canvas');
    frame.width = video.videoWidth;
    frame.height = video.videoHeight;
    frame.getContext('2d').drawImage(video, 0, 0);
    return frame;
  } finally {
    clearTimeout(timeout);
    stream.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
  }
}

async function captureInBrowser() {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    notify('Browser capture requires a supported browser and HTTPS. You can also open or paste an image.');
    return;
  }
  setBusy(true);
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { ...captureLimits, displaySurface: 'monitor' },
      audio: false,
      selfBrowserSurface: 'exclude',
    });
    loadCapture(await captureFrame(stream));
  } catch (error) {
    if (!['NotAllowedError', 'AbortError'].includes(error.name)) report(error);
  } finally {
    setBusy(false);
  }
}

function capture() {
  if (busy || document.querySelector('dialog[open]') || !canReplace()) return;
  if (desktop) showSources();
  else captureInBrowser();
}

async function exportImage(action) {
  if (!editor.image || exporting) return;
  const image = editor.image;
  const revision = editor.revision;
  const format = action === 'copy' ? 'png' : get('export-format').value;
  const name = editor.name.replace(/\.(png|jpe?g|webp|gif|bmp|avif)$/i, '').slice(0, 105) + '.' + format;
  exporting = true;
  sync();
  try {
    const file = exportScreenshot(editor.outputCanvas(), format);
    if (desktop) {
      const bytes = new Uint8Array(await (await file).arrayBuffer());
      if (action === 'copy') await desktop.copy(bytes);
      else if (!await desktop.save(bytes, name, format)) return;
    } else if (action === 'copy') {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': file })]);
    } else {
      const url = URL.createObjectURL(await file);
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
    if (image === editor.image) editor.savedRevision = revision;
    notify(action === 'copy' ? 'Image copied to the clipboard.' : `${formatNames[format]} exported.`);
  } catch (error) {
    report(error);
  } finally {
    exporting = false;
    sync();
  }
}

for (const button of captureButtons) button.addEventListener('click', capture);
for (const button of toolButtons) button.addEventListener('click', () => editor.select(button.dataset.tool));
shapeOptions.addEventListener('beforetoggle', (event) => {
  const opening = event.newState === 'open';
  shapeMenu.setAttribute('aria-expanded', String(opening));
  if (!opening) return;
  const trigger = shapeMenu.getBoundingClientRect();
  const width = 126;
  const height = 87;
  shapeOptions.style.left = `${Math.max(6, Math.min(innerWidth - width - 6, trigger.left))}px`;
  shapeOptions.style.top = `${trigger.bottom + height < innerHeight ? trigger.bottom + 5 : Math.max(6, trigger.top - height)}px`;
});
shapeOptions.addEventListener('toggle', (event) => {
  if (event.newState === 'open') (shapeButtons.find((button) => button.getAttribute('aria-pressed') === 'true') || shapeButtons[0]).focus();
});
shapeOptions.addEventListener('keydown', (event) => {
  const direction = arrowKeys[event.key.toLowerCase()];
  if (!direction) return;
  event.preventDefault();
  const index = shapeButtons.indexOf(document.activeElement);
  const [x, y] = direction;
  shapeButtons[(Math.max(0, index) + x + y * 3 + shapeButtons.length) % shapeButtons.length].focus();
});
for (const button of shapeButtons) {
  button.addEventListener('click', () => {
    if (editor.tool === 'spotlight' || editor.selected?.tool === 'spotlight') editor.setSpotlight('shape', button.dataset.shape);
    else editor.select(button.dataset.shape);
    shapeOptions.hidePopover();
    shapeMenu.focus();
  });
}
get('spotlight-tone').addEventListener('input', (event) => {
  get('spotlight-value').textContent = spotlightValue(event.target.valueAsNumber);
  editor.previewSpotlightTone(event.target.valueAsNumber);
});
get('spotlight-tone').addEventListener('change', (event) => editor.setSpotlight('tone', event.target.valueAsNumber));
for (const button of document.querySelectorAll('[data-action="open"]')) button.addEventListener('click', () => get('image-input').click());
for (const button of document.querySelectorAll('[data-action="paste"]')) button.addEventListener('click', pasteScreenshot);
for (const button of document.querySelectorAll('[data-close]')) button.addEventListener('click', () => get(button.dataset.close).close());
get('image-input').addEventListener('change', (event) => {
  const file = event.target.files[0];
  event.target.value = '';
  openFile(file);
});
get('insert-image').addEventListener('click', () => get('overlay-input').click());
get('overlay-input').addEventListener('change', (event) => {
  const file = event.target.files[0];
  event.target.value = '';
  insertImage(file);
});
get('workday-preset').addEventListener('click', () => {
  try {
    editor.applyWorkdayPreset();
    notify(`Workday preset applied · ${editor.bounds.width} × ${editor.bounds.height} px.`);
  } catch (error) {
    report(error);
  }
});
get('copy').addEventListener('click', () => exportImage('copy'));
get('save').addEventListener('click', () => exportImage('save'));
get('export-format').addEventListener('change', sync);
get('undo').addEventListener('click', () => editor.history(-1));
get('redo').addEventListener('click', () => editor.history(1));
get('color').addEventListener('change', (event) => {
  editor.setStyle('color', event.target.value);
  sync();
});
get('stroke').addEventListener('change', (event) => editor.setStyle('width', Number(event.target.value)));
get('fill').addEventListener('change', (event) => editor.setStyle('filled', event.target.checked));
get('deselect').addEventListener('click', () => editor.deselect());
get('enlarge-clone').addEventListener('click', () => editor.enlargeClone());
get('delete-annotation').addEventListener('click', () => editor.deleteSelected());
get('edit-text').addEventListener('click', () => {
  const selected = editor.selected;
  requestText((value) => editor.editAnnotation(selected.id, value), selected);
});
get('zoom').addEventListener('change', (event) => {
  editor.zoom = event.target.value;
  editor.fit();
  editor.queueRender();
});
get('border').addEventListener('click', () => {
  get('border-thickness').value = editor.border?.thickness ?? workdayBorder.thickness;
  borderColor.value = editor.border?.color ?? workdayBorder.color;
  syncBorderSwatches(borderColor.value);
  get('border-radius').value = editor.border?.radius ?? workdayBorder.radius;
  get('remove-border').hidden = !editor.border;
  get('border-error').hidden = true;
  borderDialog.showModal();
});
get('border-form').addEventListener('submit', (event) => {
  event.preventDefault();
  applyImageSettings(borderDialog, 'border-error', () => {
    editor.setBorder(get('border-thickness').valueAsNumber, borderColor.value, get('border-radius').valueAsNumber);
  });
});
get('remove-border').addEventListener('click', () => {
  editor.setBorder(0);
  borderDialog.close();
});
get('resize').addEventListener('click', () => {
  for (const axis of ['width', 'height']) {
    const input = get(`resize-${axis}`);
    input.min = editor.inset * 2 + 1;
    input.value = editor.bounds[axis];
  }
  get('resize-error').hidden = true;
  resizeDialog.showModal();
});
for (const [axis, other] of [['width', 'height'], ['height', 'width']]) {
  get(`resize-${axis}`).addEventListener('input', (event) => {
    if (!get('resize-lock').checked || !Number.isFinite(event.target.valueAsNumber)) return;
    const { contentSize, inset } = editor;
    const padding = inset * 2;
    const content = (event.target.valueAsNumber - padding) * contentSize[other] / contentSize[axis];
    get(`resize-${other}`).value = Math.max(1, Math.round(content)) + padding;
  });
}
get('resize-form').addEventListener('submit', (event) => {
  event.preventDefault();
  applyImageSettings(resizeDialog, 'resize-error', () => editor.resize(get('resize-width').valueAsNumber, get('resize-height').valueAsNumber));
});
get('rotate').addEventListener('click', () => editor.transform('rotate'));
get('flip').addEventListener('click', () => editor.transform('flip'));

function applyImageSettings(dialog, errorId, action) {
  try {
    action();
    dialog.close();
  } catch (error) {
    const message = get(errorId);
    message.textContent = error.message;
    message.hidden = false;
  }
}
get('help').addEventListener('click', () => get('help-dialog').showModal());
get('text-form').addEventListener('input', queueTextPreview);
for (const button of textButtons) {
  button.addEventListener('click', () => {
    button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
    queueTextPreview();
  });
}
textDialog.addEventListener('keydown', (event) => {
  if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
  const style = { b: 'bold', i: 'italic', u: 'underline' }[event.key.toLowerCase()];
  if (!style) return;
  event.preventDefault();
  textButtons.find((button) => button.dataset.textStyle === style).click();
});
get('text-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const value = readTextFormat();
  if (!value.text) return;
  textCallback?.(value);
  textDialog.close();
});
textDialog.addEventListener('close', () => { textCallback = undefined; });
sourceDialog.addEventListener('close', () => {
  if (!sourceDialog.open) get('source-list').replaceChildren();
});

document.addEventListener('paste', (event) => {
  if (document.querySelector('dialog[open]')) return;
  const file = [...event.clipboardData.files].find((item) => item.type.startsWith('image/'));
  if (!file) return;
  event.preventDefault();
  openFile(file);
});
document.addEventListener('keydown', (event) => {
  if (document.querySelector('dialog[open]') || shapeOptions.matches(':popover-open') || event.target.closest('input, select, textarea')) return;
  const key = event.key.toLowerCase();
  const unmodified = !event.metaKey && !event.ctrlKey && !event.altKey;
  const distance = event.shiftKey ? 10 : 1;
  if ((event.metaKey || event.ctrlKey) && key === 'z' && editor.image) {
    event.preventDefault();
    editor.history(event.shiftKey ? 1 : -1);
  } else if (unmodified && editor.image && shortcutTools[key]) {
    editor.select(shortcutTools[key]);
  } else if (key === 'escape') {
    editor.cancelSelection();
  } else if (unmodified && editor.image && editor.tool === 'crop' && arrowKeys[key]) {
    event.preventDefault();
    const [x, y] = arrowKeys[key];
    editor.moveCropCursor(x * distance, y * distance);
  } else if (unmodified && editor.image && editor.tool === 'crop' && !editor.draft && key === 'enter'
    && (!event.target.closest('button') || event.target.matches('[data-tool="crop"]'))) {
    event.preventDefault();
    if (!event.repeat) editor.setCropCorner();
  } else if (editor.selected && (key === 'delete' || key === 'backspace')) {
    event.preventDefault();
    editor.deleteSelected();
  } else if (editor.selected && arrowKeys[key] && unmodified) {
    event.preventDefault();
    const [x, y] = arrowKeys[key];
    editor.nudge(x * distance, y * distance);
  }
});

document.addEventListener('dragover', (event) => {
  if (event.dataTransfer.types.includes('Files')) event.preventDefault();
});
document.addEventListener('drop', (event) => {
  if (event.dataTransfer.files.length) event.preventDefault();
});
stage.addEventListener('dragenter', (event) => {
  if (!event.dataTransfer.types.includes('Files')) return;
  dragDepth++;
  stage.classList.add('dragging');
});
stage.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) stage.classList.remove('dragging');
});
stage.addEventListener('drop', (event) => {
  event.preventDefault();
  dragDepth = 0;
  stage.classList.remove('dragging');
  openFile(event.dataTransfer.files[0]);
});

for (const item of document.querySelectorAll('.mod-shortcut')) item.textContent = `${modifier} + ${item.dataset.key}`;
for (const item of document.querySelectorAll('.paste-shortcut')) item.textContent = `Capture with ${captureShortcut}`;
get('mode-help').textContent = desktop
  ? 'Capture screen takes a picture of a display and opens it in Crop. On macOS, allow screen recording for BYU Workday Capture in System Settings if prompted.'
  : 'Capture screen opens the browser’s permission picker. Choose Entire Screen, then crop in the editor if needed.';
get('native-capture-help').textContent = `To use your computer’s capture tool, press ${captureShortcut}, select an area, then return here and press ${modifier} + V or click Paste screenshot.`;
if (desktop) {
  desktop.onCaptureShortcut(capture);
  desktop.settings().then(({ hotkeyAvailable }) => {
    get('hotkey-row').hidden = false;
    get('hotkey-label').textContent = hotkeyAvailable ? `${modifier} + Shift + 8` : 'Shortcut already in use';
  }).catch(report);
}
sync();
