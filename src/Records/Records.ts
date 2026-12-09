import { bind } from '../decorators';
import type { Record, UpsertableRecord } from '../extensions';
import { is } from '../extensions';

/** The kind of change that triggered a {@link Records} modification callback. */
export type RecordsModifiedReason = 'add' | 'remove' | 'update' | 'clear' | 'reorder';

/** Filters for {@link Records.onModified}. All supplied filters must pass; the callback is skipped when no changed record survives them. */
export interface OnModifiedOptions<T extends Record = Record> {
  /** Only notify for these reasons. Omit for all; an empty array means never notify. */
  acceptableReasons?: RecordsModifiedReason[];
  /** Only report changed records with these ids. Omit for all; an empty array means never notify. */
  acceptableIds?: string[];
  /** Only report changed records for which this returns true. `index` is the position within the changed records (after `acceptableIds`), not within the store. */
  filterOn?(record: T, index: number): boolean;
}

/**
 * In-memory store of records keyed by `id`, kept in insertion order, with change notifications.
 * Records are stored and returned by reference. Callbacks run synchronously.
 */
export class Records<T extends Record = Record> {
  /** Creates an empty store. */
  constructor();
  /** Creates a store from an array. When ids repeat, the last record wins. Ids are not validated here. */
  constructor(records: T[]);
  /** Creates a store from the map's values. The map's keys are ignored (each record's `id` is used) and the map itself is not retained. */
  constructor(records: Map<string, T>);
  constructor(records?: T[] | Map<string, T>) {
    const arrayOfRecords = (is.array(records) ? records : records instanceof Map ? Array.from(records.values()) : undefined) ?? [];
    this.#records = new Map(arrayOfRecords.map(record => [record.id, record]));
    this.#onModifiedCallbacks = new Set();
  }

  /** Records by id; map order is the store order. */
  #records: Map<string, T>;
  /** Registered listeners, already wrapped with their filters. */
  #onModifiedCallbacks: Set<(records: T[], reason: RecordsModifiedReason, allRecords: T[]) => void>;
  /** Lazily built set of ids; null when stale. */
  #idsSetCache: Set<string> | null = null;

