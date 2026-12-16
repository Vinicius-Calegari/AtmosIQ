import type { WeatherEntity } from '@domain/entities/weather';
import type { RainForecastEntity, HourlyRainPoint } from '@domain/entities/rainForecast';

/** The page palette follows the real sky of the selected place. */
export type Sky = 'clear' | 'cloudy' | 'rain' | 'night';
export type ThemeChoice = 'auto' | 'light' | 'dark';

const RAIN_CONDITIONS = ['Rain', 'Drizzle', 'Thunderstorm', 'Snow'];

export function isNightAt(weather: WeatherEntity): boolean {
  const now = weather.timestamp;
  return now < weather.sunrise || now > weather.sunset;
}

export function skyFor(
  weather: WeatherEntity | null | undefined,
  rain: RainForecastEntity | null | undefined,
  choice: ThemeChoice
): Sky {
  const night = weather ? isNightAt(weather) : false;
  if (choice === 'dark' || (choice === 'auto' && night)) return 'night';
  if (rain?.isRainingNow || (weather && RAIN_CONDITIONS.includes(weather.condition))) return 'rain';
  if (weather && weather.cloudiness >= 60) return 'cloudy';
  return 'clear';
}

/** "20:00" → "20h", "07:30" → "7h30". */
export function hourLabel(point: HourlyRainPoint): string {
  const h = point.time.getHours();
  const m = point.time.getMinutes();
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

/** "20h" today, "17h de amanhã" tomorrow, for use inside sentences. */
function whenLabel(point: HourlyRainPoint): string {
  const now = new Date();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (sameDay(point.time, tomorrow)) return `${hourLabel(point)} de amanhã`;
  return hourLabel(point);
}

const isWet = (p: HourlyRainPoint) => p.probability >= 35 || p.precipitationMm >= 0.2;

export interface RainAnswer {
  title: string;
  detail: string;
  tone: 'dry' | 'soon' | 'now';
}

/** The plain-language answer to "is it going to rain?" for the next 24 hours. */
export function answerRain(rain: RainForecastEntity, city: string): RainAnswer {
  const hours = rain.next24Hours;
  const peak = rain.peakRainWindow;

  if (rain.isRainingNow) {
    const stop = hours.find((p, i) => i > 0 && !isWet(p));
    return {
      tone: 'now',
      title: `Está chovendo agora em ${city}.`,
      detail: stop
        ? `Deve parar por volta das ${whenLabel(stop)}. ${rain.next24HourVolumeMm.toFixed(1).replace('.', ',')} mm previstos em 24 horas.`
        : `A chuva deve seguir pelas próximas horas, com ${rain.next24HourVolumeMm.toFixed(1).replace('.', ',')} mm previstos em 24 horas.`,
    };
  }

  const next = rain.nextRainWindow;
  if (next) {
    const peakText =
      peak && peak.time.getTime() !== next.time.getTime()
        ? ` O pico é de ${peak.probability}% às ${whenLabel(peak)}.`
        : '';
    return {
      tone: 'soon',
      title: `Vai chover por volta das ${whenLabel(next)} em ${city}.`,
      detail: `Chance de ${next.probability}% nesse horário.${peakText}`,
    };
  }

  return {
    tone: 'dry',
    title: `Sem chuva prevista nas próximas 24 horas em ${city}.`,
    detail: peak && peak.probability > 0 ? `A maior chance no período é de ${peak.probability}%, às ${whenLabel(peak)}.` : 'Nenhuma hora passa de 0% de chance.',
  };
}
