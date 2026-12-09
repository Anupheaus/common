/* eslint-disable no-console */
import { DateTime } from 'luxon';
import { is } from '../extensions/is';
import { Error as CommonError } from '../errors';
import type { AnyObject } from '../extensions/global';
import '../extensions/array';
import type { Unsubscribe } from '../events';
import { to } from '../extensions';
import type { LoggerEntry, LoggerListenerSettings } from './logger-listener';
import { LoggerListener } from './logger-listener';
import { LoggerServices } from './logger-services';
import { writeToFile } from './nodeUtils';
import { nodeBuiltin } from './nodeBuiltins';
import type { FlightRecorderSettings, LogMessage, LogMeta, LogScopeOptions, RecordedEntry } from './logger-flight-recorder';
import { configureFlightRecorder, getActiveBuffer, getCurrentScopeId, getScopeMeta, redactMeta, resolveEntry, runInLogScope, setScopeMeta } from './logger-flight-recorder';

const defaultMinLevel = 5;
let asyncLocalStorage: { getStore(): Logger | undefined; run<T>(logger: Logger, delegate: () => T): T; } | undefined;

interface LevelSettings {
  name: string;
  consoleMethod: 'log' | 'warn' | 'error' | 'info';
  levelColors: { node: string; browserTextColor?: string; browserBackgroundColor?: string; };
}

const levelSettings: LevelSettings[] = [
  { name: 'silly', consoleMethod: 'log', levelColors: { node: '\x1b[2m\x1b[37m', browserTextColor: '#999' } },
  { name: 'trace', consoleMethod: 'log', levelColors: { node: '\x1b[2m\x1b[36m', browserTextColor: '#1c6679' } },
  { name: 'debug', consoleMethod: 'log', levelColors: { node: '\x1b[2m\x1b[32m', browserTextColor: '#216742' } },
  { name: 'info', consoleMethod: 'info', levelColors: { node: '\x1b[2m\x1b[30m\x1b[42m', browserTextColor: '#000', browserBackgroundColor: '#227959' } },
  { name: 'warn', consoleMethod: 'warn', levelColors: { node: '\x1b[2m\x1b[30m\x1b[43m', browserTextColor: '#000', browserBackgroundColor: '#8e8e25' } },
  { name: 'error', consoleMethod: 'error', levelColors: { node: '\x1b[2m\x1b[41m\x1b[37m', browserTextColor: '#fff', browserBackgroundColor: '#823435' } },
  { name: 'fatal', consoleMethod: 'error', levelColors: { node: '\x1b[1m\x1b[41m\x1b[37m', browserTextColor: '#fff', browserBackgroundColor: '#823435' } },
  { name: 'always', consoleMethod: 'log', levelColors: { node: '\x1b[2m\x1b[37m', browserTextColor: '#aaa' } },
];

import { LogLevels, getLevelAsString as getLevelAsStringFromUtils } from './logger-utils';

/** Per-logger settings. A sub-logger inherits its parent's. */
interface LoggerSettings {
  /**
   * Lowest `LogLevels` number written to the console or file; `warn` and above are written anyway. Does not limit listeners or `onLog`.
   * Ignored on a sub-logger, which always uses its parent's level.
   */
  minLevel?: number;
  /** Whether console and file lines start with a timestamp. Default true on Node, false elsewhere. */
  includeTimestamp?: boolean;
  /** Meta added to every entry of this logger and its sub-loggers; an entry's own meta wins. */
  globalMeta?: AnyObject | undefined;
  /**
   * Node only: write entries to this file; only `warn` and above then also go to the console. The file is deleted on this process's first write to it.
   * Default: the parent's, else env `LOGGING_<NAMES>_FILENAME`.
   */
  filename?: string;
  /** Node console colours. Default: the parent's, else true unless env `LOGGING_<NAMES>_USE_COLORS` is 0. */
  useColors?: boolean;
}

export { LogLevels } from './logger-utils';

