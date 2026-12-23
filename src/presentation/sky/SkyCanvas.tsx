import { useEffect, useRef, type RefObject } from 'react';
import type { HourlyForecast } from '@domain/entities/weather';
import type { Playhead } from './playhead';
import { FRAGMENT, VERTEX } from './skyShader';
import { WAITING_SKY, easeSky, moonPhase, skyAt, toCss, type SkyState } from './skyState';

interface SkyCanvasProps {
  hours: HourlyForecast[] | null;
  playhead: Playhead;
  /** Gives each place its own hills. */
  seed: number;
  /** The headline; clouds thin out behind it. */
  copyRef: RefObject<HTMLElement>;
  /** The box whose bottom half holds the temperature ridge. */
  stageRef: RefObject<HTMLElement>;
}

const UNIFORMS = [
  'uRes', 'uTime', 'uDrift', 'uBase', 'uCloud', 'uRain', 'uSnow', 'uFog', 'uWind', 'uElev', 'uSeed', 'uFlash',
  'uPhase', 'uScroll', 'uZenith', 'uHorizon', 'uRidge', 'uSun', 'uMoon', 'uCalm', 'uLabel', 'uTop',
] as const;

function createProgram(gl: WebGLRenderingContext): WebGLProgram | null {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      console.warn('O céu não pôde ser desenhado.', gl.getShaderInfoLog(shader));
      return null;
    }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/** The box around the words themselves; their paragraphs are as wide as the column. */
function textBox(copy: HTMLElement) {
  const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  const rects = Array.from(copy.children).flatMap((line) => {
    // Words slide in from below; their clips already sit in the final place.
    const words = Array.from(line.querySelectorAll('.word'));
    if (words.length) return words.map((word) => word.getBoundingClientRect());
    const range = document.createRange();
    range.selectNodeContents(line);
    return [range.getBoundingClientRect()];
  });
  for (const rect of rects) {
    if (!rect.width) continue;
    box.left = Math.min(box.left, rect.left);
    box.right = Math.max(box.right, rect.right);
    box.top = Math.min(box.top, rect.top);
    box.bottom = Math.max(box.bottom, rect.bottom);
  }
  return Number.isFinite(box.left) ? box : copy.getBoundingClientRect();
}

/** Centre and half size of the travelling temperature, in shader coordinates. */
function labelOf(canvas: HTMLCanvasElement): [number, number, number, number] {
  const label = canvas.parentElement?.querySelector('.marker__label')?.getBoundingClientRect();
  if (!label?.width) return [0, -9, 1, 1];
  const area = canvas.getBoundingClientRect();
  return [
    (label.left + label.width / 2 - area.left) / area.width,
    1 - (label.top + label.height / 2 - area.top) / area.height,
    label.width / 2 / area.width,
    label.height / 2 / area.height,
  ];
}

/**
 * The live sky. Without WebGL the same colours are painted as a CSS gradient.
 * With reduced motion it draws a still frame, only when something changes.
 */
