import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Loader2, LocateFixed, MapPin, Moon, Search, Sun, SunMoon, Sunrise, Sunset, X } from 'lucide-react';
import { APP_CONFIG, AI_CONFIG } from '@core/constants/config';
import { UI_CONFIG } from '@core/constants/api';
import { useWeather } from '@presentation/hooks/useWeather';
import { useRainForecast } from '@presentation/hooks/useRainForecast';
import { useLocation } from '@presentation/hooks/useLocation';
import { useAIInsights, useAIChat } from '@presentation/hooks/useAIInsights';
import { useDashboardStore } from '@presentation/stores/useDashboardStore';
import { RainGauges } from '@presentation/components/weather/RainGauges';
import { ConditionIcon, DailyOutlook } from '@presentation/components/weather/DailyOutlook';
import { answerRain, skyFor, type ThemeChoice } from '@presentation/sky/sky';
import type { Location } from '@core/types/weather';

const THEME_KEY = 'atmosiq-tema';
const THEME_ORDER: ThemeChoice[] = ['auto', 'light', 'dark'];
const THEME_LABEL: Record<ThemeChoice, string> = {
  auto: 'Cores seguem o céu do local',
  light: 'Tema claro',
  dark: 'Tema escuro',
};

function readTheme(): ThemeChoice {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'auto';
  } catch {
    return 'auto';
  }
}

