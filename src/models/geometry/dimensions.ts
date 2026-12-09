import type { Location } from './location';
import type { Size } from './size';

/** A rectangle as `top`, `left`, `width` and `height`. See `Geometry` for the `x` / `y` form. */
export interface Dimensions extends Location, Size { }
