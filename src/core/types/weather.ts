// Weather Data Types

export interface WeatherCondition {
  id: number;
  main: string;
  description: string;
  icon: string;
}

export interface CurrentWeather {
  coord: {
    lon: number;
    lat: number;
  };
  weather: WeatherCondition[];
  base: string;
  main: {
    temp: number;
    feels_like: number;
    temp_min: number;
    temp_max: number;
    pressure: number;
    humidity: number;
    sea_level?: number;
    grnd_level?: number;
  };
  visibility: number;
  wind: {
    speed: number;
    deg: number;
    gust?: number;
  };
  clouds: {
    all: number;
  };
  dt: number;
  sys: {
    type: number;
    id: number;
    country: string;
    sunrise: number;
    sunset: number;
  };
  timezone: number;
  id: number;
  name: string;
  cod: number;
}

export interface ForecastItem {
  dt: number;
  main: {
    temp: number;
    feels_like: number;
    temp_min: number;
    temp_max: number;
    pressure: number;
    humidity: number;
    sea_level?: number;
    grnd_level?: number;
  };
  weather: WeatherCondition[];
  clouds: {
    all: number;
  };
  wind: {
    speed: number;
    deg: number;
    gust?: number;
  };
  visibility: number;
  pop: number; // Probability of precipitation
  rain?: {
    '3h': number;
  };
  snow?: {
    '3h': number;
  };
  sys: {
    pod: string; // Part of day (n - night, d - day)
  };
  dt_txt: string;
}

export interface ForecastData {
  cod: string;
  message: number;
  cnt: number;
  list: ForecastItem[];
  city: {
    id: number;
    name: string;
    coord: {
      lat: number;
      lon: number;
    };
    country: string;
    population: number;
    timezone: number;
    sunrise: number;
    sunset: number;
  };
}

/** One hour of the next 24, in the place's own clock. */
export interface HourlyItem {
  /** Wall-clock time of the place, e.g. "2026-12-16T14:00". */
  time: string;
  temp: number;
  feelsLike: number;
  probability: number;
  precipitationMm: number;
  weather: WeatherCondition;
  cloudCover: number;
  windSpeed: number;
  windDeg: number;
  visibility: number;
  /** Sun height, from -1 (middle of the night) to 1 (solar noon). 0 is sunrise or sunset. */
  sunElevation: number;
}

export interface Location {
  name: string;
  lat: number;
  lon: number;
  country: string;
  state?: string;
}

export interface GeocodingResponse {
  name: string;
  local_names?: Record<string, string>;
  lat: number;
  lon: number;
  country: string;
  state?: string;
}

// UI State Types
export interface WeatherState {
  currentWeather: CurrentWeather | null;
  forecast: ForecastData | null;
  location: Location | null;
  isLoading: boolean;
  error: string | null;
}

export interface SearchState {
  query: string;
  results: Location[];
  isSearching: boolean;
  recentSearches: Location[];
}