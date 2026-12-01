import { getEnvironment, RUNNER_WORLD } from "./skateboard-kitty-engine";
import type { RunnerCollectible, RunnerObstacle, RunnerPowerUp, RunnerState } from "./skateboard-kitty-types";

const KITTY_SPRITE_SRC = "/images/play/skateboard-kitty/characters/kitty-sprite-sheet.webp";
let kittySprite: HTMLImageElement | null = null;
let spritePromise: Promise<void> | null = null;

export function preloadSkateboardKittyAssets() {
  if (kittySprite?.complete && kittySprite.naturalWidth > 0) return Promise.resolve();
  if (spritePromise) return spritePromise;
  spritePromise = new Promise<void>((resolve) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => { kittySprite = image; resolve(); };
    image.onerror = () => { spritePromise = null; resolve(); };
    image.src = KITTY_SPRITE_SRC;
  });
  return spritePromise;
}

export function renderSkateboardKitty(context: CanvasRenderingContext2D, state: RunnerState, reducedMotion: boolean) {
  const environment = getEnvironment(state.distance);
  context.clearRect(0, 0, RUNNER_WORLD.width, RUNNER_WORLD.height);
  drawSky(context, state, environment, reducedMotion);
  drawCity(context, state, environment, reducedMotion, false);
  drawCity(context, state, environment, reducedMotion, true);
  drawPromenade(context, state, reducedMotion);
  drawStreet(context, state, environment, reducedMotion);
  for (const collectible of state.collectibles) drawPawCoin(context, collectible, state.elapsed, reducedMotion);
  for (const powerUp of state.powerUps) drawPowerUp(context, powerUp, state.elapsed, reducedMotion);
  for (const obstacle of state.obstacles) drawObstacle(context, obstacle, state.elapsed);
  drawCat(context, state, reducedMotion);
  if (state.landingFlash > 0) drawLandingSparks(context, state);
}

function drawSky(context: CanvasRenderingContext2D, state: RunnerState, environment: ReturnType<typeof getEnvironment>, reducedMotion: boolean) {
  const palettes = { sunny: ["#251455", "#7337bd", "#e461cf", "#ffc47e"], sunset: ["#100b39", "#5131a8", "#c64ed1", "#ff9a83"], night: ["#080624", "#1b1251", "#4c2387", "#a638b4"] } as const;
  const gradient = context.createLinearGradient(0, 0, 0, RUNNER_WORLD.groundY);
  palettes[environment].forEach((color, index) => gradient.addColorStop(index / 3, color));
  context.fillStyle = gradient; context.fillRect(0, 0, RUNNER_WORLD.width, RUNNER_WORLD.groundY);
  const sunX = environment === "night" ? 1070 : 1010;
  const glow = context.createRadialGradient(sunX, 122, 8, sunX, 122, 90);
  glow.addColorStop(0, environment === "night" ? "#f1ebff" : "#fff4bc"); glow.addColorStop(0.5, "rgba(255,190,146,.6)"); glow.addColorStop(1, "rgba(255,166,136,0)");
  context.fillStyle = glow; context.fillRect(sunX - 92, 30, 184, 184); context.fillStyle = environment === "night" ? "#e8e1ff" : "#ffe5ad"; context.beginPath(); context.arc(sunX, 122, environment === "night" ? 35 : 48, 0, Math.PI * 2); context.fill();
  const offset = reducedMotion ? 0 : state.distance * 0.22;
  for (let index = 0; index < 6; index += 1) drawCloud(context, wrap(index * 270 - offset, 1540) - 130, 82 + (index % 3) * 58, 0.62 + (index % 2) * 0.2, environment === "night" ? 0.12 : 0.22);
}

