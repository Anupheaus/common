import objectHash from 'object-hash';

/** `object-hash` of `target` (SHA-1 hex by default, `ignoreUnknown` on); `''` for null or undefined. */
export function computeHash(target: object | string, options?: objectHash.NormalOption): string {
  if (target == null) { return ''; }
  return objectHash(target, {
    ignoreUnknown: true,
    ...options,
  });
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