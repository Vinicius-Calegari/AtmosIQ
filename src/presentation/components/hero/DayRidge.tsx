import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import type { HourlyForecast } from '@domain/entities/weather';
import type { Playhead } from '@presentation/sky/playhead';
import { gsap, prefersStill, useGSAP } from '@presentation/motion/gsap';
import { curveThrough } from './curve';

interface DayRidgeProps {
  hours: HourlyForecast[] | null;
  playhead: Playhead;
  /** Whole hour under the playhead. */
  index: number;
  stageRef: RefObject<HTMLDivElement>;
}

const COUNT = 24;
const FOOT = 38; // land kept under the lowest point, for the "mín." label
const WAITING = Array.from({ length: COUNT }, (_, i) => 0.42 + 0.16 * Math.sin(i / 3.4));

const mm = (value: number) => `${value.toFixed(1).replace('.', ',')} mm`;
const hourName = (hour: HourlyForecast) => `${hour.time.getHours()}h`;

/**
 * The next 24 hours as a hill: its crest is the temperature, and the bars
 * hanging under it are the chance of rain. Dragging moves the playhead, and
 * the sky above follows.
 */
export function DayRidge({ hours, playhead, index, stageRef }: DayRidgeProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const landRef = useRef<SVGPathElement>(null);
  const crestRef = useRef<SVGPathElement>(null);
  const markerRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const numberRef = useRef<HTMLSpanElement>(null);
  const cursorRef = useRef<HTMLSpanElement>(null);
  const maxRef = useRef<HTMLSpanElement>(null);
  const minRef = useRef<HTMLSpanElement>(null);
  const shape = useRef<number[]>([...WAITING]);
  const travel = useRef<gsap.core.Tween | gsap.core.Timeline | null>(null);
  /** Where a key press or a click is heading; null when nothing is moving. */
  const heading = useRef<number | null>(null);
  const dragging = useRef(false);
  const [playing, setPlaying] = useState(false);

  const facts = useMemo(() => {
    if (!hours?.length) return null;
    const temps = hours.map((h) => h.temperature);
    const low = Math.min(...temps);
    const high = Math.max(...temps);
    // At least 6° tall, so a flat day looks flat.
    const span = Math.max(6, high - low);
    const middle = (high + low) / 2;
    return {
      heights: temps.map((t) => 0.5 + (t - middle) / span),
      temperature: curveThrough(temps),
      low,
      high,
      lowAt: temps.indexOf(low),
      highAt: temps.indexOf(high),
    };
  }, [hours]);

  const paint = useCallback(() => {
    const stage = stageRef.current;
    if (!stage || !landRef.current || !crestRef.current) return;
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const column = width / COUNT;
    const rise = height * 0.4;
    const heightAt = curveThrough(shape.current);
    const y = (position: number) => height - FOOT - heightAt(position) * rise;

    let line = '';
    for (let x = 0; x <= width + 6; x += 6) line += `${x ? 'L' : 'M'}${x} ${y(x / column - 0.5).toFixed(2)}`;
    crestRef.current.setAttribute('d', line);
    landRef.current.setAttribute('d', `${line}V${height + 2}H0Z`);

    const p = playhead.value;
    const x = (p + 0.5) * column;
    if (markerRef.current) markerRef.current.style.transform = `translate(${x}px, ${y(p)}px)`;
    if (cursorRef.current) cursorRef.current.style.transform = `translateX(${p * column}px)`;
    if (labelRef.current) {
      const half = labelRef.current.offsetWidth / 2;
      const inside = Math.min(width - 16 - half, Math.max(16 + half, x));
      // Clear of the hill even where it is higher beside the dot than under it.
      let top = y(p);
      for (let at = inside - half; at <= inside + half; at += 12) top = Math.min(top, y(at / column - 0.5));
      labelRef.current.style.transform = `translate(calc(-50% + ${inside - x}px), ${top - y(p)}px)`;
    }
    if (facts) {
      if (numberRef.current) numberRef.current.textContent = `${Math.round(facts.temperature(p))}°`;
      for (const [node, at] of [[maxRef.current, facts.highAt], [minRef.current, facts.lowAt]] as const) {
        if (!node) continue;
        const half = node.offsetWidth / 2;
        const left = Math.min(width - 12 - half, Math.max(12 + half, (at + 0.5) * column));
        node.style.opacity = Math.abs(x - left) < half + 16 ? '0' : '1';
        node.style.transform = `translate(calc(${left}px - 50%), ${y(at) + 16}px)`;
      }
    }
  }, [facts, playhead, stageRef]);

  useEffect(() => {
    paint();
    const unsubscribe = playhead.subscribe(paint);
    const resize = new ResizeObserver(paint);
    if (stageRef.current) resize.observe(stageRef.current);
    if (labelRef.current) resize.observe(labelRef.current);
    return () => {
      unsubscribe();
      resize.disconnect();
    };
  }, [paint, playhead, stageRef]);

  // The hill rises into its real shape, and reshapes itself for a new city.
  const { contextSafe } = useGSAP(
    () => {
      const goal = facts?.heights ?? WAITING;
      const from = [...shape.current];
      const state = { t: 0 };
      gsap.to(state, {
        t: 1,
        duration: prefersStill() ? 0 : 1.5,
        ease: 'power3.out',
        onUpdate: () => {
          shape.current = goal.map((v, i) => from[i] + (v - from[i]) * state.t);
          paint();
        },
      });
    },
    { scope: rootRef, dependencies: [facts, paint] }
  );

  const stop = useCallback(() => {
    travel.current?.kill();
    travel.current = null;
    heading.current = null;
    setPlaying(false);
  }, []);

  useEffect(() => stop, [hours, stop]);

  const goTo = contextSafe((position: number, duration: number) => {
    stop();
    const state = { v: playhead.value };
    const goal = Math.min(COUNT - 1, Math.max(0, position));
    heading.current = goal;
    travel.current = gsap.to(state, {
      v: goal,
      duration: prefersStill() ? 0 : duration,
      ease: 'power3.out',
      onUpdate: () => playhead.set(state.v),
      onComplete: () => {
        heading.current = null;
      },
    });
  });

  const togglePlay = contextSafe(() => {
    if (playing) {
      stop();
      return;
    }
    const start = playhead.value > COUNT - 2 ? 0 : playhead.value;
    const state = { v: start };
    const update = () => playhead.set(state.v);
    const still = prefersStill();
    stop();
    setPlaying(true);
    travel.current = gsap
      .timeline({ onComplete: () => setPlaying(false) })
      .to(state, {
        v: COUNT - 1,
        duration: (COUNT - 1 - start) * 0.5,
        ease: still ? `steps(${Math.max(1, Math.round(COUNT - 1 - start))})` : 'none',
        onUpdate: update,
      })
      .to(state, { v: 0, duration: still ? 0.01 : 1.4, ease: 'power2.inOut', onUpdate: update }, '+=0.8');
  });

  const positionOf = (event: PointerEvent) => {
    const area = event.currentTarget.getBoundingClientRect();
    return ((event.clientX - area.left) / area.width) * COUNT - 0.5;
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!hours || event.button !== 0) return;
    dragging.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    goTo(positionOf(event), 0.5);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (dragging.current) goTo(positionOf(event), 0.25);
  };
  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    dragging.current = false;
    if (event.type === 'pointerup') goTo(Math.round(positionOf(event)), 0.35);
    else goTo(Math.round(playhead.value), 0.35);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    // Count from where the last key press is heading, so quick presses add up.
    const from = Math.round(heading.current ?? playhead.value);
    const steps: Record<string, number> = {
      ArrowRight: from + 1, ArrowUp: from + 1, ArrowLeft: from - 1, ArrowDown: from - 1,
      PageUp: from + 6, PageDown: from - 6, Home: 0, End: COUNT - 1,
    };
    if (!hours || !(event.key in steps)) return;
    event.preventDefault();
    goTo(steps[event.key], 0.35);
  };

  const hour = hours?.[index];
  const when = index === 0 ? 'Agora' : hour ? `Às ${hourName(hour)}` : '';
  const spoken = hour
    ? `${when}: ${Math.round(hour.temperature)} graus, ${hour.description}, ${hour.probability}% de chance de chuva, ${mm(hour.precipitationMm)}`
    : undefined;

  return (
    <div className={hours ? 'ridge' : 'ridge is-waiting'} ref={rootRef}>
      <div
        className="ridge__drag"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        <div className="ridge__stage" ref={stageRef}>
          <svg className="ridge__land" aria-hidden="true">
            <path ref={landRef} className="ridge__fill" />
            <path ref={crestRef} className="ridge__crest" />
          </svg>
          {facts && (
            <>
              <span className="ridge__extreme" ref={maxRef}>máx. {Math.round(facts.high)}°</span>
              <span className="ridge__extreme" ref={minRef}>mín. {Math.round(facts.low)}°</span>
              <div className="marker" ref={markerRef}>
                <div className="marker__label" ref={labelRef} aria-hidden="true">
                  <span className="marker__temp" ref={numberRef} />
                  <span className="marker__text">
                    {when}, {hour?.description}
                    <small>Sensação de {hour?.feelsLike}°</small>
                  </span>
                </div>
                <button
                  type="button"
                  className="marker__dot"
                  role="slider"
                  aria-label="Hora da previsão"
                  aria-valuemin={0}
                  aria-valuemax={COUNT - 1}
                  aria-valuenow={index}
                  aria-valuetext={spoken}
                  onKeyDown={onKeyDown}
                />
              </div>
            </>
          )}
        </div>

        <div className="rain">
          <span className="rain__cursor" ref={cursorRef} aria-hidden="true" />
          <ol className="rain__hours" aria-label="Chance de chuva hora a hora">
            {(hours ?? Array.from({ length: COUNT }, () => null)).map((h, i) => (
              <li
                key={i}
                className={['rain__hour', h && h.probability >= 35 ? 'is-likely' : '', i === index ? 'is-on' : ''].join(' ')}
                aria-label={h ? `${hourName(h)}: ${h.probability}% de chance, ${mm(h.precipitationMm)}` : undefined}
              >
                <span className="rain__time">{h ? (i === 0 ? 'agora' : hourName(h)) : ''}</span>
                <span className="rain__bar" style={{ '--chance': h ? h.probability / 100 : 0, '--i': i } as CSSProperties}>
                  {h && (h.probability >= 5 || i === index) && (
                    <span className="rain__chance">
                      {h.probability}%{h.precipitationMm > 0 && <small>{mm(h.precipitationMm)}</small>}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="ridge__foot">
        <div className="ridge__buttons">
          <button type="button" className="btn" onClick={togglePlay} disabled={!hours}>
            {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
            {playing ? 'Pausar' : 'Ver o dia passar'}
          </button>
          {index !== 0 && !playing && (
            <button type="button" className="btn btn--quiet" onClick={() => goTo(0, 0.9)}>
              <RotateCcw size={16} aria-hidden="true" /> Voltar para agora
            </button>
          )}
        </div>
        <p>O morro mostra a temperatura e as barras, a chance de chuva. Arraste para mudar a hora.</p>
      </div>
    </div>
  );
}
