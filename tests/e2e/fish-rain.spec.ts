import { expect, test, type Page } from "@playwright/test";
import { createFishRainState, getComboMultiplier, stepFishRain } from "../../src/components/play/fish-rain/fish-rain-engine";

test.beforeEach(async ({ page }) => {
  await page.goto("/play");
  await page.evaluate(() => {
    window.localStorage.removeItem("pluto-fish-rain-best-v1");
    window.localStorage.removeItem("pluto-fish-rain-sound-v1");
  });
  await openFishRain(page);
});

test("engine scores catches, resets missed combos, and protects against overlapping hazards", () => {
  const state = createFishRainState(42);
  state.spawnTimer = 100;
  state.objects = [{ id: 1, type: "blue-fish", x: state.catX, y: 690, size: 30, velocityY: 190, drift: 0, phase: 0 }];
  const catchEvents = stepFishRain(state, { left: false, right: false, targetX: null }, 0.05);
  expect(catchEvents).toContainEqual(expect.objectContaining({ type: "catch", points: 10 }));
  expect(state.score).toBe(10);
  expect(state.combo).toBe(1);

  state.combo = 4;
  state.objects = [{ id: 2, type: "orange-fish", x: 50, y: 940, size: 30, velocityY: 190, drift: 0, phase: 0 }];
  expect(stepFishRain(state, { left: false, right: false, targetX: null }, 0.05)).toContainEqual({ type: "miss" });
  expect(state.combo).toBe(0);

  state.objects = [
    { id: 3, type: "purple-hazard", x: state.catX, y: 690, size: 31, velocityY: 190, drift: 0, phase: 0 },
    { id: 4, type: "red-hazard", x: state.catX, y: 690, size: 31, velocityY: 230, drift: 0, phase: 0 }
  ];
  const damageEvents = stepFishRain(state, { left: false, right: false, targetX: null }, 0.05);
  expect(damageEvents.filter((event) => event.type === "damage")).toHaveLength(1);
  expect(state.lives).toBe(2);
  expect(getComboMultiplier(2)).toBe(1);
  expect(getComboMultiplier(3)).toBe(1.5);
  expect(getComboMultiplier(5)).toBe(2);
  expect(getComboMultiplier(8)).toBe(3);
});

test("starts, moves with keyboard and pointer, pauses, and resumes", async ({ page }) => {
  await page.getByRole("button", { name: "How to Play" }).click();
  await expect(page.getByRole("heading", { name: "How to Play" })).toBeVisible();
  await expect(page.getByText("Drag Kitty or hold the arrow buttons.")).toBeVisible();
  await page.getByRole("button", { name: "Got it" }).click();

  await page.getByRole("button", { name: "Let's Play!" }).click();
  const game = page.locator('[data-fish-rain-status="playing"]');
  await expect(game).toBeVisible();
  const canvas = page.getByRole("img", { name: /Fish Rain play area/ });
  const startX = Number(await canvas.getAttribute("data-fish-rain-cat-x"));
  const rightControl = page.getByRole("button", { name: "Move Kitty right" });

  await page.keyboard.down("ArrowRight");
  await expect(rightControl).toHaveAttribute("data-active", "true");
  await expect.poll(async () => Number(await canvas.getAttribute("data-fish-rain-cat-x"))).toBeGreaterThan(startX);
  await page.keyboard.up("ArrowRight");
  await expect(rightControl).toHaveAttribute("data-active", "false");

  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + box!.width * 0.2, box!.y + box!.height * 0.75);
  await expect.poll(async () => Number(await canvas.getAttribute("data-fish-rain-cat-x"))).toBeLessThan(360);

  await page.getByRole("button", { name: "Pause game" }).click();
  await expect(page.getByRole("heading", { name: "Game Paused" })).toBeVisible();
  await page.getByRole("button", { name: /Resume/ }).first().click();
  await expect(page.locator('[data-fish-rain-status="playing"]')).toBeVisible();
});

test("loads a validated local best score and keeps sound opt-in", async ({ page }) => {
  await page.evaluate(() => window.localStorage.setItem("pluto-fish-rain-best-v1", "1230"));
  await page.reload();
  await page.getByRole("button", { name: "Play with Pluto" }).click();
  const card = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Fish Rain" }) });
  await card.getByRole("button", { name: "Play Fish Rain" }).click();
  await expect(page.getByText("1,230").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Turn on Fish Rain sounds" })).toBeVisible();
});

for (const width of [320, 360, 375, 390, 430, 768, 1024, 1440]) {
  test(`fits a ${width}px viewport without horizontal overflow`, async ({ page }) => {
    await page.setViewportSize({ width, height: width <= 430 ? 844 : 900 });
    await page.reload();
    await openFishRain(page);
    await expect(page.getByRole("button", { name: "Let's Play!" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    const scene = page.getByRole("img", { name: /Fish Rain play area/ });
    const box = await scene.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
  });
}

test("keeps the complete game frame visible in mobile landscape", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.reload();
  await openFishRain(page);
  const shell = page.locator('[data-fish-rain-status="ready"]');
  const shellBox = await shell.boundingBox();
  const leftControl = page.getByRole("button", { name: "Move Kitty left" });
  const rightControl = page.getByRole("button", { name: "Move Kitty right" });

  expect(shellBox).not.toBeNull();
  await expect(leftControl).toBeVisible();
  await expect(rightControl).toBeVisible();
  expect(shellBox!.y).toBeGreaterThanOrEqual(0);
  expect(shellBox!.y + shellBox!.height).toBeLessThanOrEqual(391);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});

async function openFishRain(page: Page) {
  await page.getByRole("button", { name: "Play with Pluto" }).click();
  const card = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Fish Rain" }) });
  await card.getByRole("button", { name: "Play Fish Rain" }).click();
  await expect(page.locator('[data-fish-rain-status="ready"]')).toBeVisible();
}
