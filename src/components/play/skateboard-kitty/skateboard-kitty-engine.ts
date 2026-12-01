import type {
  FishType,
  ObstacleType,
  PowerUpType,
  RunnerEvent,
  RunnerInput,
  RunnerObstacle,
  RunnerState,
  TrickType
} from "./skateboard-kitty-types";

export const RUNNER_WORLD = { width: 1280, height: 720, groundY: 574, catX: 286 } as const;
const MAX_FRAME_DELTA = 0.05;
const GRAVITY = 2180;
const JUMP_VELOCITY = -830;
const JUMP_HOLD_FORCE = 1220;
const JUMP_HOLD_TIME = 0.17;
const COYOTE_TIME = 0.1;
const JUMP_BUFFER_TIME = 0.1;
const CAT_WIDTH = 72;
const CAT_HEIGHT = 92;

const FISH_POINTS: Record<FishType, number> = { fish: 20, "golden-fish": 100, "glowing-fish": 250 };
const TRICK_POINTS: Record<TrickType, number> = { kickflip: 50, spin: 100 };

export function createRunnerState(seed = Date.now() >>> 0): RunnerState {
  return {
    seed: seed || 1,
    nextId: 1,
    elapsed: 0,
    distance: 0,
    score: 0,
    fishCollected: 0,
    tricksCompleted: 0,
    combo: 0,
    bestCombo: 0,
    speed: 330,
    catY: RUNNER_WORLD.groundY,
    catVelocityY: 0,
    grounded: true,
    sliding: false,
    coyoteRemaining: COYOTE_TIME,
    jumpBufferRemaining: 0,
    jumpHoldRemaining: 0,
    queuedTrick: null,
    activeTrick: null,
    trickProgress: 0,
    completedTricksThisJump: [],
    spawnedBasicJump: false,
    landingFlash: 0,
    reaction: "idle",
    reactionUntil: 0,
    obstacleTimer: 2.4,
    collectibleTimer: 0.85,
    powerUpTimer: 16,
    shield: false,
    magnetUntil: 0,
    doublePointsUntil: 0,
    invulnerableUntil: 0,
    obstacles: [],
    collectibles: [],
    powerUps: []
  };
}

export function stepRunner(state: RunnerState, input: RunnerInput, rawDelta: number): RunnerEvent[] {
  const delta = clamp(rawDelta, 0, MAX_FRAME_DELTA);
  const events: RunnerEvent[] = [];
  const previousDistance = state.distance;
  state.elapsed += delta;
  state.speed = Math.min(690, 330 + state.distance * 0.13);
  state.distance += state.speed * delta / 13;
  state.score += Math.floor(state.distance) - Math.floor(previousDistance);
  state.landingFlash = Math.max(0, state.landingFlash - delta);

  if (previousDistance < 500 && state.distance >= 500) events.push({ type: "environment", name: "Sunset Street" });
  if (previousDistance < 1500 && state.distance >= 1500) events.push({ type: "environment", name: "Neon Night" });

  updateCat(state, input, delta, events);
  updateWorld(state, delta);
  resolveCollectibles(state, events);
  if (resolveObstacles(state, events)) return events;
  spawnWorld(state, delta);

  if (state.reactionUntil <= state.elapsed && state.reaction !== "crash") state.reaction = state.grounded ? "skate" : "idle";
  input.jumpPressed = false;
  input.trick = null;
  return events;
}

export function getComboMultiplier(combo: number) {
  if (combo >= 8) return 5;
  if (combo >= 5) return 3;
  if (combo >= 3) return 2;
  if (combo >= 2) return 1.5;
  return 1;
}

export function getEnvironment(distance: number) {
  if (distance >= 1500) return "night" as const;
  if (distance >= 500) return "sunset" as const;
  return "sunny" as const;
}

function updateCat(state: RunnerState, input: RunnerInput, delta: number, events: RunnerEvent[]) {
  if (input.trick && !state.activeTrick && !state.completedTricksThisJump.includes(input.trick)) {
    state.queuedTrick = input.trick;
    if (state.grounded) input.jumpPressed = true;
  }

  if (input.jumpPressed) state.jumpBufferRemaining = JUMP_BUFFER_TIME;
  else state.jumpBufferRemaining = Math.max(0, state.jumpBufferRemaining - delta);

  if (state.grounded) state.coyoteRemaining = COYOTE_TIME;
  else state.coyoteRemaining = Math.max(0, state.coyoteRemaining - delta);

  if (state.jumpBufferRemaining > 0 && state.coyoteRemaining > 0) {
    state.grounded = false;
    state.catVelocityY = JUMP_VELOCITY;
    state.jumpHoldRemaining = JUMP_HOLD_TIME;
    state.jumpBufferRemaining = 0;
    state.coyoteRemaining = 0;
    state.completedTricksThisJump = [];
    state.spawnedBasicJump = true;
    state.sliding = false;
    events.push({ type: "jump" });
  }

  if (!state.grounded) {
    if (input.jumpHeld && state.jumpHoldRemaining > 0 && state.catVelocityY < 0) {
      state.catVelocityY -= JUMP_HOLD_FORCE * delta;
      state.jumpHoldRemaining = Math.max(0, state.jumpHoldRemaining - delta);
    } else {
      state.jumpHoldRemaining = 0;
    }
    state.catVelocityY += GRAVITY * delta;
    state.catY += state.catVelocityY * delta;

    if (state.queuedTrick && !state.activeTrick && !state.completedTricksThisJump.includes(state.queuedTrick) && state.catY < RUNNER_WORLD.groundY - 52) {
      state.activeTrick = state.queuedTrick;
      state.queuedTrick = null;
      state.trickProgress = 0;
      events.push({ type: "trick-start", trick: state.activeTrick });
    }
    if (state.activeTrick) {
      const duration = state.activeTrick === "kickflip" ? 0.46 : 0.62;
      state.trickProgress += delta / duration;
      if (state.trickProgress >= 1) {
        state.completedTricksThisJump.push(state.activeTrick);
        state.activeTrick = null;
        state.trickProgress = 0;
      }
    }

    if (state.catY >= RUNNER_WORLD.groundY) land(state, events);
  } else {
    state.catY = RUNNER_WORLD.groundY;
    state.catVelocityY = 0;
    state.sliding = input.slide;
  }
}

