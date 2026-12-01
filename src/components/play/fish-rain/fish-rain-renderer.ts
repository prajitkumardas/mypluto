import { CAT_Y, FISH_RAIN_WORLD } from "./fish-rain-engine";
import type { FallingObject, FishRainState } from "./fish-rain-types";

const KITTY_ASSET = "/images/play/fish-rain/character/kitty-basket.webp";
const FISH_ASSET = "/images/play/fish-rain/fish/fish-sprite-sheet.webp";
const FISH_COLUMNS = 5;
let kittyImage: HTMLImageElement | null = null;
let fishImage: HTMLImageElement | null = null;
let assetPromise: Promise<void> | null = null;

export function preloadFishRainAssets() {
  if (kittyImage?.complete && fishImage?.complete) return Promise.resolve();
  if (assetPromise) return assetPromise;
  assetPromise = Promise.all([loadImage(KITTY_ASSET), loadImage(FISH_ASSET)]).then(([kitty, fish]) => {
    kittyImage = kitty;
    fishImage = fish;
  }).catch(() => undefined);
  return assetPromise;
}

export function renderFishRain(context: CanvasRenderingContext2D, state: FishRainState, reducedMotion: boolean) {
  context.clearRect(0, 0, FISH_RAIN_WORLD.width, FISH_RAIN_WORLD.height);
  drawSky(context, state.elapsed, reducedMotion);
  drawMountains(context);
  drawWaterfront(context, state.elapsed, reducedMotion);
  for (const object of state.objects) drawObject(context, object, state.elapsed, reducedMotion);
  drawCat(context, state, reducedMotion);
  drawForegroundWater(context, state, reducedMotion);
}

