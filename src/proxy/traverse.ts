/** The result of walking a path. */
export interface TraversalResult<T = unknown> {
  /** Whether the final property exists (inherited ones count). */
  isSet: boolean;
  /** The value there. Undefined on a miss, and also when the property holds null. */
  value: T;
}

const emptyResult: TraversalResult = { isSet: false, value: undefined };

interface CommonTraverseProps {
  /** Writes a default created by `onEmptyProperty`. Without it, `onEmptyProperty` is never called. */
  set?(path: PropertyKey[], value: unknown): void;
  /**
   * Supplies a value for a property on the path that does not exist (not one that holds null or undefined). Needs `set` too.
   * Returning `isSet: false` ends the walk as a miss; `isSet: true` with a null value throws.
   */
  onEmptyProperty?(traversedPath: PropertyKey[], remainingPath: PropertyKey[]): TraversalResult;
}

interface InternalTraverseProps extends CommonTraverseProps {
  target: unknown;
  isSet: boolean;
  remainingPath: PropertyKey[];
  traversedPath?: PropertyKey[];
}

function internalTraverse({ target, isSet: targetIsSet, remainingPath, traversedPath = [], set, onEmptyProperty }: InternalTraverseProps): TraversalResult {
  if (target == null) {
    if (onEmptyProperty == null || set == null || targetIsSet) return { ...emptyResult, isSet: targetIsSet };
    const { value, isSet } = onEmptyProperty(traversedPath, remainingPath);
    if (!isSet) return emptyResult;
    target = value;
    set(traversedPath, target);
    if (target == null) throw new Error('Unable to set a default value for a parent property when setting this value.');
  }
  if (remainingPath.length === 0) return { isSet: true, value: target };
  if (typeof (target) !== 'object') return emptyResult;
  const isSet = Reflect.has(target as object, remainingPath[0]!);
  const value = Reflect.get(target as object, remainingPath[0]!);
  return internalTraverse({ target: value, isSet, remainingPath: remainingPath.slice(1), traversedPath: [...traversedPath, remainingPath[0]!], set, onEmptyProperty });
}

/** Options of `traverseObject` for creating missing properties. */
export interface TraverseProps extends CommonTraverseProps { }

/**
 * Walks `path` from `target`. Only objects are walked into (not functions or primitives); the target is changed only through `props.set`.
 * The result's value type is declared as `T` but is whatever is at the path.
 */
export function traverseObject<T extends object>(target: T, path: PropertyKey[], props?: TraverseProps): TraversalResult<T> {
  return internalTraverse({ target, isSet: target != null, remainingPath: path, ...props }) as TraversalResult<T>;
}