function land(state: RunnerState, events: RunnerEvent[]) {
  const landingVelocity = state.catVelocityY;
  state.catY = RUNNER_WORLD.groundY;
  state.catVelocityY = 0;
  state.grounded = true;
  state.coyoteRemaining = COYOTE_TIME;
  if (state.activeTrick) {
    state.activeTrick = null;
    state.queuedTrick = null;
    state.trickProgress = 0;
    state.combo = 0;
    state.completedTricksThisJump = [];
    state.spawnedBasicJump = false;
    return;
  }

  let points = state.spawnedBasicJump ? 10 : 0;
  const trickCount = state.completedTricksThisJump.length;
  const perfect = trickCount > 0 && Math.abs(landingVelocity) < 900;
  if (trickCount > 0) {
    state.combo += trickCount;
    state.bestCombo = Math.max(state.bestCombo, state.combo);
    const multiplier = getComboMultiplier(state.combo);
    for (const trick of state.completedTricksThisJump) {
      const trickPoints = Math.round(TRICK_POINTS[trick] * multiplier);
      points += trickPoints;
      state.tricksCompleted += 1;
      events.push({ type: "trick", trick, points: trickPoints, combo: state.combo });
    }
    if (perfect) points += 25;
  }
  points = applyPointsMultiplier(state, points);
  state.score += points;
  state.reaction = "land";
  state.reactionUntil = state.elapsed + 0.34;
  state.landingFlash = perfect ? 0.35 : 0.16;
  events.push({ type: "landing", perfect, points });
  state.completedTricksThisJump = [];
  state.spawnedBasicJump = false;
  state.queuedTrick = null;
}

function updateWorld(state: RunnerState, delta: number) {
  for (const obstacle of state.obstacles) obstacle.x -= (state.speed + obstacle.velocity) * delta;
  for (const item of state.collectibles) {
    item.x -= state.speed * delta;
    if (state.elapsed < state.magnetUntil && item.x > RUNNER_WORLD.catX) {
      item.x -= Math.min(520 * delta, item.x - RUNNER_WORLD.catX);
      item.y += (state.catY - 70 - item.y) * Math.min(1, delta * 7);
    }
  }
  for (const powerUp of state.powerUps) powerUp.x -= state.speed * delta;
  state.obstacles = state.obstacles.filter((item) => item.x + item.width > -40);
  state.collectibles = state.collectibles.filter((item) => item.x + item.radius > -30);
  state.powerUps = state.powerUps.filter((item) => item.x + item.radius > -30);
}

function resolveCollectibles(state: RunnerState, events: RunnerEvent[]) {
  const catCenterY = state.catY - (state.sliding ? 34 : 56);
  state.collectibles = state.collectibles.filter((fish) => {
    if (Math.hypot(fish.x - RUNNER_WORLD.catX, fish.y - catCenterY) > fish.radius + 43) return true;
    const points = applyPointsMultiplier(state, FISH_POINTS[fish.type]);
    state.score += points;
    state.fishCollected += 1;
    state.reaction = "collect";
    state.reactionUntil = state.elapsed + 0.28;
    events.push({ type: "collect", fish: fish.type, points, x: fish.x, y: fish.y });
    return false;
  });

  state.powerUps = state.powerUps.filter((powerUp) => {
    if (Math.hypot(powerUp.x - RUNNER_WORLD.catX, powerUp.y - catCenterY) > powerUp.radius + 44) return true;
    if (powerUp.type === "shield") state.shield = true;
    if (powerUp.type === "magnet") state.magnetUntil = state.elapsed + 8;
    if (powerUp.type === "double-points") state.doublePointsUntil = state.elapsed + 8;
    events.push({ type: "power-up", powerUp: powerUp.type });
    return false;
  });
}

