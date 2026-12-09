# extensions/to

The `to` coercion singleton — converts values between types, serialises/deserialises JSON, and computes differences between objects.

## Overview

This subdirectory contains the implementation of the `to` singleton exported from `@anupheaus/common`. It is split from the parent `extensions/` directory because it has its own internal dependencies on `proxy`, `errors`, `inflection`, `numeral`, and `just-diff`.

## Contents

### Coercion methods
- `to.string(value, defaultValueOrFormat?, allowEmpty?)` — Strings pass through. A number takes a `numeral` format string, a `Date` a Luxon format string (without one: `dd/MM/yyyy hh:mm:ss`, 12-hour with no am/pm). For anything else the string is a default (`''` if omitted); booleans are not converted.
- `to.number(value, defaultValue?)` — Parses to number; returns `defaultValue` (`undefined` if omitted) when nothing parses.
- `to.boolean(value, defaultValue?)` — Booleans pass through, numbers and numeric strings are true unless zero, `'true'` is true, functions are called. Anything else gives `defaultValue` (default `false`).
- `to.date(value, defaultValue?)` — Converts a `Date`, epoch number or string. Blank or unsupported input gives `defaultValue` (default: now); an unparseable string gives an invalid `Date`.
- `to.function`, `to.object`, `to.array` — Return the value if it is of that kind, otherwise a fallback.
- `to.type(value)` — Returns the type name (`typeof`, plus `'date'` and `'array'`).
- `to.type(typeName, value, defaultValue?)` — Converts with the method for that `StandardDataTypes` name.
- `to.plural(word, count)` — Singular form when `count` is `1`, otherwise plural. There is no `to.singular`.
- `to.switchMap(value, map)` — `map[value]`, falling back to `map['*']`.
- `to.proxy`, `to.proxyApi` — See [`../../proxy/AGENTS.md`](../../proxy/AGENTS.md).
- `to.error(value)` — A library `Error` for an error or serialised error, otherwise `undefined`.

### Serialisation
- `to.serialise(value, replacer?)` — Returns a JSON string, writing nested `Date`s and `DateTime`s as UTC ISO strings.
- `to.deserialise(value, reviver?)` — Parses a JSON string (or converts an object or array). ISO date-time strings become Luxon `DateTime`s, not `Date`s, and objects with an `@error` marker become library errors.

### Differences
- `to.differences(a, b)` — Returns an array of `Difference` (`{ op, path, value }`, `path` being an array) describing the changes from `a` to `b`, via `just-diff`. Additions of `null` or `undefined` are left out.

## Ambiguities and gotchas

- **`to.string` format vs default**: the second argument's meaning depends on the first argument's type, which the overload signatures do not make obvious.
- **`to.number` is lenient**: it takes the first run of digits and dots, so `'-5'` gives `5` and `'1,000'` gives `1`.
- **`to.boolean('false', true)` is `true`**: `'false'` is not recognised, so the default applies.
- **`to.type` edge cases**: `'bigint'` returns a number, `'array'` ignores the default, and `'symbol'` and `'undefined'` throw. `'boolean'` throws for a numeric string or function value.
- **Errors do not round-trip through `to.serialise`**: a library error is written as a string, which `to.deserialise` leaves as a string, and a native `Error` becomes `"{}"`. Use `JSON.stringify` for library errors; `to.deserialise` rebuilds those.

## Related

- [`../AGENTS.md`](../AGENTS.md) — parent extensions module; `to` is re-exported from there
