/** Preserve upstream truthiness while explicitly narrowing optional source fields. */
export function hasText(value: string | null | undefined): value is string {
  return value !== null && value !== undefined && value.length > 0;
}

export function hasNonZeroNumber(value: number | null | undefined): value is number {
  return value !== null && value !== undefined && value !== 0 && !Number.isNaN(value);
}
