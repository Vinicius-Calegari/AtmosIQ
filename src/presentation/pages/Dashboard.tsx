import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Moon, Sun, SunMoon } from 'lucide-react';
import { APP_CONFIG } from '@core/constants/config';
import { DEFAULT_LOCATION } from '@core/constants/api';
import type { Location } from '@core/types/weather';
import { useWeather } from '@presentation/hooks/useWeather';
import { useRainForecast } from '@presentation/hooks/useRainForecast';
import { useLocation } from '@presentation/hooks/useLocation';
import { useTheme, type ThemeChoice } from '@presentation/hooks/useTheme';
import { useDashboardStore } from '@presentation/stores/useDashboardStore';
import { SkyCanvas } from '@presentation/sky/SkyCanvas';
import { createPlayhead } from '@presentation/sky/playhead';
import { answerRain } from '@presentation/sky/rainAnswer';
import { CitySearch } from '@presentation/components/header/CitySearch';
import { DayRidge } from '@presentation/components/hero/DayRidge';
import { Headline } from '@presentation/components/hero/Headline';
import { WeekRange } from '@presentation/components/weather/WeekRange';
import { NowInstruments } from '@presentation/components/weather/NowInstruments';
import { DayGuide } from '@presentation/components/day/DayGuide';

const THEME_LABEL: Record<ThemeChoice, string> = {
  auto: 'Cores seguem o céu do local',
  light: 'Tema claro',
  dark: 'Tema escuro',
};

const isDevicePlace = (place: Location) => place.country === 'Local atual';

export function Dashboard() {
  const copyRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [playhead] = useState(createPlayhead);
  const [index, setIndex] = useState(0);
  const { selectedLocation, recentSearches, setSelectedLocation, rememberLocation, clearRecentSearches } = useDashboardStore();
  const { isLoading: locating, error: locationError, clearError, detectLocation, searchLocations } = useLocation();
  const [searchFailed, setSearchFailed] = useState<string | null>(null);
  const { weather, error: weatherError, refetch } = useWeather(selectedLocation);
  const { rainForecast, error: rainError, refetch: refetchRain } = useRainForecast(selectedLocation);

  // First visit: try the device location, falling back to the default city.
  useEffect(() => {
    if (selectedLocation) return;
    let cancelled = false;
    void detectLocation().then((place) => {
      if (!cancelled) setSelectedLocation(place);
    });
    return () => {
      cancelled = true;
    };
  }, [detectLocation, selectedLocation, setSelectedLocation]);

  useEffect(() => playhead.subscribe((value) => setIndex(Math.round(value))), [playhead]);

  const place: Location = selectedLocation ?? DEFAULT_LOCATION;
  useEffect(() => playhead.set(0), [place.lat, place.lon, playhead]);

  const hours = weather?.hourly.length === 24 ? weather.hourly : null;
  const { choice, cycle } = useTheme(hours ? hours[Math.min(index, 23)].sunElevation < -0.02 : null);

  const search = useCallback(
    async (query: string) => {
      setSearchFailed(null);
      try {
        return await searchLocations(query);
      } catch {
        setSearchFailed('Não foi possível buscar cidades agora. Verifique sua conexão.');
        return [];
      }
    },
    [searchLocations]
  );

  const choose = useCallback(
    (next: Location) => {
      rememberLocation(next);
      clearError();
    },
    [clearError, rememberLocation]
  );

  const useMyLocation = useCallback(async () => {
    setSelectedLocation(await detectLocation());
  }, [detectLocation, setSelectedLocation]);

  const answer = useMemo(() => (rainForecast ? answerRain(rainForecast) : null), [rainForecast]);
  const retry = () => {
    if (weatherError) refetch();
    if (rainError) refetchRain();
  };

  const failed = Boolean(rainError && !rainForecast);
  const partial = !failed && Boolean(weatherError && !weather);
  const title = failed
    ? 'A previsão não carregou.'
    : answer?.title ?? `Consultando o céu${isDevicePlace(place) ? '' : ` de ${place.name}`}…`;
  const detail = failed
    ? navigator.onLine ? 'O serviço de clima não respondeu. Tente de novo em instantes.' : 'Você está sem internet. Conecte-se e tente de novo.'
    : answer?.detail;
  const region = isDevicePlace(place) ? '' : [place.state, place.country].filter(Boolean).join(', ');

  return (
    <>
      <header className="top">
        <a className="brand" href="./" aria-label={`${APP_CONFIG.NAME}, início`}>
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <circle cx="21" cy="11" r="6" className="brand__sun" />
            <path d="M2 25C7 25 9 14 14 14s6 7 9 7 4-2 7-2v6a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3Z" />
          </svg>
          {APP_CONFIG.NAME}
        </a>
        <CitySearch
          recent={recentSearches}
          locating={locating}
          error={searchFailed}
          search={search}
          onChoose={choose}
          onLocate={() => void useMyLocation()}
          onClearRecent={clearRecentSearches}
        />
        <button type="button" className="theme" onClick={cycle} aria-label={`${THEME_LABEL[choice]}. Trocar tema.`} title={THEME_LABEL[choice]}>
          {choice === 'auto' ? <SunMoon size={20} /> : choice === 'light' ? <Sun size={20} /> : <Moon size={20} />}
        </button>
      </header>

      <main>
      <div className="hero">
        <SkyCanvas hours={hours} playhead={playhead} seed={Math.abs(place.lat * 1.7 + place.lon * 0.9) % 40} copyRef={copyRef} stageRef={stageRef} />

        <div className="hero__main">
          <div className="copy" ref={copyRef} aria-live="polite">
            <p className="copy__place">
              <strong>{place.name}</strong>
              {region && <span>{region}</span>}
            </p>
            <Headline text={title} />
            {detail && <p className="copy__detail">{detail}</p>}
            {(failed || partial) && (
              <p className="copy__retry">
                {partial && 'A temperatura e o vento não carregaram.'}
                <button type="button" className="btn btn--sky" onClick={retry}>Tentar de novo</button>
              </p>
            )}
            {locationError && !failed && <p className="copy__note">{locationError}</p>}
          </div>
          <DayRidge hours={hours} playhead={playhead} index={index} stageRef={stageRef} />
        </div>
      </div>

      {weather && (
        <div className="ground">
          <section aria-labelledby="t-dias">
            <h2 id="t-dias">Próximos dias</h2>
            <WeekRange days={weather.dailyForecast} rain={rainForecast?.dailyOutlook ?? []} />
          </section>
          <section aria-labelledby="t-agora">
            <h2 id="t-agora">Sol, vento e ar agora</h2>
            <NowInstruments weather={weather} />
          </section>
          <section aria-labelledby="t-dia">
            <h2 id="t-dia">Para planejar o dia</h2>
            <DayGuide weather={weather} answer={answer} />
          </section>
        </div>
      )}
      </main>

      <footer className="foot">
        <p>Dados da <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>, atualizados a cada consulta.</p>
        <p><a href="https://github.com/Vinicius-Calegari/AtmosIQ" target="_blank" rel="noopener">Código no GitHub</a></p>
      </footer>
    </>
  );
}
