import type { Size } from './size';
import type { Coordinates } from './coordinates';

/** A rectangle as `x`, `y`, `width` and `height`. See `Dimensions` for the `top` / `left` form. */
export interface Geometry extends Coordinates, Size { }
