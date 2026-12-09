import './object';
import { v4 as uuid } from 'uuid';
import { customAlphabet } from 'nanoid';

const generateNanoId = customAlphabet('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', 8);

/** Methods added to the global `Math` object. */
export class MathExtensions {

  /** The all-zero UUID. */
  public emptyId(): string;
  public emptyId(this: Math): string {
    return '00000000-0000-0000-0000-000000000000';
  }

  /** A new random (v4) UUID. */
  public uniqueId(): string;
  public uniqueId(this: Math): string {
    return uuid();
  }

  /** A random 8-character ID of `A-Z` and `0-9`. Short, so far more likely to collide than `uniqueId`. */
  public nanoId(): string;
  public nanoId(this: Math): string {
    return generateNanoId();
  }

  /** Clamps `value` to the range `min`..`max`. Returns `min` if `min > max`. */
  public between(value: number, min: number, max: number): number;
  public between(this: Math, value: number, min: number, max: number): number {
    return this.max(min, Math.min(max, value));
  }

  /** Rounds to `decimalPlaces`; halves round towards positive infinity. Returns `NaN` for numbers written in exponent notation (e.g. `1e-7`). */
  public roundTo(x: number, decimalPlaces: number): number;
  public roundTo(this: Math, x: number, decimalPlaces: number): number {
    return +(this.round(x + `e+${decimalPlaces}` as unknown as number) + `e-${decimalPlaces}`);
  }

  /** Converts a fraction to a percentage (`0.1234` gives `12.3`), rounded to 1 decimal place. */
  public toPercentage(value: number): number;
  /** Converts a fraction to a percentage, rounded to `decimalPlaces`. */
  public toPercentage(value: number, decimalPlaces: number): number;
  public toPercentage(this: Math, value: number, decimalPlaces = 1): number {
    return this.roundTo(value * 100, decimalPlaces);
  }

}
