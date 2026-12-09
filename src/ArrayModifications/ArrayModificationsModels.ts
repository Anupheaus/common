import type { Record } from '../extensions';

/** A record as returned by `ArrayModifications.applyTo`, where `isNew` marks a pending addition. */
export type AddIsNewFlagToRecord<T extends Record> = T & { isNew?: boolean; };

/** Options for `ArrayModifications.applyTo`. */
export interface ArrayModificationsApplyToOptions {
  /** Append additions after the existing records instead of before them. Defaults to false. */
  applyAddedAtTheEnd?: boolean;
}
