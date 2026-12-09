# logger

Levelled, coloured logger with sub-logger support, batching listeners, and pluggable remote sinks.

## Overview

This module provides the `Logger` class and supporting infrastructure for structured application logging. It supports eight levels (silly through always), optional timestamps, optional colours, global meta, and file output (Node-only). Log entries go to the console or a file, to listeners registered with `Logger.registerListener` (for batching and remote delivery, often with one of the built-in sinks) and to `onLog` callbacks.

## Contents

### Core
- `Logger` — Main class. `new Logger(name, settings?)`; settings are `{ minLevel?, includeTimestamp?, globalMeta?, filename?, useColors? }`. Level methods: `silly`, `trace`, `debug`, `info`, `warn`, `error`, `fatal`, `always`; `error` and `fatal` also accept an `Error` instance.
  - `createSubLogger(name, settings?)` — child logger whose entries have `names: [parentName, childName]`.
  - `wrap(level, message, delegate)` — logs start, completion or failure, and duration. `level` is a level name.
  - `onLog(callback)` — every entry of this instance (not its sub-loggers).
  - `provide(delegate)`, `Logger.getCurrent()`, `useLogger()` — Node-only: pass a logger down an async call tree.
  - Statics: `registerListener`, `setMinLevel`, `getLevelAsString`, `services`, and the flight recorder's (below).
- `LogLevels` — Constant map of level name to number (`silly: 0` … `always: 7`).
- **Console / file level**: the first found of the parent's level, `settings.minLevel`, then `localStorage` `LogLevel.<Names.Joined>` / `LogLevel` (browser) or env `LOG_LEVEL_<NAMES>` / `LOG_LEVEL` (Node), then `Logger.setMinLevel`, else `error` (5). `warn`, `error`, `fatal` and `always` are written whatever the level. It does not limit listeners or `onLog`.
- **Node env settings**: `LOGGING_<NAMES>_FILENAME` and `LOGGING_<NAMES>_USE_COLORS=0`.

### Flight recorder

Every entry of every level goes into a ring buffer for its **scope**, so a listener can take info and above as it happens and still get the debug trail ahead of an error, without raising the log level.

- **Scope**: `Logger.runInScope(delegate, { id?, bufferSize?, meta? })` opens one (a socket action, REST request or job) on its own `AsyncLocalStorage`; everything the delegate awaits logs into that buffer, by any logger (module-level ones too), and each entry carries the scope's `scopeId`. `Logger.getCurrentScopeId()` reads it. Scopes never share a buffer, so one tenant's lines cannot appear in another's trail. Code outside any scope uses a small shared buffer (`sharedBufferSize`, default 50). In the browser there is no async context: `runInScope` just calls the delegate, and each root logger keeps one buffer (`bufferSize`, default 200).
- **Scope meta** (sc-1106): `Logger.runInScope(fn, { meta })` and, later inside it, `Logger.setScopeMeta(meta)` add meta (ids only: `requestId`, `userId`, `clientId`, `tenantId`…) to every entry logged in the scope by any logger, module-level ones included. Precedence: scope meta, then the logger's `globalMeta`, then the entry's own meta (most specific wins). A nested scope starts with a copy of its parent's meta and its additions never reach the parent; concurrent scopes never see each other's. `Logger.getScopeMeta()` reads it. Outside a scope and in the browser it is a no-op. Scope meta is redacted like any meta. Nexus opens a scope per socket action and REST request with `requestId`, `clientId` and `userId`.
- **Listener options** (`Logger.registerListener`): `minLevel` (default 0, every entry) is the lowest level delivered as it happens. It may be a function `({ level, names, scopeId }) => number` (`LoggerListenerMinLevel`) to decide it per entry, e.g. a level changed at runtime or raised for one tenant or logger: it is called synchronously while the entry is logged, in the logging caller's async context (so it can read request state), must be cheap, and one that throws counts as 0 (everything delivered). The trail an error flushes is what lies below the level decided for that error; `flushLevel` (default error) is the level that flushes; `flushIntervalMs` (default 10,000) is the storm guard.
- **Flush**: when an entry at or above `flushLevel` is delivered, that listener first gets the scope's entries below `minLevel` that it has not had since its last flush, oldest first, as `{ ...entry, preceding: true }`; then the error. With a numeric `minLevel`, entries already delivered are not resent. Within `flushIntervalMs` of a flush for that scope, an error ships alone, and the next flush carries what came since the last one.
- **Lazy**: `silly`, `trace`, `debug`, `info`, `warn` and `always` take `message` and `meta` as a value or a function. The function runs only when the console, a file, an `onLog` callback or a listener takes the entry, and once however many take it. A throwing function never throws out of the log call (a message becomes `[log message failed: …]`, meta becomes `{ metaError }`).
- **Redaction** at write time, before the entry is buffered. A meta key whose name (ignoring case, `-`, `_`) equals or ends with one of `password, token, authorization, cookie, credential, privateKey, prf, secret` has its value replaced with `[redacted]`, in plain objects and arrays (nesting beyond 8 levels is cut off). The caller's object is never changed; `Error`s and class instances are passed through unwalked. Messages are not redacted. Lazy meta is redacted when it is built. The console sees the redacted meta too.
- **Settings**: `Logger.configureFlightRecorder({ bufferSize?, sharedBufferSize?, redactedKeys? })`. `redactedKeys` replaces the default list and applies from the next entry; `bufferSize` applies to scopes opened afterwards; the out-of-scope buffers are emptied. Do not pass a size as `undefined`.

