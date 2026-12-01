'use strict';

class CropMagnifier {
  constructor(element) {
    this.element = element;
    this.view = element.querySelector('canvas').getContext('2d');
    this.buffer = document.createElement('canvas');
    this.buffer.width = this.view.canvas.width;
    this.buffer.height = this.view.canvas.height;
    this.bufferContext = this.buffer.getContext('2d');
    this.sample = document.createElement('canvas');
    this.sample.width = 1;
    this.sample.height = 1;
    this.sampleContext = this.sample.getContext('2d', { willReadFrequently: true });
    this.coordinates = element.querySelector('#loupe-coordinates');
    this.details = element.querySelector('#loupe-details');
    this.hex = element.querySelector('#loupe-hex');
    this.rgb = element.querySelector('#loupe-rgb');
    this.swatch = element.querySelector('#loupe-color');
    this.rendered = null;
  }

  hide() {
    this.element.hidden = true;
    this.rendered = null;
  }

  show({ frame, pixel, position, unit, box }) {
    const { x, y } = pixel;
    const last = this.rendered;
    if (last?.frame !== frame || last.x !== x || last.y !== y || last.unit !== unit) {
      this.drawPixels(frame, x, y, unit);
      this.readColor(frame, x, y);
      this.coordinates.textContent = `X: ${x}, Y: ${y}`;
      this.rendered = { frame, x, y, unit };
    }
    this.details.textContent = box ? `${unit}× · W: ${box.width} × H: ${box.height}` : `${unit}×`;
    this.element.hidden = false;
    this.place(position);
  }

  drawPixels(frame, x, y, unit) {
    const context = this.bufferContext;
    const size = this.buffer.width;
    const middle = (size - unit) / 2;
    const reach = Math.ceil(middle / unit);
    const left = Math.max(0, x - reach);
    const top = Math.max(0, y - reach);
    const width = Math.min(frame.width, x + reach + 1) - left;
    const height = Math.min(frame.height, y + reach + 1) - top;

    context.clearRect(0, 0, size, size);
    context.save();
    context.beginPath();
    context.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
    context.clip();
    context.fillStyle = '#263b53';
    context.fillRect(0, 0, size, size);
    context.imageSmoothingEnabled = false;
    context.drawImage(frame, left, top, width, height,
      middle + (left - x) * unit, middle + (top - y) * unit, width * unit, height * unit);

    context.beginPath();
    for (let line = middle % unit + 0.5; line < size; line += unit) {
      context.moveTo(line, 0);
      context.lineTo(line, size);
      context.moveTo(0, line);
      context.lineTo(size, line);
    }
    context.strokeStyle = '#12233566';
    context.lineWidth = 1;
    context.stroke();

    const center = size / 2;
    context.beginPath();
    context.moveTo(0, center);
    context.lineTo(middle - 1, center);
    context.moveTo(middle + unit + 1, center);
    context.lineTo(size, center);
    context.moveTo(center, 0);
    context.lineTo(center, middle - 1);
    context.moveTo(center, middle + unit + 1);
    context.lineTo(center, size);
    context.strokeStyle = '#132132bb';
    context.lineWidth = 3;
    context.stroke();
    context.strokeStyle = '#e5ffffdd';
    context.lineWidth = 1;
    context.stroke();
    context.strokeStyle = '#132132';
    context.lineWidth = unit <= 5 ? 1 : 3;
    context.strokeRect(middle + 0.5, middle + 0.5, unit - 1, unit - 1);
    context.strokeStyle = '#a9ffff';
    context.lineWidth = 1;
    context.strokeRect(middle + 0.5, middle + 0.5, unit - 1, unit - 1);
    context.restore();

    // Present the finished frame in one pass, including the transparent rim.
    this.view.globalCompositeOperation = 'copy';
    this.view.drawImage(this.buffer, 0, 0);
  }

  readColor(frame, x, y) {
    const context = this.sampleContext;
    context.clearRect(0, 0, 1, 1);
    context.drawImage(frame, x, y, 1, 1, 0, 0, 1, 1);
    const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
    const hex = '#' + [red, green, blue].map((value) => value.toString(16).padStart(2, '0')).join('').toUpperCase();
    this.hex.textContent = `HEX: ${hex}`;
    this.rgb.textContent = `RGB: ${red}, ${green}, ${blue}`;
    this.swatch.style.backgroundColor = `rgba(${red}, ${green}, ${blue}, ${alpha / 255})`;
  }

  place({ x, y }) {
    const gap = 18;
    const padding = 6;
    const { offsetWidth: width, offsetHeight: height } = this.element;
    const left = x + gap + width <= innerWidth - padding ? x + gap : x - width - gap;
    const top = y + gap + height <= innerHeight - padding ? y + gap : y - height - gap;
    const clampedLeft = Math.max(padding, Math.min(innerWidth - width - padding, left));
    const clampedTop = Math.max(padding, Math.min(innerHeight - height - padding, top));
    this.element.style.transform = `translate(${Math.round(clampedLeft)}px, ${Math.round(clampedTop)}px)`;
  }
}
