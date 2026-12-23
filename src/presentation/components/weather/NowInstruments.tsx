import { useRef } from 'react';
import type { WeatherEntity } from '@domain/entities/weather';
import { gsap, prefersStill, useGSAP } from '@presentation/motion/gsap';

const clock = (unix: number) =>
  new Date(unix * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

const WIND_NAMES = ['norte', 'nordeste', 'leste', 'sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste'];

function humidityNote(value: number): string {
  if (value < 30) return 'Ar seco';
  if (value <= 60) return 'Confortável';
  return value > 85 ? 'Ar muito úmido' : 'Ar úmido';
}

const ARC = 'M20 120 A130 104 0 0 1 280 120';

export function NowInstruments({ weather }: { weather: WeatherEntity }) {
  const ref = useRef<HTMLDivElement>(null);
  const { sunrise, sunset, timestamp, windDeg, windSpeed, windGust } = weather;
  const daylight = Math.max(1, sunset - sunrise);
  const progress = Math.min(1, Math.max(0, (timestamp - sunrise) / daylight));
  const up = timestamp >= sunrise && timestamp <= sunset;
  const hours = Math.floor(daylight / 3600);
  const minutes = Math.round((daylight % 3600) / 60);
  // The needle points to where the wind is going.
  const heading = (windDeg + 180) % 360;
  const km = (weather.visibility / 1000).toFixed(1).replace('.', ',');

  useGSAP(
    () => {
      const place = (t: number) => {
        const angle = Math.PI * (1 - t);
        gsap.set('.sun__disc', { attr: { cx: 150 + 130 * Math.cos(angle), cy: 120 - 104 * Math.sin(angle) } });
        gsap.set('.sun__done', { attr: { 'stroke-dasharray': `${t * 100} 100` } });
      };
      if (prefersStill()) {
        place(progress);
        gsap.set('.wind__needle', { rotation: heading, svgOrigin: '75 75' });
        return;
      }
      const state = { t: 0 };
      place(0);
      gsap
        .timeline({ scrollTrigger: { trigger: ref.current, start: 'top 75%', once: true } })
        .to(state, { t: progress, duration: 1.6, ease: 'power3.inOut', onUpdate: () => place(state.t) })
        .fromTo(
          '.wind__needle',
          { rotation: heading - 110, svgOrigin: '75 75' },
          { rotation: heading, svgOrigin: '75 75', duration: 1.9, ease: 'elastic.out(1, 0.45)' },
          0.1
        );
    },
    { scope: ref, dependencies: [progress, heading], revertOnUpdate: true }
  );

  return (
    <div className="now" ref={ref}>
      <figure className="now__item">
        <svg className="sun" viewBox="0 0 300 136" aria-hidden="true">
          <path className="sun__arc" d={ARC} />
          <path className="sun__done" d={ARC} pathLength={100} strokeDasharray="0 100" />
          <line className="sun__ground" x1="0" x2="300" y1="120" y2="120" />
          <circle className={up ? 'sun__disc' : 'sun__disc is-down'} cx="20" cy="120" r="10" />
        </svg>
        <figcaption>
          <strong>{hours}h{String(minutes).padStart(2, '0')} de luz</strong>
          <span>O sol nasce às {clock(sunrise)} e se põe às {clock(sunset)}.</span>
        </figcaption>
      </figure>

      <figure className="now__item">
        <svg className="wind" viewBox="0 0 150 150" aria-hidden="true">
          <circle className="wind__ring" cx="75" cy="75" r="52" />
          {[['N', 75, 14], ['L', 141, 80], ['S', 75, 146], ['O', 9, 80]].map(([name, x, y]) => (
            <text key={name} x={x} y={y}>{name}</text>
          ))}
          <g className="wind__needle">
            <path d="M75 32 L86 75 L75 68 L64 75Z" />
            <path className="wind__tail" d="M75 68 V112" />
          </g>
        </svg>
        <figcaption>
          <strong>Vento de {windSpeed} km/h</strong>
          <span>
            Vem do {WIND_NAMES[Math.round(windDeg / 45) % 8]}
            {windGust ? `, com rajadas de ${windGust} km/h` : ''}.
          </span>
        </figcaption>
      </figure>

      <dl className="now__facts">
        <div><dt>Umidade</dt><dd>{weather.humidity}%</dd><dd className="now__note">{humidityNote(weather.humidity)}</dd></div>
        <div><dt>Pressão</dt><dd>{Math.round(weather.pressure)} hPa</dd><dd className="now__note">{weather.pressure < 1009 ? 'Baixa' : weather.pressure > 1018 ? 'Alta' : 'Normal'}</dd></div>
        <div><dt>Visibilidade</dt><dd>{km} km</dd><dd className="now__note">{weather.visibility >= 10000 ? 'Boa' : weather.visibility >= 4000 ? 'Moderada' : 'Baixa'}</dd></div>
      </dl>
    </div>
  );
}
