import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { weatherApi } from '@data/api/weatherApi';
import { createWeatherEntity, type WeatherEntity } from '@domain/entities/weather';
import { DEFAULT_LOCATION } from '@core/constants/api';
import type { Location } from '@core/types/weather';

interface UseWeatherResult {
  weather: WeatherEntity | null;
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
}

export function useWeather(selected: Location | null): UseWeatherResult {
  const location: Location = selected ?? DEFAULT_LOCATION;

  const { data, isLoading, error, refetch: refetchQuery } = useQuery({
    queryKey: ['weather-bundle', location.lat, location.lon],
    queryFn: () => weatherApi.getWeatherBundle(location.lat, location.lon, location),
    staleTime: 5 * 60 * 1000,
  });

  // Derived, never stored: a new city must not show the previous city's numbers.
  const { name, country, state, lat, lon } = location;
  const weather = useMemo(
    () => (data ? createWeatherEntity(data.current, data.forecast, data.hourly, { name, country, state, lat, lon }) : null),
    [data, name, country, state, lat, lon]
  );

  const refetch = useCallback(() => {
    void refetchQuery();
  }, [refetchQuery]);

  return { weather, isLoading, error: error as Error | null, refetch };
}
