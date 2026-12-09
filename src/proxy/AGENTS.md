# proxy

Observable path-based access to an object: path proxies, with callbacks around get, set and the creation of missing parents.

## Overview

This module provides `createProxyOf(target)`, which returns a path proxy plus functions to read, write and observe `target` by path. Reading a property of the proxy gives another proxy for the deeper path, not the value: values are read with `get` and written with `set`. Writes change `target` itself. `to.proxy` and `to.proxyApi` expose the same features through `to`; `is.proxy` detects a path proxy.

## Contents

### Public API
- `createProxyOf<T>(target)` — Returns `{ proxy, get, isSet, set, onGet, onSet, onAfterSet, onDefault }` (type `ProxyOfApi<T>`). Each function takes a proxy or a `PropertyKey[]` path.
  - `get()` / `get(proxyOrPath)` — the target, or the value at the path (not a copy).
  - `isSet(proxyOrPath)` — whether the property exists, even if it holds `undefined` or `null`.
  - `set(value)` merges into the target with `Object.assign`; `set(proxyOrPath, value)` writes there, creating missing parents.
  - `onGet` / `onSet` / `onAfterSet` / `onDefault` — `(proxyOrPath, callback, { includeSubProperties? })`; each returns an unsubscribe function.
- `getProxyApiFrom<T>(proxy)` — Returns the `ProxyApi<T>` (`{ value, isSet, onSet, set }`) for the path a proxy stands for, or `undefined` if it is not a proxy. `value` and `isSet` are a snapshot taken at the call.
- `traverseObject(target, path, props?)` — Low-level path walk returning `{ isSet, value }`. `props` is `{ set?, onEmptyProperty? }`; defaults for missing properties are created only when both are given.

### Public types
- `ProxyOf<T>` — Recursive mapped type where every property is also a `ProxyOf`.
- `ProxyApi<T>`, `ProxyOfApi<T>` — see above.
- `OnGetEvent`, `OnGetCallback` — Raised by `get` (and `ProxyApi.value`). Assigning `event.value` changes what is returned, not the target.
- `OnSetEvent`, `OnSetCallback` — Raised before a write. Assign `event.newValue` to change it, or call `event.preventDefault()` to block it.
- `OnAfterSetEvent`, `OnAfterSetCallback` — Raised after a write that was not prevented.
- `OnDefaultEvent`, `OnDefaultCallback` — Raised when `set` finds a parent property missing. Assign `event.value` to supply the object to create there; `event.traversedPath` leads to (and includes) the missing property, `event.remainingPath` is what is left above the property being set.
- `TraverseProps`, `TraversalResult` — for `traverseObject`.

### Internal files (not exported)
- `createDynamicProxy.ts` — `createProxyOf({})` with the four callbacks pre-wired with `{ includeSubProperties: true }`.
- `privateModels.ts` — `isProxySymbol` and `getProxyApiSymbol`, used to detect and unwrap proxies (`is.proxy` uses the former).
- `internalApi.ts` — Reads the target by path.
- `get.ts`, `set.ts`, `isSet.ts`, `onDefault.ts` — Individual operation implementations, each holding its own callbacks.
- `proxyUtils.ts` — Path matching, and conversion of numeric property names to numbers.

## Architecture

Values live only in `target`; nothing is copied or tracked separately. Each `createProxyOf` call has its own callback sets. The `Proxy` objects hold just their path, and each caches its child proxies, so `proxy.a.b` is the same object every time.

`getProxyApiFrom` works by reading a private `Symbol` property from the proxy's `get` trap, so the API is exposed without adding names to the object's apparent shape.

## Decision rationale

`onDefault` is separate from `onGet` because its contract is different: `onGet` observes (and can substitute) a value being read, while `onDefault` supplies the object to create when a write needs a parent that does not exist.

`isSet` asks whether the property exists on the target rather than comparing its value, so an explicitly set `undefined` is distinct from "never set".

## Ambiguities and gotchas

- **`proxy.a.b` is not a value**: it is always a proxy, even where nothing exists, so it is always truthy. Use `get`.
- **Callbacks see only the API**: reading a proxy property raises nothing, and changing `target` directly raises nothing.
- **`onDefault` fires on `set`, never on read**: what you supply is written to the target and stays, even if the `onSet` then prevents the final write. Assigning `undefined` or `null` makes `set` throw.
- **Callbacks match exact paths** unless `includeSubProperties` is true. Setting a parent never notifies callbacks on its children.
- **`preventDefault()` in `onSet`**: stops the write and `onAfterSet`; other `onSet` callbacks still run.
- **`null`**: `get` returns `undefined` for a property holding `null`, and `set` below a `null` (or `undefined`, or primitive) parent silently does nothing.
- **Arrays**: a missing parent is created as `[]` only when a further *parent* key is a number; `set(proxy.list[0], x)` on a missing `list` creates `{}`. `Object.keys` on an array path proxy throws.
- **`ProxyApi.onSet`**: despite its types, the callback receives an `OnSetEvent` (before the write), not the new value, and an unsubscribe function is returned.
- **`traverseObject` is low-level**: it raises no callbacks. It also returns `undefined` for a property holding `null`.

## Related

- [`../extensions/AGENTS.md`](../extensions/AGENTS.md) — `is` and `to`
