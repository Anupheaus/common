/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * @deprecated Deprecated in favour of MapOf or AnyObject.
 */
export interface IMap<T = any> {
  /** Value stored under `key`. */
  [key: string]: T;
}

/** Object used as a string-keyed dictionary of `T`. */
export interface MapOf<T> {
  /** Value stored under `key`. */
  [key: string]: T;
}

/** An object with any string keys and values. */
export interface AnyObject {
  /** Value of any property. */
  [key: string]: any;
}

/** A function with any arguments. */
export type AnyFunction<ReturnType = any> = (...args: any[]) => ReturnType;
/** A function with any arguments that returns a promise. */
export type AnyAsyncFunction<ReturnType = any> = (...args: any[]) => Promise<ReturnType>;


/** An entity identified by a string `id`. Importing it shadows TypeScript's built-in `Record<K, V>`. */
export interface Record {
  /** Unique identifier of the entity. */
  id: string;
}

/** A constructor that creates `T`. */
export type ConstructorOf<T = {}> = new (...args: any[]) => T;

// helpers
type IfAny<T, Y, N> = 0 extends (1 & T) ? Y : N;
type IsUnknown<T> = unknown extends T ? IfAny<T, never, true> : never;
type UnknownReplacer<T, K> = K extends [infer WithThis, ...infer WithRest]
  ? T extends [infer ReplaceThis, ...infer ReplaceRest]
  ? IsUnknown<ReplaceThis> extends never
  ? [ReplaceThis, ...UnknownReplacer<ReplaceRest, K>]
  : [WithThis, ...UnknownReplacer<ReplaceRest, WithRest>]
  : []
  : T;


/**
  * @summary GenericConstructorParameters takes two type arguments:
  * - T is a constructor
  * - K is a tuple of types (one type for each generic in the constructor)
  */
export type GenericConstructorParameters<T extends abstract new (...args: any) => any, K> = UnknownReplacer<ConstructorParameters<T>, K>;

/** A constructor or function producing `T`. Because it includes `Function`, any function is accepted. */
// tslint:disable-next-line:callable-types
export type TypeOf<T> = { new(...args: any[]): T; } | ((...args: any[]) => T) | Function; // Function & { prototype: T };

/** The keys in `T` that are not in `U`. */
export type Diff<T extends string | number | symbol, U extends string | number | symbol> = ({ [P in T]: P } & { [P in U]: never } & { [x: string]: never; })[T];

/** `T` without the keys `K`. Unlike the built-in `Omit`, which it shadows when imported, `K` must be keys of `T`. */
export type Omit<T, K extends keyof T> = Pick<T, Diff<keyof T, K>>;

/** The properties of `T` whose keys are not in `U`. */
export type Minus<T, U> = { [P in Diff<keyof T, keyof U>]: T[P] };

type UpsertableObject<T extends Record, TKey extends keyof T = keyof T> = (Pick<T, TKey> | Partial<T>);
/** Changes to a record: the picked keys `TKey`, or any partial. The type does not force `id` to be present. */
// type IfElsePrimitiveType<T, U> = T extends PrimitiveType ? T : U;
export type UpdatableRecord<T extends Record, TKey extends keyof T = keyof T> = UpsertableObject<T & Record, TKey>;
/** A record whose `id` is optional. */
export type NewRecord<T extends Record> = Omit<T, 'id'> & { id?: string; };
/** Either changes to a record or a new record. */
export type UpsertableRecord<T extends Record> = UpdatableRecord<T> | NewRecord<T>; // T | (Omit<T, keyof Record> & Partial<Record>);
/** `T`, or for records also a partial or `id`-less version. */
export type Upsertable<T> = T | (T extends Record ? UpsertableRecord<T> : T);
/** `T` if it has a string `id`, otherwise `never`. */
export type EnsureId<T> = T extends Record ? T : never;
/** `string`, `number` or `boolean`. */
export type PrimitiveType = string | number | boolean;
/** A primitive or any object. */
export type PrimitiveOrObjectType = PrimitiveType | AnyObject;
/** A primitive or a record. */
export type PrimitiveOrRecordType = PrimitiveType | Record;
/** `T` if it is a primitive, otherwise `never`. */
export type IsPrimitiveType<T> = T extends PrimitiveType ? T : never;
/** `T` if it is a primitive or object, otherwise `never`. */
export type IsPrimitiveOrObjectType<T> = T extends PrimitiveOrObjectType ? T : never;
/** `T` if it is a primitive or record, otherwise `never`. */
export type IsPrimitiveOrRecordType<T> = T extends PrimitiveOrRecordType ? T : never;
/** `T` without `null`, `undefined` and `void`. */
export type NonNullableOrVoid<T> = NonNullable<Exclude<T, void>>;

/** A value or a promise of it. */
export type PromiseMaybe<T = void> = T | Promise<T>;
/** A promise with no value. */
export type VoidPromise = Promise<void>;

/** `T` with every property optional, recursively, including array elements. */
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends (infer U)[] ? DeepPartial<U>[] : T[P] extends readonly (infer U)[] ? readonly DeepPartial<U>[] : DeepPartial<T[P]>
};

/** `T` with every property required, recursively, including array elements. */
export type DeepRequired<T> = {
  [P in keyof T]-?: T[P] extends (infer U)[] ? DeepRequired<U>[] : T[P] extends readonly (infer U)[] ? readonly DeepRequired<U>[] : DeepRequired<T[P]>
};

/** Something with a `dispose` method, as used by `Object.using`. Not the built-in `Symbol.dispose` protocol. */
export interface Disposable {
  /** Releases whatever the object holds. */
  dispose(): void;
}

/** `Promise<T>`, without double-wrapping a `T` that is already a promise. */
export type MakePromise<T> = T extends Promise<infer P> ? Promise<P> : Promise<T>;
/** The resolved type of a promise (one level), or `T` itself. */
export type UnPromise<T> = T extends Promise<infer P> ? P : T;
/** Same as `UnPromise`. */
export type NotPromise<T> = UnPromise<T>;

/** Any string, number, boolean, object or function. */
export type BaseType = string | number | object | boolean | Function;
/** `true` if `T` is a `BaseType`, otherwise `false`. */
export type IsBaseType<T> = T extends BaseType ? true : false;

/** Any constructor usable as a mixin base. */
export type MixinBaseType = new (...args: any[]) => any;
type GetProps<TBase> = TBase extends new (props: infer P) => any ? P : never;
type GetInstance<TBase> = TBase extends new (...args: any[]) => infer I ? I : never;
type EmptyConstructor<A, B> = new () => GetInstance<A> & GetInstance<B>;
type NonEmptyConstructor<A, B> = new (props: GetProps<A> & GetProps<B>) => GetInstance<A> & GetInstance<B>;
/** Constructor type creating the intersection of both instance types; it takes no arguments only if both constructors take none, otherwise their combined props. */
// eslint-disable-next-line @typescript-eslint/no-shadow
export type MergeMixinConstructor<MixinType, MixinBaseType> = MixinType extends new () => any
  ? MixinBaseType extends new () => any ? EmptyConstructor<MixinType, MixinBaseType> : NonEmptyConstructor<MixinType, MixinBaseType> : NonEmptyConstructor<MixinType, MixinBaseType>;

/** The basic shape of an error. */
export interface ErrorLike {
  /** Error message. */
  message: string;
  /** Stack trace. */
  stack?: string;
  /** Error name. */
  name?: string;
}

/** An item paired with a selection flag. */
export type Selectable<T> = { isSelected: boolean; item: T; };
