import { useRef, type CSSProperties } from 'react';
import type { DailyForecast } from '@domain/entities/weather';
import type { DailyRainSummary } from '@domain/entities/rainForecast';
import { gsap, prefersStill, useGSAP } from '@presentation/motion/gsap';
import { WeatherGlyph } from './WeatherGlyph';

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

const SCALE: Array<[number, [number, number, number]]> = [
  [0, [72, 116, 214]],
  [14, [92, 164, 214]],
  [24, [240, 184, 82]],
  [36, [222, 88, 52]],
];

/** The same temperature always has the same colour, in any city. */
function temperatureColour(value: number): string {
  const upper = SCALE.findIndex(([at]) => at >= value);
  if (upper === 0) return `rgb(${SCALE[0][1].join(' ')})`;
  if (upper === -1) return `rgb(${SCALE[SCALE.length - 1][1].join(' ')})`;
  const [fromAt, from] = SCALE[upper - 1];
  const [toAt, to] = SCALE[upper];
  const t = (value - fromAt) / (toAt - fromAt);
  return `rgb(${from.map((c, i) => Math.round(c + (to[i] - c) * t)).join(' ')})`;
}

/** Each day's temperature range on one shared scale, with its rain below. */
export function WeekRange({ days, rain }: { days: DailyForecast[]; rain: DailyRainSummary[] }) {
  const ref = useRef<HTMLOListElement>(null);
  const rainByDay = new Map(rain.map((r) => [dayKey(r.date), r]));
  const low = Math.min(...days.map((d) => d.tempMin));
  const high = Math.max(...days.map((d) => d.tempMax));
  const span = Math.max(1, high - low);
  const signature = days.map((d) => `${d.tempMin}/${d.tempMax}`).join();

  useGSAP(
    () => {
      if (prefersStill()) return;
      const sideways = window.matchMedia('(max-width: 760px)').matches;
      gsap.from('.week__bar', {
        [sideways ? 'scaleX' : 'scaleY']: 0,
        transformOrigin: sideways ? 'left center' : 'center bottom',
        duration: 1,
        ease: 'power3.out',
        stagger: 0.08,
        scrollTrigger: { trigger: ref.current, start: 'top 80%', once: true },
      });
    },
    { scope: ref, dependencies: [signature], revertOnUpdate: true }
  );

  return (
    <ol className="week" ref={ref}>
      {days.map((day, i) => {
        const r = rainByDay.get(dayKey(day.date));
        const chance = r?.maxProbability ?? day.precipitationProbability;
        const name = i === 0 ? 'Hoje' : day.date.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '');
        return (
          <li className="week__day" key={day.date.toISOString()}>
            <h3>{name}</h3>
            <WeatherGlyph icon={day.icon} size={46} />
            <p className="week__desc">{day.description}</p>
            <div
              className="week__track"
              style={{
                '--from': (day.tempMin - low) / span,
                '--to': (day.tempMax - low) / span,
                '--cold': temperatureColour(day.tempMin),
                '--warm': temperatureColour(day.tempMax),
              } as CSSProperties}
            >
              <span className="week__max"><span className="sr-only">Máxima </span>{day.tempMax}°</span>
              <span className="week__bar" />
              <span className="week__min"><span className="sr-only">Mínima </span>{day.tempMin}°</span>
            </div>
            <p className={chance >= 50 ? 'week__rain is-wet' : 'week__rain'}>
              {chance}% de chuva
              {r && r.rainSumMm > 0 ? <small>{r.rainSumMm.toFixed(1).replace('.', ',')} mm</small> : null}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
