import type { Unsubscribe } from '../events';
import { is } from '../extensions';

/** What changed a collection. */
type CollectionModifiedReason = 'add' | 'remove' | 'clear';

/**
 * Set-like collection of unique items (compared as in `Set`), kept in insertion order, with change notifications.
 * Callbacks run synchronously.
 */
export class Collection<T> {
  /** Creates an empty collection. */
  public constructor();
  /** Creates a collection from the array, dropping duplicates. The array is not retained. */
  public constructor(items: T[]);
  public constructor(items?: T[]) {
    this.#items = new Set(items ?? []);
    this.#callbacks = new Set();
  }

  /** The items held. */
  #items: Set<T>;
  /** Registered listeners. */
  #callbacks: Set<(items: T[], reason: CollectionModifiedReason) => void>;

  /** Number of items in the collection. */
  public get length(): number { return this.#items.size; }

  /** Adds an item; does nothing (no notification) if it is already present. An array argument is always treated as a list of items. */
  public add(item: T): void;
  /** Adds those not already present and notifies once. An item repeated within the array is stored once but listed twice in the notification. */
  public add(items: T[]): void;
  /** Implementation of the overloads above. */
  public add(itemOrItems: T[] | T): void {
    const items = (is.array(itemOrItems) ? itemOrItems : [itemOrItems])
      .filter(item => !this.#items.has(item));
    if (items.length === 0) return;
    items.forEach(item => this.#items.add(item));
    this.#raiseEvent(items, 'add');
  }

  /** Removes an item; does nothing if it is not present. An array argument is always treated as a list of items. */
  public remove(item: T): void;
  /** Removes those present and notifies once; others are ignored. */
  public remove(items: T[]): void;
  /** Implementation of the overloads above. */
  public remove(itemOrItems: T[] | T): void {
    const items = (is.array(itemOrItems) ? itemOrItems : [itemOrItems])
      .filter(item => this.#items.has(item));
    if (items.length === 0) return;
    items.forEach(item => this.#items.delete(item));
    this.#raiseEvent(items, 'remove');
  }

  /** True if the item is in the collection. */
  public has(item: T): boolean {
    return this.#items.has(item);
  }
  /** Returns a new array of all items. */
  public get(): T[];
  /** Returns the item at this position in insertion order, or undefined if out of range (negative indexes included). */
  public get(index: number): T | undefined;
  /** Implementation of the overloads above. */
  public get(index?: number): T[] | T | undefined {
    const allItems = this.toArray();
    return index == null ? allItems : allItems[index];
  }

  /** Removes all items and notifies with reason `clear`, even if the collection was already empty. */
  public clear(): void {
    const items = this.toArray();
    this.#items.clear();
    this.#raiseEvent(items, 'clear');
  }

  /** Returns a new array of all items. */
  public toArray(): T[] {
    return Array.from(this.#items);
  }

  /** Subscribes to all changes with the affected items. Subscribing the same function twice registers it once. Returns a function that unsubscribes. */
  public onModified(callback: (items: T[], reason: CollectionModifiedReason) => void): Unsubscribe {
    this.#callbacks.add(callback);
    return () => this.#callbacks.delete(callback);
  }

  /** Calls `callback` with newly added items. Returns a function that unsubscribes. */
  public onAdded(callback: (items: T[]) => void): Unsubscribe {
    return this.onModified((items, reason) => {
      if (reason === 'add') callback(items);
    });
  }

  /** Calls `callback` with items removed by `remove` (not by `clear`). Returns a function that unsubscribes. */
  public onRemoved(callback: (items: T[]) => void): Unsubscribe {
    return this.onModified((items, reason) => {
      if (reason === 'remove') callback(items);
    });
  }

  /** Calls `callback` with the items `clear` removed (possibly none). Returns a function that unsubscribes. */
  public onCleared(callback: (items: T[]) => void): Unsubscribe {
    return this.onModified((items, reason) => {
      if (reason === 'clear') callback(items);
    });
  }

  /** Notifies all listeners. */
  #raiseEvent(items: T[], reason: CollectionModifiedReason): void {
    this.#callbacks.forEach(callback => callback(items, reason));
  }

}