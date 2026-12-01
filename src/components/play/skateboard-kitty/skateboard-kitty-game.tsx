"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CircleHelp,
  Maximize2,
  Minimize2,
  Pause,
  PawPrint,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PlutoButton } from "@/components/ui/pluto-button";
import { readLocalRecord, writeLocalRecord } from "@/lib/local-persistence";
import { cn } from "@/lib/utils";
import { createRunnerState, getComboMultiplier, RUNNER_WORLD, stepRunner } from "./skateboard-kitty-engine";
import { preloadSkateboardKittyAssets, renderSkateboardKitty } from "./skateboard-kitty-renderer";
import type { RunnerEvent, RunnerInput, RunnerSnapshot, RunnerState, SkateboardKittyStatus, TrickType } from "./skateboard-kitty-types";
import styles from "./skateboard-kitty-game.module.css";

const PROFILE_KEY = "pluto-skateboard-kitty-profile";
const PROFILE_VERSION = 1;
const EMPTY_INPUT: RunnerInput = { jumpHeld: false, jumpPressed: false, slide: false, trick: null };
const INITIAL_SNAPSHOT: RunnerSnapshot = toSnapshot(createRunnerState(1));
type StoredProfile = { bestScore: number; soundEnabled: boolean; tutorialSeen: boolean };
type Feedback = { id: number; label: string; x: number; y: number; special: boolean };
type PointerStart = { id: number; x: number; y: number; time: number };

