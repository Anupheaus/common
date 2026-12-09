/* eslint-disable max-classes-per-file */
import { computeHash as hash } from './utils';
import './math';

type HashOptions = Parameters<typeof hash>[1];

/** Options for `string.obfuscate`. */
interface IObfuscateOptions {
  /** Percentage (0-100, clamped) of characters to hide. Default 80. Ignored if `from` or `to` is given. */
  percentage?: number;
  /** Minimum number of characters to hide. Default 6. Ignored if `from` or `to` is given. */
  minimum?: number;
  /** Masking character; only the first is used. Default `*`. */
  character?: string;
  /** Index to start hiding from (inclusive); negative is treated as 0. Defaults to 0 when only `to` is given. */
  from?: number;
  /** Index to stop hiding at (exclusive). Negative values count from the end of the string. Defaults to the string length when only `from` is given. */
  to?: number;
}

/** Methods added to every string (`String.prototype`). */
export class StringExtensions {

  /** Replaces `${name}` placeholders with `values[name]`. Placeholders whose value is `undefined` are left as they are; `null` becomes `"null"`. */
  public asTemplate(values: object): string;
  public asTemplate(this: string, values: object): string {
    return this.replace(/\$\{(\w+)\}/g, (_, key) => {
      const val = (values as Record<string, unknown>)[key];
      return val !== undefined ? String(val) : `\${${key}}`;
    });
  }

  /** Hash of the string using `object-hash` (SHA-1 hex by default). */
  public hash(options?: HashOptions): string;
  public hash(this: string, options?: HashOptions): string {
    return hash(this, options);
  }

  /** Replaces leading whitespace on lines, and line breaks with the whitespace around them, with a single space. Does not trim or collapse other runs of spaces. */
  public condenseWhitespace(): string;
  public condenseWhitespace(this: string): string {
    return this.replace(/(^\s+)|(\s*\n\s*)/gm, ' ');
  }

  /** Splits on whitespace, `-` and `_`, capitalises each word and joins them with SPACES (`'hello-world'` gives `'Hello World'`). Other letters are unchanged. */
  public toPascalCase(): string;
  public toPascalCase(this: string): string {
    if (typeof (this) !== 'string' || this.length === 0) { return ''; }
    if (this.length === 1) { return this.toUpperCase(); }
    return this.split(/[\s-_]+/g)
      .filter(word => typeof (word) === 'string' && word.length > 0)
      .map(word => `${word.slice(0, 1).toUpperCase()}${word.slice(1)}`)
      .join(' ');
  }

  /** As `toPascalCase` with the first letter lower-cased; words stay space separated (`'hello World'`). Use `toVariableName` for no spaces. */
  public toCamelCase(): string;
  public toCamelCase(this: string): string {
    if (typeof (this) !== 'string' || this.length === 0) { return ''; }
    if (this.length === 1) { return this.toLowerCase(); }
    const value = this.toPascalCase();
    return `${value.substring(0, 1).toLowerCase()}${value.substring(1)}`;
  }

  /** camelCase (default) or PascalCase with whitespace, `-` and `_` removed. Other punctuation is kept. */
  public toVariableName(casing?: 'camel' | 'pascal'): string;
  public toVariableName(this: string, casing: 'camel' | 'pascal' = 'camel'): string {
    return (casing === 'camel' ? this.toCamelCase() : this.toPascalCase()).replace(/[\s-_]+/g, '');
  }

  /** Number of non-overlapping occurrences of `value`; 0 if `value` is empty. */
  public countOf(value: string): number;
  public countOf(this: string, value: string): number {
    if (typeof (value) !== 'string' || value.length === 0 || this.length === 0) { return 0; }
    return this.split(value).length - 1;
  }

