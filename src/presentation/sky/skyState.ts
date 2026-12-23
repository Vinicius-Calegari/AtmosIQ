import type { HourlyForecast } from '@domain/entities/weather';

export type Rgb = [number, number, number];

/** Everything the shader needs to know about one instant. */
export interface SkyState {
  zenith: Rgb;
  horizon: Rgb;
  ridge: Rgb;
  elevation: number;
  cloud: number;
  rain: number;
  snow: number;
  storm: number;
  fog: number;
  /** Horizontal wind in m/s, positive when it blows to the right (east). */
  wind: number;
}

const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Clear-sky colours by sun height. White text sits on the zenith, so it stays deep. */
const CLEAR: Array<{ at: number; zenith: Rgb; horizon: Rgb; ridge: Rgb }> = [
  { at: -0.3, zenith: rgb('#071329'), horizon: rgb('#1f3f66'), ridge: rgb('#050c18') },
  { at: -0.07, zenith: rgb('#1b2a57'), horizon: rgb('#a8627a'), ridge: rgb('#10162c') },
  { at: 0.09, zenith: rgb('#2c558f'), horizon: rgb('#f0ae78'), ridge: rgb('#252c40') },
  { at: 0.34, zenith: rgb('#2063ab'), horizon: rgb('#b3d6ea'), ridge: rgb('#173c47') },
  { at: 1, zenith: rgb('#155aa8'), horizon: rgb('#a3d1ee'), ridge: rgb('#12424a') },
];
const OVERCAST_DAY = { zenith: rgb('#465a6c'), horizon: rgb('#aab8c3'), ridge: rgb('#1f3239') };
const OVERCAST_NIGHT = { zenith: rgb('#0c1525'), horizon: rgb('#2c3a4e'), ridge: rgb('#060c16') };

function colours(elevation: number, cloud: number, rain: number) {
  const upper = CLEAR.findIndex((stop) => stop.at >= elevation);
  let clear = upper === -1 ? CLEAR[CLEAR.length - 1] : CLEAR[Math.max(0, upper)];
  if (upper > 0) {
    const a = CLEAR[upper - 1];
    const b = CLEAR[upper];
    const t = (elevation - a.at) / (b.at - a.at);
    clear = {
      at: elevation,
      zenith: mixRgb(a.zenith, b.zenith, t),
      horizon: mixRgb(a.horizon, b.horizon, t),
      ridge: mixRgb(a.ridge, b.ridge, t),
    };
  }
  const daylight = smooth(-0.12, 0.25, elevation);
  const grey = smooth(0.35, 1, cloud) * 0.88;
  const dim = 1 - rain * 0.22;
  const pick = (key: 'zenith' | 'horizon' | 'ridge') =>
    mixRgb(clear[key], mixRgb(OVERCAST_NIGHT[key], OVERCAST_DAY[key], daylight), grey).map((c) => c * dim) as Rgb;
  return { zenith: pick('zenith'), horizon: pick('horizon'), ridge: pick('ridge') };
}

function measure(hour: HourlyForecast) {
  const code = hour.icon.slice(0, 2);
  const amount = Math.min(1, Math.sqrt(hour.precipitationMm / 4));
  const falling = ['09', '10', '11'].includes(code) ? Math.max(0.3, amount) : amount;
  return {
    elevation: hour.sunElevation,
    cloud: falling > 0 ? Math.max(0.75, hour.cloudCover) : hour.cloudCover,
    rain: code === '13' ? 0 : falling,
    snow: code === '13' ? Math.max(0.4, amount) : 0,
    storm: code === '11' ? 1 : 0,
    fog: code === '50' ? 1 : 1 - smooth(2000, 18000, hour.visibility),
    // windDeg is where the wind comes from: 270° (west) pushes to the right.
    wind: (-Math.sin((hour.windDeg * Math.PI) / 180) * hour.windSpeed) / 3.6,
  };
}

/** The sky at a fractional position between two forecast hours. */
export function skyAt(hours: HourlyForecast[], position: number): SkyState {
  const i = Math.min(hours.length - 1, Math.floor(position));
  const a = measure(hours[i]);
  const b = measure(hours[Math.min(hours.length - 1, i + 1)]);
  const t = position - i;
  const m = {
    elevation: mix(a.elevation, b.elevation, t),
    cloud: mix(a.cloud, b.cloud, t),
    rain: mix(a.rain, b.rain, t),
    snow: mix(a.snow, b.snow, t),
    storm: mix(a.storm, b.storm, t),
    fog: mix(a.fog, b.fog, t),
    wind: mix(a.wind, b.wind, t),
  };
  return { ...m, ...colours(m.elevation, m.cloud, m.rain) };
}

/** Shown before any forecast arrives: just before dawn, with a thin haze. */
export const WAITING_SKY: SkyState = {
  elevation: -0.16, cloud: 0.25, rain: 0, snow: 0, storm: 0, fog: 0.4, wind: 1, ...colours(-0.16, 0.25, 0),
};

/** Moves `current` towards `target`, so a new city or a fast drag never jumps. */
export function easeSky(current: SkyState, target: SkyState, amount: number): SkyState {
  const n = (key: 'elevation' | 'cloud' | 'rain' | 'snow' | 'storm' | 'fog' | 'wind') => mix(current[key], target[key], amount);
  return {
    zenith: mixRgb(current.zenith, target.zenith, amount),
    horizon: mixRgb(current.horizon, target.horizon, amount),
    ridge: mixRgb(current.ridge, target.ridge, amount),
    elevation: n('elevation'), cloud: n('cloud'), rain: n('rain'), snow: n('snow'), storm: n('storm'), fog: n('fog'), wind: n('wind'),
  };
}

export const toCss = (c: Rgb) => `rgb(${c.map((v) => Math.round(v * 255)).join(' ')})`;

/** 0 is new moon, 0.5 is full moon. */
export function moonPhase(date: Date): number {
  const synodic = 29.530588853;
  const days = (date.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000;
  return ((days % synodic) + synodic) % synodic / synodic;
}