export function SkateboardKittyGame({ onChooseGame, onExit }: { onChooseGame: () => void; onExit: () => void }) {
  const shellRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<RunnerState>(createRunnerState(1));
  const inputRef = useRef<RunnerInput>({ ...EMPTY_INPUT });
  const animationFrameRef = useRef<number | null>(null);
  const previousTimeRef = useRef<number | null>(null);
  const lastUiUpdateRef = useRef(0);
  const activePointerRef = useRef<PointerStart | null>(null);
  const feedbackIdRef = useRef(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const bestScoreRef = useRef(0);
  const soundEnabledRef = useRef(false);
  const reducedMotionRef = useRef(false);
  const tutorialSeenRef = useRef(false);

  const [status, setStatus] = useState<SkateboardKittyStatus>("ready");
  const [countdown, setCountdown] = useState(3);
  const [snapshot, setSnapshot] = useState<RunnerSnapshot>(INITIAL_SNAPSHOT);
  const [bestScore, setBestScore] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  const [restartConfirmationOpen, setRestartConfirmationOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("Skateboard Kitty is ready.");
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [newBest, setNewBest] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  const saveProfile = useCallback((overrides: Partial<StoredProfile> = {}) => {
    writeLocalRecord<StoredProfile>(PROFILE_KEY, PROFILE_VERSION, {
      bestScore: bestScoreRef.current,
      soundEnabled: soundEnabledRef.current,
      tutorialSeen: tutorialSeenRef.current,
      ...overrides
    });
  }, []);

  const playSound = useCallback((kind: "start" | "jump" | "trick" | "land" | "fish" | "power" | "crash" | "best" | "button") => {
    if (!soundEnabledRef.current) return;
    const AudioContextConstructor = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContextConstructor) return;
    const audioContext = audioContextRef.current ?? new AudioContextConstructor();
    audioContextRef.current = audioContext;
    if (audioContext.state === "suspended") void audioContext.resume();
    const frequencies = {
      start: [392, 523], jump: [330, 440], trick: [520, 700], land: [210], fish: [620], power: [440, 660, 880], crash: [145, 105], best: [523, 659, 784, 1046], button: [420]
    }[kind];
    frequencies.forEach((frequency, index) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const startsAt = audioContext.currentTime + index * 0.06;
      oscillator.type = kind === "crash" ? "sawtooth" : kind === "land" ? "triangle" : "sine";
      oscillator.frequency.setValueAtTime(frequency, startsAt);
      gain.gain.setValueAtTime(0.0001, startsAt);
      gain.gain.exponentialRampToValueAtTime(kind === "crash" ? 0.07 : 0.055, startsAt + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, startsAt + 0.14);
      oscillator.connect(gain).connect(audioContext.destination);
      oscillator.start(startsAt);
      oscillator.stop(startsAt + 0.15);
    });
  }, []);

  const finishGame = useCallback(() => {
    const finalScore = gameRef.current.score;
    const isNewBest = finalScore > bestScoreRef.current;
    if (isNewBest) {
      bestScoreRef.current = finalScore;
      gameRef.current.reaction = "celebrate";
      setBestScore(finalScore);
      setNewBest(true);
      saveProfile({ bestScore: finalScore });
      playSound("best");
    }
    setSnapshot(toSnapshot(gameRef.current));
    setStatus("game-over");
    setAnnouncement(`${isNewBest ? "New record" : "Game over"}. Final score ${finalScore}.`);
  }, [playSound, saveProfile]);

  const addFeedback = useCallback((label: string, x: number, y: number, special = false) => {
    const id = feedbackIdRef.current++;
    setFeedback((current) => [...current.slice(-5), { id, label, x, y, special }]);
    window.setTimeout(() => setFeedback((current) => current.filter((item) => item.id !== id)), 760);
  }, []);

  const processEvents = useCallback((events: RunnerEvent[]) => {
    for (const event of events) {
      if (event.type === "jump") playSound("jump");
      if (event.type === "trick-start") playSound("trick");
      if (event.type === "trick") {
        const name = event.trick === "kickflip" ? "Kickflip" : "360 Spin";
        addFeedback(`${name} +${event.points}`, RUNNER_WORLD.catX, gameRef.current.catY - 150, event.combo >= 3);
        setAnnouncement(`${name}. Combo times ${getComboMultiplier(event.combo)}.`);
      }
      if (event.type === "landing") {
        if (event.perfect) { playSound("land"); addFeedback(`Perfect landing +${event.points}`, RUNNER_WORLD.catX, RUNNER_WORLD.groundY - 135, true); }
      }
      if (event.type === "collect") {
        playSound("fish");
        addFeedback(`+${event.points}`, event.x, event.y, event.fish !== "fish");
      }
      if (event.type === "power-up") {
        playSound("power");
        const label = event.powerUp === "double-points" ? "Double Points" : event.powerUp === "magnet" ? "Fish Magnet" : "Bubble Shield";
        setAnnouncement(`${label} activated.`);
        addFeedback(label, RUNNER_WORLD.catX + 70, gameRef.current.catY - 125, true);
      }
      if (event.type === "shield-hit") { playSound("power"); setAnnouncement("Bubble shield saved the run."); }
      if (event.type === "environment") setAnnouncement(`Welcome to ${event.name}.`);
      if (event.type === "crash") { playSound("crash"); finishGame(); }
    }
  }, [addFeedback, finishGame, playSound]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      reducedMotionRef.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const profile = readLocalRecord<StoredProfile>(PROFILE_KEY, PROFILE_VERSION);
      bestScoreRef.current = profile?.bestScore ?? 0;
      soundEnabledRef.current = profile?.soundEnabled ?? false;
      tutorialSeenRef.current = profile?.tutorialSeen ?? false;
      setBestScore(bestScoreRef.current);
      setSoundEnabled(soundEnabledRef.current);
      setInstructionsOpen(!tutorialSeenRef.current);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    let active = true;
    void preloadSkateboardKittyAssets().then(() => {
      if (!active) return;
      const context = canvasRef.current?.getContext("2d");
      if (context) renderSkateboardKitty(context, gameRef.current, reducedMotionRef.current);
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
      context?.setTransform(canvas.width / RUNNER_WORLD.width, 0, 0, canvas.height / RUNNER_WORLD.height, 0, 0);
      if (context) renderSkateboardKitty(context, gameRef.current, reducedMotionRef.current);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const context = canvasRef.current?.getContext("2d");
    if (context) renderSkateboardKitty(context, gameRef.current, reducedMotionRef.current);
  }, [snapshot, status]);

  useEffect(() => {
    if (status !== "countdown") return;
    const timer = window.setTimeout(() => {
      if (countdown > 1) { setCountdown((value) => value - 1); setAnnouncement(`${countdown - 1}.`); return; }
      setCountdown(0); setStatus("playing"); setAnnouncement("Go! Jump, trick, and collect fish."); playSound("start"); shellRef.current?.focus();
    }, 650);
    return () => window.clearTimeout(timer);
  }, [countdown, playSound, status]);

  useEffect(() => {
    if (status !== "playing") return;
    const frame = (time: number) => {
      const previous = previousTimeRef.current ?? time;
      previousTimeRef.current = time;
      const events = stepRunner(gameRef.current, inputRef.current, (time - previous) / 1000);
      processEvents(events);
      const context = canvasRef.current?.getContext("2d");
      if (context) renderSkateboardKitty(context, gameRef.current, reducedMotionRef.current);
      if (time - lastUiUpdateRef.current >= 80 || events.length > 0) { lastUiUpdateRef.current = time; setSnapshot(toSnapshot(gameRef.current)); }
      if (!events.some((event) => event.type === "crash")) animationFrameRef.current = window.requestAnimationFrame(frame);
    };
    previousTimeRef.current = null;
    animationFrameRef.current = window.requestAnimationFrame(frame);
    return () => { if (animationFrameRef.current !== null) window.cancelAnimationFrame(animationFrameRef.current); animationFrameRef.current = null; previousTimeRef.current = null; };
  }, [processEvents, status]);

  useEffect(() => {
    const handleVisibility = () => { if (document.hidden) setStatus((current) => current === "playing" ? "paused" : current); };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  useEffect(() => () => { if (animationFrameRef.current !== null) window.cancelAnimationFrame(animationFrameRef.current); void audioContextRef.current?.close(); }, []);

  function startGame() {
    gameRef.current = createRunnerState();
    inputRef.current = { ...EMPTY_INPUT };
    setSnapshot(toSnapshot(gameRef.current)); setFeedback([]); setNewBest(false); setRestartConfirmationOpen(false); setCountdown(3); setStatus("countdown"); setAnnouncement("Get ready. Three.");
  }

  function togglePause() {
    inputRef.current = { ...EMPTY_INPUT };
    setStatus((current) => { if (current === "playing") { setAnnouncement("Game paused."); return "paused"; } if (current === "paused") { setAnnouncement("Game resumed."); window.setTimeout(() => shellRef.current?.focus(), 0); return "playing"; } return current; });
  }

  function toggleSound() {
    const next = !soundEnabledRef.current; soundEnabledRef.current = next; setSoundEnabled(next); saveProfile({ soundEnabled: next }); if (next) playSound("button");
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

  function closeInstructions() {
    tutorialSeenRef.current = true; saveProfile({ tutorialSeen: true }); setInstructionsOpen(false); shellRef.current?.focus();
  }

  function triggerJump() { if (status !== "playing") return; inputRef.current.jumpPressed = true; inputRef.current.jumpHeld = true; }
  function triggerTrick(trick: TrickType) { if (status !== "playing") return; inputRef.current.trick = trick; }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("button, a, input, select, textarea") && event.key !== "Escape") return;
    const key = event.key.toLowerCase();
    if ((key === "escape" || key === "p") && (status === "playing" || status === "paused")) { event.preventDefault(); togglePause(); return; }
    if (key === "r" && status === "game-over") { event.preventDefault(); startGame(); return; }
    if (status !== "playing") return;
    if ((event.code === "Space" || event.key === "ArrowUp") && !event.repeat) { event.preventDefault(); triggerJump(); }
    if (event.key === "ArrowDown") { event.preventDefault(); inputRef.current.slide = true; }
    if (key === "x" && !event.repeat) triggerTrick("kickflip");
    if (key === "c" && !event.repeat) triggerTrick("spin");
  }

  function handleKeyUp(event: KeyboardEvent<HTMLElement>) {
    if (event.code === "Space" || event.key === "ArrowUp") inputRef.current.jumpHeld = false;
    if (event.key === "ArrowDown") inputRef.current.slide = false;
  }

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (status !== "playing" || activePointerRef.current) return;
    activePointerRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
    event.currentTarget.setPointerCapture(event.pointerId); triggerJump();
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const start = activePointerRef.current;
    if (!start || start.id !== event.pointerId) return;
    const deltaY = event.clientY - start.y;
    if (deltaY > 45) inputRef.current.slide = true;
  }

  function handlePointerEnd(event: PointerEvent<HTMLCanvasElement>) {
    const start = activePointerRef.current;
    if (!start || start.id !== event.pointerId) return;
    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    if (deltaY < -44 && Math.abs(deltaY) > Math.abs(deltaX)) triggerTrick("kickflip");
    else if (Math.abs(deltaX) > 48) triggerTrick("spin");
    inputRef.current.jumpHeld = false; inputRef.current.slide = false; activePointerRef.current = null;
  }

  const multiplier = getComboMultiplier(snapshot.combo);
  const profileBest = Math.max(bestScore, snapshot.score);
  const hasMagnet = snapshot.magnetUntil > snapshot.elapsed;
  const hasDouble = snapshot.doublePointsUntil > snapshot.elapsed;

  return (
    <section aria-labelledby="skateboard-kitty-title" className={styles.shell} data-skateboard-kitty-status={status} onKeyDown={handleKeyDown} onKeyUp={handleKeyUp} ref={shellRef} tabIndex={-1}>
      <header className={styles.header}>
        <Button className={styles.backButton} onClick={onExit} variant="ghost"><ArrowLeft aria-hidden="true" /> Exit game</Button>
        <div className={styles.titleBlock}><div className={styles.titleMark} aria-hidden="true"><PawPrint /></div><div><p>Pluto Playroom</p><h1 id="skateboard-kitty-title"><span>Skateboard</span> <em>Kitty</em></h1><small>Tiny Paws. Big Tricks.</small></div></div>
        <div className={styles.headerActions}>
          <button aria-label={soundEnabled ? "Mute Skateboard Kitty sounds" : "Turn on Skateboard Kitty sounds"} className={styles.iconButton} onClick={toggleSound} type="button">{soundEnabled ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}</button>
          <button aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"} className={styles.iconButton} onClick={() => void toggleFullscreen()} type="button">{fullscreen ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}</button>
        </div>
      </header>

      <div className={styles.gameFrame}>
        <div className={styles.hud} aria-label="Skateboard Kitty game status">
          <div className={styles.stat}><span>Score</span><strong>{snapshot.score.toLocaleString()}</strong><small>{Math.floor(snapshot.distance)} m</small></div>
          <div className={styles.hudCenter}>
            <div className={styles.centerStats}><span><PawPrint aria-hidden="true" />{snapshot.fishCollected}</span><strong data-active={snapshot.combo > 0}><Zap aria-hidden="true" />×{multiplier}</strong></div>
            <div className={styles.powerUps} aria-label="Active power-ups">{snapshot.shield ? <Shield aria-label="Bubble shield active" /> : null}{hasMagnet ? <span aria-label="Fish magnet active">M</span> : null}{hasDouble ? <span aria-label="Double points active">2×</span> : null}</div>
          </div>
          <button aria-label={status === "paused" ? "Resume game" : "Pause game"} className={styles.pauseButton} disabled={status !== "playing" && status !== "paused"} onClick={togglePause} type="button">{status === "paused" ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}<span>{status === "paused" ? "Resume" : "Pause"}</span></button>
        </div>

        <div className={styles.scene}>
          <canvas
            aria-label="Skateboard Kitty play area. Jump obstacles, collect fish, and perform tricks."
            className={styles.canvas}
            data-distance={Math.floor(snapshot.distance)}
            data-score={snapshot.score}
            onLostPointerCapture={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            ref={canvasRef}
            role="img"
          />
          {feedback.map((item) => <span className={cn(styles.feedback, item.special && styles.feedbackSpecial)} key={item.id} style={{ left: `${item.x / RUNNER_WORLD.width * 100}%`, top: `${item.y / RUNNER_WORLD.height * 100}%` }}>{item.label}</span>)}

          {status === "ready" ? (
            <div className={styles.screenOverlay}>
              <div className={styles.welcomeCard}>
                <div className={styles.welcomeIcon}><Sparkles aria-hidden="true" /></div><p className={styles.eyebrow}>Runner · Skill</p><h2>Tiny Paws. Big Tricks.</h2>
                <p>Skate through a living city, collect fish, and land huge tricks with Kitty.</p>
                <div className={styles.bestWelcome}><Trophy aria-hidden="true" /><span>Personal best</span><strong>{bestScore.toLocaleString()}</strong></div>
                <PlutoButton onClick={startGame} showArrow size="lg" variant="primary">Play Now</PlutoButton>
                <button className={styles.textButton} onClick={() => setInstructionsOpen(true)} type="button"><CircleHelp aria-hidden="true" /> How to Play</button>
              </div>
            </div>
          ) : null}
          {status === "countdown" ? <div className={styles.countdownOverlay}><span key={countdown}>{countdown}</span></div> : null}
          {status === "paused" ? (
            <div className={styles.screenOverlay}><div className={styles.pauseCard}><div className={styles.pauseIcon}>Zzz</div><h2>Game Paused</h2><p>Kitty is taking a quick cat nap. Your run is safe.</p><div className={styles.pauseActions}><PlutoButton onClick={togglePause} variant="primary"><Play aria-hidden="true" /> Resume</PlutoButton><Button onClick={() => setRestartConfirmationOpen(true)} variant="outline"><RotateCcw aria-hidden="true" /> Restart</Button><Button onClick={toggleSound} variant="ghost">{soundEnabled ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />} Sound {soundEnabled ? "On" : "Off"}</Button><Button onClick={onChooseGame} variant="ghost">Exit to Play</Button></div></div></div>
          ) : null}
          {status === "game-over" ? (
            <div className={styles.screenOverlay}>
              {newBest ? <div className={styles.confetti} aria-hidden="true">{Array.from({ length: 14 }, (_, index) => <i key={index} />)}</div> : null}
              <div className={styles.gameOverCard}><div className={styles.resultIcon}>{newBest ? <Trophy aria-hidden="true" /> : <Sparkles aria-hidden="true" />}</div>{newBest ? <p className={styles.newBest}><Trophy aria-hidden="true" /> New Personal Best!</p> : null}<h2>{newBest ? "Kitty Crushed It!" : "Wheels Up!"}</h2><p>{newBest ? "That run belongs in the highlight reel." : "One tumble, plenty of style. Ready to roll again?"}</p>
                <dl className={styles.results}><div><dt>Final score</dt><dd>{snapshot.score.toLocaleString()}</dd></div><div><dt>Distance</dt><dd>{Math.floor(snapshot.distance)} m</dd></div><div><dt>Fish</dt><dd>{snapshot.fishCollected}</dd></div><div><dt>Tricks</dt><dd>{snapshot.tricksCompleted}</dd></div><div><dt>Best combo</dt><dd>×{getComboMultiplier(snapshot.bestCombo)}</dd></div><div><dt>Personal best</dt><dd>{profileBest.toLocaleString()}</dd></div></dl>
                <div className={styles.resultActions}><PlutoButton onClick={startGame} showArrow variant="primary"><RefreshCw aria-hidden="true" /> Play Again</PlutoButton><Button onClick={onChooseGame} variant="ghost">Back to Play</Button></div>
              </div>
            </div>
          ) : null}
          {restartConfirmationOpen ? <div className={styles.confirmOverlay} role="alertdialog" aria-modal="true" aria-labelledby="kitty-restart-title"><div><h2 id="kitty-restart-title">Restart this run?</h2><p>Your current score and combo will be lost.</p><div><Button onClick={() => setRestartConfirmationOpen(false)} variant="ghost">Keep skating</Button><PlutoButton onClick={startGame} variant="primary">Restart</PlutoButton></div></div></div> : null}
          {instructionsOpen ? (
            <div className={styles.instructionsOverlay} role="dialog" aria-modal="true" aria-labelledby="kitty-instructions-title"><div className={styles.instructionsCard} data-pluto-modal-scroll="true"><button aria-label="Close How to Play" className={styles.closeButton} onClick={closeInstructions} type="button"><X aria-hidden="true" /></button><p className={styles.eyebrow}>Skateboard Kitty</p><h2 id="kitty-instructions-title">How to Play</h2><ol><li><span>1</span>Jump over cones, crates, carts, and potholes.</li><li><span>2</span>Hold jump to reach higher fish.</li><li><span>3</span>Use Kickflip and 360 while airborne.</li><li><span>4</span>Slide under high barriers.</li><li><span>5</span>Land tricks to build a score multiplier.</li><li><span>6</span>Grab power-ups and beat your best.</li></ol><div className={styles.controlHelp}><strong>Mobile</strong><span>Tap to jump; swipe up for Kickflip, sideways for 360, down to slide.</span><strong>Desktop</strong><span>Space/↑ jump · X Kickflip · C 360 · ↓ slide · P pause.</span></div><PlutoButton onClick={closeInstructions} variant="primary">Let&apos;s Roll!</PlutoButton></div></div>
          ) : null}
        </div>

        <div className={styles.controls} aria-label="Skateboard Kitty controls">
          <button disabled={status !== "playing"} onPointerDown={triggerJump} onPointerUp={() => { inputRef.current.jumpHeld = false; }} type="button"><span className={styles.controlIcon}><ArrowUp aria-hidden="true" /></span><span className={styles.controlCopy}><strong>Jump</strong><small>Hold for higher</small></span></button>
          <button data-active={snapshot.activeTrick === "kickflip"} disabled={status !== "playing"} onClick={() => triggerTrick("kickflip")} type="button"><span className={styles.controlIcon}><RotateCw aria-hidden="true" /></span><span className={styles.controlCopy}><strong>Kickflip</strong><small>X</small></span></button>
          <button data-active={snapshot.activeTrick === "spin"} disabled={status !== "playing"} onClick={() => triggerTrick("spin")} type="button"><span className={styles.controlIcon}><span className={styles.spinIcon} aria-hidden="true">360°</span></span><span className={styles.controlCopy}><strong>360</strong><small>C</small></span></button>
          <button disabled={status !== "playing"} onLostPointerCapture={() => { inputRef.current.slide = false; }} onPointerDown={() => { inputRef.current.slide = true; }} onPointerUp={() => { inputRef.current.slide = false; }} type="button"><span className={styles.controlIcon}><ArrowDown aria-hidden="true" /></span><span className={styles.controlCopy}><strong>Slide</strong><small>↓</small></span></button>
        </div>
      </div>
      <p aria-live="polite" className="sr-only">{announcement}</p>
    </section>
  );
}

function toSnapshot(state: RunnerState): RunnerSnapshot {
  return { score: state.score, distance: state.distance, fishCollected: state.fishCollected, tricksCompleted: state.tricksCompleted, combo: state.combo, bestCombo: state.bestCombo, shield: state.shield, magnetUntil: state.magnetUntil, doublePointsUntil: state.doublePointsUntil, elapsed: state.elapsed, activeTrick: state.activeTrick };
}
