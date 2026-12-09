# @anupheaus/common — Agent Guide

## Before making changes

<EXTREMELY_IMPORTANT>
You MUST read [`../agents/agents.md`](../agents/agents.md) before doing anything else in this repo. This is non-negotiable and cannot be skipped under any circumstances.
</EXTREMELY_IMPORTANT>

---

A TypeScript utility and data-structure library providing extensions, errors, events, collections, proxy utilities, and more.

---

## Overview

- **Package:** `@anupheaus/common`
- **Repository:** https://github.com/Anupheaus/common
- **Registry:** GitHub Packages (`@anupheaus:registry=https://npm.pkg.github.com`)
- **License:** Apache-2.0
- **Runtime:** Node.js and browser (where applicable). `createSettings`, file-based logger output and the `@anupheaus/common/node` entry assume a Node environment.

The library is built with TypeScript, exports from `./dist/index.mjs` (and the Node-only `./dist/node.mjs`) with typings in the matching `.d.mts` files, and is organised into focused modules under `src/`. Test files follow `*.tests.ts`; run once with `pnpm run test` (CI uses `pnpm run test-ci`, watch mode is `pnpm run test:watch`).

---

## Main Modules

> **Using this package from another project?** These guides are in `node_modules/@anupheaus/common/`: this file at the root, module guides at `src/<module>/AGENTS.md`. Only the guides are published under `src/`; the code is built into `dist/`, so other `src/` paths named in them are not there. `docs/` and `../agents/agents.md` are linked but not published. The instructions to read `../agents/agents.md` and about editing `docs/`, and the test and repo conventions, apply only to work on this repo itself.

### Complex modules — see their own AGENTS.md

- **[`src/extensions/`](./src/extensions/AGENTS.md)** — `is`, `to`, `Currency`, `ListItem`, global types, and extensions to many built-in types. Importing from the package root triggers all side effects.
- **[`src/errors/`](./src/errors/AGENTS.md)** — Typed, serialisable error classes, some with status codes, that can be rebuilt from their `toJSON()` form. NOTE: the base class is exported as `Error` — it shadows `globalThis.Error`.
- **[`src/events/`](./src/events/AGENTS.md)** — `Event`: typed pub/sub with three execution modes (concurrent, in-turn, passthrough) and optional replay to late subscribers.
- **[`src/models/`](./src/models/AGENTS.md)** — Shared value types for data APIs (filters, pagination, sorts), geometry, arrays, and dates. The common contract between UI, API, and data layers.
- **[`src/proxy/`](./src/proxy/AGENTS.md)** — `createProxyOf`: observable proxy with intercept hooks for get, set, after-set, and default. Includes `isSet` tracking and `getProxyApiFrom` for inspecting a path on an existing proxy.
- **[`src/logger/`](./src/logger/AGENTS.md)** — Levelled logger (silly–always) with sub-loggers, batching listeners, and remote sinks (Grafana Loki, New Relic; Axiom from `@anupheaus/common/node`).
- **[`src/auditor/`](./src/auditor/AGENTS.md)** — Append-only audit log with diff/apply history and time-travel reconstruction over entity state.

### Simpler modules — documented here

**Decorators (`src/decorators/`)**
- `@bind` — Binds a method to its instance; use on methods passed as callbacks to avoid losing `this`. Each read gives a new function, so keep the reference if you need to unsubscribe it.
- `@throttle(timeout | props)` — Caches a method's return value for a duration. The cache is per argument values, or a single result with `props.ignoreArguments`, and is shared by all instances of the class. Methods only: it has no effect on getters.

**Cancellation (`src/cancellationToken/`)**
- `CancellationToken` — Create with `CancellationToken.create()`. Call `.cancel(reason?)` to cancel; register with `.onCancelled(callback)` (there is no way to unregister); check `.isCancelled` and `.reason`. Use to abort async workflows or cleanup on unmount.

