import type { FallingObject, FallingObjectType, FishRainEvent, FishRainInput, FishRainState } from "./fish-rain-types";

export const FISH_RAIN_WORLD = { width: 720, height: 900 } as const;
export const CAT_Y = 780;
const CAT_MIN_X = 78;
const CAT_MAX_X = FISH_RAIN_WORLD.width - 78;
const BASKET = { halfWidth: 61, top: CAT_Y - 66, bottom: CAT_Y - 8 };
const MAX_FRAME_DELTA = 0.05;

const SCORE_BY_TYPE: Partial<Record<FallingObjectType, number>> = {
  "blue-fish": 10,
  "orange-fish": 20,
  "golden-fish": 50
};

export function createFishRainState(seed = Date.now() >>> 0): FishRainState {
  return {
    seed: seed || 1,
    nextObjectId: 1,
    elapsed: 0,
    score: 0,
    lives: 3,
    combo: 0,
    longestCombo: 0,
    fishCaught: 0,
    catX: FISH_RAIN_WORLD.width / 2,
    catVelocity: 0,
    spawnTimer: 0.65,
    invulnerableUntil: 0,
    reaction: "idle",
    reactionUntil: 0,
    objects: []
  };
}

export function stepFishRain(state: FishRainState, input: FishRainInput, rawDelta: number): FishRainEvent[] {
  const delta = Math.min(MAX_FRAME_DELTA, Math.max(0, rawDelta));
  const events: FishRainEvent[] = [];
  state.elapsed += delta;

  updateCat(state, input, delta);
  updateSpawning(state, delta);

  const remaining: FallingObject[] = [];
  for (const object of state.objects) {
    object.y += object.velocityY * delta;
    object.x += Math.sin(state.elapsed * 1.8 + object.phase) * object.drift * delta;
    object.x = clamp(object.x, object.size, FISH_RAIN_WORLD.width - object.size);

    if (hitsBasket(object, state.catX)) {
      const points = SCORE_BY_TYPE[object.type];
      if (points) {
        state.combo += 1;
        state.longestCombo = Math.max(state.longestCombo, state.combo);
        state.fishCaught += 1;
        const awarded = Math.round(points * getComboMultiplier(state.combo));
        state.score += awarded;
        state.reaction = object.type === "golden-fish" ? "golden" : "catch";
        state.reactionUntil = state.elapsed + (object.type === "golden-fish" ? 0.65 : 0.35);
        events.push({ type: "catch", points: awarded, objectType: object.type, x: object.x, y: object.y });
      } else if (state.elapsed >= state.invulnerableUntil) {
        state.lives = Math.max(0, state.lives - 1);
        state.combo = 0;
        state.invulnerableUntil = state.elapsed + 1;
        state.reaction = state.lives === 0 ? "game-over" : "damage";
        state.reactionUntil = state.elapsed + 0.7;
        events.push({ type: "damage", lives: state.lives });
        if (state.lives === 0) events.push({ type: "game-over" });
      }
      continue;
    }

    if (object.y - object.size > FISH_RAIN_WORLD.height) {
      if (SCORE_BY_TYPE[object.type]) {
        state.combo = 0;
        events.push({ type: "miss" });
      }
      continue;
    }

    remaining.push(object);
  }

  state.objects = remaining;
  if (state.reactionUntil <= state.elapsed && state.reaction !== "game-over") state.reaction = "idle";
  return events;
}

export function getComboMultiplier(combo: number) {
  if (combo >= 8) return 3;
  if (combo >= 5) return 2;
  if (combo >= 3) return 1.5;
  return 1;
}

function updateCat(state: FishRainState, input: FishRainInput, delta: number) {
  if (input.targetX !== null) {
    const difference = clamp(input.targetX, CAT_MIN_X, CAT_MAX_X) - state.catX;
    const desiredVelocity = clamp(difference * 10, -820, 820);
    state.catVelocity += (desiredVelocity - state.catVelocity) * Math.min(1, delta * 15);
    if (Math.abs(difference) < 1.5) state.catVelocity = 0;
  } else {
    const direction = Number(input.right) - Number(input.left);
    const targetVelocity = direction * 620;
    const response = direction === 0 ? 11 : 8;
    state.catVelocity += (targetVelocity - state.catVelocity) * Math.min(1, delta * response);
  }

  state.catX = clamp(state.catX + state.catVelocity * delta, CAT_MIN_X, CAT_MAX_X);
  if ((state.catX === CAT_MIN_X && state.catVelocity < 0) || (state.catX === CAT_MAX_X && state.catVelocity > 0)) {
    state.catVelocity = 0;
  }
}

function updateSpawning(state: FishRainState, delta: number) {
  state.spawnTimer -= delta;
  if (state.spawnTimer > 0 || state.objects.length >= getMaxObjects(state.elapsed)) return;

  const type = chooseObjectType(state);
  const difficulty = Math.min(1, state.elapsed / 120);
  const baseSpeed = type === "golden-fish" || type === "red-hazard" ? 230 : type.includes("hazard") ? 195 : 170;
  const size = type.includes("hazard") ? 31 : type === "golden-fish" ? 28 : 30;
  const margin = size + 14;
  let x = margin + nextRandom(state) * (FISH_RAIN_WORLD.width - margin * 2);

  if (type.includes("hazard") && Math.abs(x - state.catX) < 105) {
    x = x < state.catX ? Math.max(margin, x - 125) : Math.min(FISH_RAIN_WORLD.width - margin, x + 125);
  }

  state.objects.push({
    id: state.nextObjectId++,
    type,
    x,
    y: type === "red-hazard" ? -70 : -40,
    size,
    velocityY: baseSpeed + difficulty * 170 + nextRandom(state) * 34,
    drift: type === "orange-fish" ? 34 : type === "blue-fish" ? 15 : type === "golden-fish" ? 22 : 8,
    phase: nextRandom(state) * Math.PI * 2
  });

  const interval = Math.max(0.42, 1.08 - difficulty * 0.58);
  state.spawnTimer = interval * (0.8 + nextRandom(state) * 0.42);
}

function chooseObjectType(state: FishRainState): FallingObjectType {
  const value = nextRandom(state);
  const hazardChance = state.elapsed < 12 ? 0 : Math.min(0.23, 0.06 + state.elapsed / 650);
  if (value < hazardChance) {
    return state.elapsed >= 42 && nextRandom(state) < 0.38 ? "red-hazard" : "purple-hazard";
  }
  if (value > 0.94) return "golden-fish";
  if (value > 0.64) return "orange-fish";
  return "blue-fish";
}

function hitsBasket(object: FallingObject, catX: number) {
  const isCrossingBasket = object.y + object.size >= BASKET.top && object.y - object.size <= BASKET.bottom;
  return isCrossingBasket && Math.abs(object.x - catX) <= BASKET.halfWidth + object.size * 0.5;
}

function getMaxObjects(elapsed: number) {
  if (elapsed < 20) return 4;
  if (elapsed < 45) return 6;
  if (elapsed < 75) return 8;
  return 10;
}

function nextRandom(state: FishRainState) {
  state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0;
  return state.seed / 4294967296;
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}
