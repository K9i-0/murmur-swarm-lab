"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Boid = { x: number; y: number; vx: number; vy: number; phase: number };
type Tool = "food" | "predator" | "wind" | "shockwave";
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
    population: 280,
    separation: 1.35,
    alignment: 1.05,
    cohesion: 0.82,
    perception: 58,
    speed: 2.8,
    noise: 0.14,
    trails: true,
  },
  "Bait ball": {
    population: 380,
    separation: 0.92,
    alignment: 0.62,
    cohesion: 1.48,
    perception: 72,
    speed: 2.25,
    noise: 0.07,
    trails: true,
  },
  Migration: {
    population: 200,
    separation: 1.08,
    alignment: 1.7,
    cohesion: 0.38,
    perception: 84,
    speed: 3.5,
    noise: 0.05,
    trails: false,
  },
};

const TOOLS: Array<{ id: Tool; icon: string; label: string; hint: string }> = [
  { id: "food", icon: "●", label: "木の実", hint: "近づけて集合" },
  { id: "predator", icon: "▲", label: "タカ", hint: "急旋回して逃走" },
  { id: "wind", icon: "≋", label: "風", hint: "なぞった方向へ流す" },
  { id: "shockwave", icon: "◎", label: "衝撃波", hint: "クリックで散開" },
];

const MISSIONS: Array<{
  title: string;
  description: string;
  tool: Tool;
}> = [
  { title: "木の実に集合", description: "木の実の周りに70%集める", tool: "food" },
  { title: "タカだ！", description: "タカを飛ばして群れを分断する", tool: "predator" },
  { title: "編隊飛行", description: "風を使って整列度90%を目指す", tool: "wind" },
];

const INITIAL = PRESETS.Murmuration;

function clamp(value: number, minimum: number, maximum: number) {
  return Math.max(minimum, Math.min(maximum, value));
}

function makeBoid(width: number, height: number): Boid {
  const angle = Math.random() * Math.PI * 2;
  const radius = Math.min(width, height) * (0.08 + Math.random() * 0.33);
  return {
    x: width / 2 + Math.cos(angle) * radius,
    y: height / 2 + Math.sin(angle) * radius,
    vx: Math.cos(angle + Math.PI / 2) * (0.7 + Math.random()),
    vy: Math.sin(angle + Math.PI / 2) * (0.7 + Math.random()),
    phase: Math.random() * Math.PI * 2,
  };
}

