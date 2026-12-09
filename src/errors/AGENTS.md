# errors

Structured error classes with serialisation, status codes, and round-trip deserialisation via a type registry.

## Overview

All error classes extend the base class `Error` (in `BaseError.ts`), which extends `globalThis.Error`. They carry `message`, `title`, `meta`, `isAsync`, and `hasBeenHandled`; only `ApiError` and its subclasses have a `statusCode` property, and `code` appears only in serialised form. They serialise to plain objects via `toJSON()` and can be deserialised back to typed instances using the `@error` marker field — but only for classes registered with `Error.register()`.

**CRITICAL**: The base class is exported as `Error`, which shadows `globalThis.Error` in any file that imports it. Always import with an alias if you need both: `import { Error as CommonError } from '@anupheaus/common'`.

## Contents

### Base class
- `Error` — Base error with `message`, `title`, `meta`, `isAsync`, `hasBeenHandled` and `markAsHandled()`. Takes an options object (`message`, `title`, `meta`, `error`, `statusCode`, `code`, `isAsync`). Static methods:
  - `Error.register(ErrorClass)` — Registers a subclass, by class name, for deserialisation. The library subclasses are already registered.
  - `Error.isErrorObject(value)` — Returns `true` if `value` is a plain object with an `@error` key — i.e. a serialised error.

### Domain error classes

| Class | When to throw | Constructor | Notable fields |
|-------|--------------|-------------|----------------|
| `InternalError` | Unexpected internal failures (bugs, invariant violations) | `(message, { meta?, error? }?)` or `({ message, meta?, error? })` | serialised `statusCode: 500` (no getter) |
| `ArgumentInvalidError` | A function received an invalid argument | `(argumentName, value?)` | `meta.value` |
| `NotImplementedError` | Stub or placeholder not yet implemented | `(message, meta?)` | serialised `statusCode: 404` (no getter) |
| `ValidationError` | User-provided data failed validation | `(message, path)` | `meta.path` — the field path that failed |
| `ObjectDisposedError` | An operation was called on an already-disposed object | `(message?)` | — |
| `ApiError` | HTTP API call failed | `({ message?, title?, url?, method?, body?, statusCode?, meta? }?)` | `statusCode` (default 500), `meta.url`, `meta.method`, `meta.body` |
| `AuthenticationError` | Request is not authenticated | `(message)` or `({ message?, url?, method?, body?, meta? })` | extends `ApiError`; `statusCode` 401 |
| `ServerError` | Server-side processing failure | `({ message?, url?, method?, body? }?)` | extends `ApiError`; `statusCode` 500 |

## Architecture

**Serialisation round-trip**: `toJSON()` produces `{ '@error': 'ClassName', name, title, message, hasBeenHandled, isAsync, meta, statusCode, code }`. The `BaseError` constructor checks for this shape and, if found, rebuilds the registered subclass (`rebuildAs`): it runs the BASE constructor with the registered type as `new.target`, so the result is an instance of the correct subclass (name, prototype, getters such as `ApiError.statusCode`) and everything that was sent, WITHOUT calling the subclass's own constructor. This means `new Error(serialisedJson)` and `new Error({ error: serialisedJson })` return an instance of the correct subclass, not a plain `BaseError`. (sc-3993: it used to call `new Subclass(serialised)`, so a subclass whose constructor takes `(message, path)` — `ValidationError`, `ArgumentInvalidError`, `NotImplementedError`, `ObjectDisposedError` — got the whole object as its message, which a screen showed as "[object Object]" or failed on with "message.startsWith is not a function".) A registered subclass must therefore keep no state of its own beyond the props it passes up; if it ever does, it must read it back from what was sent.

**Native `Error` wrapping**: if a native `globalThis.Error` is passed to the base constructor as `props`, its `message` becomes the message and its `name` the `title` (its stack and class are not kept). `to.error(value)` does this for unknown values, and `is.errorLike(value)` tests for an error or serialised error.

**Registration**: each subclass file ends with `Error.register(ClassName)`. New subclasses must do the same or they deserialise as the base `Error`.

## Decision rationale

Using `@error` as a JSON marker (rather than, say, a `type` field) was chosen to avoid colliding with common `type` fields in API payloads, and to make it visually distinct when inspecting serialised data.

`isAsync` is a flag for consumers; the library sets it for `ApiError` and its subclasses and otherwise only stores and serialises it.

`hasBeenHandled` lets error-handling middleware mark an error as already processed so upstream handlers can skip it. It is serialised but not restored when the error is rebuilt.

## Ambiguities and gotchas

- **`Error` shadows `globalThis.Error`**: any file that imports `{ Error }` from this module loses access to the built-in `Error` by that name. Use `import { Error as CommonError }` or reference `globalThis.Error` explicitly.
- **`new Error(anotherError)` is idempotent**: if an `Error` instance is passed as `props`, the constructor returns the same instance unchanged. This means wrapping an existing error is safe but produces no new object.
- **`ApiError.statusCode` comes from `meta`**: the getter reads `this.meta.statusCode`, and a `statusCode` in `ApiErrorProps` is stored there, so `toJSON().statusCode` is `undefined` (read `meta.statusCode`). A `meta.statusCode` passed to `AuthenticationError` overrides the 401.
- **Positional constructors**: `ValidationError`, `ArgumentInvalidError`, `NotImplementedError` and `ObjectDisposedError` do not take an options object.
- **`to.serialise` does not round-trip errors**: a library error is written as a JSON *string*, which `to.deserialise` leaves as a string, and a native error becomes `"{}"`. `JSON.stringify` keeps a library error as an object, which `new Error(parsed)` rebuilds.
- **Causes replace what you passed**: a cause given as `error` overrides the message with its own, and a library error as `error` is returned itself, losing your message. `new InternalError(nativeError)` loses the message; use `new InternalError(message, { error })`.
