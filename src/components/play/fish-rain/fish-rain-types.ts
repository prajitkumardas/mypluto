export type FishRainStatus = "ready" | "countdown" | "playing" | "paused" | "game-over";

export type FallingObjectType = "blue-fish" | "orange-fish" | "golden-fish" | "purple-hazard" | "red-hazard";

export type FallingObject = {
  id: number;
  type: FallingObjectType;
  x: number;
  y: number;
  size: number;
  velocityY: number;
  drift: number;
  phase: number;
};

export type FishRainReaction = "idle" | "catch" | "golden" | "damage" | "game-over" | "celebrate";

export type FishRainState = {
  seed: number;
  nextObjectId: number;
  elapsed: number;
  score: number;
  lives: number;
  combo: number;
  longestCombo: number;
  fishCaught: number;
  catX: number;
  catVelocity: number;
  spawnTimer: number;
  invulnerableUntil: number;
  reaction: FishRainReaction;
  reactionUntil: number;
  objects: FallingObject[];
};

export type FishRainInput = {
  left: boolean;
  right: boolean;
  targetX: number | null;
};

export type FishRainEvent =
  | { type: "catch"; points: number; objectType: FallingObjectType; x: number; y: number }
  | { type: "miss" }
  | { type: "damage"; lives: number }
  | { type: "game-over" };

export type FishRainSnapshot = Pick<
  FishRainState,
  "catX" | "combo" | "elapsed" | "fishCaught" | "lives" | "longestCombo" | "score"
>;