function drawCity(context: CanvasRenderingContext2D, state: RunnerState, environment: ReturnType<typeof getEnvironment>, reducedMotion: boolean, near: boolean) {
  const offset = reducedMotion ? 0 : state.distance * (near ? 2.45 : 1.15);
  const count = near ? 9 : 13;
  const span = near ? 1970 : 1740;
  const step = near ? 218 : 132;
  for (let index = -1; index < count; index += 1) {
    const width = (near ? 170 : 112) + (index % (near ? 2 : 3)) * (near ? 28 : 18);
    const height = (near ? 160 : 116) + wrap(index * (near ? 61 : 47), near ? 108 : 126);
    const x = wrap(index * step - offset, span) - (near ? 220 : 170);
    const colors = environment === "night" ? ["#24164f", "#35215e", "#17204a"] : ["#6046a0", "#714191", "#4b55a0"];
    context.fillStyle = near ? colors[wrap(index, colors.length)] : environment === "night" ? "rgba(21,13,61,.72)" : "rgba(69,43,125,.52)";
    if (near) { roundRect(context, x, RUNNER_WORLD.groundY - height, width, height + 20, 8); context.fill(); } else context.fillRect(x, RUNNER_WORLD.groundY - 128 - height, width, height + 128);
    context.fillStyle = environment === "night" ? "rgba(255,194,119,.62)" : "rgba(255,211,153,.3)";
    drawWindows(context, x + 20, RUNNER_WORLD.groundY - height + (near ? 30 : -100), width - 34, height - 35, near ? 39 : 38, near ? 42 : 43);
  }
  if (near) drawBillboard(context, wrap(720 - offset * 0.18, RUNNER_WORLD.width + 520) - 120, 285);
}

function drawPromenade(context: CanvasRenderingContext2D, state: RunnerState, reducedMotion: boolean) {
  const offset = reducedMotion ? 0 : state.distance * 3.65;
  context.fillStyle = "rgba(14,13,49,.52)"; context.fillRect(0, RUNNER_WORLD.groundY - 72, RUNNER_WORLD.width, 72);
  for (let index = -1; index < 9; index += 1) drawTree(context, wrap(index * 178 - offset, 1600) - 100, RUNNER_WORLD.groundY - 30, 0.86 + (index % 2) * 0.1);
  for (let index = -1; index < 6; index += 1) drawStreetLight(context, wrap(index * 315 - offset, 1890) - 120, RUNNER_WORLD.groundY - 22);
  context.fillStyle = "#34205f"; context.fillRect(0, RUNNER_WORLD.groundY - 55, RUNNER_WORLD.width, 9); context.fillStyle = "#6e45b7"; for (let x = 30; x < RUNNER_WORLD.width; x += 150) context.fillRect(x, RUNNER_WORLD.groundY - 55, 8, 55);
}

function drawStreet(context: CanvasRenderingContext2D, state: RunnerState, environment: ReturnType<typeof getEnvironment>, reducedMotion: boolean) {
  const road = context.createLinearGradient(0, RUNNER_WORLD.groundY, 0, RUNNER_WORLD.height); road.addColorStop(0, environment === "night" ? "#21183e" : "#3a2853"); road.addColorStop(1, "#100d2b");
  context.fillStyle = road; context.fillRect(0, RUNNER_WORLD.groundY - 4, RUNNER_WORLD.width, RUNNER_WORLD.height - RUNNER_WORLD.groundY + 4); context.fillStyle = "#7052a0"; context.fillRect(0, RUNNER_WORLD.groundY - 13, RUNNER_WORLD.width, 13); context.fillStyle = "rgba(231,85,255,.5)"; context.fillRect(0, RUNNER_WORLD.groundY - 5, RUNNER_WORLD.width, 3);
  const offset = reducedMotion ? 0 : state.distance * 6.7;
  for (let index = -1; index < 10; index += 1) { const x = wrap(index * 190 - offset, 1900) - 150; context.fillStyle = "rgba(255,224,249,.55)"; roundRect(context, x, RUNNER_WORLD.groundY + 86, 96, 8, 4); context.fill(); }
}

