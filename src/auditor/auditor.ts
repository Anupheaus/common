import { type Record, is } from '../extensions';
import type { AuditRecord, AuditOf, Timestamp, AuditRecordType, AuditBranchedRecord, AuditCreateOrRestoredRecord } from './auditor-models';
import { diffApply } from 'just-diff-apply';
import { diff } from 'just-diff';
import { InternalError } from '../errors';
import { DateTime } from 'luxon';

const DANGEROUS_PATH_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);

function hasDangerousPath(ops: Array<{ path: (string | number)[], type: string }>): boolean {
  return ops.some(op => op.path.some(segment => DANGEROUS_PATH_SEGMENTS.has(String(segment))));
}

const currentRecordCache = new WeakMap<AuditOf<Record>, Record | undefined>();

const createTimestamp = () => DateTime.utc().toMillis();

function getCurrentRecordForAudit<T extends Record>(audit: AuditOf<T>, onError?: (error: Error) => void): T | undefined {
  if (currentRecordCache.has(audit)) return currentRecordCache.get(audit) as T | undefined;
  const record = createRecordFrom(audit, undefined, onError);
  currentRecordCache.set(audit, record);
  return record;
}

function setCurrentRecordForAudit<T extends Record>(audit: AuditOf<T>, record: T | undefined) {
  currentRecordCache.set(audit, record);
}

function cloneAudit<T extends Record>(audit: AuditOf<T>) {
  const auditClone = Object.clone(audit);
  const currentRecord = currentRecordCache.get(audit);
  if (currentRecord != null) currentRecordCache.set(auditClone, currentRecord);
  return auditClone;
}

function addOpToAudit<T extends Record>(audit: AuditOf<T>, operation: AuditRecord<T>) {
  const history = audit.history;
  if (history.last()?.timestamp ?? 0 < operation.timestamp) { history.push(operation); return; }
  const index = history.findIndex(op => op.timestamp > operation.timestamp);
  if (index == -1) {
    return history.push(operation);
  } else if (index === 0) {
    return history.unshift(operation);
  } else {
    return history.splice(index, 0, operation);
  }
}

function getOperationsUpTo<T extends Record>(audit: AuditOf<T>, timestamp?: Timestamp) {
  if (!isAudit(audit)) return [];
  if (timestamp == null) return audit.history;
  if ((audit.history.last()?.timestamp ?? 0) < timestamp) return audit.history;
  const index = audit.history.findIndex(op => op.timestamp > timestamp);
  if (index == -1) return audit.history;
  return audit.history.slice(0, index);
}

// Every value taken from an entry is cloned, because later patches change the record in place and would change the entry too.
function performOperation<T extends Record>(record: T | undefined, operation: AuditRecord<T>, onError?: (error: Error) => void) {
  switch (operation.type) {
    case 'created': {
      record = Object.clone(operation.value);
      break;
    }
    case 'updated': {
      if (record == null) return;
      const safeOps = operation.ops.filter(op => {
        if (hasDangerousPath([op])) {
          const error = new InternalError('Audit operation blocked: dangerous path segment', { meta: { op, record } });
          if (typeof onError === 'function') onError(error);
          return false;
        }
        return true;
      });
      if (safeOps.length > 0) {
        try {
          diffApply(record, safeOps.map(({ type, ...rest }) => ({ ...Object.clone(rest), op: type })));
        } catch (err) {
          const error = new InternalError('Audit operation failed on record', { meta: { error: err, operation, record } });
          if (typeof onError === 'function') {
            onError(error);
          } else {
            throw error;
          }
        }
      }
      break;
    }
    case 'restored': {
      record = Object.clone(operation.value);
      break;
    }
    case 'deleted': {
      record = undefined;
      break;
    }
  }
  return record;
}

function createRecordFrom<T extends Record>(audit: AuditOf<T>, timestamp?: Timestamp, onError?: (error: Error) => void): T | undefined {
  if (timestamp == null && currentRecordCache.has(audit)) return getCurrentRecordForAudit(audit, onError);
  const operations = getOperationsUpTo(audit, timestamp);
  if (operations.length == 0) return;
  const lastOp = operations.last();
  const firstOp = operations.first();
  if (lastOp?.type === 'deleted') return;
  if (firstOp?.type !== 'created') return;
  let record: T | undefined;
  for (const operation of operations) { record = performOperation(record, operation, onError); }
  setCurrentRecordForAudit(audit, record);
  return record;
}

