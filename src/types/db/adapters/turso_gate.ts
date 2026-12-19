// TursoConnectionGate: the single-connection guard for Turso.
//
// libSQL's embedded client runs with `concurrency: 1`: one connection,
// which an open interactive transaction holds. Before this gate, the
// session tracked that transaction in one shared object (`txState.tx`),
// so a transaction opened in one async context leaked into every other:
// a concurrent transaction() silently joined it (SAVEPOINT branch) and
// a plain root statement was routed into it — both then shared the outer
// transaction's rollback. Two transaction() calls launched together both
// saw the shared flag clear and raced `client.transaction()`, and the
// loser died with TRANSACTION_ACTIVE.
//
// Shape: mirrors DuckDB's FIFO mutex + AsyncLocalStorage (duckdb.ts),
// rebased onto libSQL's interactive Transaction object:
//   - every root statement waits its turn on the FIFO mutex, unless the
//     caller's async context already holds the connection (inside a
//     transaction), in which case it runs straight on that transaction;
//   - transaction() from another context waits on the same mutex instead
//     of joining a transaction it does not own or racing to open a
//     second one;
//   - nesting inside one async context is still SAVEPOINTs (the session
//     sees the ALS store and takes the savepoint branch).
//
// Root statements from another context QUEUE (DuckDB style) — they do
// not fail fast (PGlite style): a root write issued while a transaction
// is open runs after that transaction commits or rolls back, on the root
// client, and survives it. Inside the transaction's own async context
// the root handle's statements join the open transaction, exactly as
// DuckDB's run() does — use the `tx` handle there instead when the
// distinction matters. `inTransaction` is per async context for the same
// reason: it answers whether THIS context is inside a transaction, not
// whether any context holds the connection.

import { AsyncLocalStorage } from "node:async_hooks";
// @ts-ignore optional peer — types resolve when driver installed
import type { Transaction } from "@libsql/client";

export interface ActiveTursoTx {
  tx: Transaction;
}

export class TursoConnectionGate {
  private tail: Promise<void> = Promise.resolve();
  private txLocal = new AsyncLocalStorage<ActiveTursoTx>();
  private active: Transaction | null = null;

  /** The transaction this async context is running inside, if any. */
  get currentTx(): Transaction | null {
    return this.txLocal.getStore()?.tx ?? null;
  }

  /** The transaction currently holding the connection, from any context. */
  get activeTx(): Transaction | null {
    return this.active;
  }

  /**
   * Runs a root statement exclusively on the single connection. Inside a
   * transaction this async context already holds the connection, so the
   * statement runs straight on it; outside one it waits its turn on the
   * FIFO mutex — behind any open transaction.
   */
  runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    if (this.txLocal.getStore()) return fn();
    return this.withLock(fn);
  }

  /**
   * Runs fn while holding the single-connection lock. The compound
   * operations (transaction, schema sync, migration lock) compose on
   * this directly so their pre/post steps cannot interleave with another
   * transaction; fn must use the ungated executor for its own statements
   * (or a session already inside the ALS store), never `run()`.
   */
  async withLock<T>(fn: () => Promise<T>): Promise<T> {
    const prev = this.tail;
    let release!: () => void;
    this.tail = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  /**
   * Runs fn inside `tx`'s async context, tracking it as the transaction
   * holding the connection until fn returns. Does NOT acquire the lock —
   * callers hold it (see `withLock`).
   */
  async runInTransaction<T>(tx: Transaction, fn: () => Promise<T>): Promise<T> {
    this.active = tx;
    try {
      return await this.txLocal.run({ tx }, fn);
    } finally {
      this.active = null;
    }
  }

  /** Closes the transaction holding the connection, if any (close/restore). */
  discardActiveTransaction(): void {
    if (this.active !== null) {
      try {
        this.active.close();
      } catch {}
      this.active = null;
    }
  }
}
