import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Loader2, LocateFixed, MapPin, Search, X } from 'lucide-react';
import { UI_CONFIG } from '@core/constants/api';
import type { Location } from '@core/types/weather';

interface CitySearchProps {
  recent: Location[];
  locating: boolean;
  /** Set when the last search could not reach the service. */
  error: string | null;
  search: (query: string) => Promise<Location[]>;
  onChoose: (place: Location) => void;
  onLocate: () => void;
  onClearRecent: () => void;
}

const keyOf = (place: Location) => `${place.lat},${place.lon}`;

export function CitySearch({ recent, locating, error, search, onChoose, onLocate, onClearRecent }: CitySearchProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Location[]>([]);
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const term = query.trim();
  const typed = term.length >= 2;

  useEffect(() => {
    if (!typed) {
      setSearching(false);
      setResults([]);
      setActive(0);
      return;
    }
    let live = true;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      const found = await search(term);
      if (!live) return;
      setResults(found);
      setActive(0);
      setSearching(false);
    }, UI_CONFIG.DEBOUNCE_DELAY);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [search, term, typed]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [open]);

  const places = typed ? results : recent;
  // With nothing typed, the first option is the device location.
  const offset = typed ? 0 : 1;
  const count = places.length + offset;

  const close = () => {
    setQuery('');
    setOpen(false);
    inputRef.current?.blur();
  };
  const pick = (i: number) => {
    if (i < offset) onLocate();
    else onChoose(places[i - offset]);
    close();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      if (query) setQuery('');
      else close();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) setOpen(true);
      else if (count && !searching) setActive((i) => (i + (event.key === 'ArrowDown' ? 1 : -1) + count) % count);
    } else if (event.key === 'Enter' && open && count && !searching) {
      event.preventDefault();
      pick(active);
    }
  };

  const showList = open && !(typed && searching);
  const option = (i: number) => ({
    id: `cidade-${i}`,
    role: 'option' as const,
    'aria-selected': i === active,
    onPointerEnter: () => setActive(i),
    onMouseDown: (event: React.MouseEvent) => event.preventDefault(),
    onClick: () => pick(i),
  });

  return (
    <div className="search" role="search" ref={rootRef}>
      <Search className="search__icon" size={18} aria-hidden="true" />
      <label htmlFor="busca" className="sr-only">Buscar cidade</label>
      <input
        id="busca"
        ref={inputRef}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder="Buscar cidade"
        autoComplete="off"
        spellCheck={false}
        role="combobox"
        aria-expanded={showList}
        aria-controls="cidades"
        aria-autocomplete="list"
        aria-activedescendant={showList && count ? `cidade-${active}` : undefined}
      />
      {typed && searching && <Loader2 className="search__spin" size={18} aria-label="Buscando" />}
      {query && !searching && (
        <button
          type="button"
          className="search__clear"
          onClick={() => {
            setQuery('');
            inputRef.current?.focus();
          }}
          aria-label="Limpar busca"
        >
          <X size={18} />
        </button>
      )}

      {showList && (
        <div className="results">
          <ul id="cidades" role="listbox" aria-label="Cidades">
            {!typed && (
              <li {...option(0)}>
                <LocateFixed size={18} aria-hidden="true" />
                <span><strong>{locating ? 'Localizando…' : 'Usar minha localização'}</strong></span>
              </li>
            )}
            {places.map((place, i) => (
              <li key={keyOf(place)} {...option(i + offset)}>
                <MapPin size={18} aria-hidden="true" />
                <span>
                  <strong>{place.name}</strong>
                  <small>{[place.state, place.country].filter(Boolean).join(', ')}</small>
                </span>
              </li>
            ))}
          </ul>
          {typed && places.length === 0 && (
            <p className="results__empty" role="status">
              {error ?? `Nenhuma cidade encontrada para “${term}”. Confira a grafia ou tente uma cidade próxima.`}
            </p>
          )}
          {!typed && recent.length > 0 && (
            <button type="button" className="results__clear" onClick={onClearRecent}>Limpar cidades recentes</button>
          )}
        </div>
      )}
    </div>
  );
}
