import { useCallback, useEffect, useRef, useState } from 'react';

export type ThemeChoice = 'auto' | 'light' | 'dark';

const KEY = 'atmosiq-tema';
const ORDER: ThemeChoice[] = ['auto', 'light', 'dark'];

function read(): ThemeChoice {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'auto';
  } catch {
    return 'auto';
  }
}

/**
 * "auto" follows the sky on screen: light by day, dark by night.
 * While a city loads (null) the last theme stays, so the page does not flash.
 */
export function useTheme(isNight: boolean | null) {
  const [choice, setChoice] = useState<ThemeChoice>(read);
  const lastNight = useRef(false);
  if (isNight !== null) lastNight.current = isNight;
  const theme = choice === 'auto' ? (lastNight.current ? 'dark' : 'light') : choice;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const cycle = useCallback(() => {
    setChoice((current) => {
      const next = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length];
      try {
        localStorage.setItem(KEY, next);
      } catch {
        /* the choice lasts for this visit only */
      }
      return next;
    });
  }, []);

  return { choice, cycle };
}