function drawObstacle(context: CanvasRenderingContext2D, obstacle: RunnerObstacle, elapsed: number) {
  context.save(); context.translate(obstacle.x, RUNNER_WORLD.groundY); context.scale(getVisualAspectCorrection(context), 1); context.shadowColor = "rgba(8,4,25,.45)"; context.shadowBlur = 14; context.shadowOffsetY = 8;
  if (obstacle.type === "cone") { context.fillStyle = "#ff884f"; context.beginPath(); context.moveTo(4, 0); context.lineTo(24, -60); context.lineTo(45, 0); context.closePath(); context.fill(); context.fillStyle = "#fff1df"; context.fillRect(13, -28, 23, 9); context.fillStyle = "#3c234f"; context.fillRect(0, -7, 49, 9); }
  else if (obstacle.type === "crate") { const wood = context.createLinearGradient(0, -obstacle.height, obstacle.width, 0); wood.addColorStop(0, "#f2a04e"); wood.addColorStop(1, "#a94e35"); context.fillStyle = wood; context.strokeStyle = "#713247"; context.lineWidth = 5; context.fillRect(0, -obstacle.height, obstacle.width, obstacle.height); context.strokeRect(2, -obstacle.height + 2, obstacle.width - 4, obstacle.height - 4); context.beginPath(); context.moveTo(9, -obstacle.height + 9); context.lineTo(obstacle.width - 9, -9); context.moveTo(obstacle.width - 9, -obstacle.height + 9); context.lineTo(9, -9); context.stroke(); drawPaw(context, obstacle.width / 2, -obstacle.height / 2, 0.42, "rgba(255,213,129,.7)"); }
  else if (obstacle.type === "pothole") { context.fillStyle = "#090716"; context.beginPath(); context.ellipse(obstacle.width / 2, -5, obstacle.width / 2, 18, 0, 0, Math.PI * 2); context.fill(); context.strokeStyle = "rgba(226,82,255,.56)"; context.lineWidth = 4; context.stroke(); }
  else if (obstacle.type === "barrier") { context.shadowBlur = 0; context.strokeStyle = "#e4dcf4"; context.lineWidth = 9; context.beginPath(); context.moveTo(16, 0); context.lineTo(16, -57); context.moveTo(obstacle.width - 16, 0); context.lineTo(obstacle.width - 16, -57); context.stroke(); roundRect(context, 0, -90, obstacle.width, 38, 7); context.fillStyle = "#ff765a"; context.fill(); context.fillStyle = "#fff0dc"; for (let x = 8; x < obstacle.width; x += 30) { context.save(); context.translate(x, -84); context.rotate(-0.52); context.fillRect(0, 0, 12, 31); context.restore(); } }
  else if (obstacle.type === "ramp") { const ramp = context.createLinearGradient(0, 0, obstacle.width, -obstacle.height); ramp.addColorStop(0, "#4a1e91"); ramp.addColorStop(1, "#b544ee"); context.fillStyle = ramp; context.strokeStyle = "#ffb0ff"; context.lineWidth = 4; context.beginPath(); context.moveTo(0, 0); context.lineTo(obstacle.width, -obstacle.height); context.lineTo(obstacle.width, 0); context.closePath(); context.fill(); context.stroke(); context.fillStyle = "rgba(255,255,255,.75)"; context.font = "700 34px sans-serif"; context.fillText("➜", 44, -18); }
  else { const bounce = Math.sin(elapsed * 8) * 2; context.translate(0, bounce); context.fillStyle = "#4d277a"; roundRect(context, 0, -59, obstacle.width, 45, 12); context.fill(); context.fillStyle = "#d56cff"; context.fillRect(12, -49, obstacle.width - 24, 9); context.fillStyle = "#171122"; for (const x of [22, obstacle.width - 22]) { context.beginPath(); context.arc(x, -7, 11, 0, Math.PI * 2); context.fill(); } }
  context.restore();
}

