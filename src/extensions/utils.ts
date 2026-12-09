import objectHash from 'object-hash';

/**
 * Options for `computeHash`, `Object.hash` and `String.hash`; these are the `object-hash` options, declared here so the
 * published types do not depend on `@types/object-hash` (which needs Node's `Buffer` type).
 */
export interface HashOptions {
  /** Default `'sha1'`. */
  algorithm?: string;
  excludeKeys?: (key: string) => boolean;
  /** Default `false`. */
  excludeValues?: boolean;
  /** Default `true` here, `false` in `object-hash`. */
  ignoreUnknown?: boolean;
  /** Called with each value before it is hashed. Typed `any` as in `object-hash`, so existing callbacks with any parameter type still compile. */
  replacer?: (value: any) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
  /** Default `true`. */
  respectFunctionNames?: boolean;
  /** Default `true`. */
  respectFunctionProperties?: boolean;
  /** Default `true`. */
  respectType?: boolean;
  /** Default `false`. */
  unorderedArrays?: boolean;
  /** Default `true`. */
  unorderedObjects?: boolean;
  /** Default `true`. */
  unorderedSets?: boolean;
  /** Default `'hex'`. */
  encoding?: 'hex' | 'binary' | 'base64';
}

/** `object-hash` of `target` (SHA-1 hex by default, `ignoreUnknown` on); `''` for null or undefined. */
export function computeHash(target: object | string, options?: HashOptions): string {
  if (target == null) { return ''; }
  return objectHash(target, {
    ignoreUnknown: true,
    ...options,
  } as objectHash.NormalOption);
  // if (value.length === 0 || length <= 0) { return ''; }
  // const createChunk = (chunkValue: string) => {
  //   let hval = 0x811c9dc5;

  //   for (let i = 0, l = chunkValue.length; i < l; i++) {
  //     hval ^= chunkValue.charCodeAt(i);
  //     hval += (hval << 1) + (hval << 4) + (hval << 7) + (hval << 8) + (hval << 24);
  //   }
  //   // Convert to 8 digit hex string
  //   return (hval >>> 0).toString(36);
  // };
  // let result = createChunk(value);
  // while (result.length < length) result += createChunk(result + value);
  // return result.substr(0, length);
}