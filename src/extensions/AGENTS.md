# extensions

Type guards, coercion helpers, and prototype extensions that augment JavaScript built-ins globally.

## Overview

This module is the foundation of the library. It exports the `is` and `to` utility singletons, `Currency`, `ListItem`, `DeferredPromise`, and shared global types. It also adds methods to `Array`, `Object`, `Date`, `Map`, `Set`, `String`, `Promise`, `Function`, `Math`, `Reflect`, and `WeakMap` (instance and/or static) as side effects. Most other modules in this library depend on these extensions being registered.

Importing from `@anupheaus/common` (the package root) automatically triggers all side effects. There are no deep imports: everything here comes from the root.

## Contents

### Type guards and checks
- `is` — Singleton with type-narrowing checks: `is.null`, `is.string`, `is.number`, `is.boolean`, `is.array`, `is.promise`, `is.guid`, `is.function`, `is.class`, `is.object`, `is.deepEqual`, `is.shallowEqual`, `is.production`, and more. `is.not` has only `null`, `array`, `empty`, `blank` and `object`.
- `sameInstant` (`datetime.ts`) — Luxon `DateTime` same-instant check (`valueOf()`). `is.deepEqual` / `is.shallowEqual` use it for valid `DateTime`s (zone/locale ignored). Use `DateTime#equals` when zone and locale must match.

### Coercion and formatting
- `to` — Singleton for converting values between types: `to.string`, `to.number`, `to.boolean`, `to.date`, `to.type`. Also provides `to.serialise` / `to.deserialise` and `to.differences`. See [`to/AGENTS.md`](./to/AGENTS.md) for full detail.

### Domain helpers
- `Currency` — `Currency.roundTo(value, rounding)` only; no formatting or parsing.
- `ListItem` / `ListItems` — `{ id, text }` list entries (`ordinal`, `isDisabled` optional) used by the data filter models. `ListItems.create`, `.as`, `.is`.
- `DeferredPromise` / `PromiseState` — a promise settled from outside; also `Promise.createDeferred()`.

### Shared types (`global.ts`)
- `AnyObject`, `AnyFunction`, `PromiseMaybe`, `Record`, `MapOf`, `ConstructorOf`, `ErrorLike`, `PrimitiveType`, `NotPromise` — foundational types used across the library.

### Side-effect prototype extensions (imported for side effects only, not re-exported)
These files add methods to built-in types and are imported in `index.ts` for their side effects (`promise.ts` is also re-exported):
- `array.ts` — adds `findById`, `toMap`, `groupBy`, `sum`, `mapMany`, `last`, etc. to `Array`
- `object.ts` — adds static `Object.merge`, `Object.clone`, `Object.hash` and other helpers
- `date.ts` — adds `add`, `clone`, `format` and more to `Date`
- `function.ts`, `math.ts`, `promise.ts`, `reflect.ts`, `string.ts`, `map.ts`, `set.ts`, `weakMap.ts` — extend their respective built-in types

## Decision rationale

Prototype extensions were chosen over standalone utility functions for ergonomics — `array.findById(id)` reads more naturally than `findById(array, id)`. The trade-off is a modified global prototype, which is intentional and documented.

The `is` and `to` helpers are class instances (singletons) rather than plain modules. `is.not` is a separate object holding hand-written negations, not a mirror of `is`.

## Ambiguities and gotchas

- **`is.function` vs `is.class`**: `is.function` returns `false` for classes (detected by source text starting `class `). Use `is.class` to detect classes. This is non-obvious because `typeof MyClass === 'function'` is true.
- **`is.production`**: reads `process.env.NODE_ENV` and throws where `process` is not defined.
- **Prototype extensions are global**: once imported, they affect all code in the process. Libraries that depend on this package get the extensions too, whether they want them or not.
- **Equality**: choose `is.deepEqual` or `is.shallowEqual`. The optional third argument (`IsEqualOptions`) only has `ignoreUndefined`, default `true`.
- **`is.object`, `is.record`, `is.date` with `filter`**: don't pass them directly (`filter(is.object)`); call them from an arrow function.
- **`is.enum`** checks the enum's keys, not its values.
- **Type names**: importing `Record`, `Omit` or `Disposable` from this package shadows the TypeScript built-in of that name.
- **`to.string` second argument**: it is a format string for a number or `Date` value, and a default otherwise.

## Related

- [`to/AGENTS.md`](./to/AGENTS.md) — conversion, serialisation and differences
- [`../proxy/AGENTS.md`](../proxy/AGENTS.md) — `is.ts` imports `isProxySymbol` from proxy; `to.ts` uses `createProxyOf` internally
- [`../errors/AGENTS.md`](../errors/AGENTS.md) — `to.ts` uses `Error` and `InternalError` internally