  /** Marks the cached id set as stale. */
  #invalidateIdsCache(): void {
    this.#idsSetCache = null;
  }

  /** Returns the cached id set, building it if stale. */
  #getIdsSet(): Set<string> {
    if (this.#idsSetCache == null) this.#idsSetCache = new Set(this.#records.keys());
    return this.#idsSetCache;
  }

  /** Number of records in the store. */
  public get length(): number {
    return this.#records.size;
  }

  /** True when the store holds no records. */
  public get isEmpty(): boolean {
    return this.#records.size === 0;
  }

  /** Returns a new array of the record ids in store order. */
  @bind
  public ids(): string[] {
    return Array.from(this.#getIdsSet());
  }

  /** Returns the position of the record with this id, or -1 if there is none. */
  public indexOf(id: string): number;
  /** Returns the position of this exact object (reference equality, not by id), or -1. */
  public indexOf(record: T): number;
  /** Returns the position of the first record matching the predicate, or -1. */
  public indexOf(predicate: (record: T, index: number) => boolean): number;
  /** Implementation of the overloads above. */
  @bind
  public indexOf(arg: string | T | ((record: T, index: number) => boolean)): number {
    if (is.string(arg)) return this.ids().indexOf(arg);
    if (is.function(arg)) return this.toArray().findIndex(arg);
    return this.toArray().indexOf(arg);
  }

  /**
   * Adds records. A record whose id already exists replaces the stored one without any notification; only genuinely new records are reported, with reason `add`.
   * Throws if a record has no string `id`; records earlier in the array will already have been stored, with no notification.
   */
  public add(records: T[]): void;
  /**
   * Adds a record. If the id already exists the stored record is replaced and no listener is notified.
   * Throws if the record has no string `id`.
   */
  public add(record: T): void;
  /** Implementation of the overloads above. */
  @bind
  public add(recordOrRecords: T | T[]): void {
    const records = is.array(recordOrRecords) ? recordOrRecords : [recordOrRecords];
    const newRecords: T[] = [];
    records.forEach(record => {
      if (!is.string(record.id)) throw new Error('Unable to add record. No valid id found on the record.');
      if (!this.#records.has(record.id)) newRecords.push(record);
      this.#records.set(record.id, record);
    });
    if (newRecords.length === 0) return;
    this.#invalidateIdsCache();
    this.#invokeCallbacks(newRecords, 'add');
  }

  /** Calls `callback` with newly added records. Returns a function that unsubscribes. */
  @bind
  public onAdded(callback: (records: T[]) => void): () => void {
    return this.onModified(records => callback(records), { acceptableReasons: ['add'] });
  }

  /** Returns the stored record (not a copy) with this id, or undefined. */
  @bind
  public get(id: string): T | undefined {
    return this.#records.get(id);
  }

  /** Returns a new array of the records in store order; the records themselves are not copied. */
  @bind
  public toArray(): T[] {
    return Array.from(this.#records.values());
  }

  /** Returns a new map of id to record; the records themselves are not copied. */
  @bind
  public toMap(): Map<string, T> {
    return new Map(this.#records);
  }

  /** Removes the records with these ids. Unknown ids are ignored; listeners get one `remove` notification only if something was removed. */
  public remove(ids: string[]): void;
  /** Removes the record with this id. Does nothing if there is none. */
  public remove(id: string): void;
  /** Removes the stored records that share an `id` with any of these. Unknown ids are ignored. */
  public remove(records: T[]): void;
  /** Removes the stored record with the same `id` as this one. Does nothing if there is none. */
  public remove(record: T): void;
  /** Implementation of the overloads above. */
  @bind
  public remove(arg: string | string[] | T | T[]): void {
    const ids = is.string(arg) ? [arg] : is.array(arg) ? arg.map(value => is.string(value) ? value : value.id) : [arg.id];
    const idsSet = new Set(ids);
    const recordsToRemove: T[] = [];
    for (const record of this.#records.values()) {
      if (idsSet.has(record.id)) recordsToRemove.push(record);
    }
    if (recordsToRemove.length === 0) return;
    recordsToRemove.forEach(({ id }) => this.#records.delete(id));
    this.#invalidateIdsCache();
    this.#invokeCallbacks(recordsToRemove, 'remove');
  }

  /** Calls `callback` with records removed by `remove` (not by `clear`). Returns a function that unsubscribes. */
  @bind
  public onRemoved(callback: (records: T[]) => void): () => void {
    return this.onModified(records => callback(records), { acceptableReasons: ['remove'] });
  }

  /** Removes all records and notifies with reason `clear`. No notification if already empty. */
  @bind
  public clear(): void {
    if (this.#records.size === 0) return;
    const oldRecords = this.toArray();
    this.#records.clear();
    this.#invalidateIdsCache();
    this.#invokeCallbacks(oldRecords, 'clear');
  }

  /** Calls `callback` with the records that `clear` removed. Returns a function that unsubscribes. */
  @bind
  public onCleared(callback: (records: T[]) => void): () => void {
    return this.onModified(records => callback(records), { acceptableReasons: ['clear'] });
  }

  /**
   * Replaces stored records with those supplied, matched by `id`. Unknown ids are ignored (nothing is added).
   * Listeners only get records that are not deeply equal to what was stored. Throws if the array is empty.
   */
  public update(records: T[]): void;
  /**
   * Replaces the stored record with the same `id`; ignored if there is none, and no notification if deeply equal.
   * The record must be a plain object: a class instance passed on its own is silently ignored (pass it in an array instead).
   */
  public update(record: T): void;
  /**
   * Replaces each of these records with the result of `predicate`; unknown ids are ignored. Throws if `ids` is empty.
   * Return a new object: mutating the given one in place is not detected as a change. Keep the same `id`, otherwise the new record is added and the old one remains.
   */
  public update(ids: string[], predicate: (record: T) => T): void;
  /**
   * Replaces one record with the result of `predicate`; does nothing if the id is unknown.
   * Return a new object: mutating the given one in place is not detected as a change. Keep the same `id`, otherwise the new record is added and the old one remains.
   */
  public update(id: string, predicate: (record: T) => T): void;
  /** Implementation of the overloads above. */
  @bind
  public update(...args: unknown[]): void {
    const idOrRecordOrRecords = args[0] as string | string[] | T | T[] | undefined;
    if (idOrRecordOrRecords == null) throw new Error('Unable to update record. No record or id provided.');
    const ids = is.string(idOrRecordOrRecords) ? [idOrRecordOrRecords] : is.array(idOrRecordOrRecords) ? idOrRecordOrRecords.map(value => is.string(value) ? value : value.id) : [idOrRecordOrRecords.id];
    if (ids.length === 0) throw new Error('Unable to update record(s). No valid id(s) provided or found on the record(s).');
    let predicate = args[1] as (record: T) => T;
    if (!is.function(predicate)) predicate = record => {
      if (is.array(idOrRecordOrRecords)) return (idOrRecordOrRecords.findById(record.id) ?? record) as T;
      if (is.plainObject(idOrRecordOrRecords)) return idOrRecordOrRecords;
      return record;
    };
    const idsSet = new Set(ids);
    this.#update(record => idsSet.has(record.id) ? predicate(record) : record, 'update');
  }

  /**
   * Calls `callback` with the new version of the record with this id each time it is updated. Returns a function that unsubscribes.
   * Throws if the id is not a string.
   */
  public onUpdated(id: string, callback: (record: T) => void): () => void;
  /** Intended to report every update, but currently the callback is never called. Use `onModified` with `acceptableReasons: ['update']` instead. */
  public onUpdated(callback: (records: T[]) => void): () => void;
  /** Implementation of the overloads above. */
  @bind
  public onUpdated(...args: unknown[]): () => void {
    const id = (args.length > 1 ? args[0] : undefined) as string;
    const callback = (is.function(args[1]) ? args[1] : is.function(args[0]) ? args[0] : undefined) as ((records: T | T[]) => void) | undefined;
    if (args.length > 1 && !is.string(id)) throw new Error('Unable to listen for updates. No valid id provided.');
    if (callback == null) throw new Error('Unable to listen for updates. No valid callback provided.');
    return this.onModified(records => {
      if (args.length > 1) callback(records[0]!); else callback(records);
    }, { acceptableIds: [id], acceptableReasons: ['update'] });
  }

  /**
   * Updates records whose id exists and adds the rest, notifying `update` and then `add` separately.
   * A record with a blank or missing id is given a new one, assigned onto the object passed in.
   */
  public upsert(records: UpsertableRecord<T>[]): void;
  /**
   * Updates the record if its id exists, otherwise adds it. A blank or missing id is filled in on the object passed in.
   * Updating an existing record with a class instance passed on its own does nothing (see `update`).
   */
  public upsert(record: UpsertableRecord<T>): void;
  /** Implementation of the overloads above. */
  @bind
  public upsert(recordOrRecords: UpsertableRecord<T> | UpsertableRecord<T>[]): void {
    const records = (is.array(recordOrRecords) ? recordOrRecords : [recordOrRecords]) as T[];
    records.forEach(record => {
      if (is.not.blank(record.id)) return;
      record.id = Math.uniqueId();
    });
    const allIdsSet = this.#getIdsSet();
    const existingRecords = [] as T[];
    const newRecords = [] as T[];
    records.forEach(record => allIdsSet.has(record.id) ? existingRecords.push(record) : newRecords.push(record));
    if (existingRecords.length > 0) this.update(existingRecords);
    if (newRecords.length > 0) this.add(newRecords);
  }

  /** Returns a new array of the records matching the predicate. */
  @bind
  public filter(predicate: (record: T, index: number) => boolean): T[] {
    return this.toArray().filter(predicate);
  }

  /** Returns the first record matching the predicate, or undefined. */
  @bind
  public find(predicate: (record: T, index: number) => boolean): T | undefined {
    return this.toArray().find(predicate);
  }

  /** Maps the records, in store order, to a new array. */
  @bind
  public map<R>(predicate: (record: T, index: number) => R): R[] {
    return this.toArray().map(predicate);
  }

  /** True if a record with this id is stored. */
  @bind
  public has(id: string): boolean {
    return this.#records.has(id);
  }

  /** Returns a new store holding the same record objects (shallow). Listeners are not copied. */
  @bind
  public clone(): Records<T> {
    return new Records(this.#records);
  }

  /**
   * Subscribes to all changes. `records` are those affected (after the option filters); `allRecords` is the whole store after the change, unfiltered.
   * For `reorder`, `records` is every record. Returns a function that unsubscribes.
   */
  @bind
  public onModified(callback: (records: T[], reason: RecordsModifiedReason, allRecords: T[]) => void, { acceptableIds, acceptableReasons, filterOn }: OnModifiedOptions<T> = {}): () => void {
    const callbackWrapper = (records: T[], reason: RecordsModifiedReason, allRecords: T[]) => {
      if (is.array(acceptableReasons) && !acceptableReasons.includes(reason)) return;
      if (is.array(acceptableIds)) {
        const acceptableIdsSet = new Set(acceptableIds);
        records = records.filter(({ id }) => acceptableIdsSet.has(id));
      }
      if (is.function(filterOn)) records = records.filter(filterOn);
      if (records.length === 0) return;
      callback(records, reason, allRecords);
    };
    this.#onModifiedCallbacks.add(callbackWrapper);
    return () => this.#onModifiedCallbacks.delete(callbackWrapper);
  }

  /**
   * Reorders the store to follow `ids`; records not listed go to the end in their existing order.
   * A listed id whose position in `ids` is at or beyond the record count (possible when `ids` has unknown or repeated entries) does not sort ahead of unlisted records.
   * Notifies `reorder` even if the order did not change.
   */
  @bind
  public reorder(ids: string[]): void {
    let records = this.toArray();
    const maxLength = records.length;
    const idToIndex = new Map(ids.map((id, i) => [id, i]));
    records = records.orderBy(({ id }) => idToIndex.get(id) ?? maxLength);
    this.#records = new Map(records.map(record => [record.id, record]));
    this.#invalidateIdsCache();
    this.#invokeCallbacks(records, 'reorder');
  }

  /** Applies `delegate` to every record and notifies with those that are no longer deeply equal. */
  #update(delegate: (record: T, index: number) => T, reason: RecordsModifiedReason): void {
    const updatedRecords: T[] = [];
    let index = 0;
    for (const record of this.#records.values()) {
      const newRecord = delegate(record, index);
      if (!is.deepEqual(record, newRecord)) {
        updatedRecords.push(newRecord);
        this.#records.set(newRecord.id, newRecord);
      }
      index++;
    }
    if (updatedRecords.length === 0) return;
    this.#invokeCallbacks(updatedRecords, reason);
  }

  /** Notifies all listeners with the affected records and a snapshot of the whole store. */
  #invokeCallbacks(records: T[], reason: RecordsModifiedReason): void {
    const allRecords = Array.from(this.#records.values());
    this.#onModifiedCallbacks.forEach(callback => callback(records, reason, allRecords));
  }

}