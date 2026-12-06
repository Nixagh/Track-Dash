import React, { useEffect, useRef } from 'react';
import type { GameMode } from '../utils/leaderboard';
import { soundEngine } from '../utils/sound';
import { notifyFirstFrameReady } from '../utils/ytPlayables';

export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export interface LiveHudSnapshot {
  score: number;
  distance: number;
  combo: number;
  multiplier: number;
  hasShield: boolean;
  speedKmh: number;
}

export interface RunSummary {
  score: number;
  distance: number;
  bestCombo: number;
  cellsCollected: number;
  mode: GameMode;
}

interface GameCanvasProps {
  gameState: GameState;
  mode: GameMode;
  playerTint: string;
  onHudUpdate: (hud: LiveHudSnapshot) => void;
  onGameOver: (summary: RunSummary) => void;
  onTogglePause: () => void;
}

type ObstacleKind = 'low' | 'high' | 'solid';

interface Obstacle {
  id: number;
  lane: number;
  y: number;
  kind: ObstacleKind;
  passed: boolean;
}

interface Collectible {
  id: number;
  lane: number;
  y: number;
  kind: 'cell' | 'shield';
  collected: boolean;
  elevated: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface SwipeHint {
  dir: 'left' | 'right' | 'up' | 'down';
  x: number;
  y: number;
  life: number;
}

const LOGICAL_W = 420;
const LOGICAL_H = 740;
const TRACK_LEFT = 42;
const TRACK_W = LOGICAL_W - TRACK_LEFT * 2;
const LANE_W = TRACK_W / 3;
const PLAYER_Y = LOGICAL_H - 138;
const SWIPE_THRESHOLD = 24;

function laneCenterX(lane: number): number {
  return TRACK_LEFT + LANE_W * lane + LANE_W / 2;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({
  gameState,
  mode,
  playerTint,
  onHudUpdate,
  onGameOver,
  onTogglePause,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const gameStateRef = useRef<GameState>(gameState);
  const modeRef = useRef<GameMode>(mode);
  const tintRef = useRef<string>(playerTint);
  const onHudUpdateRef = useRef(onHudUpdate);
  const onGameOverRef = useRef(onGameOver);
  const onTogglePauseRef = useRef(onTogglePause);

  gameStateRef.current = gameState;
  modeRef.current = mode;
  tintRef.current = playerTint;
  onHudUpdateRef.current = onHudUpdate;
  onGameOverRef.current = onGameOver;
  onTogglePauseRef.current = onTogglePause;

  // Mutable simulation state inside ref for 60fps loop
  const simRef = useRef({
    lane: 1,
    visualLane: 1,
    jumpTimer: 0,
    jumpDuration: 0.56,
    slideTimer: 0,
    slideDuration: 0.54,
    invulnTimer: 0,
    hasShield: false,
    score: 0,
    distance: 0,
    elapsedTime: 0,
    combo: 0,
    bestCombo: 0,
    cellsCollected: 0,
    speed: 360,
    trackScroll: 0,
    spawnTimer: 0.65,
    nextEntityId: 1,
    shakeTimer: 0,
    shakeDuration: 0.36,
    shakeIntensity: 0,
    hitStopTimer: 0,
    hitFlashTimer: 0,
    hitFlashColor: '#FF0033',
    impactX: 0,
    impactY: 0,
    impactRingTimer: 0,
    impactRingColor: '#FF0033',
    crashPending: false,
    crashDelayTimer: 0,
    hudSyncTimer: 0,
    obstacles: [] as Obstacle[],
    collectibles: [] as Collectible[],
    particles: [] as Particle[],
    swipeHints: [] as SwipeHint[],
  });

  // Pointer/swipe tracking
  const pointerRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    consumed: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    consumed: false,
  });

  const resetSimulation = (selectedMode: GameMode) => {
    const sim = simRef.current;
    sim.lane = 1;
    sim.visualLane = 1;
    sim.jumpTimer = 0;
    sim.slideTimer = 0;
    sim.invulnTimer = 0;
    sim.hasShield = false;
    sim.score = 0;
    sim.distance = 0;
    sim.elapsedTime = 0;
    sim.combo = 0;
    sim.bestCombo = 0;
    sim.cellsCollected = 0;
    sim.speed = selectedMode === 'turbo' ? 490 : 360;
    sim.trackScroll = 0;
    sim.spawnTimer = 0.55;
    sim.shakeTimer = 0;
    sim.shakeDuration = 0.36;
    sim.shakeIntensity = 0;
    sim.hitStopTimer = 0;
    sim.hitFlashTimer = 0;
    sim.impactRingTimer = 0;
    sim.crashPending = false;
    sim.crashDelayTimer = 0;
    sim.hudSyncTimer = 0;
    sim.obstacles = [];
    sim.collectibles = [];
    sim.particles = [];
    sim.swipeHints = [];

    onHudUpdateRef.current({
      score: 0,
      distance: 0,
      combo: 0,
      multiplier: 1,
      hasShield: false,
      speedKmh: Math.round(sim.speed * 0.22),
    });
  };

  // Detect transitions into PLAYING from TITLE_MENU or GAME_OVER
  const prevStateRef = useRef<GameState>(gameState);
  useEffect(() => {
    const prev = prevStateRef.current;
    prevStateRef.current = gameState;
    if (
      gameState === 'PLAYING' &&
      (prev === 'TITLE_MENU' || prev === 'GAME_OVER')
    ) {
      resetSimulation(mode);
    }
  }, [gameState, mode]);

  const spawnBurst = (x: number, y: number, color: string, count: number) => {
    const sim = simRef.current;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const spd = 70 + Math.random() * 140;
      sim.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 0.36 + Math.random() * 0.18,
        maxLife: 0.54,
        size: 3 + Math.random() * 3.5,
        color,
      });
    }
  };

  const triggerSwipeAction = (dir: 'left' | 'right' | 'up' | 'down') => {
    if (gameStateRef.current !== 'PLAYING') return;
    const sim = simRef.current;
    if (sim.crashPending || sim.hitStopTimer > 0) return;
    soundEngine.unlock();

    const px = laneCenterX(sim.visualLane);
    sim.swipeHints.push({
      dir,
      x: px,
      y: PLAYER_Y - 12,
      life: 0.22,
    });

    if (dir === 'left') {
      if (sim.lane > 0) {
        sim.lane -= 1;
        soundEngine.playSwipe();
      }
    } else if (dir === 'right') {
      if (sim.lane < 2) {
        sim.lane += 1;
        soundEngine.playSwipe();
      }
    } else if (dir === 'up') {
      if (sim.jumpTimer <= 0) {
        sim.slideTimer = 0;
        sim.jumpTimer = sim.jumpDuration;
        soundEngine.playJump();
        spawnBurst(px, PLAYER_Y + 18, '#E4E4E7', 6);
      }
    } else if (dir === 'down') {
      // Fast drop if airborne, then slide
      sim.jumpTimer = 0;
      sim.slideTimer = sim.slideDuration;
      soundEngine.playSlide();
      spawnBurst(px, PLAYER_Y + 20, '#F59E0B', 5);
    }
  };

  // Keyboard support for desktop testing & accessibility
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'arrowleft' || key === 'a') {
        e.preventDefault();
        triggerSwipeAction('left');
      } else if (key === 'arrowright' || key === 'd') {
        e.preventDefault();
        triggerSwipeAction('right');
      } else if (key === 'arrowup' || key === 'w' || key === ' ') {
        if (gameStateRef.current === 'PLAYING') {
          e.preventDefault();
          triggerSwipeAction('up');
        }
      } else if (key === 'arrowdown' || key === 's') {
        e.preventDefault();
        triggerSwipeAction('down');
      } else if (key === 'p' || key === 'escape') {
        if (
          gameStateRef.current === 'PLAYING' ||
          gameStateRef.current === 'PAUSED'
        ) {
          e.preventDefault();
          onTogglePauseRef.current();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Main 60fps Canvas Loop + ResizeObserver
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const rect = container.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const spawnWave = () => {
      const sim = simRef.current;
      const dist = sim.distance;
      const roll = Math.random();

      // Always keep at least 1 lane safely passable
      const solidCount =
        dist > 140 && roll < 0.34 ? 2 : roll < 0.72 ? 1 : 0;

      const lanes = [0, 1, 2];
      // Shuffle lanes
      for (let i = lanes.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
      }

      const usedLanes = new Set<number>();

      if (solidCount > 0) {
        for (let i = 0; i < solidCount; i++) {
          const lane = lanes[i];
          usedLanes.add(lane);
          const kindRoll = Math.random();
          const kind: ObstacleKind =
            kindRoll < 0.36 ? 'solid' : kindRoll < 0.68 ? 'low' : 'high';
          sim.obstacles.push({
            id: sim.nextEntityId++,
            lane,
            y: -60,
            kind,
            passed: false,
          });

          // Reward skillful jump/slide with bonus cell on low/high barriers
          if (kind === 'low' && Math.random() < 0.65) {
            sim.collectibles.push({
              id: sim.nextEntityId++,
              lane,
              y: -60,
              kind: 'cell',
              collected: false,
              elevated: true,
            });
          } else if (kind === 'high' && Math.random() < 0.65) {
            sim.collectibles.push({
              id: sim.nextEntityId++,
              lane,
              y: -60,
              kind: 'cell',
              collected: false,
              elevated: false,
            });
          }
        }
      } else {
        // Pick 1 or 2 lanes with jump/slide obstacles
        const lane = lanes[0];
        usedLanes.add(lane);
        const kind: ObstacleKind = Math.random() < 0.5 ? 'low' : 'high';
        sim.obstacles.push({
          id: sim.nextEntityId++,
          lane,
          y: -60,
          kind,
          passed: false,
        });
      }

      // Spawn a trail of cells or occasional shield in an open lane
      const openLane = lanes.find((l) => !usedLanes.has(l));
      if (openLane !== undefined) {
        if (!sim.hasShield && Math.random() < 0.085) {
          sim.collectibles.push({
            id: sim.nextEntityId++,
            lane: openLane,
            y: -75,
            kind: 'shield',
            collected: false,
            elevated: false,
          });
        } else if (Math.random() < 0.82) {
          const count = 2 + Math.floor(Math.random() * 2);
          for (let c = 0; c < count; c++) {
            sim.collectibles.push({
              id: sim.nextEntityId++,
              lane: openLane,
              y: -55 - c * 46,
              kind: 'cell',
              collected: false,
              elevated: false,
            });
          }
        }
      }
    };

    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      const sim = simRef.current;
      const state = gameStateRef.current;
      const isTurbo = modeRef.current === 'turbo';

      // Update impact VFX & screen shake timers regardless of hit-stop
      if (sim.shakeTimer > 0) sim.shakeTimer = Math.max(0, sim.shakeTimer - dt);
      if (sim.hitFlashTimer > 0) sim.hitFlashTimer = Math.max(0, sim.hitFlashTimer - dt);
      if (sim.impactRingTimer > 0) sim.impactRingTimer = Math.max(0, sim.impactRingTimer - dt);

      // Update simulation
      if (state === 'TITLE_MENU') {
        sim.trackScroll = (sim.trackScroll + 160 * dt) % 80;
      } else if (state === 'PLAYING') {
        if (sim.hitStopTimer > 0) {
          // Freeze-frame hit-stop: hold world & pod frozen at exact impact moment
          sim.hitStopTimer = Math.max(0, sim.hitStopTimer - dt);
        } else if (sim.crashPending) {
          // Slow-motion post-impact shatter before Game Over modal appears
          const slowDt = dt * 0.25;
          for (const p of sim.particles) {
            p.x += p.vx * slowDt;
            p.y += p.vy * slowDt;
            p.life -= slowDt;
          }
          sim.particles = sim.particles.filter((p) => p.life > 0);

          sim.crashDelayTimer -= dt;
          if (sim.crashDelayTimer <= 0) {
            sim.crashPending = false;
            onHudUpdateRef.current({
              score: Math.round(sim.score),
              distance: Math.round(sim.distance),
              combo: sim.combo,
              multiplier: Math.min(5, 1 + Math.floor(sim.combo / 5)),
              hasShield: false,
              speedKmh: Math.round(sim.speed * 0.22),
            });
            onGameOverRef.current({
              score: Math.round(sim.score),
              distance: Math.round(sim.distance),
              bestCombo: sim.bestCombo,
              cellsCollected: sim.cellsCollected,
              mode: modeRef.current,
            });
          }
        } else {
          // Gradual time-based + distance progressive speed ramp during the run
          sim.elapsedTime += dt;
          const baseSpeed = isTurbo ? 490 : 360;
          const maxSpeed = isTurbo ? 1020 : 860;
          const timeRampPerSec = isTurbo ? 13.5 : 9.5;
          const distRamp = isTurbo ? 0.14 : 0.1;
          sim.speed = Math.min(
            maxSpeed,
            baseSpeed + sim.elapsedTime * timeRampPerSec + sim.distance * distRamp
          );

          const moveDist = sim.speed * dt;
          sim.trackScroll = (sim.trackScroll + moveDist) % 80;
          sim.distance += moveDist * 0.055;

          const multiplier = Math.min(5, 1 + Math.floor(sim.combo / 5));
          const modeScoreFactor = isTurbo ? 1.5 : 1;
          sim.score += moveDist * 0.05 * multiplier * modeScoreFactor;

          // Smooth lane interpolation
          const laneDiff = sim.lane - sim.visualLane;
          sim.visualLane += laneDiff * Math.min(1, dt * 19);

          if (sim.jumpTimer > 0) sim.jumpTimer = Math.max(0, sim.jumpTimer - dt);
          if (sim.slideTimer > 0) sim.slideTimer = Math.max(0, sim.slideTimer - dt);
          if (sim.invulnTimer > 0) sim.invulnTimer = Math.max(0, sim.invulnTimer - dt);

          // Exhaust particles
          if (Math.random() < 0.65) {
            sim.particles.push({
              x: laneCenterX(sim.visualLane) + (Math.random() - 0.5) * 10,
              y: PLAYER_Y + 26,
              vx: (Math.random() - 0.5) * 24,
              vy: 90 + Math.random() * 60,
              life: 0.22,
              maxLife: 0.22,
              size: 2.5 + Math.random() * 2,
              color: sim.slideTimer > 0 ? '#F59E0B' : tintRef.current,
            });
          }

          // Spawn waves — cadence tightens smoothly as runner speed increases
          sim.spawnTimer -= dt;
          if (sim.spawnTimer <= 0) {
            spawnWave();
            const minInterval = isTurbo ? 0.46 : 0.58;
            const maxInterval = isTurbo ? 0.84 : 1.06;
            const speedFactor = (sim.speed - baseSpeed) / (maxSpeed - baseSpeed);
            const interval =
              maxInterval - speedFactor * (maxInterval - minInterval);
            sim.spawnTimer = interval + (Math.random() - 0.5) * 0.12;
          }

          const isAirborne = sim.jumpTimer > 0;
          const isSliding = sim.slideTimer > 0;

          // Move & check collectibles
          for (const item of sim.collectibles) {
            item.y += moveDist;
            if (item.collected) continue;

            const dx = Math.abs(laneCenterX(item.lane) - laneCenterX(sim.visualLane));
            const dy = Math.abs(item.y - PLAYER_Y);
            const heightMatch = item.elevated ? isAirborne || dy < 24 : true;

            if (dx < 34 && dy < 36 && heightMatch) {
              item.collected = true;
              if (item.kind === 'shield') {
                sim.hasShield = true;
                soundEngine.playShield();
                spawnBurst(laneCenterX(item.lane), item.y, '#10B981', 12);
              } else {
                sim.combo += 1;
                if (sim.combo > sim.bestCombo) sim.bestCombo = sim.combo;
                sim.cellsCollected += 1;
                const mult = Math.min(5, 1 + Math.floor(sim.combo / 5));
                sim.score += 25 * mult * (isTurbo ? 1.5 : 1);
                soundEngine.playPickup(sim.combo);
                spawnBurst(laneCenterX(item.lane), item.y, '#FBBF24', 8);
              }
            }
          }
          sim.collectibles = sim.collectibles.filter(
            (c) => !c.collected && c.y < LOGICAL_H + 80
          );

          // Move & check obstacles
          for (const obs of sim.obstacles) {
            obs.y += moveDist;

            if (!obs.passed && obs.y > PLAYER_Y + 34) {
              obs.passed = true;
            }

            if (sim.invulnTimer > 0) continue;

            const dx = Math.abs(laneCenterX(obs.lane) - laneCenterX(sim.visualLane));
            const dy = Math.abs(obs.y - PLAYER_Y);

            if (dx < 32 && dy < 26) {
              const dodgedByJump = obs.kind === 'low' && isAirborne;
              const dodgedBySlide = obs.kind === 'high' && isSliding;

              if (!dodgedByJump && !dodgedBySlide) {
                const hitX = laneCenterX(sim.visualLane);
                const hitY = PLAYER_Y;

                if (sim.hasShield) {
                  sim.hasShield = false;
                  sim.invulnTimer = 1.1;
                  sim.hitStopTimer = 0.095;
                  sim.shakeTimer = 0.28;
                  sim.shakeDuration = 0.28;
                  sim.shakeIntensity = 13;
                  sim.hitFlashTimer = 0.18;
                  sim.hitFlashColor = '#10B981';
                  sim.impactX = hitX;
                  sim.impactY = hitY;
                  sim.impactRingTimer = 0.28;
                  sim.impactRingColor = '#10B981';
                  obs.y = LOGICAL_H + 200; // shatter obstacle
                  soundEngine.playCrash();
                  spawnBurst(hitX, hitY, '#10B981', 18);
                } else {
                  sim.crashPending = true;
                  sim.hitStopTimer = 0.13;
                  sim.crashDelayTimer = 0.22;
                  sim.shakeTimer = 0.42;
                  sim.shakeDuration = 0.42;
                  sim.shakeIntensity = 19;
                  sim.hitFlashTimer = 0.24;
                  sim.hitFlashColor = '#FF0033';
                  sim.impactX = hitX;
                  sim.impactY = hitY;
                  sim.impactRingTimer = 0.36;
                  sim.impactRingColor = '#FF0033';
                  soundEngine.playCrash();
                  spawnBurst(hitX, hitY, '#FF0033', 26);
                  spawnBurst(hitX, hitY, '#FFFFFF', 10);
                  break;
                }
              }
            }
          }
          sim.obstacles = sim.obstacles.filter((o) => o.y < LOGICAL_H + 100);

          // Particles & hints
          for (const p of sim.particles) {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.life -= dt;
          }
          sim.particles = sim.particles.filter((p) => p.life > 0);

          for (const h of sim.swipeHints) {
            h.life -= dt;
          }
          sim.swipeHints = sim.swipeHints.filter((h) => h.life > 0);

          if (!sim.crashPending) {
            sim.hudSyncTimer += dt;
            if (sim.hudSyncTimer >= 0.06) {
              sim.hudSyncTimer = 0;
              onHudUpdateRef.current({
                score: Math.round(sim.score),
                distance: Math.round(sim.distance),
                combo: sim.combo,
                multiplier: Math.min(5, 1 + Math.floor(sim.combo / 5)),
                hasShield: sim.hasShield,
                speedKmh: Math.round(sim.speed * 0.22),
              });
            }
          }
        }
      }

      // Render Frame
      const cw = canvas.width;
      const ch = canvas.height;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cw, ch);

      // Fit logical 420x740 cleanly inside canvas preserving aspect ratio (cover track width nicely)
      const scale = Math.min(cw / LOGICAL_W, ch / LOGICAL_H);
      const offsetX = (cw - LOGICAL_W * scale) / 2;
      const offsetY = (ch - LOGICAL_H * scale) / 2;

      // Fill outer bleed background
      ctx.fillStyle = '#0B0B0E';
      ctx.fillRect(0, 0, cw, ch);

      ctx.translate(offsetX, offsetY);
      ctx.scale(scale, scale);

      if (sim.shakeTimer > 0 && sim.shakeDuration > 0) {
        const progress = sim.shakeTimer / sim.shakeDuration;
        const mag = progress * progress * sim.shakeIntensity;
        const jitterX = (Math.random() - 0.5) * 2 * mag;
        const jitterY = (Math.random() - 0.5) * 2 * mag;
        const tilt = ((Math.random() - 0.5) * 0.018) * progress;
        ctx.translate(LOGICAL_W / 2 + jitterX, LOGICAL_H / 2 + jitterY);
        ctx.rotate(tilt);
        ctx.translate(-LOGICAL_W / 2, -LOGICAL_H / 2);
      }

      // Arena surface
      ctx.fillStyle = '#121217';
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Track bed
      ctx.fillStyle = '#18181F';
      ctx.fillRect(TRACK_LEFT, 0, TRACK_W, LOGICAL_H);

      // Outer track rails
      ctx.fillStyle = '#272730';
      ctx.fillRect(TRACK_LEFT - 4, 0, 4, LOGICAL_H);
      ctx.fillRect(TRACK_LEFT + TRACK_W, 0, 4, LOGICAL_H);

      // Animated dashed lane dividers
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 2;
      ctx.setLineDash([28, 52]);
      ctx.lineDashOffset = -sim.trackScroll;
      for (let i = 1; i <= 2; i++) {
        const lx = TRACK_LEFT + LANE_W * i;
        ctx.beginPath();
        ctx.moveTo(lx, -80);
        ctx.lineTo(lx, LOGICAL_H + 80);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Side speed chevrons on rails
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      for (let y = (sim.trackScroll % 80) - 80; y < LOGICAL_H; y += 80) {
        ctx.fillRect(14, y, 12, 24);
        ctx.fillRect(LOGICAL_W - 26, y, 12, 24);
      }

      // Draw Collectibles
      for (const item of sim.collectibles) {
        const cx = laneCenterX(item.lane);
        const cy = item.y;
        const pulse = 1 + Math.sin(now * 0.008 + item.id) * 0.08;

        if (item.kind === 'cell') {
          // Ground shadow if elevated
          if (item.elevated) {
            ctx.fillStyle = 'rgba(0,0,0,0.45)';
            ctx.beginPath();
            ctx.ellipse(cx, cy + 16, 10, 4, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          const yDraw = item.elevated ? cy - 14 : cy;
          ctx.save();
          ctx.translate(cx, yDraw);
          ctx.scale(pulse, pulse);
          ctx.fillStyle = '#FBBF24';
          ctx.beginPath();
          ctx.moveTo(0, -13);
          ctx.lineTo(11, 0);
          ctx.lineTo(0, 13);
          ctx.lineTo(-11, 0);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#FEF3C7';
          ctx.beginPath();
          ctx.moveTo(0, -7);
          ctx.lineTo(5, 0);
          ctx.lineTo(0, 7);
          ctx.lineTo(-5, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else {
          // Shield hexagon
          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(pulse, pulse);
          ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
          ctx.beginPath();
          ctx.arc(0, 0, 19, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#10B981';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (Math.PI / 3) * i - Math.PI / 2;
            const px = Math.cos(a) * 13;
            const py = Math.sin(a) * 13;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
          ctx.fillStyle = '#34D399';
          ctx.beginPath();
          ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Draw Obstacles
      for (const obs of sim.obstacles) {
        const cx = laneCenterX(obs.lane);
        const cy = obs.y;
        const w = LANE_W - 22;

        if (obs.kind === 'low') {
          // Low Jumpable Barrier (Amber + Upward Chevron)
          ctx.fillStyle = '#D97706';
          ctx.beginPath();
          ctx.roundRect(cx - w / 2, cy - 12, w, 24, 6);
          ctx.fill();

          ctx.fillStyle = '#F59E0B';
          ctx.beginPath();
          ctx.roundRect(cx - w / 2, cy - 12, w, 10, [6, 6, 0, 0]);
          ctx.fill();

          // Upward chevron affordance (JUMP)
          ctx.strokeStyle = '#18181B';
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(cx - 8, cy + 4);
          ctx.lineTo(cx, cy - 4);
          ctx.lineTo(cx + 8, cy + 4);
          ctx.stroke();
        } else if (obs.kind === 'high') {
          // Overhead Slide Gate (Sky Blue + Downward Chevron + Floor Clearance Shadow)
          ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
          ctx.fillRect(cx - w / 2 + 6, cy + 2, w - 12, 10);

          // Side pillars
          ctx.fillStyle = '#3F3F46';
          ctx.fillRect(cx - w / 2, cy - 22, 6, 32);
          ctx.fillRect(cx + w / 2 - 6, cy - 22, 6, 32);

          // Overhead beam
          ctx.fillStyle = '#0284C7';
          ctx.beginPath();
          ctx.roundRect(cx - w / 2 - 2, cy - 26, w + 4, 22, 5);
          ctx.fill();

          ctx.fillStyle = '#38BDF8';
          ctx.fillRect(cx - w / 2 + 2, cy - 24, w - 4, 5);

          // Downward chevron affordance (SLIDE)
          ctx.strokeStyle = '#09090B';
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(cx - 8, cy - 18);
          ctx.lineTo(cx, cy - 10);
          ctx.lineTo(cx + 8, cy - 18);
          ctx.stroke();
        } else {
          // Solid Heavy Block (Crimson/Charcoal Dodge-Only Pylon)
          ctx.fillStyle = '#27272A';
          ctx.beginPath();
          ctx.roundRect(cx - w / 2, cy - 22, w, 44, 8);
          ctx.fill();

          ctx.strokeStyle = '#FF0033';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.roundRect(cx - w / 2 + 2, cy - 20, w - 4, 40, 7);
          ctx.stroke();

          // Cross hazard mark (DODGE)
          ctx.strokeStyle = '#FF0033';
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(cx - 9, cy - 9);
          ctx.lineTo(cx + 9, cy + 9);
          ctx.moveTo(cx + 9, cy - 9);
          ctx.lineTo(cx - 9, cy + 9);
          ctx.stroke();
        }
      }

      // Draw Particles
      for (const p of sim.particles) {
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Draw Player Hover Runner Pod
      const px = laneCenterX(sim.visualLane);
      const jumpProgress =
        sim.jumpTimer > 0 ? 1 - sim.jumpTimer / sim.jumpDuration : 0;
      const jumpArc =
        sim.jumpTimer > 0 ? Math.sin(jumpProgress * Math.PI) : 0;
      const isSliding = sim.slideTimer > 0;

      // Invulnerability blink
      const blinkHide =
        sim.invulnTimer > 0 && Math.floor(sim.invulnTimer * 18) % 2 === 0;

      // Ground shadow
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      const shadowScale = 1 - jumpArc * 0.35;
      ctx.beginPath();
      ctx.ellipse(
        px,
        PLAYER_Y + 22,
        20 * shadowScale,
        7 * shadowScale,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();

      if (!blinkHide) {
        ctx.save();
        ctx.translate(px, PLAYER_Y - jumpArc * 30);
        const podScale = 1 + jumpArc * 0.24;
        const scaleX = isSliding ? 1.15 : podScale;
        const scaleY = isSliding ? 0.68 : podScale;
        ctx.scale(scaleX, scaleY);

        // Shield aura
        if (sim.hasShield) {
          ctx.strokeStyle = 'rgba(16, 185, 129, 0.85)';
          ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, 32, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Aerodynamic Hover Pod wings
        ctx.fillStyle = tintRef.current;
        ctx.beginPath();
        ctx.moveTo(0, -24);
        ctx.lineTo(22, 12);
        ctx.lineTo(12, 20);
        ctx.lineTo(0, 14);
        ctx.lineTo(-12, 20);
        ctx.lineTo(-22, 12);
        ctx.closePath();
        ctx.fill();

        // Crisp white canopy & chevrons
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(0, -14);
        ctx.lineTo(8, 6);
        ctx.lineTo(0, 10);
        ctx.lineTo(-8, 6);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#18181B';
        ctx.beginPath();
        ctx.moveTo(0, -8);
        ctx.lineTo(4.5, 3);
        ctx.lineTo(-4.5, 3);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }

      // Draw Swipe Visual Trail Hints
      for (const hint of sim.swipeHints) {
        const a = Math.max(0, hint.life / 0.22);
        ctx.save();
        ctx.globalAlpha = a * 0.85;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.translate(hint.x, hint.y);
        if (hint.dir === 'left') {
          ctx.beginPath();
          ctx.moveTo(10, -8);
          ctx.lineTo(-6, 0);
          ctx.lineTo(10, 8);
          ctx.stroke();
        } else if (hint.dir === 'right') {
          ctx.beginPath();
          ctx.moveTo(-10, -8);
          ctx.lineTo(6, 0);
          ctx.lineTo(-10, 8);
          ctx.stroke();
        } else if (hint.dir === 'up') {
          ctx.beginPath();
          ctx.moveTo(-8, 8);
          ctx.lineTo(0, -8);
          ctx.lineTo(8, 8);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(-8, -8);
          ctx.lineTo(0, 8);
          ctx.lineTo(8, -8);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Draw expanding collision shockwave ring
      if (sim.impactRingTimer > 0) {
        const ringAlpha = Math.min(1, sim.impactRingTimer / 0.36);
        const radius = 16 + (1 - ringAlpha) * 76;
        ctx.save();
        ctx.globalAlpha = ringAlpha * 0.9;
        ctx.strokeStyle = sim.impactRingColor;
        ctx.lineWidth = 4 * ringAlpha + 1;
        ctx.beginPath();
        ctx.arc(sim.impactX, sim.impactY, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Brief impact screen flash
      if (sim.hitFlashTimer > 0) {
        const flashAlpha = Math.min(0.28, (sim.hitFlashTimer / 0.24) * 0.28);
        ctx.save();
        ctx.globalAlpha = flashAlpha;
        ctx.fillStyle = sim.hitFlashColor;
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        ctx.restore();
      }

      ctx.restore();
      notifyFirstFrameReady();
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (gameStateRef.current !== 'PLAYING') return;
    soundEngine.unlock();
    pointerRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      consumed: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if synthetic event
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = pointerRef.current;
    if (!p.active || p.consumed || p.pointerId !== e.pointerId) return;
    if (gameStateRef.current !== 'PLAYING') return;

    const dx = e.clientX - p.startX;
    const dy = e.clientY - p.startY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (Math.max(absX, absY) >= SWIPE_THRESHOLD) {
      p.consumed = true;
      if (absX >= absY) {
        triggerSwipeAction(dx < 0 ? 'left' : 'right');
      } else {
        triggerSwipeAction(dy < 0 ? 'up' : 'down');
      }
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerRef.current.pointerId === e.pointerId) {
      pointerRef.current.active = false;
      pointerRef.current.pointerId = null;
      pointerRef.current.consumed = false;
    }
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      className="touch-game-surface relative w-full h-full overflow-hidden bg-[#0B0B0E]"
      role="application"
      aria-label="Track Dash game arena. Swipe left, right, up, or down to steer."
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
};