const alwaysLog: number[] = (['error', 'fatal', 'warn', 'always'] as (keyof typeof LogLevels)[]).map(level => LogLevels[level]);

interface InternalLoggerSettings extends Omit<Required<LoggerSettings>, 'globalMeta' | 'filename'> {
  globalMeta: AnyObject | undefined;
  filename: string | undefined;
}

let globalMinLevelOverride: number | undefined;

const registeredListeners = new Set<LoggerListener>();

/**
 * Levelled logger. Entries go to the console (or a file), to every registered listener and to this instance's `onLog` callbacks.
 * The default minimum level for console output is `error`, with `warn` and above always written.
 */
export class Logger {
  /** `name` appears in every entry and is part of the env var and `localStorage` keys that set the level. */
  constructor(name: string, settings?: LoggerSettings) {
    this.#name = name;
    this.#settings = settings;
    this.#callbacks = new Set();
  }

  /**
   * Adds a listener offered every entry of every logger, batched as `settings` says. The returned function stops it receiving more;
   * entries already waiting are not flushed by it.
   */
  public static registerListener(settings: LoggerListenerSettings): Unsubscribe {
    const listener = new LoggerListener(settings);
    registeredListeners.add(listener);
    return () => { registeredListeners.delete(listener); };
  }

  /**
   * Runs `delegate` in its own logging scope (a socket action, a REST request, a job). The scope keeps its own flight
   * recorder buffer, so what a listener receives ahead of an error is that scope's trail and nobody else's. Entries
   * logged inside it, by any logger, carry the scope's `scopeId`. A no-op in the browser, which has no async context.
   */
  public static runInScope<T>(delegate: () => T, options?: LogScopeOptions): T {
    return runInLogScope(delegate, options);
  }

  /** The id of the scope being logged in, if any. */
  public static getCurrentScopeId(): string | undefined {
    return getCurrentScopeId();
  }

  /**
   * Adds meta (ids only) to every entry logged from here on in the current scope, by any logger, module-level ones
   * included: e.g. the user once a request is authenticated. An entry's own meta wins on a clash. Concurrent scopes never
   * see each other's; a nested scope starts with a copy of its parent's. A no-op outside a scope and in the browser.
   */
  public static setScopeMeta(meta: AnyObject): void {
    setScopeMeta(meta);
  }

  /** The current scope's meta, if any. */
  public static getScopeMeta(): AnyObject | undefined {
    return getScopeMeta();
  }

  /** Sets the flight recorder's buffer sizes and redacted meta keys. Keys apply from the next entry, `bufferSize` to scopes opened afterwards; the out-of-scope buffers are emptied. */
  public static configureFlightRecorder(settings: FlightRecorderSettings): void {
    configureFlightRecorder(settings);
  }

  /** The built-in sink factories (`useClippedFileLog`, `useGrafanaLoki`, `useNewRelic`). */
  public static get services(): typeof LoggerServices {
    return LoggerServices;
  }

  /** The logger whose `provide` the caller is running inside, or undefined. Node only: throws in the browser. */
  public static getCurrent(): Logger | undefined {
    if (is.browser()) throw new Error('This should not be used in the browser.');
    if (asyncLocalStorage == null) return undefined;
    return asyncLocalStorage.getStore();
  }

  /** The name of a level number; `silly` for a number that is not a level. */
  public static getLevelAsString(level: number): string {
    return getLevelAsStringFromUtils(level);
  }

  /**
   * Sets a global minimum log level override — takes precedence over the default but is overridden by a logger's own `minLevel`, env vars and localStorage. Passing `undefined` clears the override.
   * In the browser it only lasts until a logger first reads its level: that writes a per-logger `localStorage` key which then wins.
   */
  public static setMinLevel(level: number | undefined): void {
    globalMinLevelOverride = level;
  }

  /** The logger this one was created from by `createSubLogger`. */
  protected parent: Logger | undefined;

