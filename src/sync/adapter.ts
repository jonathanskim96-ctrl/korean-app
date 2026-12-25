/** What sync needs from a server. There is deliberately no way to delete. */

export interface Session {
  accessToken: string;
  refreshToken: string;
  /** Milliseconds. */
  expiresAt: number;
  /** The account's id, so progress from one account is never compared with another. */
  account: string;
  email: string;
}

export interface RemoteRow { key: string; data: unknown; seq: number }
export type OutgoingRow = Pick<RemoteRow, 'key' | 'data'>;

/** The server refused the sign-in or the token. Any other error means "try again later". */
export class AuthError extends Error {}

export interface Adapter {
  signIn(email: string, password: string): Promise<Session>;
  refresh(session: Session): Promise<Session>;
  /** Rows with a `seq` above `after`, lowest first, at most `limit`. */
  pull(session: Session, table: string, after: number, limit: number): Promise<RemoteRow[]>;
  /** Adds rows whose keys aren't there yet, leaves the rest alone, and says which it added. */
  insert(session: Session, table: string, rows: OutgoingRow[]): Promise<Pick<RemoteRow, 'key' | 'seq'>[]>;
  /** Changes a row only if its `seq` is still the one given. The new `seq`, or null if it had moved on. */
  update(session: Session, table: string, row: OutgoingRow, seq: number): Promise<number | null>;
}
