# events

Typed pub/sub with three handler-execution modes and optional replay of previous events to new subscribers.

## Overview

This module provides `Event`, the primary event primitive across the library. Events are created with `Event.create()` and raised with `Event.raise()`. Subscribing returns an `Unsubscribe` function. The mode passed to `Event.create()` controls how handler results are collected and whether handlers run concurrently, sequentially, or as a passthrough pipeline.

## Contents

### Core API
- `Event` — Object with `create()`, `raise()`, `enable()`, `disable()`, `setEnabled()`, `isEnabled()`, `getSubscriptionCountFor()` and `dispose()`. `create<FuncType>()` returns an `EventDelegate` typed to `FuncType`. Subscribing to the delegate returns an `Unsubscribe`.
- `Unsubscribe` — `() => void` function returned by every subscribe call.

### Event delegate types
- `ArrayResultEventDelegate<FuncType>` — `concurrent` (default) and `in-turn` modes. `Event.raise()` collects all handler return values into an array (or `Promise<T[]>`).
- `SingleResultEventDelegate<FuncType>` — Passthrough mode. Each handler receives the previous handler's return value as an extra final argument; the last handler's result is the raise result.
- `EventDelegate<FuncType>` — Union of the above two.

### Configuration types
- `EventCreateProps` — Union of `ArrayResultEventCreateProps` and `SingleResultEventCreateProps`.
- `ArrayResultEventCreateProps` — `mode?: 'concurrent' | 'in-turn'` (default: `'concurrent'`), plus `raisePreviousEventsOnNewSubscribers?: boolean`.
- `SingleResultEventCreateProps` — `mode: 'passthrough'`, plus `raisePreviousEventsOnNewSubscribers?: boolean`.
- `EventDelegateProps` — Per-subscription options: `orderIndex?: number` (default 0) controls handler order.

## Architecture

**Three execution modes:**

| Mode | Behaviour | Return type |
|------|-----------|-------------|
| `concurrent` (default) | All handlers called simultaneously; results collected | `T[]` or `Promise<T[]>` |
| `in-turn` | Handlers called one after another, each waits for the previous to finish | `T[]` or `Promise<T[]>` |
| `passthrough` | Each handler receives the previous handler's return value; final handler result is the raise result | `T` or `Promise<T>` |

**`raisePreviousEventsOnNewSubscribers`**: when `true`, every previous set of raise arguments (not just the last) is replayed to any new subscriber at subscribe time, so late subscribers catch up. Replayed calls ignore the return value, and raises made while the event is disabled are not recorded.

**`orderIndex`**: lower numbers run first. Handlers without one count as 0; equal values run in subscription order.

## Decision rationale

Three modes exist because different use cases need different composition semantics: concurrent collection for notifications, in-turn for sequential async pipelines, and passthrough for middleware/transform chains. A single mode would force callers to implement the others themselves.

`Event.raise()` is separate from the delegate (which is the subscribe function) so that the ability to raise can be kept private — callers can be given only the subscribe delegate.

## Ambiguities and gotchas

- **Calling the delegate subscribes; `Event.raise()` raises**: the event delegate is the subscribe function, not the raise function. This is the opposite of what you might expect if you think of the delegate as "the event to raise."
- **`passthrough` mode adds an extra argument**: the previous return value is appended as the last argument to each handler. A handler typed as `(x: number) => number` actually receives `(x: number, previousResult: number | undefined) => number` at runtime.
- **Disposed event**: after `Event.dispose(event)`, subscribing, raising or querying it throws `ObjectDisposedError`, as does disposing it again. Unsubscribe functions stay safe to call.
- **Changes during a raise**: a handler removed before its turn is skipped; one added during a raise waits for the next.
- **`raisePreviousEventsOnNewSubscribers` stores all previous arg sets**: memory grows with every raise until the event is disposed. Use with care.
- **Rejections differ by mode**: `concurrent` rejects the raise; `in-turn` and `passthrough` do not, and the rejection reason takes the place of that handler's result.
- **`in-turn` can hang**: a handler that throws synchronously after an earlier async one leaves the raise promise pending for ever.
- **Disabled event**: `raise` calls nothing and returns `[]`, even in passthrough mode.
- **`Event` shares its name with the DOM `Event`**: import it explicitly.
