import type { diffApply } from 'just-diff-apply';
import type { Record as CommonRecord } from '../extensions';

/** Milliseconds since the Unix epoch. */
export type Timestamp = number;

/** The kind of a patch operation, as understood by `just-diff-apply`. */
export type Operation = Parameters<typeof diffApply>[1][number]['op'];

/** A single change to a record within an `updated` history entry. */
export interface AuditOperation {
  /** The patch operation (`just-diff`'s `op`). */
  type: Operation;
  /** Property names and array indexes leading to the changed value. Operations containing `__proto__`, `constructor` or `prototype` are skipped on replay. */
  path: (string | number)[];
  /** The new value; not used by `remove`. */
  value?: unknown;
}

/** Fields shared by history entries. */
export interface AuditCommonRecord {
  /** When the entry was made. */
  timestamp: Timestamp;
  /** Who made the change. */
  userId: string;
}

/** History entry holding the changes made to a record. */
export interface AuditUpdateRecord extends AuditCommonRecord {
  /** Discriminator. */
  type: 'updated';
  /** Patch operations, applied in order to the preceding state. */
  ops: AuditOperation[];
}

/** History entry holding a full snapshot: the initial creation, or a restore. */
export interface AuditCreateOrRestoredRecord<T extends CommonRecord> extends AuditCommonRecord {
  /** Discriminator. */
  type: 'created' | 'restored';
  /** The whole record at this point. */
  value: T;
}

/** History entry marking the record as deleted. */
export interface AuditDeleteRecord extends AuditCommonRecord {
  /** Discriminator. */
  type: 'deleted';
}

/** First entry of a branch audit: a snapshot of the record the branch started from. Has no user. */
export interface AuditBranchedRecord<T extends CommonRecord> extends Omit<AuditCommonRecord, 'userId'> {
  /** Discriminator. */
  type: 'branched';
  /** The record as it was when branched. */
  value: T;
}

/** Any entry in an audit history. */
export type AuditRecord<T extends CommonRecord = CommonRecord> = AuditCreateOrRestoredRecord<T> | AuditUpdateRecord | AuditDeleteRecord | AuditBranchedRecord<T>;

/** The discriminator values of {@link AuditRecord}. */
export type AuditRecordType = AuditRecord['type'];

/** Serialisable change history of one record. A valid history starts with a `created` or `branched` entry. */
export interface AuditOf<T extends CommonRecord> {
  /** Id of the audited record. */
  id: string;
  /** Entries, oldest first. */
  history: AuditRecord<T>[];
}