**Settings (`src/settings/`)**
- `createSettings(delegate)` — Builds a settings object from `process.env`. `from.env(key, options?)` reads an environment variable; options are `defaultValue` (its type also picks the conversion), `isRequired` and `transform`. Without a `defaultValue` the variable is required. `from.preset.mode` returns `'development'` when `NODE_ENV` is `dev` or `development`, otherwise `'production'`, and throws when it is unset. **Node-only.**

**Wrappers (`src/wrappers/`)**
- `repeatOnError(delegate, config)` — Retries `delegate` on failure, immediately (no delay). Config needs `maxAttempts` (total attempts; `0` is unlimited) and/or `onAttempt` (return `false` to stop); `onSuccess` and `onFailure` are optional. Supports sync and async delegates, but `onSuccess` is only called for sync ones.

**Utils (`src/utils/`)**
- `chain(...funcs)` — Returns a function that calls each of them with the same arguments and returns the first one's result. It is not a pipeline: results are not passed along.
- `memoize(func, config?)` — Caches results by a hash of the argument values.
- `debounce(func, timeout = 200)` — Returns a debounced function that returns a promise and has `cancel()`.

**Subscriptions (`src/subscriptions/`)**
- `createSubscriber<TFunc>()` — Returns `{ subscribe(callback): Unsubscribe, invoke(...args) }`; `invoke` returns the callbacks' results. Simpler than `Event` when you don't need ordering, modes, or previous-event replay. Prefer `Event` for complex lifecycles.

**Records (`src/Records/`)**
- `Records<T extends Record>` — In-memory store of id-keyed entities. Methods include `add`, `remove`, `update`, `upsert`, `clear`, `reorder`, `get(id)`, `has(id)`, `toArray()`, `ids()`, `indexOf`. Fires `onModified` (and filtered variants) with reason: `'add' | 'remove' | 'update' | 'clear' | 'reorder'`.

**Collection (`src/Collection/`)**
- `Collection<T>` — Set-like collection (no id requirement). Methods: `add`, `remove`, `clear`, `has`, `get`/`toArray`, `onModified`/`onAdded`/`onRemoved`/`onCleared`.

**ArrayModifications (`src/ArrayModifications/`)**
- `ArrayModifications<RecordType>` — Tracks add/update/remove deltas for a record set. `add`, `update` and `remove` always record the change: the guard events (`onCanAdd`, `onCanUpdate`, `onCanRemove`) are only consulted when you call `canAdd()`, `canUpdate()` or `canRemove()` first. `applyTo(array, options?)` returns a new array with the modifications applied; `toJSON()` returns a `SerialisedArrayModifications` for persistence.

**DoubleMap (`src/DoubleMap/`)**
- `DoubleMap<K1, K2, V>` — Two-key map: `get(k1, k2)`, `set(k1, k2, value)`, `delete`, `clear`, `keys()`, `values()`, `clone`. Use for row+column or source+target lookups.

---

## Entry Points

- **Main:** Import from `@anupheaus/common`. The root `index.ts` imports all extensions for side effects, then re-exports each module.
- **Node-only:** `@anupheaus/common/node` exports `useAxiom` and `AxiomLogOptions`.
- **No deep imports:** the package exports only these two entries.

---

## Dependencies (notable)

| Dependency | Used by |
|-----------|---------|
| `luxon` | auditor (timestamps), logger, models, extensions (dates, serialisation) |
| `fast-equals` | `is.deepEqual` / `is.shallowEqual` |
| `object-hash` | `Object.hash` (used by `@throttle` and `memoize`) |
| `just-diff` | auditor, `to.differences` |
| `just-diff-apply` | auditor |
| `numeral` | `to.string` (number formatting) |
| `inflection` | `to.plural` |
| `uuid` | `Math.uniqueId`, `Object.stringify`, logger |
| `nanoid` | `Math.nanoId` |

---

## Conventions

- **Repo-file guard tests** (e.g. CI workflow assertions) live under `src/ci/*.tests.ts` so mocha's `src/**/*.tests.ts` spec picks them up; they parse YAML by line/indentation because the repo has no YAML dependency.
- **`Record`**: entities with at least an `id: string` field. Used by `Records`, `ArrayModifications`, and `auditor`.
- **`Unsubscribe`**: a `() => void` returned by subscribe calls (not by `CancellationToken.onCancelled`). Store and call to remove the listener.
- **`PromiseMaybe<T>`**: `T | Promise<T>` — used in events and extensions for functions that may or may not be async.

