import type { CSSProperties } from 'react';
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
  type LucideIcon,
} from 'lucide-react';
import type { DailyForecast } from '@domain/entities/weather';
import type { DailyRainSummary } from '@domain/entities/rainForecast';

const ICONS: Record<string, LucideIcon> = {
  '01d': Sun, '01n': Moon, '02d': CloudSun, '02n': Cloud, '03d': Cloud, '03n': Cloud,
  '04d': Cloud, '04n': Cloud, '09d': CloudRain, '09n': CloudRain, '10d': CloudDrizzle,
  '10n': CloudDrizzle, '11d': CloudLightning, '11n': CloudLightning, '13d': CloudSnow,
  '13n': CloudSnow, '50d': CloudFog, '50n': CloudFog,
};

export function ConditionIcon({ icon, size = 22 }: { icon: string; size?: number }) {
  const Icon = ICONS[icon] ?? Cloud;
  return <Icon size={size} strokeWidth={1.75} aria-hidden="true" />;
}

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/**
 * One row per day: condition, chance and volume of rain, and the day's
 * temperature range drawn against the whole week's range.
 */
export function DailyOutlook({ days, rain }: { days: DailyForecast[]; rain: DailyRainSummary[] }) {
  const rainByDay = new Map(rain.map((r) => [dayKey(r.date), r]));
  const low = Math.min(...days.map((d) => d.tempMin));
  const high = Math.max(...days.map((d) => d.tempMax));
  const span = Math.max(1, high - low);
  const today = dayKey(new Date());

  return (
    <ol className="days">
      {days.map((day) => {
        const r = rainByDay.get(dayKey(day.date));
        const chance = r?.maxProbability ?? day.precipitationProbability;
        const label =
          dayKey(day.date) === today
            ? 'Hoje'
            : day.date.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '');
        return (
          <li className="day" key={day.date.toISOString()}>
            <span className="day__name">{label}</span>
            <span className="day__icon"><ConditionIcon icon={day.icon} /></span>
            <span className="day__desc">{day.description}</span>
            <span className={chance >= 50 ? 'day__rain is-wet' : 'day__rain'}>
              {chance}%{r && r.rainSumMm > 0 ? <small> {r.rainSumMm.toFixed(1).replace('.', ',')} mm</small> : null}
            </span>
            <span className="day__temps">
              <span className="day__min">{day.tempMin}°</span>
              <span
                className="day__range"
                aria-hidden="true"
                style={{ '--from': (day.tempMin - low) / span, '--to': (day.tempMax - low) / span } as CSSProperties}
              />
              <span className="day__max">{day.tempMax}°</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
