/** Passed to `onGet` callbacks. */
export interface OnGetEvent<T = unknown> {
  /** The value read. Assigning replaces what `get` returns; the target is not changed. */
  value: T;
  /** Keys from the root to the value read. */
  readonly path: PropertyKey[];
}
/** Called when `get`, or a proxy API's `value`, reads a matching path. */
export type OnGetCallback<T = unknown> = (event: OnGetEvent<T>) => void;

/** Passed to `onSet` callbacks, before the value is written. */
export interface OnSetEvent<T = unknown, R = T> {
  /** The value about to be written. Assigning changes what is written. */
  newValue: T;
  /** The current value; for a root set, the target object itself. */
  readonly oldValue: R;
  /** Keys from the root to the property being set. */
  readonly path: PropertyKey[];
  /** True once any callback has called `preventDefault`. */
  readonly isDefaultPrevented: boolean;
  /** Stops the write and the `onAfterSet` callbacks. Other `onSet` callbacks still run. */
  preventDefault(): void;
}
/** Called before a matching path is set. */
export type OnSetCallback<T = unknown> = (event: OnSetEvent<T>) => void;

/** Passed to `onAfterSet` callbacks, after the value is written. */
export interface OnAfterSetEvent<T = unknown, R = T> {
  /** The value written. Read-only despite the type: assigning to it throws in strict mode. */
  newValue: T;
  /** The value before the write; for a root set, a copy of the target taken before the merge. */
  readonly oldValue: R;
  /** Keys from the root to the property set. */
  readonly path: PropertyKey[];
}
/** Called after a matching path is set. */
export type OnAfterSetCallback<T = unknown> = (event: OnAfterSetEvent<T>) => void;

/** Passed to `onDefault` callbacks when `set` meets a missing parent property. */
export interface OnDefaultEvent<T = unknown> {
  /** Keys from the root to the missing property, including it. */
  readonly traversedPath: PropertyKey[];
  /** Keys below it still to walk, excluding the property being set. */
  readonly remainingPath: PropertyKey[];
  /** Assign to supply the object to create there. Assigning null or undefined makes `set` throw. */
  value: T;
}
/** Called when `set` needs a parent object that does not exist. */
export type OnDefaultCallback<T = unknown> = (event: OnDefaultEvent<T>) => void;

/** The type of a path proxy: each property is another proxy for the deeper path, not the value there. */
export type ProxyOf<T> = { [K in keyof T]: ProxyOf<T[K]> };