const time = (unix: number) =>
  new Date(unix * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

export function Dashboard() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Location[]>([]);
  const [searching, setSearching] = useState(false);
  const [active, setActive] = useState(0);
  const [theme, setTheme] = useState<ThemeChoice>(readTheme);
  // Quick questions work like a toggle: one answer open at a time.
  // `from` marks where in the chat history the answer for this click starts.
  const [openAsk, setOpenAsk] = useState<{ question: string; from: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const term = query.trim();
  const showResults = term.length >= 2 && !searching;

  const { selectedLocation, recentSearches, setSelectedLocation, rememberLocation, clearRecentSearches } =
    useDashboardStore();
  const { isLoading: locating, error: locationError, clearError, detectLocation, searchLocations } = useLocation();
  const { weather, isLoading: weatherLoading, error: weatherError, refetch } = useWeather(selectedLocation);
  const { rainForecast, isLoading: rainLoading, error: rainError, refetch: refetchRain } = useRainForecast(selectedLocation);
  const { insights, isLoading: insightsLoading, generateInsights } = useAIInsights();
  const { messages, isLoading: chatLoading, sendMessage } = useAIChat();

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

  useEffect(() => {
    if (weather) void generateInsights(weather);
  }, [weather, generateInsights]);

  // City search, debounced.
  useEffect(() => {
    if (term.length < 2) {
      setSearching(false);
      setResults([]);
      return;
    }
    let live = true;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      const found = await searchLocations(term);
      if (live) {
        setResults(found);
        setActive(0);
        setSearching(false);
      }
    }, UI_CONFIG.DEBOUNCE_DELAY);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [searchLocations, term]);

  const sky = skyFor(weather, rainForecast, theme);
  useEffect(() => {
    document.documentElement.dataset.sky = sky;
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#e8f1fa');
  }, [sky]);

  const cycleTheme = () => {
    const next = THEME_ORDER[(THEME_ORDER.indexOf(theme) + 1) % THEME_ORDER.length];
    setTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      /* the choice lasts for this visit only */
    }
  };

  const choose = useCallback(
    (place: Location) => {
      rememberLocation(place);
      clearError();
      setQuery('');
      setResults([]);
      inputRef.current?.blur();
    },
    [clearError, rememberLocation]
  );

  const useMyLocation = useCallback(async () => {
    setSelectedLocation(await detectLocation());
  }, [detectLocation, setSelectedLocation]);

  const onSearchKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!showResults || results.length === 0) {
      if (event.key === 'Escape') setQuery('');
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i + step + results.length) % results.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      choose(results[active]);
    } else if (event.key === 'Escape') {
      setQuery('');
    }
  };

  const city = weather?.cityName ?? selectedLocation?.name ?? '';
  useEffect(() => setOpenAsk(null), [city]);
  const answer = useMemo(() => (rainForecast && city ? answerRain(rainForecast, city) : null), [rainForecast, city]);

  // Quick questions: the umbrella one reads the rain forecast; the others use the reading rules.
  // Clicking a question opens its answer, clicking it again closes it, clicking another one swaps.
  const UMBRELLA = 'Preciso de guarda-chuva?';
  const toggleAsk = (question: string) => {
    if (openAsk?.question === question) {
      setOpenAsk(null);
      return;
    }
    setOpenAsk({ question, from: messages.length });
    if (question !== UMBRELLA && weather) void sendMessage(weather, question);
  };
  const umbrellaReply = answer
    ? `${answer.tone === 'dry' ? 'Não deve precisar.' : 'Sim, leve.'} ${answer.title} ${answer.detail}`
    : '';
  let openReply: string | null = null;
  if (openAsk?.question === UMBRELLA) {
    openReply = umbrellaReply;
  } else if (openAsk) {
    for (let i = openAsk.from; i < messages.length - 1; i++) {
      if (messages[i].role === 'user' && messages[i].content === openAsk.question && messages[i + 1].role === 'assistant') {
        openReply = messages[i + 1].content;
      }
    }
  }
  const isLocalReading = AI_CONFIG.MODE !== 'gateway';

  return (
    <div className="app">
      <header className="top">
        <a className="brand" href="./" aria-label={`${APP_CONFIG.NAME}, início`}>
          <svg viewBox="0 0 32 32" aria-hidden="true" className="brand__mark">
            <rect x="11" y="4" width="10" height="24" rx="5" />
            <path d="M11 18h10v5a5 5 0 0 1-10 0Z" />
          </svg>
          {APP_CONFIG.NAME}
        </a>

        <div className="search" role="search">
          <Search className="search__icon" size={18} aria-hidden="true" />
          <label htmlFor="busca" className="sr-only">Buscar cidade</label>
          <input
            id="busca"
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onSearchKey}
            placeholder="Buscar cidade"
            autoComplete="off"
            role="combobox"
            aria-expanded={showResults}
            aria-controls="cidades"
            aria-activedescendant={showResults && results.length ? `cidade-${active}` : undefined}
          />
          {searching && <Loader2 className="search__spin" size={16} aria-label="Buscando" />}
          {query && !searching && (
            <button className="search__clear" onClick={() => setQuery('')} aria-label="Limpar busca">
              <X size={16} />
            </button>
          )}
          {showResults && (
            <ul id="cidades" className="results" role="listbox">
              {results.length ? (
                results.map((place, i) => (
                  <li
                    key={`${place.lat}-${place.lon}`}
                    id={`cidade-${i}`}
                    role="option"
                    aria-selected={i === active}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(place)}
                  >
                    <MapPin size={15} aria-hidden="true" />
                    <span>
                      <strong>{place.name}</strong>
                      <small>{[place.state, place.country].filter(Boolean).join(', ')}</small>
                    </span>
                  </li>
                ))
              ) : (
                <li className="results__empty">Nenhuma cidade encontrada para “{term}”.</li>
              )}
            </ul>
          )}
        </div>

        <button className="icon-btn" onClick={cycleTheme} aria-label={`${THEME_LABEL[theme]}. Clique para trocar.`} title={THEME_LABEL[theme]}>
          {theme === 'auto' ? <SunMoon size={19} /> : theme === 'light' ? <Sun size={19} /> : <Moon size={19} />}
        </button>
      </header>

      <main className="layout">
        <section className="answer" aria-live="polite">
          <p className="place">
            <MapPin size={15} aria-hidden="true" />
            {city || 'Localizando…'}
            {weather?.country ? `, ${weather.country}` : ''}
            {locationError ? (
              <button className="link" onClick={useMyLocation} disabled={locating}>
                <LocateFixed size={14} aria-hidden="true" /> {locating ? 'Localizando…' : 'Usar minha localização'}
              </button>
            ) : null}
          </p>

          {rainError ? (
            <div className="problem">
              <h1>Não conseguimos carregar a previsão de chuva.</h1>
              <button className="btn" onClick={() => void refetchRain()}>Tentar de novo</button>
            </div>
          ) : answer ? (
            <>
              <h1 className={`answer__title is-${answer.tone}`}>{answer.title}</h1>
              <p className="answer__detail">{answer.detail}</p>
            </>
          ) : (
            <h1 className="answer__title is-loading">{rainLoading || !city ? 'Consultando o céu…' : ''}</h1>
          )}

          {rainForecast && <RainGauges hours={rainForecast.next12Hours} />}
          {rainForecast && <p className="note">Próximas 12 horas. A água em cada tubo é o volume em mm; o número é a chance de chuva.</p>}
        </section>

        <section className="now" aria-label="Condições agora">
          {weatherError ? (
            <div className="problem">
              <p>Não conseguimos carregar o clima agora.</p>
              <button className="btn" onClick={() => void refetch()}>Tentar de novo</button>
            </div>
          ) : weather ? (
            <>
              <div className="now__main">
                <span className="now__icon"><ConditionIcon icon={weather.icon} size={44} /></span>
                <span className="now__temp">{weather.temperature}°</span>
                <span className="now__desc">
                  {weather.description}
                  <small>Sensação de {weather.feelsLike}°</small>
                </span>
              </div>
              <dl className="now__facts">
                <div><dt>Umidade</dt><dd>{weather.humidity}%</dd></div>
                <div><dt>Vento</dt><dd>{weather.windSpeed} km/h</dd></div>
                <div><dt>Pressão</dt><dd>{Math.round(weather.pressure)} hPa</dd></div>
                <div><dt>Visibilidade</dt><dd>{(weather.visibility / 1000).toFixed(1).replace('.', ',')} km</dd></div>
                <div><dt><Sunrise size={14} aria-hidden="true" /> Nascer do sol</dt><dd>{time(weather.sunrise)}</dd></div>
                <div><dt><Sunset size={14} aria-hidden="true" /> Pôr do sol</dt><dd>{time(weather.sunset)}</dd></div>
              </dl>
            </>
          ) : (
            <div className="now__loading">{weatherLoading ? 'Carregando condições…' : ''}</div>
          )}
        </section>

        <section className="week" aria-labelledby="t-semana">
          <h2 id="t-semana">Próximos dias</h2>
          {weather && rainForecast ? (
            <DailyOutlook days={weather.dailyForecast} rain={rainForecast.dailyOutlook} />
          ) : (
            <p className="muted">Carregando previsão…</p>
          )}
        </section>

        <aside className="side">
          <section aria-labelledby="t-leitura">
            <h2 id="t-leitura">Leitura do dia</h2>
            <p className="note">
              {isLocalReading
                ? 'Gerada por regras a partir dos dados acima, sem serviço de IA.'
                : 'Gerada pelo serviço de IA configurado, a partir dos dados acima.'}
            </p>
            {insightsLoading && insights.length === 0 ? (
              <p className="muted">Preparando…</p>
            ) : (
              <ul className="reading">
                {insights.map((item) => (
                  <li key={item.id} className={item.priority === 'high' ? 'is-key' : ''}>
                    <h3>{item.title}</h3>
                    <p>{item.content}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="t-perguntas">
            <h2 id="t-perguntas">Perguntas rápidas</h2>
            <div className="asks">
              {[UMBRELLA, 'Que roupa usar?', 'Dá para sair agora?'].map((question) => (
                <button
                  key={question}
                  className="chip"
                  aria-pressed={openAsk?.question === question}
                  aria-controls="qa-resposta"
                  onClick={() => toggleAsk(question)}
                  disabled={question === UMBRELLA ? !answer : !weather || (chatLoading && openAsk?.question !== question)}
                >
                  {question}
                </button>
              ))}
            </div>
            <div className="qa" id="qa-resposta" aria-live="polite">
              {openAsk && (
                <div className="qa__card">
                  <div className="qa__head">
                    <strong>{openAsk.question}</strong>
                    <button className="qa__close" onClick={() => setOpenAsk(null)} aria-label="Fechar resposta">
                      <X size={16} aria-hidden="true" />
                    </button>
                  </div>
                  <p>{openReply ?? 'Pensando…'}</p>
                </div>
              )}
            </div>
          </section>

          {recentSearches.length > 0 && (
            <section aria-labelledby="t-recentes">
              <div className="side__head">
                <h2 id="t-recentes">Cidades recentes</h2>
                <button className="link" onClick={clearRecentSearches}>Limpar</button>
              </div>
              <ul className="recent">
                {recentSearches.map((place) => (
                  <li key={`${place.lat}-${place.lon}`}>
                    <button onClick={() => choose(place)}>
                      {place.name}
                      <small>{place.country}</small>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </main>

      <footer className="foot">
        <p>Dados da Open-Meteo, atualizados a cada consulta.</p>
        <p>
          <a href="https://github.com/Vinicius-Calegari/AtmosIQ" target="_blank" rel="noopener">Código no GitHub</a>
        </p>
      </footer>
    </div>
  );
}