  /** Callbacks added with `onLog`. */
  #callbacks: Set<(details: LoggerEntry) => void>;
  /** This logger's own name. */
  #name: string;
  /** The settings passed in, without anything inherited. */
  #settings?: LoggerSettings;


  /** Logs at level 0. A function `message` or `meta` is called only if something takes the entry. */
  public silly(message: LogMessage, meta?: LogMeta): void {
    this.report(LogLevels.silly, message, meta);
  }

  /** Logs at level 1. A function `message` or `meta` is called only if something takes the entry. */
  public trace(message: LogMessage, meta?: LogMeta): void {
    this.report(LogLevels.trace, message, meta);
  }

  /** Logs at level 2. A function `message` or `meta` is called only if something takes the entry. */
  public debug(message: LogMessage, meta?: LogMeta): void {
    this.report(LogLevels.debug, message, meta);
  }

  /** Logs at level 3. A function `message` or `meta` is called only if something takes the entry. */
  public info(message: LogMessage, meta?: LogMeta): void {
    this.report(LogLevels.info, message, meta);
  }

  /** Logs at level 4, written whatever the minimum level, so a function `message` or `meta` is always called. */
  public warn(message: LogMessage, meta?: LogMeta): void {
    this.report(LogLevels.warn, message, meta);
  }

  /** Logs a message at level 5, written whatever the minimum level. */
  public error(message: string, meta?: AnyObject): void;
  /**
   * Logs an `Error` at level 5 as `name: message`, adding its `stack` (the `at ` lines only) to the meta.
   * For an error class from this package, its own properties are added too and win over `meta`.
   */
  public error(error: Error, meta?: AnyObject): void;
  /** Implementation of the `error` overloads. */
  public error(messageOrError: string | Error, meta?: AnyObject): void {
    this.report(LogLevels.error, ...this.parseError(messageOrError, meta));
  }

  /** Logs a message at level 6, written whatever the minimum level. */
  public fatal(message: string, meta?: AnyObject): void;
  /**
   * Logs an `Error` at level 6 as `name: message`, adding its `stack` (the `at ` lines only) to the meta.
   * For an error class from this package, its own properties are added too and win over `meta`.
   */
  public fatal(error: Error, meta?: AnyObject): void;
  /** Implementation of the `fatal` overloads. */
  public fatal(messageOrError: string | Error, meta?: AnyObject): void {
    this.report(LogLevels.fatal, ...this.parseError(messageOrError, meta));
  }

  /** Logs a message that is always shown regardless of the current logging level. */
  public always(message: LogMessage, meta?: LogMeta): void {
    this.report(LogLevels.always, message, meta);
  }

  /**
   * Runs `delegate`, logging at `level` when it starts and when it completes or fails, with the time taken. Returns its result and rethrows its error.
   * Only a real `Promise` is awaited; any other thenable counts as completed on return.
   */
  public wrap<T>(level: keyof typeof LogLevels, message: string, delegate: () => T): T {
    this.report(LogLevels[level], `${message} started...`);
    const startTime = Date.now();
    try {
      const result = delegate();
      if (result instanceof Promise) {
        return result.then(innerResult => {
          this.report(LogLevels[level], `${message} completed (${Date.now() - startTime}ms).`);
          return innerResult;
        }).catch(error => {
          this.report(LogLevels[level], `${message} failed (${Date.now() - startTime}ms).`, { error });
          throw error;
        }) as unknown as T;
      } else {
        this.report(LogLevels[level], `${message} completed (${Date.now() - startTime}ms).`);
        return result;
      }
    } catch (error) {
      this.report(LogLevels[level], `${message} failed (${Date.now() - startTime}ms).`, { error });
      throw error;
    }
  }

