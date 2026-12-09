/** Page of results to request. A data contract: this library does not apply it. */
export interface DataPagination {
  /** Number of records to skip. */
  offset?: number;
  /** Maximum number of records to return. */
  limit: number;
}
