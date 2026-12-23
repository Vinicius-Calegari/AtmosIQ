/** Monotone cubic interpolation: smooth, and never overshoots the real values. */
export function curveThrough(values: number[]): (position: number) => number {
  const last = values.length - 1;
  const slope = values.slice(1).map((v, i) => v - values[i]);
  const tangent = values.map((_, i) => {
    if (i === 0) return slope[0] ?? 0;
    if (i === last) return slope[last - 1] ?? 0;
    return slope[i - 1] * slope[i] <= 0 ? 0 : (2 * slope[i - 1] * slope[i]) / (slope[i - 1] + slope[i]);
  });

  return (position) => {
    const p = Math.min(last, Math.max(0, position));
    const i = Math.min(last - 1, Math.floor(p));
    const t = p - i;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * values[i] +
      (t3 - 2 * t2 + t) * tangent[i] +
      (-2 * t3 + 3 * t2) * values[i + 1] +
      (t3 - t2) * tangent[i + 1]
    );
  };
}
