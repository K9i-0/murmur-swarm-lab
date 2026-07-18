"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Boid = { x: number; y: number; vx: number; vy: number };
type Params = {
  population: number;
  separation: number;
  alignment: number;
  cohesion: number;
  perception: number;
  speed: number;
  noise: number;
  trails: boolean;
};

const PRESETS: Record<string, Params> = {
  Murmuration: {
    population: 320,
    separation: 1.35,
    alignment: 1.05,
    cohesion: 0.82,
    perception: 58,
    speed: 2.8,
    noise: 0.14,
    trails: true,
  },
  "Bait ball": {
    population: 420,
    separation: 0.92,
    alignment: 0.62,
    cohesion: 1.48,
    perception: 72,
    speed: 2.25,
    noise: 0.07,
    trails: true,
  },
  Migration: {
    population: 220,
    separation: 1.08,
    alignment: 1.7,
    cohesion: 0.38,
    perception: 84,
    speed: 3.5,
    noise: 0.05,
    trails: false,
  },
};

const INITIAL = PRESETS.Murmuration;

function makeBoid(width: number, height: number): Boid {
  const angle = Math.random() * Math.PI * 2;
  const radius = Math.min(width, height) * (0.08 + Math.random() * 0.33);
  return {
    x: width / 2 + Math.cos(angle) * radius,
    y: height / 2 + Math.sin(angle) * radius,
    vx: Math.cos(angle + Math.PI / 2) * (0.7 + Math.random()),
    vy: Math.sin(angle + Math.PI / 2) * (0.7 + Math.random()),
  };
}