  /** Masks the middle: hides 80% (at least 6 characters). A non-empty string of 6 or fewer characters becomes `******`. */
  public obfuscate(): string;
  /**
   * Masks per the options: the `from`/`to` range if either is given, otherwise the middle by `percentage`/`minimum`.
   * If the string is no longer than `minimum`, returns `minimum` mask characters. A range where `to` falls before `from` gives garbled output.
   */
  public obfuscate(options: IObfuscateOptions): string;
  public obfuscate(this: string, options?: IObfuscateOptions): string {
    if (this.length === 0) { return this; }

    const { from, to } = options ?? {};
    const character = (options?.character?.length === 0 ? '*' : options?.character?.[0]) ?? '*';

    // Explicit range mode: hide exactly the slice from..to
    if (from !== undefined || to !== undefined) {
      const start = Math.max(from ?? 0, 0);
      const end = Math.min(to !== undefined ? (to < 0 ? this.length + to : to) : this.length, this.length);
      const hiddenCount = Math.max(end - start, 0);
      return `${this.substr(0, start)}${character.repeat(hiddenCount)}${this.substr(end)}`;
    }

    // Percentage/minimum mode (original behaviour)
    let { minimum, percentage } = {
      minimum: 6,
      percentage: 80,
      ...options,
    };
    minimum = Math.max(minimum, 0);
    percentage = Math.between(percentage, 0, 100) / 100;
    if (minimum === 0 && percentage === 0) { return this; }

    if (this.length <= minimum) { return character.repeat(minimum); }
    let hiddenCount = Math.max(Math.floor(this.length * percentage), minimum);
    const visibleCount = this.length - hiddenCount;
    const startVisibleCount = Math.ceil(visibleCount / 2);
    const endVisibleCount = Math.floor(visibleCount / 2);
    hiddenCount = this.length - startVisibleCount - endVisibleCount;
    const endVisibleStart = startVisibleCount + hiddenCount;
    const endVisibleLength = this.length - endVisibleStart;
    return `${this.substr(0, startVisibleCount)}${character.repeat(hiddenCount)}${this.substr(endVisibleStart, endVisibleLength)}`;
  }

  /** Substring between two markers (or indexes), excluding string markers; the end index is exclusive. Throws if either is not found. */
  public between(start: string | number, end: string | number): string;
  /** As above; `inclusive` includes string markers. It has no effect on numeric indexes. */
  public between(start: string | number, end: string | number, inclusive: boolean): string;
  public between(this: string, start: string | number, end: string | number, inclusive = false): string {
    let startIndex = typeof (start) === 'number' ? start : this.indexOf(start);
    let endIndex = typeof (end) === 'number' ? end : this.indexOf(end, startIndex + 1);
    if (startIndex < 0) throw new Error('The starting index was invalid or starting search string was not found.');
    if (endIndex < 0) throw new Error('The ending index was invalid or ending search string was not found.');
    if (typeof (start) === 'string' && !inclusive) startIndex += start.length;
    if (typeof (end) === 'string' && inclusive) endIndex += end.length;
    return this.substr(startIndex, endIndex - startIndex);
  }

}

function editDistance(s1: string, s2: string): number {
  s1 = s1.toLowerCase();
  s2 = s2.toLowerCase();

  const costs = [];
  for (let i = 0; i <= s1.length; i++) {
    let lastValue = i;
    for (let j = 0; j <= s2.length; j++) {
      if (i == 0) {
        costs[j] = j;
      } else {
        if (j > 0) {
          let newValue = costs[j - 1]!;
          if (s1.charAt(i - 1) != s2.charAt(j - 1)) newValue = Math.min(Math.min(newValue, lastValue), costs[j]!) + 1;
          costs[j - 1] = lastValue;
          lastValue = newValue;
        }
      }
    }
    if (i > 0) costs[s2.length] = lastValue;
  }
  return costs[s2.length]!;
}

/** Static methods added to `String`. */
export class StringConstructorExtensions {

  /**
   * Template tag returning a function of a count (negatives become 0). An array of 2 is `[one, other]`; of 3 or more `[zero, one, many]`; shorter arrays add nothing.
   * Strings are inserted as is, functions are called with the count, and `$$` anywhere in the result becomes the count.
   */
  public pluralize(strings: TemplateStringsArray, ...keys: (string | string[] | ((value: number) => string))[]): (value: number) => string {
    return value => {
      const result: string[] = [];

      value = Math.max(value, 0);

      const getKeyIndex = (length: number) => {
        if (length < 2) { return null; }
        if (length === 2) { return value === 1 ? 0 : 1; }
        return Math.min(value, 2);
      };

      strings.forEach((constant, index) => {
        result.push(constant);
        const values = keys[index];
        if (values == null) { return; }
        if (typeof (values) === 'string') {
          result.push(values);
        } else if (typeof (values) === 'function') {
          result.push(values(value));
        } else if (values instanceof Array) {
          const keyIndex = getKeyIndex(values.length);
          if (keyIndex == null) { return; }
          result.push(values[keyIndex]!);
        }
      });
      return result.join('').replace(/\$\$/g, value.toString());
    };
  }

  /** Case-insensitive similarity from 0 to 1 (a fraction, not 0-100), based on edit distance. 0 if either is nullish; 1 if both are empty. */
  public percentageMatch(value1: string | undefined, value2: string | undefined): number {
    if (value1 == null || value2 == null) { return 0; }
    const longer = value1.length > value2.length ? value1 : value2;
    const shorter = value1.length <= value2.length ? value1 : value2;
    const longerLength = longer.length;
    if (longerLength == 0) return 1.0;
    return (longerLength - editDistance(longer, shorter)) / longerLength;
  }

  /** Returns `undefined`, typed as `string`. */
  public undefined(): string {
    return undefined as unknown as string;
  }

}