### Entry and listener types
- `LoggerEntry` — `{ timestamp: DateTime; level: number; names: string[]; message: string; meta?: AnyObject; scopeId?: string; preceding?: true }`.
- `LoggerListenerSettings` — `{ sendInterval?: { minutes?, seconds? }, maxEntries?, minLevel?, flushLevel?, flushIntervalMs?, onTrigger(entries) }`; the `minLevel` function's context type is `LoggerLevelContext`. `registerListener` returns an unsubscribe function.
- Also exported as types: `LoggerService`, `LogLabels`, `LogMessage`, `LogMeta`, `LogScopeOptions`, `FlightRecorderSettings`.

### Sinks
Each returns a function to use as a listener's `onTrigger`:

```ts
Logger.registerListener({ maxEntries: 100, sendInterval: { seconds: 5 }, onTrigger: Logger.services.useNewRelic(apiKey) });
```

- `Logger.services.useNewRelic(apiKey, server?, labels?)` — Pushes entries to New Relic (default server `log-api.eu.newrelic.com`), labelled with `labels.app` / `labels.env` (default `vision` / `dev`). No retry.
- `Logger.services.useClippedFileLog(filePath, { maxBytes? }?)` — Node-only. Appends formatted entries to a local file and clips to `maxBytes` (default 200 MiB), keeping the newest tail. Serialised writes; creates parent directories as needed.
- `Logger.services.useGrafanaLoki(userName, password, server?)` — **Currently sends nothing**: it puts the credentials in the URL, which native `fetch` rejects, and each batch only logs a `console.warn`. Its `app` / `env` labels are fixed at `vision` / `dev`.
- `useAxiom({ token, dataset, app, env, url?, maxAttempts?, retryDelayMs?, maxQueueEntries?, warn?, fetch? })` — **Node-only: import it from `@anupheaus/common/node`**, not the main entry (it is not in `Logger.services`). Ships entries to Axiom's ingest API (`<url>/v1/datasets/<dataset>/ingest`, default `https://api.axiom.co`) as gzipped JSON events.
  - Every event carries `_time`, the configured `app` and `env`, its `level` name, its `logger` names, the `message` and `meta`. An `Error` in the meta is sent as name, message and stack.
  - An entry from a logging scope also carries `scopeId`, and a flight-recorder trail entry `preceding: true` (see Flight recorder).
  - A 429, a 5xx or a network failure is retried with backoff (1s, 2s, 4s; 4 attempts). Any other refusal, or the last failure, drops that batch with one warning.
  - One send at a time; the queue is bounded (10,000 entries, oldest dropped first) so an outage cannot exhaust memory.
  - It reports its own failures through `warn` (default `console.warn`), never through the logger it ships for.

### Browser safety

The main entry (`dist/index.mjs`) is bundled into browser apps, so it imports **no Node built-in**, statically or dynamically.
- Code needing one either lives in the Node-only entry `src/node.ts` (`@anupheaus/common/node`, e.g. `useAxiom`, which needs `zlib`), or loads the built-in at call time with the internal `nodeBuiltin(id)` (`nodeBuiltins.ts`, via `process.getBuiltinModule`, which bundlers never see). File output, `useClippedFileLog`, logging scopes and `provide` do the latter, so they need Node 20.16+ or 22.3+ (on older Node, scopes silently do nothing).
- `scripts/check-browser-entry.mjs` (`pnpm run check:browser-entry`) fails when the main entry imports a built-in. CI runs it in Validate and before every publish. Common 0.2.10 shipped `zlib`, `fs` and `util` in the main entry and broke every browser build.

## Architecture

One global set of listeners in `logger.ts` is offered every entry of every `Logger` instance (each listener's `minLevel` decides whether it takes it as it happens). Loggers do not own listeners.

`logger.provide(fn)` stores the logger in an `AsyncLocalStorage`, which `Logger.getCurrent()` and `useLogger()` read. This is separate from the flight recorder's scopes.

## Decision rationale

`always` (level 7) is above `fatal` (level 6) and is on the list of levels written regardless of the minimum level. The name "always" was chosen over "critical" to make this behaviour self-documenting.

Sub-loggers do not create a separate hierarchy of outputs: they extend `names`, inherit the parent's settings (adding their own `globalMeta`) and use the same global listeners.

## Ambiguities and gotchas

- **Set `maxEntries` or `sendInterval`** on every listener: with neither, `onTrigger` is never called and entries pile up in memory.
- **No flush or stop**: unsubscribing does not send what is waiting. Once started, a `sendInterval` timer reschedules itself for good, which keeps a Node process alive.
- **`onTrigger` is not awaited or guarded**: a synchronous throw comes out of the log call, and a rejected promise is unhandled.
- **A sub-logger's `minLevel` is ignored** (from settings, env or `localStorage`): it uses its parent's. Its `LOGGING_<NAMES>_USE_COLORS` is ignored too.
- **Browser levels**: a logger that finds no `localStorage` key writes `LogLevel.<Names>` as `5`, which then beats `Logger.setMinLevel`. Browser output always uses `console.log`.
- **`always` and `fatal` flush trails**: they are at or above the default `flushLevel`, so a routine `always` message delivers the scope's held debug entries to a listener with a raised `minLevel`.
- **Lazy trail entries are built late**: at flush time, not log time, so a function sees the state as it is then.
- **`Error` inside meta**: apart from this package's errors and `useAxiom`, a native `Error` in meta serialises as `{}`. Pass it as the first argument of `error` / `fatal`.
- **`logger.always` is not for every message**: overusing it defeats filtering.
- **`names` is an array**: sinks that format entries should `names.join(' > ')` rather than assuming a single name.
- **File output is Node-only**: `filename` is ignored elsewhere. The file is deleted on the process's first write to it, characters outside basic printable ASCII are stripped from the message line, and only `warn` and above still go to the console.