function drawPawCoin(context: CanvasRenderingContext2D, coin: RunnerCollectible, elapsed: number, reducedMotion: boolean) {
  const float = reducedMotion ? 0 : Math.sin(elapsed * 4 + coin.phase) * 7; const pulse = reducedMotion ? 1 : 1 + Math.sin(elapsed * 5 + coin.phase) * 0.04;
  context.save(); context.translate(coin.x, coin.y + float); context.scale(getVisualAspectCorrection(context) * pulse, pulse); context.shadowColor = coin.type === "fish" ? "#ff9f34" : "#ffdd4f"; context.shadowBlur = coin.type === "fish" ? 14 : 24;
  const gradient = context.createRadialGradient(-8, -10, 2, 0, 0, coin.radius + 4); gradient.addColorStop(0, "#fff5a8"); gradient.addColorStop(0.35, "#ffc43d"); gradient.addColorStop(1, "#ee721e"); context.fillStyle = gradient; context.beginPath(); context.arc(0, 0, coin.radius, 0, Math.PI * 2); context.fill(); context.shadowBlur = 0; context.strokeStyle = "rgba(255,246,175,.78)"; context.lineWidth = 3; context.stroke(); drawPaw(context, 0, 1, 0.48, "#fff0a0"); context.restore();
}

function drawPowerUp(context: CanvasRenderingContext2D, powerUp: RunnerPowerUp, elapsed: number, reducedMotion: boolean) {
  const float = reducedMotion ? 0 : Math.sin(elapsed * 4 + powerUp.phase) * 8; context.save(); context.translate(powerUp.x, powerUp.y + float); context.scale(getVisualAspectCorrection(context), 1); context.shadowColor = powerUp.type === "shield" ? "#71e7ff" : powerUp.type === "magnet" ? "#ff66db" : "#ffe153"; context.shadowBlur = 24; context.fillStyle = "rgba(24,12,65,.9)"; context.strokeStyle = context.shadowColor; context.lineWidth = 4; context.beginPath(); context.arc(0, 0, powerUp.radius + 3, 0, Math.PI * 2); context.fill(); context.stroke(); context.shadowBlur = 0; context.fillStyle = "#fff"; context.font = "700 25px sans-serif"; context.textAlign = "center"; context.textBaseline = "middle"; context.fillText(powerUp.type === "shield" ? "S" : powerUp.type === "magnet" ? "M" : "2×", 0, 1); context.restore();
}

function drawCat(context: CanvasRenderingContext2D, state: RunnerState, reducedMotion: boolean) {
  const airborne = !state.grounded; const frame = state.reaction === "crash" ? 5 : state.sliding ? 4 : state.activeTrick === "spin" ? 3 : state.activeTrick === "kickflip" ? 2 : airborne ? 1 : 0; const bob = reducedMotion || airborne || state.sliding ? 0 : Math.sin(state.elapsed * 12) * 2;
  const aspectCorrection = getVisualAspectCorrection(context); const shadowScale = Math.max(0.42, 1 - (RUNNER_WORLD.groundY - state.catY) / 360); context.save(); context.globalAlpha = 0.32; context.fillStyle = "#090619"; context.beginPath(); context.ellipse(RUNNER_WORLD.catX, RUNNER_WORLD.groundY + 4, 92 * shadowScale * aspectCorrection, 15 * shadowScale, 0, 0, Math.PI * 2); context.fill(); context.restore();
  if (!reducedMotion && state.speed > 330 && state.reaction !== "crash") { context.save(); context.strokeStyle = "rgba(238,114,255,.3)"; context.lineWidth = 5; context.lineCap = "round"; for (let index = 0; index < 3; index += 1) { context.beginPath(); context.moveTo(RUNNER_WORLD.catX - 105 - index * 24, state.catY - 62 + index * 16); context.lineTo(RUNNER_WORLD.catX - 48, state.catY - 62 + index * 16); context.stroke(); } context.restore(); }
  context.save(); context.translate(RUNNER_WORLD.catX, state.catY + bob); context.scale(aspectCorrection, 1); if (!reducedMotion && state.activeTrick === "spin") context.rotate(state.trickProgress * Math.PI * 2);
  if (state.shield) { context.strokeStyle = "rgba(113,231,255,.85)"; context.fillStyle = "rgba(113,231,255,.08)"; context.lineWidth = 5; context.shadowColor = "#71e7ff"; context.shadowBlur = 20; context.beginPath(); context.arc(0, -86, 112, 0, Math.PI * 2); context.fill(); context.stroke(); context.shadowBlur = 0; }
  if (kittySprite?.complete && kittySprite.naturalWidth > 0) { const cellWidth = kittySprite.naturalWidth / 3; const cellHeight = kittySprite.naturalHeight / 2; const column = frame % 3; const row = Math.floor(frame / 3); const size = state.sliding ? 220 : 230; context.drawImage(kittySprite, column * cellWidth, row * cellHeight, cellWidth, cellHeight, -size / 2, -size + 22, size, size); }
  else drawFallbackCat(context, state);
  context.restore(); if (state.reaction === "crash") drawCrashStars(context, state.elapsed, reducedMotion);
}

