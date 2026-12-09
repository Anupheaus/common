import { ArgumentInvalidError } from '../errors';

/** How `Currency.roundTo` rounds: to a `.99` ending (`upTo99`, `downTo99`) or to a whole number (`upTo0`, `downTo0`). */
export type CurrencyRounding = 'upTo99' | 'downTo99' | 'upTo0' | 'downTo0';

/** Currency rounding helpers. */
export const Currency = {
  /**
   * Returns the rounded number; `0`, `NaN` and `null`/`undefined` give `0`.
   * `upTo99`: `Math.ceil(value) - 0.01`, adding 1 first for a whole number (5 gives 5.99).
   * `downTo99`: does not round down as named. It usually returns `value` unchanged (5.5 stays 5.5); where `value - floor` is exactly 0.99 in floating point it returns `floor - 0.01`.
   * `upTo0` / `downTo0`: `Math.ceil` / `Math.floor`.
   * Throws `ArgumentInvalidError` for an unknown `rounding` (unless the result is already `0` as above).
   */
  roundTo(value: number, rounding: CurrencyRounding): number {
    if (value == null || isNaN(value) || value === 0) return 0;
    const ceil = Math.ceil(value);
    const floor = Math.floor(value);
    switch (rounding) {
      case 'upTo99': return (ceil === value ? ceil + 1 : ceil) - 0.01;
      case 'downTo99': return (value - floor !== 0.99 ? value : floor - 0.01);
      case 'upTo0': return ceil;
      case 'downTo0': return floor;
      default: throw new ArgumentInvalidError('rounding', rounding);
    }
  }
};
