export type SkateboardKittyStatus = "ready" | "countdown" | "playing" | "paused" | "game-over";

export type TrickType = "kickflip" | "spin";
export type ObstacleType = "cone" | "crate" | "pothole" | "barrier" | "cart" | "ramp";
export type FishType = "fish" | "golden-fish" | "glowing-fish";
export type PowerUpType = "magnet" | "shield" | "double-points";

export type RunnerObstacle = {
  id: number;
  type: ObstacleType;
  x: number;
  width: number;
  height: number;
  velocity: number;
};

export type RunnerCollectible = {
  id: number;
  type: FishType;
  x: number;
  y: number;
  radius: number;
  phase: number;
};

export type RunnerPowerUp = {
  id: number;
  type: PowerUpType;
  x: number;
  y: number;
  radius: number;
  phase: number;
};

export type RunnerInput = {
  jumpHeld: boolean;
  jumpPressed: boolean;
  slide: boolean;
  trick: TrickType | null;
};

export type RunnerState = {
  seed: number;
  nextId: number;
  elapsed: number;
  distance: number;
  score: number;
  fishCollected: number;
  tricksCompleted: number;
  combo: number;
  bestCombo: number;
  speed: number;
  catY: number;
  catVelocityY: number;
  grounded: boolean;
  sliding: boolean;
  coyoteRemaining: number;
  jumpBufferRemaining: number;
  jumpHoldRemaining: number;
  queuedTrick: TrickType | null;
  activeTrick: TrickType | null;
  trickProgress: number;
  completedTricksThisJump: TrickType[];
  spawnedBasicJump: boolean;
  landingFlash: number;
  reaction: "idle" | "skate" | "collect" | "land" | "crash" | "celebrate";
  reactionUntil: number;
  obstacleTimer: number;
  collectibleTimer: number;
  powerUpTimer: number;
  shield: boolean;
  magnetUntil: number;
  doublePointsUntil: number;
  invulnerableUntil: number;
  obstacles: RunnerObstacle[];
  collectibles: RunnerCollectible[];
  powerUps: RunnerPowerUp[];
};

export type RunnerEvent =
  | { type: "jump" }
  | { type: "trick-start"; trick: TrickType }
  | { type: "trick"; trick: TrickType; points: number; combo: number }
  | { type: "landing"; perfect: boolean; points: number }
  | { type: "collect"; fish: FishType; points: number; x: number; y: number }
  | { type: "power-up"; powerUp: PowerUpType }
  | { type: "shield-hit" }
  | { type: "crash" }
  | { type: "environment"; name: "Sunset Street" | "Neon Night" };

export type RunnerSnapshot = Pick<
  RunnerState,
  | "score"
  | "distance"
  | "fishCollected"
  | "tricksCompleted"
  | "combo"
  | "bestCombo"
  | "shield"
  | "magnetUntil"
  | "doublePointsUntil"
  | "elapsed"
  | "activeTrick"
>;