function drawFallbackCat(context: CanvasRenderingContext2D, state: RunnerState) {
  context.fillStyle = "#8e45dc"; roundRect(context, -65, -92, 126, 58, 24); context.fill(); context.fillStyle = "#f18a42"; context.beginPath(); context.arc(14, -112, 45, 0, Math.PI * 2); context.fill(); context.beginPath(); context.moveTo(-18, -144); context.lineTo(-5, -177); context.lineTo(10, -143); context.moveTo(34, -144); context.lineTo(50, -174); context.lineTo(61, -132); context.fill(); context.strokeStyle = "#ffb84f"; context.lineWidth = 10; context.lineCap = "round"; context.beginPath(); context.moveTo(-54, -70); context.quadraticCurveTo(-100, -91, -90, -130); context.stroke(); context.fillStyle = "#291947"; roundRect(context, -91, -33, 183, 14, 7); context.fill(); context.fillStyle = "#ffca3a"; for (const x of [-65, 65]) { context.beginPath(); context.arc(x, -13, 12, 0, Math.PI * 2); context.fill(); } if (state.activeTrick) { context.strokeStyle = "rgba(238,114,255,.7)"; context.lineWidth = 4; context.beginPath(); context.arc(0, -90, 95, 0.2, Math.PI * 1.7); context.stroke(); }
}