function createAuditFrom<T extends Record>(record: T, userId: string): AuditOf<T> {
  return {
    id: record.id,
    history: [{ type: 'created', value: Object.clone(record), userId, timestamp: createTimestamp() }],
  };
}

function updateAuditWith<T extends Record>(currentRecord: T | undefined, auditRecord: AuditOf<T>, userId: string, onError?: (error: Error) => void): AuditOf<T> {
  if (currentRecord == null) return deleteRecord(auditRecord, userId);
  const auditRecordClone = cloneAudit(auditRecord);
  const recentRecord = createRecordFrom(auditRecordClone, undefined, onError);
  if (recentRecord == null) {
    // audit has been deleted, so restore with this record    
    addOpToAudit(auditRecordClone, { type: 'restored', value: Object.clone(currentRecord), userId, timestamp: createTimestamp() });
  } else {
    const ops = diff(recentRecord, currentRecord);
    if (ops.length === 0) return auditRecord; // no changes
    addOpToAudit(auditRecordClone, { type: 'updated', timestamp: createTimestamp(), ops: ops.map(({ op, ...rest }) => ({ ...Object.clone(rest), type: op })), userId });
  }
  setCurrentRecordForAudit(auditRecordClone, currentRecord);
  return auditRecordClone;
}

function restoreTo<T extends Record>(audit: AuditOf<T>, timestamp: Timestamp, userId: string, onError?: (error: Error) => void): { record: T | undefined, audit: AuditOf<T>; } {
  if (!isAudit(audit)) { onError?.(new InternalError('The audit provided was not a valid audit record', { meta: { audit } })); return { record: undefined, audit }; }
  const auditRecordClone = cloneAudit(audit);
  const record = createRecordFrom(auditRecordClone, timestamp, onError);
  if (record == null) return { record: undefined, audit: deleteRecord(audit, userId) };
  addOpToAudit(auditRecordClone, { type: 'restored', value: Object.clone(record), userId, timestamp: createTimestamp() });
  setCurrentRecordForAudit(auditRecordClone, record);
  return { record, audit: auditRecordClone };
}

function deleteRecord<T extends Record>(audit: AuditOf<T>, userId: string) {
  if (isDeleted(audit)) return audit;
  const auditRecordClone = cloneAudit(audit);
  addOpToAudit(auditRecordClone, { type: 'deleted', timestamp: createTimestamp(), userId });
  setCurrentRecordForAudit(auditRecordClone, undefined);
  return auditRecordClone;
}

function merge<T extends Record>(originalAudit: AuditOf<T>, newAudit: AuditOf<T>, validateRecord?: T, onError?: (error: Error) => void) {
  if ((!isAudit(newAudit) || !isAudit(originalAudit))) return originalAudit;
  const ignoredOps: AuditRecordType[] = ['branched', 'created'];
  const newAuditHistory = newAudit.history.filter(op => !ignoredOps.includes(op.type));
  const mergedAudit = { ...originalAudit, history: [...originalAudit.history, ...newAuditHistory].orderBy('timestamp') };
  const record = createRecordFrom(mergedAudit, undefined, onError);
  if (validateRecord != null && !is.deepEqual(record, validateRecord)) throw new Error('Record does not match');
  return mergedAudit;
}

/**
 * Starts a new branch audit whose only entry is a `branched` snapshot (a clone) of the record. `onError` is ignored for a record.
 * Note that a branch audit does not itself replay to a record: see `createRecordFrom`.
 */
function createBranchFrom<T extends Record>(record: T, onError?: (error: Error) => void): AuditOf<T>;
/**
 * Starts a new branch audit from the given audit's current record; returns undefined if none can be built (e.g. it is deleted).
 * If the argument is itself an uncached branch audit, the result is also undefined.
 */
function createBranchFrom<T extends Record>(audit: AuditOf<T>, onError?: (error: Error) => void): AuditOf<T> | undefined;
function createBranchFrom<T extends Record>(auditOrRecord: AuditOf<T> | T, onError?: (error: Error) => void): AuditOf<T> | undefined {
  const record = isAudit(auditOrRecord) ? createRecordFrom(auditOrRecord, undefined, onError) : auditOrRecord;
  if (record == null) return;
  return {
    id: record.id,
    history: [{ type: 'branched', value: Object.clone(record), timestamp: createTimestamp() }],
  };
}

