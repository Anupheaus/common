/** A time of day or amount of time as hours and minutes. A data contract: this library does not read or validate it. */
export interface Time {
  /** Hours part. */
  hours: number;
  /** Minutes part. */
  minutes: number;
}
