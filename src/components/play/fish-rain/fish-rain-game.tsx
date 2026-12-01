"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import Image from "next/image";
import {
  ArrowLeft,
  ArrowRight,
  CircleHelp,
  Crown,
  Fish,
  Hand,
  Heart,
  Maximize2,
  Minimize2,
  Pause,
  PawPrint,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PlutoButton } from "@/components/ui/pluto-button";
import { cn } from "@/lib/utils";
import { createFishRainState, FISH_RAIN_WORLD, getComboMultiplier, stepFishRain } from "./fish-rain-engine";
import { preloadFishRainAssets, renderFishRain } from "./fish-rain-renderer";
import type { FishRainEvent, FishRainInput, FishRainSnapshot, FishRainState, FishRainStatus } from "./fish-rain-types";
import styles from "./fish-rain-game.module.css";

const BEST_SCORE_KEY = "pluto-fish-rain-best-v1";
const SOUND_KEY = "pluto-fish-rain-sound-v1";
const EMPTY_INPUT: FishRainInput = { left: false, right: false, targetX: null };
const INITIAL_SNAPSHOT: FishRainSnapshot = {
  catX: FISH_RAIN_WORLD.width / 2,
  combo: 0,
  elapsed: 0,
  fishCaught: 0,
  lives: 3,
  longestCombo: 0,
  score: 0
};

type ScoreFeedback = { id: number; points: number; x: number; y: number; golden: boolean };

