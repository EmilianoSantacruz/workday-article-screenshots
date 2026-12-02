'use strict';

const defaultPhoneHeight = 480;
const phoneHeightLimits = { min: 160, max: 4096 };

// iPhone 18 Pro body dimensions (71.9 × 150 mm) and display resolution (1206 × 2622).
function phoneFrameLayout(image, height) {
  const unit = height / defaultPhoneHeight;
  const width = Math.round(height * 71.9 / 150);
  const screenHeight = height - 16 * unit;
  const screenWidth = screenHeight * 1206 / 2622;
  const screen = { x: (width - screenWidth) / 2, y: 8 * unit, width: screenWidth, height: screenHeight };
  // Keep the entire image clear of the camera cutout and rounded screen corners.
  const available = {
    x: screen.x + 3 * unit, y: screen.y + 24 * unit,
    width: screen.width - 6 * unit, height: screen.height - 39 * unit,
  };
  const scale = Math.min(available.width / image.width, available.height / image.height);
  const contentWidth = image.width * scale;
  const contentHeight = image.height * scale;
  const content = {
    x: available.x + (available.width - contentWidth) / 2,
    y: available.y + (available.height - contentHeight) / 2,
    width: contentWidth,
    height: contentHeight,
  };
  return { width, height, content, screen, unit };
}

function drawPhoneFrame(context, image, { width, height, screen, content, unit }) {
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
  round(screen.x, screen.y, screen.width, screen.height, 24 * unit, '#1c222a');

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, content.x, content.y, content.width, content.height);

  round(width / 2 - 24 * unit, screen.y + 5 * unit, 48 * unit, 13 * unit, 7 * unit, '#080b10');
  round(width / 2 + 14 * unit, screen.y + 9 * unit, 5 * unit, 5 * unit, 3 * unit, '#28374d');
}
