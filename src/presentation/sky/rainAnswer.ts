import type { HourlyRainPoint, RainForecastEntity } from '@domain/entities/rainForecast';

export interface RainAnswer {
  title: string;
  detail: string;
  tone: 'dry' | 'soon' | 'now';
}

const mm = (value: number) => `${value.toFixed(1).replace('.', ',')} mm`;
const isWet = (p: HourlyRainPoint) => p.probability >= 35 || p.precipitationMm >= 0.2;

/** 14 → "das 14h", 1 → "da 1h", 0 → "da meia-noite", 12 → "do meio-dia". */
function aroundHour(hour: number): string {
  if (hour === 0) return 'da meia-noite';
  if (hour === 12) return 'do meio-dia';
  return hour === 1 ? 'da 1h' : `das ${hour}h`;
}

/** Same, for "às 14h". */
function atHour(hour: number): string {
  if (hour === 0) return 'à meia-noite';
  if (hour === 12) return 'ao meio-dia';
  return hour === 1 ? 'à 1h' : `às ${hour}h`;
}

/** The plain-language answer to "is it going to rain?" for the next 24 hours. */
export function answerRain(rain: RainForecastEntity): RainAnswer {
  const hours = rain.next24Hours;
  // "Tomorrow" is counted on the clock of the place, not of this device.
  const today = hours[0]?.time.getDate();
  const tomorrow = (p: HourlyRainPoint) => (p.time.getDate() !== today && p.time.getHours() !== 0 ? ' de amanhã' : '');
  const around = (p: HourlyRainPoint) => `${aroundHour(p.time.getHours())}${tomorrow(p)}`;
  const at = (p: HourlyRainPoint) => `${atHour(p.time.getHours())}${tomorrow(p)}`;

  if (rain.isRainingNow) {
    const stop = hours.find((p, i) => i > 0 && !isWet(p));
    const volume = `${mm(rain.next24HourVolumeMm)} previstos em 24 horas.`;
    return {
      tone: 'now',
      title: 'Está chovendo agora.',
      detail: stop ? `Deve parar por volta ${around(stop)}. São ${volume}` : `A chuva segue pelas próximas 24 horas. São ${volume}`,
    };
  }

  const next = rain.nextRainWindow;
  const peak = rain.peakRainWindow;
  if (next) {
    const samePoint = peak?.time.getTime() === next.time.getTime();
    return {
      tone: 'soon',
      title: next === hours[0] || next.time.getTime() === hours[0]?.time.getTime()
        ? 'Pode chover a qualquer momento.'
        : `Vai chover por volta ${around(next)}.`,
      detail:
        peak && !samePoint
          ? `Chance de ${next.probability}% nesse horário, com pico de ${peak.probability}% ${at(peak)}.`
          : `Chance de ${next.probability}% nesse horário.`,
    };
  }

  return {
    tone: 'dry',
    title: 'Sem chuva nas próximas 24 horas.',
    detail:
      peak && peak.probability > 0
        ? `A maior chance do período é de ${peak.probability}%, ${at(peak)}.`
        : 'Nenhuma hora passa de 0% de chance.',
  };
}