function resolveObstacles(state: RunnerState, events: RunnerEvent[]) {
  const catTop = state.catY - (state.sliding ? 46 : CAT_HEIGHT);
  const catBottom = state.catY - 8;
  const catLeft = RUNNER_WORLD.catX - CAT_WIDTH * 0.36;
  const catRight = RUNNER_WORLD.catX + CAT_WIDTH * 0.36;
  for (const obstacle of state.obstacles) {
    const obstacleTop = RUNNER_WORLD.groundY - obstacle.height;
    const horizontal = catRight > obstacle.x && catLeft < obstacle.x + obstacle.width;
    const vertical = catBottom > obstacleTop + 7 && catTop < RUNNER_WORLD.groundY;
    if (obstacle.type === "ramp" && horizontal && state.grounded) {
      state.grounded = false;
      state.catY = RUNNER_WORLD.groundY - 4;
      state.catVelocityY = -690;
      state.jumpHoldRemaining = 0;
      state.completedTricksThisJump = [];
      state.spawnedBasicJump = true;
      state.invulnerableUntil = state.elapsed + 0.3;
      events.push({ type: "jump" });
      continue;
    }
    const clearsBarrierBySliding = obstacle.type === "barrier" && state.sliding;
    if (!horizontal || !vertical || obstacle.type === "ramp" || clearsBarrierBySliding || state.elapsed < state.invulnerableUntil) continue;
    if (state.shield) {
      state.shield = false;
      state.invulnerableUntil = state.elapsed + 1.1;
      state.combo = 0;
      events.push({ type: "shield-hit" });
      return false;
    }
    state.combo = 0;
    state.reaction = "crash";
    events.push({ type: "crash" });
    return true;
  }
  return false;
}

function spawnWorld(state: RunnerState, delta: number) {
  state.obstacleTimer -= delta;
  state.collectibleTimer -= delta;
  state.powerUpTimer -= delta;
  const difficulty = Math.min(1, state.distance / 1300);

  if (state.obstacleTimer <= 0 && state.obstacles.length < 4) {
    const type = chooseObstacle(state);
    const dimensions = obstacleDimensions(type);
    state.obstacles.push({ id: state.nextId++, type, x: RUNNER_WORLD.width + 80, ...dimensions, velocity: type === "cart" ? 72 : 0 });
    const reactionSeconds = RUNNER_WORLD.width < 900 ? 1.8 : 2.05;
    state.obstacleTimer = Math.max(1.25, reactionSeconds + nextRandom(state) * 1.15 - difficulty * 0.45);
  }

  if (state.collectibleTimer <= 0) {
    const type = chooseFish(state);
    const count = 1 + Math.floor(nextRandom(state) * 4);
    const baseY = RUNNER_WORLD.groundY - 105 - nextRandom(state) * 145;
    for (let index = 0; index < count; index += 1) {
      state.collectibles.push({ id: state.nextId++, type: index === count - 1 ? type : "fish", x: RUNNER_WORLD.width + 70 + index * 72, y: baseY - Math.sin(index / Math.max(1, count - 1) * Math.PI) * 42, radius: type === "glowing-fish" ? 25 : 21, phase: nextRandom(state) * Math.PI * 2 });
    }
    state.collectibleTimer = 1.2 + nextRandom(state) * 1.6;
  }

  if (state.powerUpTimer <= 0 && state.powerUps.length === 0) {
    const types: PowerUpType[] = ["magnet", "shield", "double-points"];
    state.powerUps.push({ id: state.nextId++, type: types[Math.floor(nextRandom(state) * types.length)] ?? "shield", x: RUNNER_WORLD.width + 120, y: RUNNER_WORLD.groundY - 185, radius: 27, phase: nextRandom(state) * Math.PI * 2 });
    state.powerUpTimer = 15 + nextRandom(state) * 9;
  }
}

function chooseObstacle(state: RunnerState): ObstacleType {
  const roll = nextRandom(state);
  if (state.distance > 650 && roll > 0.84) return "cart";
  if (state.distance > 300 && roll > 0.7) return "barrier";
  if (state.distance > 200 && roll > 0.58) return "ramp";
  if (roll > 0.47) return "pothole";
  if (roll > 0.24) return "crate";
  return "cone";
}

function chooseFish(state: RunnerState): FishType {
  const roll = nextRandom(state);
  if (roll > 0.965) return "glowing-fish";
  if (roll > 0.84) return "golden-fish";
  return "fish";
}

function obstacleDimensions(type: ObstacleType): Pick<RunnerObstacle, "width" | "height"> {
  if (type === "cone") return { width: 48, height: 58 };
  if (type === "crate") return { width: 72, height: 75 };
  if (type === "pothole") return { width: 102, height: 25 };
  if (type === "barrier") return { width: 94, height: 88 };
  if (type === "ramp") return { width: 116, height: 54 };
  return { width: 112, height: 62 };
}

function applyPointsMultiplier(state: RunnerState, points: number) {
  return state.elapsed < state.doublePointsUntil ? points * 2 : points;
}

function nextRandom(state: RunnerState) {
  state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0;
  return state.seed / 4294967296;
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}
