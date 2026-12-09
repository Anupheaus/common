import { DateTime } from 'luxon';
import type { AnyObject, PrimitiveType } from '../../extensions';
import { is } from '../../extensions/is';
import type { ListItem } from '../../extensions/ListItem';
import { ListItems } from '../../extensions/ListItem';

/** Value kinds that an operator in `DataFilterOperators` can declare it accepts. No built-in operator lists `'regex'`. */
export type DataFilterValueTypes = 'string' | 'regex' | 'number' | 'boolean' | 'date' | 'currency';

interface DataFilterOperatorListItem extends ListItem {
  /** Value kinds the operator applies to. Descriptive only: this library does not enforce it. */
  acceptableTypes: DataFilterValueTypes[];
}

const { ids: _filterOperatorIds, pairs: DataFilterOperatorPairs } = ListItems.as<DataFilterOperatorListItem>().create([
  { id: '$eq', text: 'is equal to', acceptableTypes: ['string', 'number', 'boolean', 'date', 'currency'] },
  { id: '$ne', text: 'is not equal to', acceptableTypes: ['string', 'number', 'boolean', 'date', 'currency'] },
  { id: '$gt', text: 'is greater than', acceptableTypes: ['number', 'date', 'currency'] },
  { id: '$lt', text: 'is less than', acceptableTypes: ['number', 'date', 'currency'] },
  { id: '$gte', text: 'is greater than or equal to', acceptableTypes: ['number', 'date', 'currency'] },
  { id: '$lte', text: 'is less than or equal to', acceptableTypes: ['number', 'date', 'currency'] },
  { id: '$like', text: 'contains', acceptableTypes: ['string'] },
  { id: '$beginsWith', text: 'begins with', acceptableTypes: ['string'] },
  { id: '$endsWith', text: 'ends with', acceptableTypes: ['string'] },
  { id: '$in', text: 'is one of', acceptableTypes: ['string', 'number', 'boolean', 'date', 'currency'] },
  { id: '$ni', text: 'is not one of', acceptableTypes: ['string', 'number', 'boolean', 'date', 'currency'] },
  { id: '$all', text: 'is all of', acceptableTypes: ['string', 'number', 'boolean', 'date', 'currency'] },
  { id: '$exists', text: 'exists', acceptableTypes: ['string', 'number', 'boolean', 'date', 'currency'] },
  { id: '$regex', text: 'matches regex', acceptableTypes: ['string'] },
] as const);

/** Array (not a map) of the filter operators as `{ id, text, acceptableTypes }`, for building filter UIs. `$elemMatch` and `$size` are not listed. */
export const DataFilterOperators = DataFilterOperatorPairs;
/** Union of the operator ids in `DataFilterOperators`. */
export type DataFilterOperator = typeof _filterOperatorIds;

export namespace DataFilterOperator {
  /** Operators that take a boolean. */
  export const booleanKeys = ['$exists'] as const;
  /** Operators that take a single value. */
  export const singleValueKeys = ['$gt', '$lt', '$gte', '$lte', '$eq', '$ne', '$like', '$beginsWith', '$endsWith', '$regex'] as const;
  /** Operators that take an array of values. */
  export const multiValueKeys = ['$in', '$ni', '$all'] as const;
  /** Operators on array fields that take one element. Not part of `allKeys`. */
  export const arrayValueSingleKeys = ['$elemMatch'] as const;
  /** Operators on array fields that take an array. */
  export const arrayValueMultiKeys = ['$in', '$ni', '$all'] as const;
  /** The operator keys `DataFilters.parse` and `DataRequest.isEmpty` recognise: single-value, multi-value and boolean; excludes `$elemMatch` and `$size`. */
  export const allKeys = [...singleValueKeys, ...multiValueKeys, ...booleanKeys] as const;
}

type SingleValueKeys<ValueType> = Partial<Record<typeof DataFilterOperator.singleValueKeys[number], ValueType | null>>;
type SingleValueStringKeys<ValueType> = Omit<SingleValueKeys<ValueType>, '$regex'> & { $regex?: RegExp | string; };
type MultiValueKeys<ValueType> = Partial<Record<typeof DataFilterOperator.multiValueKeys[number], ValueType[]>>;
type BooleanValueKeys = Partial<Record<typeof DataFilterOperator.booleanKeys[number], boolean>>;
type ArrayValueKeys<ValueType extends unknown[]> = Partial<
  Record<typeof DataFilterOperator.arrayValueSingleKeys[number], ValueType[number]> &
  Record<typeof DataFilterOperator.arrayValueMultiKeys[number], ValueType> &
  { $size?: number; }
