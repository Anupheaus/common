import { is } from '../../extensions/is';
import type { AnyObject } from '../../extensions';
import { DataFilterOperator, type DataFilters } from './DataFiltersModels';
import type { DataPagination } from './DataPaginationModels';
import type { DataSorts } from './DataSortsModels';

/** Query sent to a data source. A data contract: this library only inspects it in `DataRequest.isEmpty`. */
export interface DataRequest<T extends AnyObject = AnyObject> {
  /** Conditions records must satisfy. */
  filters?: DataFilters<T>;
  /** Sort order. */
  sorts?: DataSorts<T>;
  /** Page to return. */
  pagination?: DataPagination;
}

export namespace DataRequest {
  /**
   * True when the request is nullish or has no positive `limit` or `offset`, no non-empty `sorts` array and no effective filter.
   * A `sorts` given as a single key string is not counted.
   * A filter field is ignored when its value is nullish, or is an object with any operator key set to null or undefined (so `{ $eq: null }` counts as empty).
   */
  export function isEmpty<T extends AnyObject>(request: DataRequest<T>): boolean {
    if (request == null) return true;
    if (request.pagination != null && (request.pagination.limit > 0 || (request.pagination?.offset ?? 0) > 0)) return false;
    if (request.sorts instanceof Array && request.sorts.length > 0) return false;
    if (Object.values(request?.filters ?? {}).some(value => {
      if (value == null) return false;
      if (is.plainObject(value) && Object.keys(value)
        .some(key => DataFilterOperator.allKeys.includes(key as DataFilterOperator) && (value as AnyObject)[key] == null)) return false;
      return true;
    })) return false;
    return true;
  }
}

/** Result of a data query. A data contract: this library neither creates nor reads it. */
export interface DataResponse<T = AnyObject> {
  /** The records returned. */
  data: T[];
  /** Total count reported by the data source. */
  total: number;
  /** Page size that applies to `data`. */
  limit?: number;
  /** Number of records skipped before `data`. */
  offset?: number;
}
