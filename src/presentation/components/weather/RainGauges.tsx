import type { CSSProperties } from 'react';
import type { HourlyRainPoint } from '@domain/entities/rainForecast';
import { hourLabel } from '@presentation/sky/sky';

/**
 * Twelve rain gauges, one per hour. The water level is the volume in mm
 * (a full tube is the wettest hour, at least 2 mm); the label under each
 * tube is the chance of rain.
 */
export function RainGauges({ hours }: { hours: HourlyRainPoint[] }) {
  const scale = Math.max(2, ...hours.map((h) => h.precipitationMm));

  return (
    <ol className="gauges" aria-label="Chuva prevista hora a hora">
      {hours.map((hour, index) => {
        const level = Math.min(1, hour.precipitationMm / scale);
        const mm = hour.precipitationMm.toFixed(1).replace('.', ',');
        return (
          <li
            key={hour.time.toISOString()}
            className={hour.probability >= 35 ? 'gauge is-likely' : 'gauge'}
            aria-label={`${hourLabel(hour)}: ${hour.probability}% de chance, ${mm} milímetros`}
          >
            <span className="gauge__hour">{hourLabel(hour)}</span>
            <span className="gauge__tube" aria-hidden="true">
              <span
                className="gauge__water"
                style={{ '--level': level, '--i': index } as CSSProperties}
              />
              <span className="gauge__marks" />
            </span>
            <span className="gauge__chance">{hour.probability}%</span>
            <span className="gauge__mm">{mm} mm</span>
          </li>
        );
      })}
    </ol>
  );
}
