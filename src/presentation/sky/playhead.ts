/**
 * The hour being looked at, from 0 (now) to 23. It changes every frame while
 * someone drags, so it lives outside React and drawing code subscribes to it.
 */
export interface Playhead {
  value: number;
  set: (value: number) => void;
  subscribe: (listener: (value: number) => void) => () => void;
}

export function createPlayhead(): Playhead {
  const listeners = new Set<(value: number) => void>();
  const playhead: Playhead = {
    value: 0,
    set(value) {
      playhead.value = Math.min(23, Math.max(0, value));
      listeners.forEach((listener) => listener(playhead.value));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return playhead;
}