function drawSky(context: CanvasRenderingContext2D, elapsed: number, reducedMotion: boolean) {
  const sky = context.createLinearGradient(0, 0, 0, FISH_RAIN_WORLD.height * 0.82);
  sky.addColorStop(0, "#13103f");
  sky.addColorStop(0.38, "#30247b");
  sky.addColorStop(0.72, "#6740b5");
  sky.addColorStop(1, "#bd65d0");
  context.fillStyle = sky;
  context.fillRect(0, 0, FISH_RAIN_WORLD.width, FISH_RAIN_WORLD.height);

  for (let index = 0; index < 24; index += 1) {
    const pulse = reducedMotion ? 0.55 : 0.4 + Math.sin(elapsed * (0.7 + index % 3 * 0.16) + index) * 0.22;
    context.globalAlpha = pulse;
    context.fillStyle = index % 5 === 0 ? "#ffdbff" : "#ffffff";
    context.beginPath();
    context.arc((index * 97 + 32) % FISH_RAIN_WORLD.width, 45 + (index * 113) % 520, index % 4 === 0 ? 2.2 : 1.2, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;

  const moonX = 615;
  const moonY = 125;
  const halo = context.createRadialGradient(moonX, moonY, 12, moonX, moonY, 75);
  halo.addColorStop(0, "rgba(255,238,186,.85)");
  halo.addColorStop(0.5, "rgba(255,207,151,.28)");
  halo.addColorStop(1, "rgba(255,196,153,0)");
  context.fillStyle = halo;
  context.fillRect(moonX - 80, moonY - 80, 160, 160);
  context.fillStyle = "#ffe5ad";
  context.beginPath();
  context.arc(moonX, moonY, 40, 0, Math.PI * 2);
  context.fill();

  const cloudOffset = reducedMotion ? 0 : elapsed * 3.2;
  drawCloud(context, wrap(95 + cloudOffset, 860) - 70, 142, 0.72, 0.23);
  drawCloud(context, wrap(560 - cloudOffset * 0.7, 900) - 80, 275, 0.58, 0.2);
  drawCloud(context, wrap(315 + cloudOffset * 0.45, 920) - 80, 420, 0.38, 0.12);
}

function drawMountains(context: CanvasRenderingContext2D) {
  context.fillStyle = "#40318b";
  context.beginPath(); context.moveTo(0, 655); context.lineTo(80, 570); context.lineTo(158, 635); context.lineTo(235, 550); context.lineTo(330, 650); context.lineTo(430, 565); context.lineTo(520, 642); context.lineTo(625, 555); context.lineTo(720, 635); context.lineTo(720, 760); context.lineTo(0, 760); context.closePath(); context.fill();
  context.fillStyle = "#282261";
  context.beginPath(); context.moveTo(0, 690); context.lineTo(105, 618); context.lineTo(185, 675); context.lineTo(285, 600); context.lineTo(390, 690); context.lineTo(492, 610); context.lineTo(590, 684); context.lineTo(665, 625); context.lineTo(720, 670); context.lineTo(720, 770); context.lineTo(0, 770); context.closePath(); context.fill();
}

function drawWaterfront(context: CanvasRenderingContext2D, elapsed: number, reducedMotion: boolean) {
  const water = context.createLinearGradient(0, 650, 0, FISH_RAIN_WORLD.height);
  water.addColorStop(0, "#2e47a6"); water.addColorStop(0.45, "#243789"); water.addColorStop(1, "#121d62");
  context.fillStyle = water; context.fillRect(0, 650, FISH_RAIN_WORLD.width, 250);
  context.strokeStyle = "rgba(105,226,255,.38)"; context.lineWidth = 3;
  for (let row = 0; row < 5; row += 1) {
    context.beginPath();
    for (let x = 0; x <= FISH_RAIN_WORLD.width; x += 18) {
      const wave = reducedMotion ? 0 : Math.sin(x * 0.045 + elapsed * (1.1 + row * 0.12) + row) * (3 + row);
      const y = 672 + row * 48 + wave;
      if (x === 0) context.moveTo(x, y); else context.lineTo(x, y);
    }
    context.globalAlpha = 0.38 - row * 0.045; context.stroke();
  }
  context.globalAlpha = 1;
  drawDock(context);
  drawLighthouse(context, elapsed, reducedMotion);
}

function drawDock(context: CanvasRenderingContext2D) {
  context.save();
  context.fillStyle = "#3a214e"; context.fillRect(0, 686, 122, 16); context.fillRect(18, 700, 11, 74); context.fillRect(89, 700, 11, 66);
  const wood = context.createLinearGradient(0, 0, 0, 700); wood.addColorStop(0, "#c77743"); wood.addColorStop(1, "#713c39"); context.fillStyle = wood; context.fillRect(0, 666, 132, 28);
  context.strokeStyle = "rgba(255,198,127,.42)"; context.lineWidth = 2; for (let x = 12; x < 132; x += 28) { context.beginPath(); context.moveTo(x, 667); context.lineTo(x, 693); context.stroke(); }
  context.fillStyle = "#2f1848"; context.fillRect(21, 542, 8, 126); context.beginPath(); context.arc(25, 545, 30, Math.PI, 0); context.strokeStyle = "#2f1848"; context.lineWidth = 8; context.stroke();
  const lamp = context.createRadialGradient(54, 558, 2, 54, 558, 45); lamp.addColorStop(0, "rgba(255,224,133,.9)"); lamp.addColorStop(1, "rgba(255,164,85,0)"); context.fillStyle = lamp; context.fillRect(8, 515, 92, 92); context.fillStyle = "#ffd77d"; context.beginPath(); context.arc(54, 558, 11, 0, Math.PI * 2); context.fill();
  context.fillStyle = "#ad603a"; context.fillRect(43, 630, 58, 38); context.strokeStyle = "#6f3940"; context.lineWidth = 3; context.strokeRect(43, 630, 58, 38); context.beginPath(); context.moveTo(43, 645); context.lineTo(101, 645); context.moveTo(61, 630); context.lineTo(61, 668); context.stroke();
  context.fillStyle = "#ffcb48"; for (const x of [57, 77, 92]) { context.beginPath(); context.ellipse(x, 629, 9, 5, 0, 0, Math.PI * 2); context.fill(); }
  context.restore();
}

function drawLighthouse(context: CanvasRenderingContext2D, elapsed: number, reducedMotion: boolean) {
  context.save(); context.translate(655, 620);
  context.fillStyle = "#271a59"; context.beginPath(); context.moveTo(-23, 35); context.lineTo(-13, -70); context.lineTo(13, -70); context.lineTo(24, 35); context.closePath(); context.fill(); context.fillStyle = "#5b3b91"; context.fillRect(-17, -78, 34, 13); context.fillStyle = "#1d1547"; context.beginPath(); context.moveTo(-21, -78); context.lineTo(0, -98); context.lineTo(21, -78); context.closePath(); context.fill();
  context.fillStyle = "#ffd77d"; context.fillRect(-6, -52, 12, 18); context.fillRect(-6, -8, 12, 18);
  const beamRotation = reducedMotion ? -0.08 : Math.sin(elapsed * 0.35) * 0.16 - 0.08; context.rotate(beamRotation); const beam = context.createLinearGradient(0, 0, -160, 0); beam.addColorStop(0, "rgba(255,222,139,.32)"); beam.addColorStop(1, "rgba(255,222,139,0)"); context.fillStyle = beam; context.beginPath(); context.moveTo(-4, -68); context.lineTo(-175, -95); context.lineTo(-175, -40); context.lineTo(-4, -62); context.closePath(); context.fill(); context.restore();
}

function drawObject(context: CanvasRenderingContext2D, object: FallingObject, elapsed: number, reducedMotion: boolean) {
  const correction = getVisualAspectCorrection(context);
  context.save();
  if (!object.type.includes("hazard")) drawTrail(context, object, elapsed, reducedMotion);
  context.translate(object.x, object.y);
  context.scale(correction, 1);
  const wiggle = reducedMotion ? 0 : Math.sin(elapsed * 8 + object.phase) * 0.09;
  context.rotate(wiggle);
  if (object.type.includes("hazard")) drawHazard(context, object);
  else drawFish(context, object, elapsed, reducedMotion);
  context.restore();
}

function drawTrail(context: CanvasRenderingContext2D, object: FallingObject, elapsed: number, reducedMotion: boolean) {
  if (reducedMotion) return;
  const colors = object.type === "blue-fish" ? "93,220,255" : object.type === "orange-fish" ? "255,118,194" : "255,211,82";
  context.strokeStyle = `rgba(${colors},.52)`; context.lineWidth = 3; context.lineCap = "round";
  for (let index = -1; index <= 1; index += 1) { const length = 34 + Math.sin(elapsed * 7 + object.phase + index) * 8; context.beginPath(); context.moveTo(object.x + index * object.size * 0.32, object.y - object.size * 0.65); context.lineTo(object.x + index * object.size * 0.32, object.y - object.size - length); context.stroke(); }
}

function drawFish(context: CanvasRenderingContext2D, object: FallingObject, elapsed: number, reducedMotion: boolean) {
  const frame = object.type === "blue-fish" ? 2 : object.type === "orange-fish" ? (object.id % 2 === 0 ? 3 : 4) : 0;
  if (object.type === "golden-fish") { context.shadowColor = "#ffe68b"; context.shadowBlur = reducedMotion ? 10 : 17 + Math.sin(elapsed * 7) * 4; }
  if (fishImage?.complete && fishImage.naturalWidth > 0) {
    const cellWidth = fishImage.naturalWidth / FISH_COLUMNS;
    const canvasHeight = getCanvasCssHeight(context);
    const displayHeight = Math.min(72, Math.max(42, canvasHeight * 0.09));
    const scale = Math.abs(context.getTransform().d) || 1;
    const height = displayHeight / scale;
    const width = height * 1.85;
    const sourceY = fishImage.naturalHeight * 0.12;
    const sourceHeight = fishImage.naturalHeight * 0.76;
    context.drawImage(fishImage, frame * cellWidth, sourceY, cellWidth, sourceHeight, -width / 2, -height / 2, width, height);
  } else drawFallbackFish(context, object);
  context.shadowBlur = 0;
}

function drawFallbackFish(context: CanvasRenderingContext2D, object: FallingObject) {
  context.fillStyle = object.type === "blue-fish" ? "#5ddcff" : object.type === "orange-fish" ? "#ff70b0" : "#ffcc52";
  context.beginPath(); context.ellipse(0, 0, object.size, object.size * 0.62, 0, 0, Math.PI * 2); context.fill(); context.beginPath(); context.moveTo(-object.size * 0.72, 0); context.lineTo(-object.size * 1.35, -object.size * 0.68); context.lineTo(-object.size * 1.28, object.size * 0.68); context.closePath(); context.fill();
}

function drawHazard(context: CanvasRenderingContext2D, object: FallingObject) {
  const scale = Math.abs(context.getTransform().d) || 1;
  const canvasHeight = getCanvasCssHeight(context);
  const size = Math.min(34, Math.max(22, canvasHeight * 0.052)) / scale;
  const spikes = object.type === "red-hazard" ? 12 : 10; context.fillStyle = object.type === "red-hazard" ? "#ff6478" : "#b06cff"; context.strokeStyle = "#fff2ff"; context.lineWidth = 3; context.beginPath();
  for (let index = 0; index < spikes * 2; index += 1) { const angle = index * Math.PI / spikes; const radius = index % 2 === 0 ? size * 1.18 : size * 0.67; const x = Math.cos(angle) * radius; const y = Math.sin(angle) * radius; if (index === 0) context.moveTo(x, y); else context.lineTo(x, y); }
  context.closePath(); context.fill(); context.stroke(); context.fillStyle = "#25172f"; context.beginPath(); context.arc(-size * 0.26, -size * 0.06, size * 0.13, 0, Math.PI * 2); context.arc(size * 0.26, -size * 0.06, size * 0.13, 0, Math.PI * 2); context.fill(); context.strokeStyle = "#25172f"; context.beginPath(); context.moveTo(-size * 0.29, size * 0.35); context.lineTo(0, size * 0.19); context.lineTo(size * 0.29, size * 0.35); context.stroke();
}

function drawCat(context: CanvasRenderingContext2D, state: FishRainState, reducedMotion: boolean) {
  const moving = Math.abs(state.catVelocity) > 35;
  const lean = reducedMotion ? 0 : Math.max(-0.08, Math.min(0.08, state.catVelocity / 6500));
  const bounce = reducedMotion ? 0 : moving ? Math.sin(state.elapsed * 14) * 3 : Math.sin(state.elapsed * 2.4) * 2;
  const reactionBounce = state.reaction === "catch" || state.reaction === "golden" ? -7 : 0;
  const correction = getVisualAspectCorrection(context);
  context.save(); context.translate(state.catX, CAT_Y + bounce + reactionBounce); context.scale(correction, 1); context.rotate(lean); context.globalAlpha = state.elapsed < state.invulnerableUntil && Math.floor(state.elapsed * 12) % 2 === 0 ? 0.45 : 1;
  const canvasHeight = getCanvasCssHeight(context);
  const displayHeight = Math.min(155, Math.max(90, canvasHeight * 0.25));
  const scale = Math.abs(context.getTransform().d) || 1;
  const height = displayHeight / scale;
  const width = height * 1.5;
  if (kittyImage?.complete && kittyImage.naturalWidth > 0) context.drawImage(kittyImage, -width / 2, -height * 0.88, width, height);
  else drawFallbackCat(context);
  context.restore();
}

function drawFallbackCat(context: CanvasRenderingContext2D) {
  context.fillStyle = "#ef9a4f"; context.beginPath(); context.arc(0, -88, 48, 0, Math.PI * 2); context.fill(); context.fillStyle = "#a95f35"; context.beginPath(); context.moveTo(-70, -45); context.lineTo(65, -45); context.lineTo(50, 35); context.lineTo(-52, 35); context.closePath(); context.fill();
}

function drawForegroundWater(context: CanvasRenderingContext2D, state: FishRainState, reducedMotion: boolean) {
  const correction = getVisualAspectCorrection(context);
  context.save(); context.translate(state.catX, 835); context.scale(correction, 1); context.strokeStyle = "rgba(93,220,255,.7)"; context.lineWidth = 4; context.globalAlpha = 0.75;
  for (let index = 0; index < 3; index += 1) { const radius = 58 + index * 26 + (reducedMotion ? 0 : Math.sin(state.elapsed * 2.2 + index) * 5); context.beginPath(); context.ellipse(0, 0, radius, 10 + index * 3, 0, Math.PI * 0.08, Math.PI * 0.92); context.stroke(); }
  if (!reducedMotion && Math.abs(state.catVelocity) > 80) { context.fillStyle = "rgba(114,232,255,.8)"; for (const side of [-1, 1]) { context.beginPath(); context.arc(side * 82, -8, 5, 0, Math.PI * 2); context.fill(); } }
  context.restore();
}

function drawCloud(context: CanvasRenderingContext2D, x: number, y: number, scale: number, alpha: number) {
  context.save(); context.translate(x, y); context.scale(scale, scale); context.globalAlpha = alpha; context.fillStyle = "#d7b5ff"; context.beginPath(); context.ellipse(-42, 8, 45, 21, 0, 0, Math.PI * 2); context.ellipse(0, -3, 52, 32, 0, 0, Math.PI * 2); context.ellipse(47, 9, 42, 20, 0, 0, Math.PI * 2); context.fill(); context.restore();
}

function getVisualAspectCorrection(context: CanvasRenderingContext2D) { const transform = context.getTransform(); return Math.min(2.7, Math.max(0.25, Math.abs(transform.d / transform.a) || 1)); }
function getCanvasCssHeight(context: CanvasRenderingContext2D) { const scale = Math.abs(context.getTransform().d) || 1; return FISH_RAIN_WORLD.height * scale; }
function wrap(value: number, length: number) { return ((value % length) + length) % length; }
function loadImage(source: string) { return new Promise<HTMLImageElement>((resolve, reject) => { const image = new Image(); image.decoding = "async"; image.onload = () => resolve(image); image.onerror = reject; image.src = source; }); }
