export const TYPICAL_QUANTILE = 0.7;

export const quantile = (sorted: number[], q: number): number =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))]!;

export const typicalOf = (sorted: number[]): number | null =>
  sorted.length ? quantile(sorted, TYPICAL_QUANTILE) : null;

export const BEYOND_HISTORY_SHARE = 0.25;

export const MIN_REMAINING_MS = 60_000;

export function remainingFor(history: number[], elapsedMs: number): number {
  const elapsed = elapsedMs / 1000;
  const longer = history.flatMap((d) => (d > elapsed ? [d - elapsed] : []));
  if (longer.length) {
    return Math.max(
      MIN_REMAINING_MS,
      quantile(
        longer.toSorted((a, b) => a - b),
        0.5,
      ) * 1000,
    );
  }
  return Math.max(MIN_REMAINING_MS, elapsedMs * BEYOND_HISTORY_SHARE);
}
