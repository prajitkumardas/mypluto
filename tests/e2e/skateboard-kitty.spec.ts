import { expect, test, type Page } from "@playwright/test";
import { createRunnerState, RUNNER_WORLD, stepRunner } from "../../src/components/play/skateboard-kitty/skateboard-kitty-engine";
import type { RunnerInput } from "../../src/components/play/skateboard-kitty/skateboard-kitty-types";

const idleInput = (): RunnerInput => ({ jumpHeld: false, jumpPressed: false, slide: false, trick: null });

test("engine supports variable jumps, completed tricks, shields, and deterministic spawning", () => {
  const shortJump = createRunnerState(42);
  const highJump = createRunnerState(42);
  shortJump.obstacleTimer = highJump.obstacleTimer = 100;
  shortJump.collectibleTimer = highJump.collectibleTimer = 100;
  shortJump.powerUpTimer = highJump.powerUpTimer = 100;
  const shortInput = idleInput();
  const highInput = idleInput();
  shortInput.jumpPressed = true;
  highInput.jumpPressed = true;
  highInput.jumpHeld = true;
  let shortPeak: number = RUNNER_WORLD.groundY;
  let highPeak: number = RUNNER_WORLD.groundY;
  for (let frame = 0; frame < 45; frame += 1) {
    stepRunner(shortJump, shortInput, 1 / 60);
    stepRunner(highJump, highInput, 1 / 60);
    shortPeak = Math.min(shortPeak, shortJump.catY);
    highPeak = Math.min(highPeak, highJump.catY);
    if (frame === 12) highInput.jumpHeld = false;
  }
  expect(highPeak).toBeLessThan(shortPeak - 25);

  const trickState = createRunnerState(7);
  trickState.obstacleTimer = trickState.collectibleTimer = trickState.powerUpTimer = 100;
  const trickInput = idleInput();
  trickInput.jumpPressed = true;
  const trickEvents = [];
  for (let frame = 0; frame < 120; frame += 1) {
    if (frame === 12) trickInput.trick = "kickflip";
    trickEvents.push(...stepRunner(trickState, trickInput, 1 / 60));
    if (frame > 20 && trickState.grounded) break;
  }
  expect(trickEvents).toContainEqual(expect.objectContaining({ type: "trick", trick: "kickflip" }));
  expect(trickState.tricksCompleted).toBe(1);
  expect(trickState.score).toBeGreaterThanOrEqual(60);

  for (const trick of ["kickflip", "spin"] as const) {
    const queuedTrickState = createRunnerState(trick === "kickflip" ? 71 : 72);
    queuedTrickState.obstacleTimer = queuedTrickState.collectibleTimer = queuedTrickState.powerUpTimer = 100;
    const queuedTrickInput = idleInput();
    queuedTrickInput.trick = trick;
    const queuedTrickEvents = [];
    for (let frame = 0; frame < 150; frame += 1) {
      queuedTrickEvents.push(...stepRunner(queuedTrickState, queuedTrickInput, 1 / 60));
      if (frame > 20 && queuedTrickState.grounded) break;
    }
    expect(queuedTrickEvents).toContainEqual(expect.objectContaining({ type: "trick-start", trick }));
    expect(queuedTrickEvents).toContainEqual(expect.objectContaining({ type: "trick", trick }));
  }

  const shieldState = createRunnerState(9);
  shieldState.obstacleTimer = shieldState.collectibleTimer = shieldState.powerUpTimer = 100;
  shieldState.shield = true;
  shieldState.obstacles = [{ id: 1, type: "crate", x: RUNNER_WORLD.catX - 20, width: 72, height: 75, velocity: 0 }];
  expect(stepRunner(shieldState, idleInput(), 1 / 60)).toContainEqual({ type: "shield-hit" });
  expect(shieldState.shield).toBe(false);

  const rampState = createRunnerState(10);
  rampState.obstacleTimer = rampState.collectibleTimer = rampState.powerUpTimer = 100;
  rampState.obstacles = [{ id: 1, type: "ramp", x: RUNNER_WORLD.catX - 20, width: 116, height: 54, velocity: 0 }];
  expect(stepRunner(rampState, idleInput(), 1 / 60)).toContainEqual({ type: "jump" });
  expect(rampState.grounded).toBe(false);
  expect(rampState.catVelocityY).toBeLessThan(0);

  const first = createRunnerState(1234);
  const second = createRunnerState(1234);
  for (let frame = 0; frame < 600; frame += 1) {
    stepRunner(first, idleInput(), 1 / 60);
    stepRunner(second, idleInput(), 1 / 60);
  }
  expect(first.obstacles).toEqual(second.obstacles);
  expect(first.collectibles).toEqual(second.collectibles);
});

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.title.startsWith("engine ")) return;
  await page.goto("/play");
  await page.evaluate(() => window.localStorage.removeItem("pluto-skateboard-kitty-profile"));
  await openSkateboardKitty(page);
});

test("starts, jumps, performs a trick, pauses, resumes, and persists preferences", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "How to Play" })).toBeVisible();
  await page.getByRole("button", { name: "Let's Roll!" }).click();
  await expect(page.getByRole("button", { name: "Play Now" })).toBeVisible();
  await page.getByRole("button", { name: "Turn on Skateboard Kitty sounds" }).click();
  await page.getByRole("button", { name: "Play Now" }).click();
  await expect(page.locator('[data-skateboard-kitty-status="playing"]')).toBeVisible();
  const canvas = page.getByRole("img", { name: /Skateboard Kitty play area/ });
  await page.keyboard.down("Space");
  await page.waitForTimeout(180);
  await page.keyboard.press("x");
  await page.keyboard.up("Space");
  await expect.poll(async () => Number(await canvas.getAttribute("data-distance"))).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Pause game" }).click();
  await expect(page.getByRole("heading", { name: "Game Paused" })).toBeVisible();
  await page.getByRole("button", { name: /Resume/ }).first().click();
  await expect(page.locator('[data-skateboard-kitty-status="playing"]')).toBeVisible();
  await expect.poll(async () => page.evaluate(() => Boolean(window.localStorage.getItem("pluto-skateboard-kitty-profile")))).toBe(true);
});

for (const width of [320, 375, 390, 430, 768, 1024, 1440, 1920]) {
  test(`fits a ${width}px viewport without horizontal overflow`, async ({ page }) => {
    await page.setViewportSize({ width, height: width <= 430 ? 844 : 900 });
    const closeTutorial = page.getByRole("button", { name: "Let's Roll!" });
    if (await closeTutorial.isVisible()) await closeTutorial.click();
    await expect(page.getByRole("button", { name: "Play Now" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    const canvas = page.getByRole("img", { name: /Skateboard Kitty play area/ });
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
  });
}

test("fits a mobile landscape viewport", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  const closeTutorial = page.getByRole("button", { name: "Let's Roll!" });
  if (await closeTutorial.isVisible()) await closeTutorial.click();
  const canvas = page.getByRole("img", { name: /Skateboard Kitty play area/ });
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x + box!.width).toBeLessThanOrEqual(845);
  expect(box!.y + box!.height).toBeLessThanOrEqual(391);
});

async function openSkateboardKitty(page: Page) {
  await page.getByRole("button", { name: "Play with Pluto" }).click();
  const card = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Skateboard Kitty" }) });
  await card.getByRole("button", { name: "Play Skateboard Kitty" }).click();
  await expect(page.getByRole("heading", { name: "Skateboard Kitty" })).toBeVisible();
}