  /**
   * Calls `delegate` for every entry logged by this instance (not its sub-loggers), whatever the minimum level. Returns the unsubscribe function.
   * A callback that throws is removed and the failure logged as an error.
   */
  public onLog(delegate: (details: LoggerEntry) => void): () => void {
    this.#callbacks.add(delegate);
    return () => { this.#callbacks.delete(delegate); };
  }

  /**
   * A child logger: entries carry both names, and it inherits settings. Its `minLevel` (from `settings` or its own env / `localStorage` key) is ignored:
   * the parent's level is used.
   */
  public createSubLogger(name: string, settings?: LoggerSettings): Logger {
    const subLogger = new Logger(name, settings);
    subLogger.parent = this;
    return subLogger;
  }

  /** Runs `delegate` with this logger as the one `useLogger` and `Logger.getCurrent` return, across its awaits. Node only: rejects in the browser. */
  public async provide<T>(delegate: () => T): Promise<T> {
    if (is.browser()) throw new Error('This should not be used in the browser.');

    if (asyncLocalStorage == null) {
      const { AsyncLocalStorage } = nodeBuiltin('async_hooks');
      asyncLocalStorage = new AsyncLocalStorage();
    }
    return (asyncLocalStorage as AnyObject).run(this, delegate);
  }

  /** This logger's own name. */
  protected get name() { return this.#name; }

  /** Names from the root logger down to this one. */
  protected get allNames() {
    const parentNames = [];
    let parent = this as Logger | undefined;
    while (parent) { parentNames.push(parent.name); parent = parent.parent; }
    return parentNames.reverse();
  }

  /** The effective settings, worked out afresh on each read. */
  protected get settings(): InternalLoggerSettings {
    const parentSettings = this.parent?.settings;
    const globalMeta = { ...parentSettings?.globalMeta, ...this.#settings?.globalMeta };
    return {
      includeTimestamp: parentSettings?.includeTimestamp ?? is.node(),
      useColors: parentSettings?.useColors ?? this.getUseColors(),
      ...this.#settings,
      minLevel: this.getMinLevel(),
      filename: this.getFileName(),
      globalMeta: Object.keys(globalMeta).length === 0 ? undefined : globalMeta,
    };
  }

  /** The top logger of this one's parent chain. */
  protected get root(): Logger {
    let root = this as Logger;
    while (root.parent != null) root = root.parent;
    return root;
  }

  /**
   * Records an entry and hands it to the console or file, the listeners and `onLog`. `ignoreLevel` writes it whatever the minimum level.
   * In the browser every level is written with `console.log`.
   */
  protected report(level: number, rawMessage: LogMessage, rawMeta?: LogMeta, ignoreLevel = false): void {
    const settings = this.settings;
    const passesLevelCheck = ignoreLevel || level >= settings.minLevel || alwaysLog.includes(level);
    const timestamp = DateTime.local();
    const lvlSettings = levelSettings[level]!;
    const parentNames = this.allNames;
    // Every entry goes into its scope's flight recorder, redacted, with its message and meta still unbuilt: they are
    // built only if the console, an `onLog` callback or a listener actually takes the entry.
    const buffer = getActiveBuffer(this.root);
    // Scope meta first, then the logger's global meta, then the entry's own: the most specific wins.
    const baseMeta = buffer.meta == null ? settings.globalMeta : { ...buffer.meta, ...settings.globalMeta };
    const recorded = buffer.push({ timestamp, level, names: parentNames, message: rawMessage, meta: redactMeta(this.#withGlobalMeta(baseMeta, rawMeta)) });
    // Console/file output is gated by the level check; listeners decide for themselves (their `minLevel`).
    if (passesLevelCheck) {
      const { message, meta } = resolveEntry(recorded);
      if (is.node()) {
        const useColors = this.settings.useColors;
        const fullMessage = `${this.#createNodeMessage(timestamp, lvlSettings, parentNames, message, useColors)}${meta == null ? '' : '\n'}`;
        if (is.blank(settings.filename) || alwaysLog.includes(level)) {
          console[lvlSettings.consoleMethod](fullMessage, ...[this.#sanitiseMeta(meta)].removeNull());
        }
        if (is.not.blank(settings.filename)) {
          writeToFile(settings.filename, this.#createNodeMessage(timestamp, lvlSettings, parentNames, message, false), meta);
        }
      } else {
        const parts: string[] = [];
        const css: string[] = [];
        if (settings.includeTimestamp) { parts.push(`%c[${timestamp.toFormat('dd/MM/yyyy HH:mm:ss:SSS')}]`); css.push('color:#999;'); }
        parts.push(`%c[${lvlSettings.name.toUpperCase().padEnd(5)}]`);
        css.push(`color:${lvlSettings.levelColors.browserTextColor ?? '#fff'};background-color:${lvlSettings.levelColors.browserBackgroundColor ?? 'transparent'};`);
        parts.push(`%c[${parentNames.join(' > ')}]`); css.push('color:#fff;');
        parts.push(`%c${message}`); css.push('color:#f5d42d;');
        const allCss = css.map(part => [part, 'color:unset;background-color:unset;']).flatten();
        allCss.pop();
        console.log(`${parts.join('%c ')}\n`, ...allCss, ...[meta].removeNull());
      }
    }
    registeredListeners.forEach(listener => listener.accept(recorded, buffer));
    this.#invokeCallbacks(recorded);
  }

  /** The trimmed `at ` lines of a stack; empty if there are none, as with stacks in other formats. */
  protected parseErrorStack(stack: string | undefined): string[] {
    if (stack == null) return [];
    return stack.split('\n')
      .map(line => line.trim())
      .filter(is.not.blank)
      .filter(line => line.startsWith('at '));
  }

  /** Turns the arguments of `error` / `fatal` into a message and meta. */
  protected parseError(messageOrError: string | Error, meta?: AnyObject): [string, AnyObject?] {
    let message = '';
    if (messageOrError instanceof Error) {
      message = is.string(messageOrError) ? messageOrError : `${messageOrError.name}: ${messageOrError.message}`;
      const error = messageOrError;
      meta = {
        ...meta,
        ...(error instanceof CommonError ? error : {}),
        stack: this.parseErrorStack(error.stack)
      };
    } else {
      message = messageOrError;
    }
    return [message, meta];
  }

  /**
   * First found: the parent's level; `settings.minLevel`; in the browser `localStorage` `LogLevel.<names.joined.by.dots>` then `LogLevel`; on Node env
   * `LOG_LEVEL_<NAMES>` then `LOG_LEVEL`; `setMinLevel`; else `error`. In the browser, when neither key exists it writes the per-logger key as `error`.
   */
  protected getMinLevel(): number {
    if (this.parent?.settings.minLevel != null) return this.parent.settings.minLevel;
    if (this.#settings?.minLevel != null) return this.#settings.minLevel;

    const baseName = this.allNames.join('_').replace(/-/g, '_').replace(/\s/g, '_');

    const parseLevel = (value: string | null | undefined): number | undefined => {
      if (value == null) return undefined;
      const level = parseInt(value);
      if (!isNaN(level)) return Math.between(level, 0, 7);
    };

    if (is.browser()) {
      const specificKey = `LogLevel.${baseName.replace(/_/g, '.')}`;
      const localStorage = window.localStorage;
      if (localStorage) {
        const specificLevel = parseLevel(localStorage.getItem(specificKey));
        if (specificLevel != null) return specificLevel;
        const globalLevel = parseLevel(localStorage.getItem('LogLevel'));
        if (globalLevel != null) return globalLevel;
        // Place a visible placeholder so developers can find and configure the key
        localStorage.setItem(specificKey, defaultMinLevel.toString());
      }
    }

    if (is.node() && process && process.env) {
      const specificLevel = parseLevel(process.env[`LOG_LEVEL_${baseName.toUpperCase()}`]);
      if (specificLevel != null) return specificLevel;
      const globalLevel = parseLevel(process.env['LOG_LEVEL']);
      if (globalLevel != null) return globalLevel;
    }

    if (globalMinLevelOverride != null) return globalMinLevelOverride;

    return defaultMinLevel;
  }

  /** False only when env `LOGGING_<NAMES>_USE_COLORS` is 0. */
  protected getUseColors(): boolean {
    if (is.node() && process && process.env) {
      let name = this.allNames.join('_').replace(/-/g, '_').replace(/\s/g, '_');
      name = `LOGGING_${name.toUpperCase()}_USE_COLORS`;
      return to.number(process.env[name], 1) !== 0;
    }
    return true;
  }

  /** Node only: `settings.filename`, else the parent's, else env `LOGGING_<NAMES>_FILENAME` (backslashes become `/`). */
  protected getFileName(): string | undefined {
    if (!is.node()) return undefined;
    if (this.#settings?.filename != null) return this.#settings.filename;
    if (this.parent?.settings.filename != null) return this.parent.settings.filename;

    let name = this.allNames.join('_').replace(/-/g, '_').replace(/\s/g, '_');
    const parseFilename = (value: string | null | undefined): string | undefined => {
      if (is.blank(value)) return undefined;
      return value.replace(/\\/g, '/');
    };
    if (process && process.env) {
      name = `LOGGING_${name.toUpperCase()}_FILENAME`;
      const filename = parseFilename(process.env[name]);
      if (is.not.blank(filename)) return filename;
    }
  }

  /** Merges the shared meta under the entry's own, keeping lazy meta lazy. */
  #withGlobalMeta(globalMeta: AnyObject | undefined, meta: LogMeta | undefined): LogMeta | undefined {
    if (globalMeta == null) return meta;
    if (typeof meta === 'function') return () => ({ ...globalMeta, ...meta() });
    return { ...globalMeta, ...meta };
  }

  /** Calls the `onLog` callbacks, removing any that throws. */
  #invokeCallbacks(recorded: RecordedEntry): void {
    if (this.#callbacks.size === 0) return;
    const details = resolveEntry(recorded);
    this.#callbacks.forEach(callback => {
      try {
        callback(details);
      } catch (error) {
        this.#callbacks.delete(callback);
        this.report(5, 'Error in onLog callback, callback has been removed.', { error });
      }
    });
  }

  /** The text line for the Node console or a log file. */
  #createNodeMessage(timestamp: DateTime, lvlSettings: LevelSettings, parentNames: string[], message: string, withColours = true): string {
    const parts: string[] = withColours ? ['\x1b[0m'] : [];
    if (this.settings.includeTimestamp) parts.push(`${withColours ? '\x1b[37m\x1b[2m' : ''}[${timestamp.toFormat('dd/MM/yyyy HH:mm:ss:SSS')}]`);
    parts.push(`${withColours ? lvlSettings.levelColors.node : ''}[${lvlSettings.name.toUpperCase().padEnd(5)}]`);
    parts.push(`${withColours ? '\x1b[37m' : ''}[${parentNames.join(' > ')}]`);
    parts.push(`${withColours ? '\x1b[1m\x1b[33m' : ''}${message}`);
    return `${withColours ? '\x1b[0m' : ''}${parts.join(withColours ? '\x1b[0m ' : ' ')}${withColours ? '\x1b[0m' : ''}`;
  }

  /** Meta as indented JSON for the console. Replaces this package's errors inside `meta` with their JSON form, in place. */
  #sanitiseMeta(meta?: AnyObject | undefined) {
    if (meta == null) return;
    const parseMeta = (target: AnyObject | undefined): void => {
      if (target == null) return;
      Reflect.walk(target, ({ get, set }) => {
        const value = get();
        if (value instanceof CommonError) {
          const errorJson = value.toJSON() as AnyObject;
          delete errorJson['@error'];
          delete errorJson.hasBeenHandled;
          parseMeta(errorJson.meta);
          set(errorJson);
        }
      });
    };
    parseMeta(meta);
    return JSON.stringify(meta, undefined, 2);
  }
}

/** The logger of the surrounding `provide` call. Throws if there is none, and always in the browser. */
export function useLogger(): Logger {
  const logger = Logger.getCurrent();
  if (logger == null) throw new Error('No logger found in context');
  return logger;
}