export function SkyCanvas({ hours, playhead, seed, copyRef, stageRef }: SkyCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const input = useRef({ hours, seed });
  const redraw = useRef<() => void>(() => undefined);

  useEffect(() => {
    input.current = { hours, seed };
    redraw.current();
  }, [hours, seed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return;

    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const phase = moonPhase(new Date());
    let gl: WebGLRenderingContext | null = null;
    let at: Partial<Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>> = {};
    let sky: SkyState = WAITING_SKY;
    let shownSeed = input.current.seed;
    let quality = 1;
    let slowFrames = 0;
    let frame = 0;
    let last = 0;
    let time = 40;
    let drift = 0;
    let flashAt = 48;
    let visible = true;
    const box = { width: 1, height: 1, base: 0.4, headerBottom: 0.9, calm: [0.5, 0.7, 0.3, 0.15], sunTop: 0.8 };

    const setup = () => {
      gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
      const program = gl && createProgram(gl);
      if (!gl || !program) {
        gl = null;
        return;
      }
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, 'aPos');
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
      at = Object.fromEntries(UNIFORMS.map((name) => [name, gl!.getUniformLocation(program, name)]));
    };

    /** Finds the sentence and the hill inside the scene. */
    const locate = () => {
      const area = canvas.getBoundingClientRect();
      if (!area.width || !area.height) return;
      const copy = copyRef.current?.getBoundingClientRect();
      const stage = stageRef.current?.getBoundingClientRect();
      const up = (y: number) => 1 - (y - area.top) / area.height;
      box.width = area.width;
      box.height = area.height;
      box.headerBottom = 1 - 76 / area.height;
      if (stage) box.base = up(stage.top + stage.height * 0.17);
      if (copy) {
        const text = textBox(copyRef.current!);
        box.calm = [
          ((text.left + text.right) / 2 - area.left) / area.width,
          up((text.top + text.bottom) / 2),
          (text.right - text.left) / 2 / area.width,
          (text.bottom - text.top) / 2 / area.height,
        ];
        // On narrow screens the sun climbs along the edge and rests between the bar and the headline.
        box.sunTop = area.width < 900 ? 1 - 118 / area.height : 0.8;
      }
    };

    const measure = () => {
      locate();
      const scale = Math.min(window.devicePixelRatio || 1, 1.5) * quality;
      canvas.width = Math.round(box.width * scale);
      canvas.height = Math.round(box.height * scale);
    };

    const draw = () => {
      // The veil keeps white text readable, a job the shader does otherwise.
      const veil = 'rgb(8 24 44 / 0.55)';
      host.style.background = `linear-gradient(${veil}, ${veil}), linear-gradient(180deg, ${toCss(sky.zenith)}, ${toCss(sky.horizon)} 70%)`;
      if (!gl) {
        canvas.style.display = 'none';
        return;
      }
      const rise = (elevation: number, top: number) => box.base - 0.06 + Math.max(-0.4, elevation) * 1.02 * (top - box.base + 0.06);
      const storm = sky.storm > 0.5 && !still.matches ? Math.max(0, 1 - (time - flashAt) * 1.6) * Number(time > flashAt) : 0;
      if (time - flashAt > 8) flashAt = time + Math.random() * 5;

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(at.uRes!, canvas.width, canvas.height);
      const scalars = {
        uTime: time, uDrift: drift, uBase: box.base, uCloud: sky.cloud, uRain: sky.rain, uSnow: sky.snow, uFog: sky.fog,
        uWind: Math.max(-12, Math.min(12, sky.wind)), uElev: sky.elevation, uSeed: shownSeed, uFlash: storm * storm, uPhase: phase,
        uScroll: still.matches ? 0 : Math.min(1, window.scrollY / box.height),
      };
      for (const [name, value] of Object.entries(scalars)) gl.uniform1f(at[name as keyof typeof scalars]!, value);
      gl.uniform3fv(at.uZenith!, sky.zenith);
      gl.uniform3fv(at.uHorizon!, sky.horizon);
      gl.uniform3fv(at.uRidge!, sky.ridge);
      gl.uniform2f(at.uSun!, box.width < 900 ? 0.94 : 0.86, rise(sky.elevation, box.sunTop));
      gl.uniform2f(at.uMoon!, box.width < 900 ? 0.06 : 0.14, rise(-sky.elevation, box.sunTop));
      gl.uniform4fv(at.uCalm!, box.calm);
      gl.uniform1f(at.uTop!, box.headerBottom);
      const label = labelOf(canvas);
      gl.uniform4f(at.uLabel!, label[0], label[1], label[2], label[3]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const target = () => (input.current.hours?.length ? skyAt(input.current.hours, playhead.value) : null);

    const tick = (now: number) => {
      frame = 0;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      // Two seconds of slow frames: draw fewer pixels.
      if (last && now - last > 30 && now - last < 200) slowFrames += 1;
      else slowFrames = Math.max(0, slowFrames - 1);
      if (slowFrames > 50 && quality > 0.45) {
        quality *= 0.75;
        slowFrames = 0;
        measure();
      }
      last = now;
      time += dt;
      const goal = target();
      if (goal) sky = easeSky(sky, goal, 1 - Math.exp(-dt * 7));
      if (input.current.hours) shownSeed = input.current.seed;
      drift -= dt * (0.004 + 0.0035 * Math.abs(sky.wind)) * (sky.wind < 0 ? -1 : 1);
      draw();
      schedule();
    };

    const schedule = () => {
      if (!frame && visible && !document.hidden && !still.matches && gl) frame = requestAnimationFrame(tick);
    };

    const stillFrame = () => {
      if (!still.matches && gl) return;
      sky = target() ?? sky;
      if (input.current.hours) shownSeed = input.current.seed;
      draw();
    };
    redraw.current = stillFrame;

    const refresh = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      stillFrame();
      schedule();
    };

    setup();
    measure();
    draw();
    refresh();

    const unsubscribe = playhead.subscribe(stillFrame);
    const resize = new ResizeObserver(() => {
      measure();
      draw();
    });
    resize.observe(canvas);
    // The column keeps its size when the sentence changes, so watch the words too.
    const reword = new MutationObserver(() => {
      locate();
      stillFrame();
    });
    if (copyRef.current) reword.observe(copyRef.current, { childList: true, subtree: true, characterData: true });
    void document.fonts?.ready.then(locate);
    const watch = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) refresh();
    });
    watch.observe(canvas);
    const lost = (event: Event) => {
      event.preventDefault();
      gl = null;
    };
    const restored = () => {
      setup();
      refresh();
    };
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', restored);
    document.addEventListener('visibilitychange', refresh);
    still.addEventListener('change', refresh);

    return () => {
      cancelAnimationFrame(frame);
      unsubscribe();
      resize.disconnect();
      reword.disconnect();
      watch.disconnect();
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
      document.removeEventListener('visibilitychange', refresh);
      still.removeEventListener('change', refresh);
    };
  }, [copyRef, playhead, stageRef]);

  return <canvas ref={canvasRef} className="sky__canvas" aria-hidden="true" />;
}