export function FishRainGame({ onChooseGame, onExit }: { onChooseGame: () => void; onExit: () => void }) {
  const shellRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<FishRainState>(createFishRainState(1));
  const inputRef = useRef<FishRainInput>({ ...EMPTY_INPUT });
  const animationFrameRef = useRef<number | null>(null);
  const previousTimeRef = useRef<number | null>(null);
  const lastUiUpdateRef = useRef(0);
  const activePointerRef = useRef<number | null>(null);
  const feedbackIdRef = useRef(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const bestScoreRef = useRef(0);
  const soundEnabledRef = useRef(false);
  const reducedMotionRef = useRef(false);

  const [status, setStatus] = useState<FishRainStatus>("ready");
  const [countdown, setCountdown] = useState(3);
  const [snapshot, setSnapshot] = useState<FishRainSnapshot>(INITIAL_SNAPSHOT);
  const [bestScore, setBestScore] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  const [restartConfirmationOpen, setRestartConfirmationOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("Fish Rain is ready.");
  const [feedback, setFeedback] = useState<ScoreFeedback[]>([]);
  const [newBest, setNewBest] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [activeDirection, setActiveDirection] = useState<"left" | "right" | null>(null);

  const playSound = useCallback((kind: "start" | "catch" | "golden" | "combo" | "damage" | "best" | "game-over" | "button") => {
    if (!soundEnabledRef.current) return;
    const AudioContextConstructor = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContextConstructor) return;
    const audioContext = audioContextRef.current ?? new AudioContextConstructor();
    audioContextRef.current = audioContext;
    if (audioContext.state === "suspended") void audioContext.resume();

    const frequencies = {
      start: [440, 660], catch: [520], golden: [660, 880], combo: [620, 760], damage: [150], best: [523, 659, 784], "game-over": [260, 190], button: [430]
    }[kind];
    frequencies.forEach((frequency, index) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const startsAt = audioContext.currentTime + index * 0.08;
      oscillator.type = kind === "damage" ? "sawtooth" : "sine";
      oscillator.frequency.setValueAtTime(frequency, startsAt);
      gain.gain.setValueAtTime(0.0001, startsAt);
      gain.gain.exponentialRampToValueAtTime(0.08, startsAt + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, startsAt + 0.13);
      oscillator.connect(gain).connect(audioContext.destination);
      oscillator.start(startsAt);
      oscillator.stop(startsAt + 0.14);
    });
  }, []);

  const finishGame = useCallback(() => {
    const finalScore = gameRef.current.score;
    const isNewBest = finalScore > bestScoreRef.current;
    if (isNewBest) {
      bestScoreRef.current = finalScore;
      setBestScore(finalScore);
      setNewBest(true);
      try {
        window.localStorage.setItem(BEST_SCORE_KEY, String(finalScore));
      } catch {
        // The score remains available for this session when storage is unavailable.
      }
      gameRef.current.reaction = "celebrate";
      playSound("best");
    } else {
      playSound("game-over");
    }
    setSnapshot(toSnapshot(gameRef.current));
    setStatus("game-over");
    setAnnouncement(`Game over. Final score ${finalScore}.`);
  }, [playSound]);

  const processEvents = useCallback((events: FishRainEvent[]) => {
    for (const event of events) {
      if (event.type === "catch") {
        playSound(event.objectType === "golden-fish" ? "golden" : "catch");
        const id = feedbackIdRef.current++;
        setFeedback((current) => [...current.slice(-4), { id, points: event.points, x: event.x, y: event.y, golden: event.objectType === "golden-fish" }]);
        window.setTimeout(() => setFeedback((current) => current.filter((item) => item.id !== id)), 650);
        if (gameRef.current.combo === 3 || gameRef.current.combo === 5 || gameRef.current.combo === 8) {
          setAnnouncement(`Combo times ${getComboMultiplier(gameRef.current.combo)}!`);
          playSound("combo");
        }
      }
      if (event.type === "damage") {
        playSound("damage");
        setAnnouncement(event.lives > 0 ? `Ouch! ${event.lives} ${event.lives === 1 ? "life" : "lives"} remaining.` : "No lives remaining.");
      }
      if (event.type === "game-over") finishGame();
    }
  }, [finishGame, playSound]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      reducedMotionRef.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const storedBest = readStoredScore();
      const storedSound = window.localStorage.getItem(SOUND_KEY) === "on";
      bestScoreRef.current = storedBest;
      soundEnabledRef.current = storedSound;
      setBestScore(storedBest);
      setSoundEnabled(storedSound);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    let active = true;
    void preloadFishRainAssets().then(() => {
      if (!active) return;
      const context = canvasRef.current?.getContext("2d");
      if (context) renderFishRain(context, gameRef.current, reducedMotionRef.current);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const updateFullscreen = () => setFullscreen(document.fullscreenElement === shellRef.current);
    document.addEventListener("fullscreenchange", updateFullscreen);
    return () => document.removeEventListener("fullscreenchange", updateFullscreen);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(bounds.width * pixelRatio));
      canvas.height = Math.max(1, Math.round(bounds.height * pixelRatio));
      const context = canvas.getContext("2d");
      context?.setTransform(canvas.width / FISH_RAIN_WORLD.width, 0, 0, canvas.height / FISH_RAIN_WORLD.height, 0, 0);
      if (context) renderFishRain(context, gameRef.current, reducedMotionRef.current);
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (context) renderFishRain(context, gameRef.current, reducedMotionRef.current);
  }, [snapshot, status]);

  useEffect(() => {
    if (status !== "countdown") return;
    const timer = window.setTimeout(() => {
      if (countdown > 1) {
        setCountdown((value) => value - 1);
        setAnnouncement(`${countdown - 1}.`);
        return;
      }
      setCountdown(0);
      setStatus("playing");
      setAnnouncement("Go! Catch the fish and avoid the spiky hazards.");
      playSound("start");
      shellRef.current?.focus();
    }, 700);
    return () => window.clearTimeout(timer);
  }, [countdown, playSound, status]);

  useEffect(() => {
    if (status !== "playing") return;

    const frame = (time: number) => {
      const previous = previousTimeRef.current ?? time;
      previousTimeRef.current = time;
      const events = stepFishRain(gameRef.current, inputRef.current, (time - previous) / 1000);
      processEvents(events);

      const context = canvasRef.current?.getContext("2d");
      if (context) renderFishRain(context, gameRef.current, reducedMotionRef.current);

      if (time - lastUiUpdateRef.current >= 90 || events.length > 0) {
        lastUiUpdateRef.current = time;
        setSnapshot(toSnapshot(gameRef.current));
      }

      if (gameRef.current.lives > 0) animationFrameRef.current = window.requestAnimationFrame(frame);
    };

    previousTimeRef.current = null;
    animationFrameRef.current = window.requestAnimationFrame(frame);
    return () => {
      if (animationFrameRef.current !== null) window.cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
      previousTimeRef.current = null;
    };
  }, [processEvents, status]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        inputRef.current = { ...EMPTY_INPUT };
        activePointerRef.current = null;
        setActiveDirection(null);
        setStatus((current) => current === "playing" ? "paused" : current);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  useEffect(() => {
    return () => {
      if (animationFrameRef.current !== null) window.cancelAnimationFrame(animationFrameRef.current);
      void audioContextRef.current?.close();
    };
  }, []);

  const resetInput = useCallback(() => {
    inputRef.current = { ...EMPTY_INPUT };
    activePointerRef.current = null;
    setActiveDirection(null);
  }, []);

  function startGame() {
    gameRef.current = createFishRainState();
    resetInput();
    setSnapshot(toSnapshot(gameRef.current));
    setFeedback([]);
    setNewBest(false);
    setRestartConfirmationOpen(false);
    setCountdown(3);
    setStatus("countdown");
    setAnnouncement("Get ready. Three.");
  }

  function togglePause() {
    resetInput();
    setStatus((current) => {
      if (current === "playing") {
        setAnnouncement("Game paused.");
        window.setTimeout(() => shellRef.current?.focus(), 0);
        return "paused";
      }
      if (current === "paused") {
        setAnnouncement("Game resumed.");
        window.setTimeout(() => shellRef.current?.focus(), 0);
        return "playing";
      }
      return current;
    });
  }

  function toggleSound() {
    const next = !soundEnabledRef.current;
    soundEnabledRef.current = next;
    setSoundEnabled(next);
    try {
      window.localStorage.setItem(SOUND_KEY, next ? "on" : "off");
    } catch {
      // Sound still toggles for this session when storage is unavailable.
    }
    if (next) playSound("button");
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await shellRef.current?.requestFullscreen();
      setAnnouncement(document.fullscreenElement ? "Fullscreen mode on." : "Fullscreen mode off.");
    } catch {
      setAnnouncement("Fullscreen is not available in this browser.");
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape" && (status === "playing" || status === "paused")) {
      event.preventDefault();
      togglePause();
      return;
    }
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("button, a, input, select, textarea")) return;
    if (status !== "playing") return;
    if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a") {
      event.preventDefault();
      inputRef.current.targetX = null;
      inputRef.current.left = true;
      setActiveDirection("left");
    }
    if (event.key === "ArrowRight" || event.key.toLowerCase() === "d") {
      event.preventDefault();
      inputRef.current.targetX = null;
      inputRef.current.right = true;
      setActiveDirection("right");
    }
  }

  function handleKeyUp(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a") { inputRef.current.left = false; setActiveDirection(inputRef.current.right ? "right" : null); }
    if (event.key === "ArrowRight" || event.key.toLowerCase() === "d") { inputRef.current.right = false; setActiveDirection(inputRef.current.left ? "left" : null); }
  }

  function moveToPointer(event: PointerEvent<HTMLCanvasElement>) {
    if (status !== "playing") return;
    if (event.pointerType !== "mouse" && activePointerRef.current !== event.pointerId) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    inputRef.current.targetX = (event.clientX - bounds.left) / bounds.width * FISH_RAIN_WORLD.width;
  }

  function beginPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (status !== "playing") return;
    activePointerRef.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    moveToPointer(event);
  }

  function endPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (activePointerRef.current === event.pointerId) activePointerRef.current = null;
    if (event.pointerType !== "mouse") inputRef.current.targetX = null;
  }

  function beginButtonMove(direction: "left" | "right", event: PointerEvent<HTMLButtonElement>) {
    if (status !== "playing") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    inputRef.current.targetX = null;
    inputRef.current[direction] = true;
    setActiveDirection(direction);
  }

  function endButtonMove(direction: "left" | "right") {
    inputRef.current[direction] = false;
    setActiveDirection(inputRef.current.left ? "left" : inputRef.current.right ? "right" : null);
  }

  const scoreLabel = snapshot.combo >= 3 ? `Combo ×${getComboMultiplier(snapshot.combo)}` : "Combo ×1";

  return (
    <section
      aria-labelledby="fish-rain-title"
      className={styles.shell}
      data-fish-rain-status={status}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      ref={shellRef}
      tabIndex={-1}
    >
      <header className={styles.header}>
        <Button className={styles.backButton} onClick={onExit} variant="ghost"><ArrowLeft aria-hidden="true" /> Exit game</Button>
        <div className={styles.titleBlock}>
          <span className={styles.titleFish} aria-hidden="true"><Fish /></span>
          <h1 id="fish-rain-title">Fish Rain</h1>
          <span className={styles.titlePaw} aria-hidden="true"><PawPrint /></span>
        </div>
        <div className={styles.headerActions}>
          <button aria-label={soundEnabled ? "Mute Fish Rain sounds" : "Turn on Fish Rain sounds"} className={styles.iconButton} onClick={toggleSound} type="button">{soundEnabled ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}</button>
          <button aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"} className={styles.iconButton} onClick={() => void toggleFullscreen()} type="button">{fullscreen ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}</button>
        </div>
      </header>

      <div className={styles.gameFrame}>
        <div className={styles.hud} aria-label="Fish Rain game status">
          <button aria-label={status === "paused" ? "Resume game" : "Pause game"} className={styles.pauseButton} disabled={status !== "playing" && status !== "paused"} onClick={togglePause} type="button">
            {status === "paused" ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}<span>{status === "paused" ? "Resume" : "Pause"}</span>
          </button>
          <div className={styles.scoreStat}><Trophy aria-hidden="true" /><div><span>Score</span><strong data-fish-rain-score>{snapshot.score.toLocaleString()}</strong></div></div>
          <div className={styles.bestStat}><Crown aria-hidden="true" /><div><span>Best</span><strong>{Math.max(bestScore, snapshot.score).toLocaleString()}</strong></div></div>
          <div aria-label={`${snapshot.lives} lives remaining`} className={styles.lives}>
            {[0, 1, 2].map((life) => <Heart aria-hidden="true" className={life < snapshot.lives ? styles.heartActive : styles.heartLost} fill="currentColor" key={life} />)}
          </div>
        </div>

        <div className={styles.scene}>
          <canvas
            aria-label="Fish Rain play area. Move Kitty to catch fish and avoid spiky hazards."
            className={styles.canvas}
            data-fish-rain-cat-x={Math.round(snapshot.catX)}
            onPointerCancel={endPointerMove}
            onPointerDown={beginPointerMove}
            onPointerMove={moveToPointer}
            onPointerUp={endPointerMove}
            ref={canvasRef}
            role="img"
          />

          <div className={styles.comboPill} data-active={snapshot.combo >= 3}>{scoreLabel}</div>
          {feedback.map((item) => (
            <span
              className={cn(styles.scoreFeedback, item.golden && styles.scoreFeedbackGolden)}
              key={item.id}
              style={{ left: `${item.x / FISH_RAIN_WORLD.width * 100}%`, top: `${item.y / FISH_RAIN_WORLD.height * 100}%` }}
            >+{item.points}</span>
          ))}

          {status === "ready" ? (
            <div className={styles.screenOverlay}>
              <div className={styles.welcomeCard}>
                <span className={styles.welcomeIcon}><Fish aria-hidden="true" /></span>
                <p className={styles.eyebrow}>Kitty&apos;s Catch</p>
                <h2>It&apos;s raining fish!</h2>
                <p>Help Kitty catch colorful fish, dodge the spiky troublemakers, and beat your best score.</p>
                <div className={styles.bestWelcome}><Trophy aria-hidden="true" /><span>Best score</span><strong>{bestScore.toLocaleString()}</strong></div>
                <PlutoButton onClick={startGame} showArrow size="lg" variant="primary">Let&apos;s Play!</PlutoButton>
                <button className={styles.textButton} onClick={() => setInstructionsOpen(true)} type="button"><CircleHelp aria-hidden="true" /> How to Play</button>
              </div>
            </div>
          ) : null}

          {status === "countdown" ? (
            <div aria-live="assertive" className={styles.countdownOverlay}><span key={countdown}>{countdown || "Go!"}</span></div>
          ) : null}

          {status === "paused" ? (
            <div className={styles.screenOverlay}>
              <div className={styles.pauseCard} role="dialog" aria-modal="true" aria-labelledby="fish-rain-pause-title">
                <span className={styles.pauseIcon}><Pause aria-hidden="true" /></span>
                <h2 id="fish-rain-pause-title">Game Paused</h2>
                <p>Take a little break. Kitty is waiting!</p>
                <PlutoButton onClick={togglePause} showArrow variant="primary"><Play aria-hidden="true" /> Resume Game</PlutoButton>
                <div className={styles.pauseActions}>
                  <Button onClick={() => setRestartConfirmationOpen(true)} variant="outline"><RotateCcw aria-hidden="true" /> Restart Game</Button>
                  <Button onClick={onExit} variant="outline"><ArrowLeft aria-hidden="true" /> Exit Game</Button>
                </div>
              </div>
            </div>
          ) : null}

          {status === "game-over" ? (
            <div className={styles.screenOverlay}>
              {newBest ? <div aria-hidden="true" className={styles.confetti}>{Array.from({ length: 18 }, (_, index) => <i key={index} />)}</div> : null}
              <div className={styles.gameOverCard} role="dialog" aria-modal="true" aria-labelledby="fish-rain-game-over-title">
                <Image alt="" aria-hidden="true" className={styles.resultKitty} height={200} src="/images/play/fish-rain/character/kitty-basket.webp" width={300} />
                {newBest ? <p className={styles.newBest}><Sparkles aria-hidden="true" /> New Best Score!</p> : null}
                <h2 id="fish-rain-game-over-title">Game Over!</h2>
                <p>Kitty caught a lot of fish! Ready for another round?</p>
                <dl className={styles.results}>
                  <div><dt>Final score</dt><dd>{snapshot.score.toLocaleString()}</dd></div>
                  <div><dt>Best score</dt><dd>{Math.max(bestScore, snapshot.score).toLocaleString()}</dd></div>
                  <div><dt>Fish caught</dt><dd>{snapshot.fishCaught}</dd></div>
                  <div><dt>Longest combo</dt><dd>{snapshot.longestCombo}</dd></div>
                  <div><dt>Survival time</dt><dd>{formatTime(snapshot.elapsed)}</dd></div>
                </dl>
                <div className={styles.resultActions}>
                  <PlutoButton onClick={startGame} showArrow variant="primary"><RefreshCw aria-hidden="true" /> Play Again</PlutoButton>
                  <Button onClick={onChooseGame} variant="ghost">Back to Playroom</Button>
                </div>
              </div>
            </div>
          ) : null}

          {restartConfirmationOpen ? (
            <div className={styles.confirmOverlay} role="alertdialog" aria-modal="true" aria-labelledby="fish-rain-restart-title">
              <div>
                <h2 id="fish-rain-restart-title">Restart this round?</h2>
                <p>Your current score and combo will be lost.</p>
                <div><Button onClick={() => setRestartConfirmationOpen(false)} variant="ghost">Keep playing</Button><PlutoButton onClick={startGame} variant="primary">Restart</PlutoButton></div>
              </div>
            </div>
          ) : null}

          {instructionsOpen ? (
            <div className={styles.instructionsOverlay} role="dialog" aria-modal="true" aria-labelledby="fish-rain-instructions-title">
              <div className={styles.instructionsCard} data-pluto-modal-scroll="true">
                <button aria-label="Close How to Play" className={styles.closeButton} onClick={() => setInstructionsOpen(false)} type="button"><X aria-hidden="true" /></button>
                <p className={styles.eyebrow}>Fish Rain</p>
                <h2 id="fish-rain-instructions-title">How to Play</h2>
                <ol>
                  <li><span>1</span>Move Kitty left or right.</li>
                  <li><span>2</span>Catch colorful fish in the basket.</li>
                  <li><span>3</span>Golden fish give bonus points.</li>
                  <li><span>4</span>Avoid the clearly spiky hazards.</li>
                  <li><span>5</span>Keep catching fish to build combos.</li>
                  <li><span>6</span>Survive as long as possible!</li>
                </ol>
                <div className={styles.controlHelp}><strong>Mobile</strong><span>Drag Kitty or hold the arrow buttons.</span><strong>Desktop</strong><span>Use ←/→, A/D, or move your mouse in the play area.</span></div>
                <PlutoButton onClick={() => setInstructionsOpen(false)} variant="primary">Got it</PlutoButton>
              </div>
            </div>
          ) : null}
        </div>

        <div className={styles.controls} aria-label="Kitty movement controls">
          <button
            aria-label="Move Kitty left"
            data-active={activeDirection === "left"}
            disabled={status !== "playing"}
            onLostPointerCapture={() => endButtonMove("left")}
            onPointerCancel={() => endButtonMove("left")}
            onPointerDown={(event) => beginButtonMove("left", event)}
            onPointerUp={() => endButtonMove("left")}
            type="button"
          ><ArrowLeft aria-hidden="true" /><span>Left</span></button>
          <p><Hand aria-hidden="true" /><span className={styles.instructionDesktop}>Drag Kitty or Use Arrows (← →)</span><span className={styles.instructionMobile}>Drag Kitty or Hold to Move</span></p>
          <button
            aria-label="Move Kitty right"
            data-active={activeDirection === "right"}
            disabled={status !== "playing"}
            onLostPointerCapture={() => endButtonMove("right")}
            onPointerCancel={() => endButtonMove("right")}
            onPointerDown={(event) => beginButtonMove("right", event)}
            onPointerUp={() => endButtonMove("right")}
            type="button"
          ><span>Right</span><ArrowRight aria-hidden="true" /></button>
        </div>
      </div>

      <p aria-live="polite" className="sr-only">{announcement}</p>
    </section>
  );
}

function toSnapshot(state: FishRainState): FishRainSnapshot {
  return {
    catX: state.catX,
    combo: state.combo,
    elapsed: state.elapsed,
    fishCaught: state.fishCaught,
    lives: state.lives,
    longestCombo: state.longestCombo,
    score: state.score
  };
}

function readStoredScore() {
  try {
    const value = Number(window.localStorage.getItem(BEST_SCORE_KEY) ?? "0");
    return Number.isSafeInteger(value) && value >= 0 ? value : 0;
  } catch {
    return 0;
  }
}

function formatTime(totalSeconds: number) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}