---

## Decision rationale

- **`Event` vs `createSubscriber`**: `Event` is the full-featured primitive (modes, ordering, previous-event replay, disposal). `createSubscriber` is a lightweight alternative for simple broadcast with no lifecycle requirements.
- **Prototype extensions**: chosen for ergonomics (`array.findById(id)` > `findById(array, id)`). The trade-off is global prototype mutation, which is intentional. Libraries depending on this package inherit the extensions.
- **Error serialisation via `@error` marker**: avoids colliding with common `type` fields in API payloads and is visually distinct when inspecting serialised data.

---

## Ambiguities and gotchas

- **`import { Error }` shadows `globalThis.Error`**: any file that imports `Error` from this package loses the built-in. Use `import { Error as CommonError }` or `globalThis.Error` explicitly.
- **Prototype extensions in browsers**: extensions like `Array.prototype.findById` are safe in most browser contexts, but can conflict with third-party libraries that also extend built-ins. Test for conflicts when integrating.
- **`createSettings` is Node-only**: it reads `process.env` directly. Do not use in browser builds.
- **`is.production` is Node-only**: reads `process.env.NODE_ENV`. Throws if `process` is not defined.
- **Errors and `to.serialise`**: errors do not survive a `to.serialise` / `to.deserialise` round trip (a native `Error` becomes `"{}"`). Serialise library errors with `JSON.stringify`.
- **Lenient parsing**: `to.number('-5')` is `5`, `to.number('1,000')` is `1`, and `to.boolean('false', true)` is `true`. `createSettings` converts numbers and booleans the same way, and a boolean setting of `1` or `0` throws.
- **`array.syncWith` and removals**: if the only change is a removal, the original array is returned.
- **`Records.onUpdated(callback)`** without an id never fires; use `onModified` with `acceptableReasons: ['update']`.

---

## Quick Reference

| Task | Export |
|-----------------------------|--------------------------------------|
| Type checks / defaults | `is`, `is.not` |
| Parse/format/serialise | `to` |
| Throw structured errors | errors module (e.g. `ValidationError`) |
| Pub/sub events | `Event` or `createSubscriber` |
| Cancel async work | `CancellationToken` |
| Retry on failure | `repeatOnError` |
| Bind method to `this` | `@bind` |
| Throttle method calls | `@throttle` |
| Memoize / debounce | `memoize`, `debounce` |
| Observable/lazy objects | `createProxyOf`, `getProxyApiFrom` |
| Id-based record collection | `Records` |
| Unique item collection | `Collection` |
| Two-key map | `DoubleMap` |
| Track add/update/remove | `ArrayModifications` |
| Audit log / time-travel | `auditor` |
| Env-based config (Node) | `createSettings` |
| Levelled logging | `Logger` |
| Always-show log message | `logger.always()` |
| Shared API/data types | models module |

---

## Related

- [`src/extensions/AGENTS.md`](./src/extensions/AGENTS.md) — type guards, coercion, prototype extensions
- [`src/errors/AGENTS.md`](./src/errors/AGENTS.md) — structured error classes
- [`src/events/AGENTS.md`](./src/events/AGENTS.md) — typed pub/sub
- [`src/models/AGENTS.md`](./src/models/AGENTS.md) — shared data/geometry/sort types
- [`src/proxy/AGENTS.md`](./src/proxy/AGENTS.md) — observable proxies
- [`src/logger/AGENTS.md`](./src/logger/AGENTS.md) — levelled logger
- [`src/auditor/AGENTS.md`](./src/auditor/AGENTS.md) — audit history

## Architecture docs

Read [docs/README.md](docs/README.md) before architecture-sensitive work. It lists every decision, pattern and coding standard with a one-line summary; open only the docs relevant to your task. Don't edit files under `docs/` by hand: architectural decisions go to the Architect agent, which updates them.
