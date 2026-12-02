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
  resizeCanvas(target, pixels);
  resizeRaster(native, target.getContext('2d'));
  native.width = 0;
}