function drawFlightField(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
) {
  const horizon = height * 0.84;
  const sky = context.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#061426");
  sky.addColorStop(0.48, "#082a53");
  sky.addColorStop(0.76, "#23467a");
  sky.addColorStop(0.9, "#b46f78");
  sky.addColorStop(1, "#071528");
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);

  context.save();
  for (let index = 0; index < 120; index += 1) {
    const x = (((index * 97) % 997) / 997) * width;
    const y = (((index * 53) % 389) / 389) * height * 0.73;
    const twinkle = Math.sin(time * 0.0012 + index * 1.7) * 0.05;
    context.fillStyle = `rgba(245, 216, 190, ${0.11 + (index % 5) * 0.035 + twinkle})`;
    context.fillRect(x, y, index % 17 === 0 ? 1.7 : 1, index % 17 === 0 ? 1.7 : 1);
  }

  context.strokeStyle = "rgba(146, 181, 217, 0.075)";
  context.lineWidth = 1;
  context.beginPath();
  for (let x = 48; x < width; x += 48) {
    context.moveTo(x, 0);
    context.lineTo(x, horizon);
  }
  for (let y = 48; y < horizon; y += 48) {
    context.moveTo(0, y);
    context.lineTo(width, y);
  }
  context.stroke();

  const radarX = width * 0.78;
  const radarY = height * 0.42;
  context.strokeStyle = "rgba(255, 153, 113, 0.11)";
  for (let radius = 46; radius < Math.min(width, height) * 0.44; radius += 52) {
    context.beginPath();
    context.arc(radarX, radarY, radius, 0, Math.PI * 2);
    context.stroke();
  }
  for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 6) {
    context.beginPath();
    context.moveTo(radarX, radarY);
    context.lineTo(
      radarX + Math.cos(angle) * Math.min(width, height) * 0.42,
      radarY + Math.sin(angle) * Math.min(width, height) * 0.42,
    );
    context.stroke();
  }

  context.fillStyle = "rgba(255, 211, 171, 0.9)";
  context.beginPath();
  context.arc(width * 0.9, height * 0.79, Math.max(7, width * 0.012), 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#9e6879";
  context.beginPath();
  context.arc(
    width * 0.9 - Math.max(4, width * 0.006),
    height * 0.79 - Math.max(3, width * 0.004),
    Math.max(7, width * 0.012),
    0,
    Math.PI * 2,
  );
  context.fill();

  const mountain = (base: number, amplitude: number, color: string, phase: number) => {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(0, height);
    context.lineTo(0, base);
    for (let x = 0; x <= width + 24; x += 24) {
      const y =
        base -
        Math.abs(Math.sin(x * 0.009 + phase)) * amplitude -
        Math.abs(Math.sin(x * 0.023 + phase * 2)) * amplitude * 0.38;
      context.lineTo(x, y);
    }
    context.lineTo(width, height);
    context.closePath();
    context.fill();
  };
  mountain(horizon + 12, height * 0.055, "rgba(22, 42, 76, 0.86)", 1.3);
  mountain(horizon + 25, height * 0.082, "rgba(6, 24, 48, 0.96)", 3.6);

  const water = context.createLinearGradient(0, horizon + 22, 0, height);
  water.addColorStop(0, "rgba(37, 62, 93, 0.45)");
  water.addColorStop(1, "rgba(5, 18, 35, 0.95)");
  context.fillStyle = water;
  context.fillRect(0, horizon + 25, width, height - horizon);
  context.strokeStyle = "rgba(244, 176, 148, 0.13)";
  for (let line = 0; line < 7; line += 1) {
    const y = horizon + 32 + line * 9;
    context.beginPath();
    context.moveTo(width * (0.35 + line * 0.015), y);
    context.lineTo(width * (0.67 - line * 0.012), y);
    context.stroke();
  }

  context.translate(58, height - 68);
  context.strokeStyle = "rgba(245, 216, 190, 0.48)";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(-22, 0);
  context.lineTo(22, 0);
  context.moveTo(0, -22);
  context.lineTo(0, 22);
  context.stroke();
  context.fillStyle = "rgba(245, 216, 190, 0.62)";
  context.font = "9px monospace";
  context.textAlign = "center";
  context.fillText("N", 0, -29);
  context.fillText("S", 0, 34);
  context.fillText("W", -30, 3);
  context.fillText("E", 30, 3);
  context.restore();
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
  const pointerRef = useRef({ x: 0, y: 0, dx: 0, dy: 0, active: false });
  const shockwavesRef = useRef<Array<{ x: number; y: number; radius: number; age: number }>>([]);
  const toolRef = useRef<Tool>("food");
  const runningRef = useRef(true);
  const [params, setParams] = useState<Params>(INITIAL);
  const [activePreset, setActivePreset] = useState("Murmuration");
  const [activeTool, setActiveTool] = useState<Tool>("food");
  const [running, setRunning] = useState(true);
  const [activeMission, setActiveMission] = useState(0);
  const [missionProgress, setMissionProgress] = useState(0);
  const [completedMissions, setCompletedMissions] = useState<number[]>([]);
  const [metrics, setMetrics] = useState({
    fps: 60,
    polarization: 82,
    cohesion: 74,
    neighbors: 12.4,
    gather: 0,
  });

  useEffect(() => {
    paramsRef.current = params;
  }, [params]);

  useEffect(() => {
    runningRef.current = running;
  }, [running]);

  useEffect(() => {
    toolRef.current = activeTool;
  }, [activeTool]);

  useEffect(() => {
    let candidate = 0;
    if (activeMission === 0 && activeTool === "food") {
      candidate = (metrics.gather / 70) * 100;
    } else if (activeMission === 1 && activeTool === "predator") {
      candidate = (72 - metrics.cohesion) * 2.85;
    } else if (activeMission === 2 && activeTool === "wind") {
      candidate = (metrics.polarization / 90) * 100;
    }
    const next = clamp(candidate, 0, 100);
    setMissionProgress((current) => Math.max(current, next));
    if (next >= 100) {
      setCompletedMissions((current) =>
        current.includes(activeMission) ? current : [...current, activeMission],
      );
    }
  }, [activeMission, activeTool, metrics]);

  const chooseTool = (tool: Tool) => {
    setActiveTool(tool);
    toolRef.current = tool;
    pointerRef.current.active = false;
  };

  const chooseMission = (index: number) => {
    setActiveMission(index);
    setMissionProgress(completedMissions.includes(index) ? 100 : 0);
    chooseTool(MISSIONS[index].tool);
  };

  const resetSimulation = useCallback(() => {
    const { width, height } = dimensionsRef.current;
    boidsRef.current = Array.from({ length: paramsRef.current.population }, () =>
      makeBoid(width, height),
    );
    shockwavesRef.current = [];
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
      const elapsed = Math.max(1, time - lastTime);
      const dt = Math.min(elapsed / 16.67, 1.7);
      lastTime = time;
      frameAverage = frameAverage * 0.92 + (1000 / elapsed) * 0.08;

      const { width, height } = dimensionsRef.current;
      const p = paramsRef.current;
      const boids = boidsRef.current;
      const pointer = pointerRef.current;
      drawFlightField(context, width, height, time);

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

          if (pointer.active) {
            const dx = pointer.x - boid.x;
            const dy = pointer.y - boid.y;
            const distance = Math.hypot(dx, dy) || 1;
            if (toolRef.current === "food") {
              const strength = clamp(1 - distance / 330, 0.08, 1);
              boid.vx += (dx / distance) * 0.12 * strength * dt;
              boid.vy += (dy / distance) * 0.12 * strength * dt;
            } else if (toolRef.current === "predator" && distance < 210) {
              const strength = (1 - distance / 210) ** 2;
              boid.vx -= (dx / distance) * 0.72 * strength * dt;
              boid.vy -= (dy / distance) * 0.72 * strength * dt;
            } else if (toolRef.current === "wind" && distance < 190) {
              const strength = 1 - distance / 190;
              boid.vx += pointer.dx * 0.025 * strength * dt;
              boid.vy += pointer.dy * 0.025 * strength * dt;
            }
          }

          shockwavesRef.current.forEach((wave) => {
            const dx = boid.x - wave.x;
            const dy = boid.y - wave.y;
            const distance = Math.hypot(dx, dy) || 1;
            const ringDistance = Math.abs(distance - wave.radius);
            if (ringDistance < 42) {
              const strength = (1 - ringDistance / 42) * (1 - wave.age / 60);
              boid.vx += (dx / distance) * 0.9 * strength * dt;
              boid.vy += (dy / distance) * 0.9 * strength * dt;
            }
          });

          const noiseAngle = Math.random() * Math.PI * 2;
          boid.vx += Math.cos(noiseAngle) * p.noise * 0.035 * dt;
          boid.vy += Math.sin(noiseAngle) * p.noise * 0.035 * dt;

          const velocity = Math.hypot(boid.vx, boid.vy) || 1;
          const minimumSpeed = p.speed * 0.48;
          const targetSpeed = Math.max(minimumSpeed, Math.min(p.speed * 1.45, velocity));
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
        const angle = Math.atan2(boid.vy, boid.vx);
        const highlight = i % 29 === 0;
        const wingSpan = 4.8 + Math.sin(time * 0.018 + boid.phase) * 2.2;
        context.save();
        context.translate(boid.x, boid.y);
        context.rotate(angle);
        context.strokeStyle = highlight
          ? "rgba(255, 148, 108, 0.62)"
          : p.trails
            ? "rgba(245, 216, 190, 0.3)"
            : "rgba(245, 216, 190, 0.12)";
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(p.trails ? -17 : -8, 0);
        context.lineTo(-5, 0);
        context.stroke();

        context.fillStyle = highlight
          ? "rgba(255, 148, 108, 0.92)"
          : "rgba(248, 221, 199, 0.82)";
        context.beginPath();
        context.moveTo(0.5, -0.5);
        context.quadraticCurveTo(-2, -2.3, -5.8, -wingSpan);
        context.quadraticCurveTo(-3.6, -1.1, -0.5, 0);
        context.quadraticCurveTo(-3.6, 1.1, -5.8, wingSpan);
        context.quadraticCurveTo(-2, 2.3, 0.5, 0.5);
        context.closePath();
        context.fill();

        context.fillStyle = highlight ? "#ff946c" : "#f8ddc7";
        context.beginPath();
        context.moveTo(5.2, 0);
        context.quadraticCurveTo(1.5, -2.1, -4.7, -1.35);
        context.lineTo(-6.8, -2.6);
        context.lineTo(-5.7, 0);
        context.lineTo(-6.8, 2.6);
        context.lineTo(-4.7, 1.35);
        context.quadraticCurveTo(1.5, 2.1, 5.2, 0);
        context.closePath();
        context.fill();

        context.fillStyle = "#ffb378";
        context.beginPath();
        context.moveTo(5.2, 0);
        context.lineTo(7.2, -0.9);
        context.lineTo(7.2, 0.9);
        context.closePath();
        context.fill();
        context.fillStyle = "#071528";
        context.beginPath();
        context.arc(2.5, -0.72, 0.48, 0, Math.PI * 2);
        context.fill();
        context.restore();
      }

      shockwavesRef.current.forEach((wave) => {
        wave.radius += 7 * dt;
        wave.age += dt;
        context.strokeStyle = `rgba(255, 121, 72, ${clamp(0.8 - wave.age / 70, 0, 0.8)})`;
        context.lineWidth = 1.5;
        context.beginPath();
        context.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
        context.stroke();
      });
      shockwavesRef.current = shockwavesRef.current.filter((wave) => wave.age < 60);

      if (pointer.active) {
        const { x, y } = pointer;
        context.save();
        context.translate(x, y);
        if (toolRef.current === "food") {
          context.strokeStyle = "rgba(255, 121, 72, 0.7)";
          context.lineWidth = 1;
          context.beginPath();
          context.arc(0, 0, 18 + Math.sin(time * 0.006) * 3, 0, Math.PI * 2);
          context.stroke();
          context.fillStyle = "#ff7948";
          context.beginPath();
          context.arc(0, 0, 5, 0, Math.PI * 2);
          context.fill();
          context.fillStyle = "#e7f2e9";
          context.beginPath();
          context.arc(-1.5, -1.2, 0.8, 0, Math.PI * 2);
          context.fill();
        } else if (toolRef.current === "predator") {
          context.strokeStyle = "rgba(255, 121, 72, 0.78)";
          context.lineWidth = 1.5;
          context.beginPath();
          context.arc(0, 0, 26 + Math.sin(time * 0.01) * 4, 0, Math.PI * 2);
          context.stroke();
          context.rotate(Math.atan2(pointer.dy, pointer.dx || 0.01));
          context.fillStyle = "#ff7948";
          context.beginPath();
          context.moveTo(11, 0);
          context.lineTo(2, -3);
          context.lineTo(-6, -12);
          context.lineTo(-5, -2.5);
          context.lineTo(-12, 0);
          context.lineTo(-5, 2.5);
          context.lineTo(-6, 12);
          context.lineTo(2, 3);
          context.closePath();
          context.fill();
          context.fillStyle = "#07110f";
          context.beginPath();
          context.arc(4, -1.2, 1, 0, Math.PI * 2);
          context.fill();
        } else if (toolRef.current === "wind") {
          context.strokeStyle = "rgba(171, 225, 201, 0.82)";
          context.lineWidth = 1.4;
          for (let offset = -9; offset <= 9; offset += 9) {
            context.beginPath();
            context.moveTo(-18, offset);
            context.quadraticCurveTo(0, offset - 4, 18, offset);
            context.stroke();
          }
        } else {
          context.strokeStyle = "rgba(255, 121, 72, 0.8)";
          context.lineWidth = 1;
          context.beginPath();
          context.arc(0, 0, 14, 0, Math.PI * 2);
          context.arc(0, 0, 5, 0, Math.PI * 2);
          context.stroke();
        }
        context.restore();
      }

      pointer.dx *= 0.88;
      pointer.dy *= 0.88;

      if (time - lastMetrics > 400 && boids.length) {
        lastMetrics = time;
        let vectorX = 0;
        let vectorY = 0;
        let centerX = 0;
        let centerY = 0;
        let gathered = 0;
        boids.forEach((boid) => {
          const speed = Math.hypot(boid.vx, boid.vy) || 1;
          vectorX += boid.vx / speed;
          vectorY += boid.vy / speed;
          centerX += boid.x;
          centerY += boid.y;
          if (
            pointer.active &&
            toolRef.current === "food" &&
            Math.hypot(boid.x - pointer.x, boid.y - pointer.y) < 120
          ) {
            gathered += 1;
          }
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
          polarization: Math.round((Math.hypot(vectorX, vectorY) / boids.length) * 100),
          cohesion: Math.round(
            clamp(100 - (spread / Math.hypot(width, height)) * 125, 0, 100),
          ),
          neighbors: neighborTotal / boids.length,
          gather: (gathered / boids.length) * 100,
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

  const activeToolData = TOOLS.find((tool) => tool.id === activeTool) ?? TOOLS[0];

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
        <div className="lab-title">COLLECTIVE FLIGHT LABORATORY</div>
        <div className="live-state">
          <span className="live-dot" /> LIVE / {metrics.fps} FPS
        </div>
      </header>

      <section className="workspace" id="simulation">
        <div className="stage-column">
          <div className="stage-heading">
            <div>
              <p className="eyebrow">FIELD EXPERIMENT 03 / FLIGHT MODE</p>
              <h1>空の群れを、<br />動かしてみよう。</h1>
            </div>
            <p className="intro">
              小鳥たちは羽ばたきながら、近くの仲間だけを見て飛ぶ。
              木の実やタカを動かして、群れの旋回と再集合を観察しよう。
            </p>
          </div>

          <div className="tool-dock" aria-label="干渉ツール">
            {TOOLS.map((tool) => (
              <button
                key={tool.id}
                type="button"
                className={activeTool === tool.id ? "active" : ""}
                aria-pressed={activeTool === tool.id}
                onClick={() => chooseTool(tool.id)}
              >
                <span aria-hidden="true">{tool.icon}</span>
                {tool.label}
                <small>{tool.hint}</small>
              </button>
            ))}
          </div>

          <div className="canvas-frame">
            <canvas
              ref={canvasRef}
              tabIndex={0}
              aria-label={`${activeToolData.label}ツールを選択中の、小鳥の群飛行シミュレーション`}
              onPointerEnter={(event) => {
                pointerRef.current = { ...pointerRef.current, ...pointerPosition(event), active: true };
              }}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                const position = pointerPosition(event);
                pointerRef.current = { ...position, dx: 0, dy: 0, active: true };
                if (toolRef.current === "shockwave") {
                  shockwavesRef.current.push({ ...position, radius: 4, age: 0 });
                }
              }}
              onPointerMove={(event) => {
                const position = pointerPosition(event);
                const previous = pointerRef.current;
                pointerRef.current = {
                  ...position,
                  dx: position.x - previous.x,
                  dy: position.y - previous.y,
                  active: true,
                };
              }}
              onPointerUp={(event) => {
                if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                  event.currentTarget.releasePointerCapture(event.pointerId);
                }
                if (event.pointerType === "touch") pointerRef.current.active = false;
              }}
              onPointerLeave={() => {
                pointerRef.current.active = false;
              }}
              onPointerCancel={() => {
                pointerRef.current.active = false;
              }}
            />

            <div className="canvas-label top-left">
              <span>SPECIMEN</span>
              <strong>STARLING / B-01</strong>
            </div>
            <div className="canvas-label top-right">
              <span>POPULATION</span>
              <strong>{params.population.toString().padStart(3, "0")}</strong>
            </div>
            <div className={`tool-reaction ${activeTool}`}>
              <span aria-hidden="true">{activeToolData.icon}</span>
              <strong>{activeToolData.label}</strong>
              <small>{activeToolData.hint}</small>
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
              <p className="eyebrow">PLAY & CONTROL DESK</p>
              <h2>小鳥ミッション</h2>
            </div>
            <span className="experiment-id">{completedMissions.length}/3</span>
          </div>

          <div className="mission-block">
            <div className="mission-tabs">
              {MISSIONS.map((mission, index) => (
                <button
                  key={mission.title}
                  type="button"
                  className={activeMission === index ? "active" : ""}
                  onClick={() => chooseMission(index)}
                  aria-label={`ミッション${index + 1}: ${mission.title}`}
                >
                  {completedMissions.includes(index) ? "✓" : `0${index + 1}`}
                </button>
              ))}
            </div>
            <div className="mission-copy">
              <span>MISSION 0{activeMission + 1}</span>
              <strong>{MISSIONS[activeMission].title}</strong>
              <p>{MISSIONS[activeMission].description}</p>
            </div>
            <div
              className="mission-progress"
              aria-label={`達成度 ${Math.round(missionProgress)}%`}
              style={
                { "--mission-progress": `${missionProgress * 3.6}deg` } as React.CSSProperties
              }
            >
              <i style={{ width: `${missionProgress}%` }} />
              <span>{missionProgress >= 100 ? "COMPLETE!" : `${Math.round(missionProgress)}%`}</span>
            </div>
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
                  <i aria-hidden="true" className={`preset-art preset-art-${index + 1}`} />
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
            <span>FLIGHT NOTE</span>
            animated wingbeats / Reynolds&apos; Boids / local perception
          </p>
        </aside>
      </section>

      <footer className="footer-note">
        <span>MURMUR © 2026</span>
        <p>DISTURB THE FLOCK → WATCH IT REFORM</p>
        <span>MODEL V3.0</span>
      </footer>
    </main>
  );
}
