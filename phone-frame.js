'use strict';

const defaultPhoneHeight = 480;
const phoneHeightLimits = { min: 160, max: 4096 };
const phoneScreenRatio = 1206 / 2622;

// iPhone 18 Pro body dimensions (71.9 × 150 mm) and display resolution (1206 × 2622).
function phoneFrameLayout(image, height) {
  const unit = height / defaultPhoneHeight;
  const width = Math.round(height * 71.9 / 150);
  const screenHeight = height - 16 * unit;
  const screenWidth = screenHeight * phoneScreenRatio;
  const screen = { x: (width - screenWidth) / 2, y: 8 * unit, width: screenWidth, height: screenHeight };
  const camera = { x: width / 2 - 24 * unit, y: screen.y + 5 * unit, width: 48 * unit, height: 13 * unit, radius: 7 * unit };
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
  return { width, height, content, screen, visible, camera, unit };
}

function clipPhoneScreen(context, { screen, camera, unit }, excludeCamera = false) {
  context.beginPath();
  context.roundRect(screen.x, screen.y, screen.width, screen.height, 24 * unit);
  if (excludeCamera) {
    context.roundRect(camera.x, camera.y, camera.width, camera.height, camera.radius);
  }
  context.clip('evenodd');
}

function drawPhoneFrame(context, image, layout) {
  const { width, height, screen, visible, camera, unit } = layout;
  const round = (x, y, w, h, radius, color) => {
    context.beginPath();
    context.roundRect(x, y, w, h, radius);
    context.fillStyle = color;
    context.fill();
  };

  const metal = context.createLinearGradient(0, 0, width, 0);
  metal.addColorStop(0, '#7b8593');
  metal.addColorStop(0.025, '#444e5b');
  metal.addColorStop(0.5, '#232a34');
  metal.addColorStop(0.975, '#687380');
  metal.addColorStop(1, '#3e4651');

  // Side controls sit behind the rounded chassis.
  for (const [x, y, buttonHeight] of [[0, 82, 15], [0, 111, 25], [0, 144, 25], [width / unit - 3, 123, 43], [width / unit - 3, 257, 26]]) {
    round(x * unit, y * unit, 3 * unit, buttonHeight * unit, unit, '#404953');
  }
  round(2 * unit, 0, width - 4 * unit, height, 31 * unit, metal);
  round(4 * unit, 2 * unit, width - 8 * unit, height - 4 * unit, 29 * unit, '#0c1017');
  context.save();
  clipPhoneScreen(context, layout);
  context.fillStyle = '#000';
  context.fillRect(screen.x, screen.y, screen.width, screen.height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, visible.x, visible.y, visible.width, visible.height, screen.x, screen.y, screen.width, screen.height);
  context.restore();

  round(camera.x, camera.y, camera.width, camera.height, camera.radius, '#080b10');
  round(width / 2 + 14 * unit, screen.y + 9 * unit, 5 * unit, 5 * unit, 3 * unit, '#28374d');
}