function createFromBranch<T extends Record>(audit: AuditOf<T>, userId: string): AuditOf<T> | undefined {
  if (!isAudit(audit)) return;
  const createdHistoryItem = audit.history.findBy('type', 'created') as AuditCreateOrRestoredRecord<T>;
  const branchedHistoryItem = audit.history.findBy('type', 'branched') as AuditBranchedRecord<T>;
  const history = audit.history.filter(op => op.type !== 'branched' && op.type !== 'created');
  if (createdHistoryItem == null && branchedHistoryItem == null) return;
  if (createdHistoryItem == null) {
    return { ...audit, history: [{ type: 'created', value: branchedHistoryItem.value, userId, timestamp: branchedHistoryItem.timestamp }, ...history] };
  } else {
    return { ...audit, history: [createdHistoryItem, ...history] };
  }
}

function hasHistory<T extends Record>(audit: AuditOf<T>) {
  if (!isAudit(audit)) return false;
  return audit.history.findIndex(op => op.type !== 'created' && op.type !== 'branched') > -1;
}

function isDeleted<T extends Record>(audit: AuditOf<T>) {
  if (!isAudit(audit)) return false;
  return audit.history.last()?.type === 'deleted';
}

function isAudit<T extends Record>(audit: unknown): audit is AuditOf<T> {
  if (typeof (audit) !== 'object' || audit == null) return false;
  if (!('id' in audit) || typeof audit.id !== 'string') return false;
  if (!('history' in audit) || !(audit.history instanceof Array)) return false;
  const firstAuditTypes: AuditRecordType[] = ['created', 'branched'];
  if (audit.history.length === 0 || !firstAuditTypes.includes(audit.history[0].type)) return false;
  return true;
}

function lastUpdated<T extends Record>(audit: AuditOf<T>): number | undefined {
  if (!isAudit(audit)) return;
  return audit.history.last()?.timestamp;
}

/**
 * Functions for keeping an {@link AuditOf} change history for a record and rebuilding the record from it.
 * Current records are cached per audit object, so do not mutate an audit, or a record obtained from or given to these functions.
 */
export const auditor = {
  /** Creates a new audit with a single `created` entry holding a clone of the record. */
  createAuditFrom,
  /**
   * Returns a copy of the audit with the differences between its current record and `currentRecord` appended as `updated`; returns the same audit if nothing differs.
   * An undefined `currentRecord` records a delete. If the audit yields no current record (deleted, or an uncached branch) a `restored` snapshot is appended instead.
   * The history holds its own copies, but `currentRecord` is cached by reference, so mutating it afterwards corrupts later comparisons.
   */
  updateAuditWith,
  /**
   * Rebuilds the record by replaying the history, up to and including `timestamp` if given. Returns undefined if the audit is invalid, deleted at that point or does not start with `created`.
   * Without `timestamp` a cached result is returned by reference if there is one. Replaying with a `timestamp` overwrites that cache, so later calls without one can return the old state.
   * Replaying never changes `audit.history`.
   * A failing patch is passed to `onError`, or throws `InternalError` without one. Unsafe paths are skipped, reported only to `onError`.
   */
  createRecordFrom,
  /**
   * Returns a new audit without `branched` entries, led by the `created` entry; with no `created` entry, the `branched` snapshot becomes one, attributed to `userId`.
   * `userId` is ignored if a `created` entry exists. Returns undefined if the audit is invalid.
   */
  createFromBranch,
  /**
   * Returns the record as it was at `timestamp` and a copy of the audit with a `restored` entry appended.
   * If there was no record at that time (including before creation, or for a branch audit) the audit is marked deleted and `record` is undefined.
   * An invalid audit is returned unchanged and reported to `onError`.
   */
  restoreTo,
  /** Returns a copy of the audit with a `deleted` entry appended; returns the same audit if it is already deleted. The audit is not validated. */
  delete: deleteRecord,
  /**
   * Returns a new audit combining the original history with `newAudit`'s entries other than `created` and `branched`, ordered by timestamp. Entries are not de-duplicated.
   * Returns `originalAudit` if either is invalid. Throws if `validateRecord` is given and the merged record is not deeply equal to it.
   */
  merge,
  /** Starts a new audit with a single `branched` snapshot, from a record or from the current record of an audit. */
  createBranchFrom,
  /** True if the audit has any entry other than `created` or `branched`; false for an invalid audit. */
  hasHistory,
  /** True if the audit's last entry is `deleted`; false for an invalid audit. */
  isDeleted,
  /** Type guard: an object with a string `id` and a `history` array whose first entry is `created` or `branched`. Later entries are not checked. */
  isAudit,
  /** Timestamp of the last entry (the creation time if never changed), or undefined for an invalid audit. */
  lastUpdated,
};