>;

type WhereClauseWrapper<ValueType> =
  NonNullable<ValueType> extends unknown[] ? ArrayValueKeys<NonNullable<ValueType>> & BooleanValueKeys
  : NonNullable<ValueType> extends string ? SingleValueStringKeys<ValueType> & MultiValueKeys<ValueType> & BooleanValueKeys
  : NonNullable<ValueType> extends PrimitiveType ? SingleValueKeys<ValueType> & MultiValueKeys<ValueType> & BooleanValueKeys
  : NonNullable<ValueType> extends DateTime<boolean> ? SingleValueKeys<ValueType> & BooleanValueKeys
  : NonNullable<ValueType> extends AnyObject ? DataFilters<NonNullable<ValueType>> & BooleanValueKeys : never;

type NonArrayOf<ValueType> = ValueType extends Array<infer T> ? T : ValueType;

type DataObjectTypeFilters<ObjectType extends AnyObject = AnyObject> = {
  [Key in keyof ObjectType]?: ObjectType[Key] | NonArrayOf<ObjectType[Key]> | WhereClauseWrapper<ObjectType[Key]>;
};

/** The logical form of {@link DataFilters}: `$or` and `$and` lists of filters. */
type DataOrFilters<ObjectType extends AnyObject = AnyObject> = { $or?: DataFilters<ObjectType>[]; $and?: DataFilters<ObjectType>[]; };

/** MongoDB-style query: per field a value or an operator object (nested objects filter sub-fields), or `$or` / `$and` lists of filters. */
export type DataFilters<ObjectType extends AnyObject = AnyObject> = DataObjectTypeFilters<ObjectType> | DataOrFilters<ObjectType>;

export namespace DataFilters {

  /** A single condition passed to the `leaf` callback of `DataFilters.parse`. */
  export interface ParseLeafData {
    /** Field names from the root of the filter to the field. */
    path: string[];
    /** The operand, passed through unchanged. */
    value: unknown;
    /** The operator; `$eq` for a bare value and `$in` for a bare array. */
    operator: DataFilterOperator;
  }

  /** An `$or` group passed to the `fork` callback of `DataFilters.parse`. */
  export interface ParseForkData<L, F> {
    /** Always `'or'`. */
    operator: 'or';
    /** One list of parsed results per `$or` branch. */
    items: (L | F)[][];
  }

  /** The callbacks `parse` uses to convert filters into another query form. */
  interface ParseConfig<L, F> {
    /** Converts one condition. */
    leaf(data: ParseLeafData): L;
    /** Converts one `$or` group, after its branches have been parsed. */
    fork(data: ParseForkData<L, F>): F;
  }

  function parseValue<L, F>(path: string[], value: unknown, config: ParseConfig<L, F>, stack: (L | F)[]): void {
    if (value === undefined) return;
    if (value instanceof Array) {
      stack.push(config.leaf({ path, operator: '$in', value }));
      return;
    }
    if (value === null || is.primitive(value) || value instanceof Date || value instanceof DateTime) {
      stack.push(config.leaf({ path, operator: '$eq', value }));
      return;
    }
    Object.entries(value).forEach(([key, subValue]) => {
      if (DataFilterOperator.allKeys.includes(key as DataFilterOperator)) {
        stack.push(config.leaf({ path, operator: key as DataFilterOperator, value: subValue }));
      } else if (key === '$or') {
        const subStack: (L | F)[][] = [];
        subValue.forEach((subValueItem: unknown) => {
          const subStackItems: (L | F)[] = [];
          parseValue(path, subValueItem, config, subStackItems);
          subStack.push(subStackItems);
        });
        stack.push(config.fork({ operator: 'or', items: subStack }));
      } else {
        parseValue([...path, key], subValue, config, stack);
      }
    });
  }

  /**
   * Walks `filters`, calling `config` for each condition, and returns the results as a flat list (implicitly ANDed).
   * `undefined` values are skipped.
   * Only `$or` is treated as a group: `$and` is emitted as a `$in` condition with path `['$and']`, and `$elemMatch` / `$size` become path segments.
   * A bare RegExp value produces nothing; use `{ $regex }`.
   */
  export function parse<L, F>(filters: DataFilters, config: ParseConfig<L, F>): (L | F)[] {
    const stack: (L | F)[] = [];
    parseValue([], filters, config, stack);
    return stack;
  }

}