function drawLandingSparks(context: CanvasRenderingContext2D, state: RunnerState) { context.save(); context.strokeStyle = `rgba(255,222,88,${Math.min(1, state.landingFlash * 2)})`; context.lineWidth = 5; context.lineCap = "round"; for (let index = 0; index < 8; index += 1) { const angle = (index / 8) * Math.PI; context.beginPath(); context.moveTo(RUNNER_WORLD.catX + Math.cos(angle) * 42, RUNNER_WORLD.groundY - 8); context.lineTo(RUNNER_WORLD.catX + Math.cos(angle) * 79, RUNNER_WORLD.groundY - 8 - Math.sin(angle) * 34); context.stroke(); } context.restore(); }
function drawCrashStars(context: CanvasRenderingContext2D, elapsed: number, reducedMotion: boolean) { context.save(); context.fillStyle = "#ffe05f"; for (let index = 0; index < 4; index += 1) { const angle = (index / 4) * Math.PI * 2 + (reducedMotion ? 0 : elapsed * 2.4); drawStar(context, RUNNER_WORLD.catX + Math.cos(angle) * 78, RUNNER_WORLD.groundY - 150 + Math.sin(angle) * 20, 9); } context.restore(); }
function drawBillboard(context: CanvasRenderingContext2D, x: number, y: number) { context.save(); context.fillStyle = "rgba(20,12,57,.92)"; context.strokeStyle = "#ec5dff"; context.lineWidth = 6; context.shadowColor = "#e34dff"; context.shadowBlur = 18; roundRect(context, x, y, 130, 88, 12); context.fill(); context.stroke(); context.shadowBlur = 0; context.strokeStyle = "#ff8dff"; context.lineWidth = 4; context.beginPath(); context.moveTo(x + 35, y + 45); context.lineTo(x + 30, y + 25); context.lineTo(x + 49, y + 34); context.quadraticCurveTo(x + 65, y + 22, x + 82, y + 34); context.lineTo(x + 101, y + 25); context.lineTo(x + 96, y + 48); context.quadraticCurveTo(x + 65, y + 70, x + 35, y + 45); context.stroke(); context.restore(); }
function drawTree(context: CanvasRenderingContext2D, x: number, groundY: number, scale: number) { context.save(); context.translate(x, groundY); context.scale(scale, scale); context.fillStyle = "#40306f"; context.fillRect(-6, -58, 12, 58); context.fillStyle = "#244f5d"; for (const [dx, dy, radius] of [[-30, -62, 34], [2, -82, 42], [36, -60, 32]] as const) { context.beginPath(); context.arc(dx, dy, radius, 0, Math.PI * 2); context.fill(); } context.restore(); }
function drawStreetLight(context: CanvasRenderingContext2D, x: number, groundY: number) { context.save(); context.strokeStyle = "#2b1b51"; context.lineWidth = 10; context.lineCap = "round"; context.beginPath(); context.moveTo(x, groundY); context.lineTo(x, groundY - 165); context.quadraticCurveTo(x, groundY - 188, x + 28, groundY - 188); context.lineTo(x + 54, groundY - 188); context.stroke(); const glow = context.createRadialGradient(x + 55, groundY - 180, 2, x + 55, groundY - 180, 45); glow.addColorStop(0, "rgba(255,221,150,.75)"); glow.addColorStop(1, "rgba(255,192,119,0)"); context.fillStyle = glow; context.fillRect(x + 8, groundY - 225, 95, 90); context.restore(); }
function drawPaw(context: CanvasRenderingContext2D, x: number, y: number, scale: number, color: string) { context.save(); context.translate(x, y); context.scale(scale, scale); context.fillStyle = color; context.beginPath(); context.ellipse(0, 10, 18, 15, 0, 0, Math.PI * 2); context.fill(); for (const [dx, dy] of [[-18, -9], [-6, -16], [7, -16], [19, -8]] as const) { context.beginPath(); context.arc(dx, dy, 7, 0, Math.PI * 2); context.fill(); } context.restore(); }
function drawStar(context: CanvasRenderingContext2D, x: number, y: number, radius: number) { context.beginPath(); for (let index = 0; index < 10; index += 1) { const angle = -Math.PI / 2 + index * Math.PI / 5; const length = index % 2 === 0 ? radius : radius * 0.45; const px = x + Math.cos(angle) * length; const py = y + Math.sin(angle) * length; if (index === 0) context.moveTo(px, py); else context.lineTo(px, py); } context.closePath(); context.fill(); }
function drawWindows(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, stepX: number, stepY: number) { for (let row = 0; row < Math.max(1, Math.floor(height / stepY)); row += 1) for (let column = 0; column < Math.max(1, Math.floor(width / stepX)); column += 1) context.fillRect(x + column * stepX, y + row * stepY, 15, 21); }
function drawCloud(context: CanvasRenderingContext2D, x: number, y: number, scale: number, alpha: number) { context.save(); context.translate(x, y); context.scale(scale, scale); context.globalAlpha = alpha; context.fillStyle = "#f8dcff"; context.beginPath(); context.ellipse(-44, 8, 46, 22, 0, 0, Math.PI * 2); context.ellipse(0, -4, 53, 34, 0, 0, Math.PI * 2); context.ellipse(49, 10, 43, 20, 0, 0, Math.PI * 2); context.fill(); context.restore(); }
function roundRect(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) { context.beginPath(); context.roundRect(x, y, width, height, radius); }
function getVisualAspectCorrection(context: CanvasRenderingContext2D) { const transform = context.getTransform(); return Math.min(2.6, Math.max(0.25, Math.abs(transform.d / transform.a) || 1)); }
function wrap(value: number, length: number) { return ((value % length) + length) % length; }