function RangeControl({
  label,
  value,
  min,
  max,
  step,
  unit = "",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (value: number) => void;
}) {
  const progress = ((value - min) / (max - min)) * 100;
  return (
    <label className="range-control">
      <span className="range-label">
        <span>{label}</span>
        <output>
          {Number.isInteger(step) ? value : value.toFixed(2)}
          {unit}
        </output>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(event) => onChange(Number(event.target.value))}
        style={{ "--progress": `${progress}%` } as React.CSSProperties}
      />
    </label>
  );
}

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boidsRef = useRef<Boid[]>([]);
  const paramsRef = useRef<Params>(INITIAL);
  const dimensionsRef = useRef({ width: 900, height: 620 });
  const attractorRef = useRef({ x: 0, y: 0, active: false });
  const runningRef = useRef(true);
  const [params, setParams] = useState<Params>(INITIAL);
  const [activePreset, setActivePreset] = useState("Murmuration");
  const [running, setRunning] = useState(true);
  const [metrics, setMetrics] = useState({
    fps: 60,
    polarization: 82,
    cohesion: 74,
    neighbors: 12.4,
  });

  useEffect(() => {
    paramsRef.current = params;
  }, [params]);

  useEffect(() => {
    runningRef.current = running;
  }, [running]);

  const resetSimulation = useCallback(() => {
    const { width, height } = dimensionsRef.current;
    boidsRef.current = Array.from({ length: paramsRef.current.population }, () =>
      makeBoid(width, height),
    );
  }, []);

  useEffect(() => {
    const { width, height } = dimensionsRef.current;
    const boids = boidsRef.current;
    while (boids.length < params.population) boids.push(makeBoid(width, height));
    if (boids.length > params.population) boids.length = params.population;
  }, [params.population]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    let frameId = 0;
    let lastTime = performance.now();
    let lastMetrics = 0;
    let frameAverage = 60;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      dimensionsRef.current = { width: rect.width, height: rect.height };
      if (!boidsRef.current.length) resetSimulation();
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const animate = (time: number) => {
      const dt = Math.min((time - lastTime) / 16.67, 1.7);
      lastTime = time;
      const instantFps = 1000 / Math.max(1, time - (time - dt * 16.67));
      frameAverage = frameAverage * 0.92 + instantFps * 0.08;

      const { width, height } = dimensionsRef.current;
      const p = paramsRef.current;
      const boids = boidsRef.current;
      const fade = p.trails ? 0.16 : 0.92;
      context.fillStyle = `rgba(5, 15, 14, ${fade})`;
      context.fillRect(0, 0, width, height);

      context.strokeStyle = "rgba(170, 216, 192, 0.055)";
      context.lineWidth = 1;
      const grid = 48;
      context.beginPath();
      for (let x = grid; x < width; x += grid) {
        context.moveTo(x, 0);
        context.lineTo(x, height);
      }
      for (let y = grid; y < height; y += grid) {
        context.moveTo(0, y);
        context.lineTo(width, y);
      }
      context.stroke();

      let neighborTotal = 0;
      const perceptionSq = p.perception * p.perception;
      const separationSq = Math.max(18, p.perception * 0.34) ** 2;

      if (runningRef.current) {
        for (let i = 0; i < boids.length; i += 1) {
          const boid = boids[i];
          let alignX = 0;
          let alignY = 0;
          let centerX = 0;
          let centerY = 0;
          let repelX = 0;
          let repelY = 0;
          let count = 0;

          for (let j = 0; j < boids.length; j += 1) {
            if (i === j) continue;
            const other = boids[j];
            let dx = other.x - boid.x;
            let dy = other.y - boid.y;
            if (Math.abs(dx) > width / 2) dx -= Math.sign(dx) * width;
            if (Math.abs(dy) > height / 2) dy -= Math.sign(dy) * height;
            const distanceSq = dx * dx + dy * dy;
            if (distanceSq > 0 && distanceSq < perceptionSq) {
              alignX += other.vx;
              alignY += other.vy;
              centerX += dx;
              centerY += dy;
              count += 1;
              if (distanceSq < separationSq) {
                const force = 1 / Math.max(4, distanceSq);
                repelX -= dx * force;
                repelY -= dy * force;
              }
            }
          }

          neighborTotal += count;
          if (count > 0) {
            boid.vx +=
              ((alignX / count - boid.vx) * 0.018 * p.alignment +
                (centerX / count) * 0.00032 * p.cohesion +
                repelX * 0.66 * p.separation) *
              dt;
            boid.vy +=
              ((alignY / count - boid.vy) * 0.018 * p.alignment +
                (centerY / count) * 0.00032 * p.cohesion +
                repelY * 0.66 * p.separation) *
              dt;
          }

          const attractor = attractorRef.current;
          if (attractor.active) {
            const dx = attractor.x - boid.x;
            const dy = attractor.y - boid.y;
            const distance = Math.hypot(dx, dy) || 1;
            boid.vx += (dx / distance) * 0.055 * dt;
            boid.vy += (dy / distance) * 0.055 * dt;
          }

          const noiseAngle = Math.random() * Math.PI * 2;
          boid.vx += Math.cos(noiseAngle) * p.noise * 0.035 * dt;
          boid.vy += Math.sin(noiseAngle) * p.noise * 0.035 * dt;

          const velocity = Math.hypot(boid.vx, boid.vy) || 1;
          const minimumSpeed = p.speed * 0.48;
          const targetSpeed = Math.max(minimumSpeed, Math.min(p.speed, velocity));
          boid.vx = (boid.vx / velocity) * targetSpeed;
          boid.vy = (boid.vy / velocity) * targetSpeed;
          boid.x = (boid.x + boid.vx * dt + width) % width;
          boid.y = (boid.y + boid.vy * dt + height) % height;
        }
      }

      context.lineCap = "round";
      for (let i = 0; i < boids.length; i += 1) {
        const boid = boids[i];
        const speed = Math.hypot(boid.vx, boid.vy) || 1;
        const nx = boid.vx / speed;
        const ny = boid.vy / speed;
        const highlight = i % 31 === 0;
        context.strokeStyle = highlight
          ? "rgba(255, 122, 72, 0.95)"
          : "rgba(215, 241, 225, 0.78)";
        context.lineWidth = highlight ? 1.8 : 1.15;
        context.beginPath();
        context.moveTo(boid.x - nx * 4.5, boid.y - ny * 4.5);
        context.lineTo(boid.x + nx * 5.5, boid.y + ny * 5.5);
        context.stroke();
      }

      if (attractorRef.current.active) {
        const { x, y } = attractorRef.current;
        context.strokeStyle = "rgba(255, 122, 72, 0.72)";
        context.lineWidth = 1;
        context.beginPath();
        context.arc(x, y, 16 + Math.sin(time * 0.006) * 4, 0, Math.PI * 2);
        context.stroke();
        context.fillStyle = "rgba(255, 122, 72, 0.9)";
        context.fillRect(x - 1.5, y - 1.5, 3, 3);
      }

      if (time - lastMetrics > 400 && boids.length) {
        lastMetrics = time;
        let vectorX = 0;
        let vectorY = 0;
        let centerX = 0;
        let centerY = 0;
        boids.forEach((boid) => {
          const speed = Math.hypot(boid.vx, boid.vy) || 1;
          vectorX += boid.vx / speed;
          vectorY += boid.vy / speed;
          centerX += boid.x;
          centerY += boid.y;
        });
        centerX /= boids.length;
        centerY /= boids.length;
        const spread =
          boids.reduce(
            (sum, boid) => sum + Math.hypot(boid.x - centerX, boid.y - centerY),
            0,
          ) / boids.length;
        setMetrics({
          fps: Math.round(Math.min(99, frameAverage)),
          polarization: Math.round(
            (Math.hypot(vectorX, vectorY) / boids.length) * 100,
          ),
          cohesion: Math.round(
            Math.max(0, Math.min(100, 100 - (spread / Math.hypot(width, height)) * 125)),
          ),
          neighbors: neighborTotal / boids.length,
        });
      }

      frameId = requestAnimationFrame(animate);
    };

    frameId = requestAnimationFrame(animate);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frameId);
    };
  }, [resetSimulation]);

  const updateParam = <K extends keyof Params>(key: K, value: Params[K]) => {
    setActivePreset("Custom");
    setParams((current) => ({ ...current, [key]: value }));
  };

  const selectPreset = (name: string) => {
    const preset = PRESETS[name];
    setActivePreset(name);
    setParams(preset);
    paramsRef.current = preset;
    window.setTimeout(resetSimulation, 0);
  };

  const pointerPosition = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  return (
    <main className="lab-shell">
      <header className="topbar">
        <a className="brand" href="#simulation" aria-label="Murmur ホーム">
          <span className="brand-mark" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span>MURMUR</span>
        </a>
        <div className="lab-title">COLLECTIVE SYSTEMS LABORATORY</div>
        <div className="live-state">
          <span className="live-dot" /> LIVE / {metrics.fps} FPS
        </div>
      </header>

      <section className="workspace" id="simulation">
        <div className="stage-column">
          <div className="stage-heading">
            <div>
              <p className="eyebrow">FIELD EXPERIMENT 01</p>
              <h1>群れは、誰が<br />決めている？</h1>
            </div>
            <p className="intro">
              単純な局所ルールから立ち上がる、複雑な集団運動。
              パラメーターを動かして秩序の境界を観察する。
            </p>
          </div>

          <div className="canvas-frame">
            <canvas
              ref={canvasRef}
              aria-label="ボイド群れシミュレーション。ドラッグで群れを誘導できます。"
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                attractorRef.current = { ...pointerPosition(event), active: true };
              }}
              onPointerMove={(event) => {
                if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                  attractorRef.current = { ...pointerPosition(event), active: true };
                }
              }}
              onPointerUp={(event) => {
                attractorRef.current.active = false;
                event.currentTarget.releasePointerCapture(event.pointerId);
              }}
              onPointerCancel={() => {
                attractorRef.current.active = false;
              }}
            />
            <div className="canvas-label top-left">
              <span>SPECIMEN</span>
              <strong>BOIDS / A-01</strong>
            </div>
            <div className="canvas-label top-right">
              <span>POPULATION</span>
              <strong>{params.population.toString().padStart(3, "0")}</strong>
            </div>
            <div className="drag-hint">
              <span className="crosshair">＋</span>
              DRAG TO ATTRACT THE SWARM
            </div>
          </div>

          <div className="metric-strip" aria-label="シミュレーション指標">
            <div>
              <span>POLARIZATION</span>
              <strong>{metrics.polarization}<small>%</small></strong>
              <i style={{ width: `${metrics.polarization}%` }} />
            </div>
            <div>
              <span>COHESION</span>
              <strong>{metrics.cohesion}<small>%</small></strong>
              <i style={{ width: `${metrics.cohesion}%` }} />
            </div>
            <div>
              <span>AVG. NEIGHBORS</span>
              <strong>{metrics.neighbors.toFixed(1)}</strong>
              <i style={{ width: `${Math.min(100, metrics.neighbors * 4)}%` }} />
            </div>
          </div>
        </div>

        <aside className="control-panel" aria-label="シミュレーション設定">
          <div className="panel-header">
            <div>
              <p className="eyebrow">CONTROL DESK</p>
              <h2>行動パラメーター</h2>
            </div>
            <span className="experiment-id">#A01</span>
          </div>

          <div className="preset-block">
            <span className="section-label">BEHAVIOR PRESET</span>
            <div className="preset-grid">
              {Object.keys(PRESETS).map((name, index) => (
                <button
                  key={name}
                  type="button"
                  className={activePreset === name ? "active" : ""}
                  onClick={() => selectPreset(name)}
                >
                  <span>0{index + 1}</span>
                  {name}
                </button>
              ))}
            </div>
          </div>

          <div className="range-list">
            <RangeControl
              label="個体数 / Population"
              value={params.population}
              min={60}
              max={600}
              step={10}
              onChange={(value) => updateParam("population", value)}
            />
            <RangeControl
              label="分離 / Separation"
              value={params.separation}
              min={0}
              max={2.5}
              step={0.05}
              onChange={(value) => updateParam("separation", value)}
            />
            <RangeControl
              label="整列 / Alignment"
              value={params.alignment}
              min={0}
              max={2.5}
              step={0.05}
              onChange={(value) => updateParam("alignment", value)}
            />
            <RangeControl
              label="結合 / Cohesion"
              value={params.cohesion}
              min={0}
              max={2.5}
              step={0.05}
              onChange={(value) => updateParam("cohesion", value)}
            />
            <RangeControl
              label="知覚半径 / Perception"
              value={params.perception}
              min={24}
              max={120}
              step={2}
              unit="px"
              onChange={(value) => updateParam("perception", value)}
            />
            <RangeControl
              label="最大速度 / Max speed"
              value={params.speed}
              min={0.8}
              max={5}
              step={0.1}
              onChange={(value) => updateParam("speed", value)}
            />
            <RangeControl
              label="ゆらぎ / Noise"
              value={params.noise}
              min={0}
              max={0.5}
              step={0.01}
              onChange={(value) => updateParam("noise", value)}
            />
          </div>

          <div className="toggle-row">
            <div>
              <span>軌跡を表示</span>
              <small>Motion trails</small>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={params.trails}
              className={`switch ${params.trails ? "on" : ""}`}
              onClick={() => updateParam("trails", !params.trails)}
            >
              <span />
            </button>
          </div>

          <div className="action-row">
            <button
              className="primary-action"
              type="button"
              onClick={() => setRunning((value) => !value)}
            >
              <span aria-hidden="true">{running ? "Ⅱ" : "▶"}</span>
              {running ? "PAUSE" : "RESUME"}
            </button>
            <button
              className="secondary-action"
              type="button"
              onClick={resetSimulation}
              aria-label="シミュレーションをリセット"
            >
              ↻
            </button>
          </div>

          <p className="method-note">
            <span>METHOD</span>
            Reynolds&apos; Boids model / toroidal field / local perception
          </p>
        </aside>
      </section>

      <footer className="footer-note">
        <span>MURMUR © 2026</span>
        <p>LOCAL RULES → GLOBAL ORDER</p>
        <span>MODEL V1.4</span>
      </footer>
    </main>
  );
}
