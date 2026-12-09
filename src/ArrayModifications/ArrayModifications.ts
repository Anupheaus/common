import { Event } from '../events';
import type { PromiseMaybe, Record } from '../extensions';
import { is } from '../extensions';
import type { AddIsNewFlagToRecord, ArrayModificationsApplyToOptions } from './ArrayModificationsModels';

/** Plain-object form of a set of array modifications. */
export interface SerialisedArrayModifications<RecordType extends Record = Record> {
  /** Records to add. */
  added: RecordType[];
  /** Replacement records, matched by `id`. */
  updated: RecordType[];
  /** Ids of records to remove. */
  removed: string[];
}

/**
 * Tracks pending additions, updates and removals by record `id`, to be applied to an array later.
 * The three sets are independent and never reconciled: removing or updating a pending addition does not change it.
 */
export class ArrayModifications<RecordType extends Record>  {
  /** Creates an empty set of modifications. */
  constructor() {
    this.#added = new Map();
    this.#updated = new Map();
    this.#removed = new Set();
  }

  /** Pending additions by id. */
  #added: Map<string, RecordType>;
  /** Pending replacements by id. */
  #updated: Map<string, RecordType>;
  /** Ids pending removal. */
  #removed: Set<string>;

  /** Subscribe to veto additions: only consulted by `canAdd`, not by `add`. Handlers receive no arguments. */
  public onCanAdd = Event.create<() => PromiseMaybe<boolean>>();
  /** Subscribe to veto updates: only consulted by `canUpdate`, not by `update`. Handlers receive no arguments. */
  public onCanUpdate = Event.create<() => PromiseMaybe<boolean>>();
  /** Subscribe to veto removals: only consulted by `canRemove`, not by `remove`. Handlers receive no arguments. */
  public onCanRemove = Event.create<() => PromiseMaybe<boolean>>();

  /** Raised by `add`, with the record. */
  public onAdded = Event.create<(record: RecordType) => PromiseMaybe<void>>();
  /** Raised by `update`, with the record. */
  public onUpdated = Event.create<(record: RecordType) => PromiseMaybe<void>>();
  /** Raised by `remove`, with the id. */
  public onRemoved = Event.create<(id: string) => PromiseMaybe<void>>();
  /** Raised by `clear`. */
  public onCleared = Event.create<() => PromiseMaybe<void>>();
  /** Raised after every `add`, `update`, `remove` and `clear`, with only that change (not the accumulated set); all arrays are empty for `clear`. */
  public onModified = Event.create<(modifications: SerialisedArrayModifications<RecordType>) => PromiseMaybe<void>>();

  /** Records a pending addition, replacing any with the same id. Does not check `canAdd`; event handlers are not awaited. */
  public add(record: RecordType): void {
    this.#added.set(record.id, record);
    Event.raise(this.onAdded, record);
    Event.raise(this.onModified, { added: [record], updated: [], removed: [] });
  }

  /** Records a pending replacement, replacing any with the same id. Does not check `canUpdate`; event handlers are not awaited. */
  public update(record: RecordType): void {
    this.#updated.set(record.id, record);
    Event.raise(this.onUpdated, record);
    Event.raise(this.onModified, { added: [], updated: [record], removed: [] });
  }

  /** Records a pending removal. Does not check `canRemove`; event handlers are not awaited. */
  public remove(id: string): void;
  /** Records a pending removal of the record's id. A null or undefined argument is ignored. */
  public remove(record: RecordType): void;
  /** Implementation of the overloads above. */
  public remove(recordOrId: string | RecordType): void {
    if (recordOrId == null) return;
    const id = is.not.blank(recordOrId) ? recordOrId : (recordOrId as RecordType).id;
    this.#removed.add(id);
    Event.raise(this.onRemoved, id);
    Event.raise(this.onModified, { added: [], updated: [], removed: [id] });
  }

  /** Resolves true if every `onCanAdd` handler returns exactly `true`, or there are no handlers. */
  public async canAdd(): Promise<boolean> {
    const results = await Event.raise(this.onCanAdd);
    return results.every(result => result === true);
  }

  /** Resolves true if every `onCanUpdate` handler returns exactly `true`, or there are no handlers. */
  public async canUpdate(): Promise<boolean> {
    const results = await Event.raise(this.onCanUpdate);
    return results.every(result => result === true);
  }

  /** Resolves true if every `onCanRemove` handler returns exactly `true`, or there are no handlers. */
  public async canRemove(): Promise<boolean> {
    const results = await Event.raise(this.onCanRemove);
    return results.every(result => result === true);
  }

  /**
   * Returns a new array: `array` without removed ids, with updated records substituted, plus the pending additions (at the start unless `applyAddedAtTheEnd`).
   * Additions are shallow copies flagged `isNew: true`; they are included even if since removed, and ignore later updates. Updates for ids not in `array` are dropped.
   * Neither `array` nor these modifications are changed.
   */
  public applyTo(array: RecordType[], { applyAddedAtTheEnd = false }: ArrayModificationsApplyToOptions = {}): AddIsNewFlagToRecord<RecordType>[] {
    const added = Array.from(this.#added.values()).map(record => ({ ...record, isNew: true } as AddIsNewFlagToRecord<RecordType>));
    let newRecords: AddIsNewFlagToRecord<RecordType>[] = array.filter(({ id }) => !this.#removed.has(id));
    newRecords = newRecords.map(record => this.#updated.get(record.id) ?? record);
    return applyAddedAtTheEnd ? newRecords.concat(added) : added.concat(newRecords);
  }

  /** Discards all pending modifications and raises `onCleared` and `onModified`. */
  public clear(): void {
    this.#added.clear();
    this.#updated.clear();
    this.#removed.clear();
    Event.raise(this.onCleared);
    Event.raise(this.onModified, { added: [], updated: [], removed: [] });
  }

  /** Returns the pending modifications as new arrays (records are not copied). */
  public toJSON(): SerialisedArrayModifications<RecordType> {
    return {
      added: Array.from(this.#added.values()),
      updated: Array.from(this.#updated.values()),
      removed: Array.from(this.#removed.values()),
    };
  }
}