// SqlCompiler: the driver-neutral SQL compiler.
//
// Phase 1 of the multi-database ORM refactor. This is the pre-refactor
// SQL generation from Table (buildWhere, buildOrderBy, buildSetClause,
// findMany/insert/update/delete/count/exists) and YattaDB, extracted
// verbatim and parameterized by a SqlDialect. The compiler is pure: it
// takes a table name, a column map, and the query inputs, and returns
// { sql, params } — it never touches a database connection.
//
// Byte-identical contract: for the SqliteDialect, every statement this
// class produces is character-for-character the statement the old code
// produced for the same input. The tests in src/test/db.compiler.test.ts
// pin that output. If a test fails, the compiler or the dialect is
// wrong — never edit the test to match new behaviour.
//
// Placeholder numbering: Postgres uses $n placeholders, so every
// compile method takes a `startAt` (1-based) and returns `nextParam`
// (the next free number). Methods that build a whole statement thread
// one counter through their parts in parameter order — SET params
// before WHERE params in UPDATE, for example. SQLite ignores the
// numbers (its placeholder is always "?"), so numbering is free for
// the reference dialect and load-bearing for Postgres.
//
// What stays in Table (and is NOT the compiler's job):
//   - resolveAliases / touchOnUpdate / UUID generation (payload shaping)
//   - rowCount validation of take/skip/limit (error messages name the table)
//   - select-list computation (include expands it with relation FK columns)
//   - FTS5 search (Table.search; the adapter owns search in Steps 4-5)
//   - the upsert fallback (find-first-then-update/insert, in Table.upsert)
//   - the allowAll guards on update()/delete() (data-loss protection)

import { YattaError } from "./errors";
import type { ColumnDefinition } from "./schema";
import { FILTER_OPS, type OrderBy, type RuntimeFilterOps, type WhereClause } from "./query";
import type { CompiledSql, SqlDialect } from "./sql_dialect";

/** LIKE wildcards escaped so a user-typed % or _ cannot widen the match. */
export function escapeLike(str: string): string {
  return str.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

export interface WhereCompilation {
  clause: string;
  params: unknown[];
  nextParam: number;
}

export interface SelectOptions {
  where?: WhereClause<any>;
  orderBy?: OrderBy<any> | OrderBy<any>[];
  /** Already validated by Table.rowCount. */
  take?: number;
  /** Already validated by Table.rowCount. */
  skip?: number;
  /** undefined = the schema columns, explicitly (never `*` — see returningColumns). A literal "*" inside the list expands to `*`. */
  select?: string[];
}

export class SqlCompiler {
  constructor(private readonly dialect: SqlDialect) {}

  /**
   * Simple-shape SELECT cache: SQL template + ordered param columns,
   * keyed by query shape (table, column fingerprint, where keys with
   * null/value tags, select list, order, limit/offset literals).
   * Compilation is validation-heavy by design and measured as the
   * largest share of ORM read overhead; the hot shapes (findById,
   * findFirst by unique column) are scalar-equality selects whose SQL
   * never changes between calls. Only scalar/null/Date/boolean where
   * values are eligible — operator objects, AND/OR, arrays, undefined
   * and non-finite numbers always take the full validating compile.
   * A miss runs that full compile first (so every validation error
   * still fires exactly as before) and only then stores the template.
   * Params are re-serialized per call through serializeValue, so value
   * encoding and its guards are never cached. Bounded: the map clears
   * wholesale past 512 shapes rather than growing with attacker-shaped
   * where keys.
   */
  private readonly selectShapeCache = new Map<
    string,
    { sql: string; paramKeys: string[] }
  >();
  /**
   * Same shape-cache idea for INSERT (keyed by ordered payload keys)
   * and simple scalar-equality DELETE. SQL templates only — params
   * are re-serialized per call, and a miss runs the full validating
   * compile before anything is stored, so validation errors are
   * unchanged. Bounded like the select cache.
   */
  private readonly writeShapeCache = new Map<
    string,
    { sql: string; paramKeys: string[]; whereClause?: string }
  >();

  private storeWriteShape(
    key: string,
    sql: string,
    paramKeys: string[],
    whereClause?: string,
  ): void {
    if (this.writeShapeCache.size >= 512) this.writeShapeCache.clear();
    this.writeShapeCache.set(key, { sql, paramKeys, whereClause });
  }
  private readonly columnsFingerprint = new WeakMap<
    Map<string, ColumnDefinition>,
    { size: number; keys: string }
  >();

  private fingerprint(columns: Map<string, ColumnDefinition>): string {
    const hit = this.columnsFingerprint.get(columns);
    if (hit && hit.size === columns.size) return hit.keys;
    const keys = [...columns.keys()].join(",");
    this.columnsFingerprint.set(columns, { size: columns.size, keys });
    return keys;
  }

  // ── Value encoding ─────────────────────────────────────────────────────

  /**
   * Shared half of the old Table.serializeValue: the undefined/null
   * handling, the NOT NULL guard, and the object rejection. The driver
   * half (boolean -> 1/0, JSON stringify, Date -> ISO string) is the
   * dialect's encodeParam, called last.
   */
  serializeValue(tableName: string, column: string, def: ColumnDefinition | undefined, v: unknown): unknown {
    if (v === undefined) return null;

    if (v === null) {
      if (def?.notNull && !def.primaryKey && !def.autoIncrement) {
        throw new YattaError(`Cannot set NULL on NOT NULL column "${column}" in table "${tableName}"`);
      }
      return null;
    }

    if (
      typeof v === "object" &&
      !(v instanceof Date) &&
      !(v instanceof Uint8Array) &&
      !(v instanceof ArrayBuffer) &&
      !ArrayBuffer.isView(v)
    ) {
      if (def && !def.isJson) {
        throw new YattaError(
          `Cannot serialize object for column "${column}" of type ${def.type} in table "${tableName}". Use col.json() for structured data.`,
        );
      }
    }

    return this.dialect.encodeParam(v, def);
  }

  /**
   * Driver half of the old Table.deserializeRow, applied per key. Keys
   * outside the schema are dropped, not decoded: a driver may return
   * internal columns alongside the row (PGlite's generated `__yatta_tsv`
   * search column rides along on `SELECT *`), and those are index, not
   * data — a caller must never see them, and feeding one back into an
   * insert fails as "no such column". A schemaless table (empty columns
   * map) keeps every key: there is no schema to project onto.
   */
  decodeRow(columns: Map<string, ColumnDefinition>, row: any): any {
    if (!row) return row;
    const out: any = {};
    for (const key of Object.keys(row)) {
      if (columns.size > 0 && !columns.has(key)) continue;
      out[key] = this.dialect.decodeValue(row[key], columns.get(key));
    }
    return out;
  }

  /**
   * Columns a read or a RETURNING clause asks for: the schema's columns
   * in schema order, never `*`. `*` is what leaked driver-internal
   * columns (PGlite's `__yatta_tsv`) into returned rows. A schemaless
   * table falls back to `*` — there is nothing else to list.
   */
  private returningColumns(columns: Map<string, ColumnDefinition>): string {
    if (columns.size === 0) return "*";
    return [...columns.keys()].map((c) => this.dialect.quoteIdent(c)).join(", ");
  }

  // ── WHERE ──────────────────────────────────────────────────────────────

  compileWhere(
    tableName: string,
    columns: Map<string, ColumnDefinition>,
    where?: WhereClause<any>,
    startAt = 1,
  ): WhereCompilation {
    /*
     * A `where` this function cannot read must not compile to "no filter".
     *
     * `Object.keys(fn)` is `[]`, so a function filter fell through the empty-object
     * branch and every row came back. That is the same failure this function
     * already guards against for operators — "`{ status: { statuss: 'x' } }`
     * silently returned every row" — arriving through a different door.
     * Rejected rather than supported: `WhereClause` documents the object form,
     * and the callback form already has a first-class home in
     * `db.<table>.where(f => …)`.
     */
    if (where !== undefined && where !== null && (typeof where !== "object" || Array.isArray(where))) {
      throw new YattaError(
        `where for "${tableName}" must be an object filter, got ${Array.isArray(where) ? "an array" : typeof where}. ` +
          `A filter that cannot be read used to match every row. Use ` +
          `{ where: { status: "active" } }, or db.${tableName}.where((f) => f.status.isEqualTo("active")).all().`,
      );
    }

    if (!where || Object.keys(where).length === 0) return { clause: "", params: [], nextParam: startAt };

    const clauses: string[] = [];
    const params: unknown[] = [];
    let nextParam = startAt;
    const ph = () => this.dialect.placeholder(nextParam++);
    // A null member is pinned semantics, handled by the split below
    // (it matches the null rows — SurrealDB pins the same split, so the
    // drivers agree). Undefined and NaN/Infinity are not: undefined
    // never matches anything, and NaN/Infinity bind as NULL in SQLite.
    // Reject those.
    const assertInList = (list: unknown[], opName: string) => {
      for (const v of list) {
        if (v === undefined) {
          throw new YattaError(
            `"${opName}" filter list cannot contain undefined — it never matches. Use { isNull: true } for NULL rows.`,
          );
        }
        if (typeof v === "number" && !Number.isFinite(v)) {
          throw new YattaError(
            `"${opName}" filter list must contain only finite numbers, got ${v}.`,
          );
        }
      }
    };

    for (const [key, val] of Object.entries(where)) {
      /*
       * Validate the column before it reaches SQL.
       *
       * SQLite treats a double-quoted identifier that does not resolve to a
       * column as a *string literal*, so `{ emial: "a@b.c" }` compiled to
       * `"emial" = 'a@b.c'`, compared the literal "emial" to the value, and
       * quietly matched nothing. A typo in a filter has to be a loud error, not
       * an empty result set.
       */
      if (key !== "AND" && key !== "OR" && columns.size > 0 && !columns.has(key)) {
        const known = [...columns.keys()].join(", ");
        throw new YattaError(
          `Column "${key}" does not exist on table "${tableName}". Available: ${known}`,
        );
      }

      const safeKey = this.dialect.quoteIdent(key);

      if (key === "AND" || key === "OR") {
        if (!Array.isArray(val)) {
          throw new YattaError(`"${key}" condition must be an array of where clauses`);
        }
        if (val.length === 0) {
          clauses.push(key === "OR" ? "0 = 1" : "1 = 1");
          continue;
        }

        const nested: WhereCompilation[] = [];
        for (const w of val) {
          const compiled = this.compileWhere(tableName, columns, w, nextParam);
          nextParam = compiled.nextParam;
          if (compiled.clause !== "") nested.push(compiled);
        }
        if (nested.length === 0) {
          clauses.push(key === "OR" ? "0 = 1" : "1 = 1");
          continue;
        }

        const joiner = key === "AND" ? " AND " : " OR ";
        clauses.push(nested.length === 1 ? nested[0]!.clause : `(${nested.map((n) => n.clause).join(joiner)})`);
        nested.forEach((n) => params.push(...n.params));
        continue;
      }

      if (val === undefined) {
        // `{ role: undefined }` used to compile to `"role" = NULL`, which
        // matches nothing — a silently empty result instead of an error.
        throw new YattaError(
          `Filter value for "${tableName}.${key}" is undefined. Use null to match NULL, or omit the key.`,
        );
      } else if (typeof val === "number" && !Number.isFinite(val)) {
        throw new YattaError(
          `Filter value for "${tableName}.${key}" must be a finite number, got ${val}.`,
        );
      } else if (val === null) {
        clauses.push(`${safeKey} IS NULL`);
      } else if (
        typeof val === "object" &&
        !Array.isArray(val) &&
        !(val instanceof Date) &&
        // A Buffer is an object whose keys are "0", "1", … so treating it as a
        // set of operators produced `Unknown filter operator "0"`. Typed arrays
        // have the same shape.
        !(val instanceof Uint8Array) &&
        !(val instanceof ArrayBuffer) &&
        !ArrayBuffer.isView(val)
      ) {
        const op = val as RuntimeFilterOps;

        /*
         * An operator this function does not recognise used to contribute
         * nothing, leaving the clause empty — so `{ status: { statuss: "x" } }`
         * silently returned every row. A filter you wrote must either apply or
         * be rejected.
         */
        for (const opKey of Object.keys(op)) {
          if (!FILTER_OPS.has(opKey)) {
            throw new YattaError(
              `Unknown filter operator "${opKey}" on "${tableName}.${key}". ` +
                `Supported: ${[...FILTER_OPS].join(", ")}`,
            );
          }
        }

        /*
         * An operator object that contributes no clause must throw, not
         * vanish: `{ role: {} }`, `{ role: { eq: undefined } }` and
         * `{ name: { isNull: "yes" } }` (e.g. straight from a query string)
         * all used to drop the filter entirely, widening the query to
         * every row — including for update()/delete().
         */
        const opKeys = Object.keys(op);
        if (opKeys.length === 0) {
          throw new YattaError(
            `Empty filter operator object on "${tableName}.${key}". ` +
              `Give an operator (e.g. { eq: value }, { isNull: true }) or omit the key.`,
          );
        }
        for (const opKey of opKeys) {
          const opVal = (op as Record<string, unknown>)[opKey];
          if (opVal === undefined) {
            throw new YattaError(
              `Filter operator "${opKey}" on "${tableName}.${key}" is undefined. ` +
                `Use null where supported, or omit the operator.`,
            );
          }
          if (typeof opVal === "number" && !Number.isFinite(opVal)) {
            throw new YattaError(
              `Filter operator "${opKey}" on "${tableName}.${key}" must be a finite number, got ${opVal}.`,
            );
          }
        }
        if (op.isNull !== undefined && typeof op.isNull !== "boolean") {
          throw new YattaError(
            `"isNull" filter on "${tableName}.${key}" must be a boolean, got ${typeof op.isNull}.`,
          );
        }
        for (const rangeOp of ["gt", "gte", "lt", "lte"] as const) {
          if (op[rangeOp] === null) {
            throw new YattaError(
              `"${rangeOp}" filter on "${tableName}.${key}" cannot be null (it would match nothing). Use { isNull: true } to match NULL.`,
            );
          }
        }
        for (const likeOp of ["like", "contains", "startsWith", "endsWith"] as const) {
          if (op[likeOp] !== undefined && typeof op[likeOp] !== "string") {
            throw new YattaError(
              `"${likeOp}" filter on "${tableName}.${key}" must be a string, got ${op[likeOp] === null ? "null" : typeof op[likeOp]}.`,
            );
          }
        }
        const clausesBefore = clauses.length;

        if (op.eq !== undefined) {
          if (op.eq === null) clauses.push(`${safeKey} IS NULL`);
          else { clauses.push(`${safeKey} = ${ph()}`); params.push(this.serializeValue(tableName, key, columns.get(key), op.eq)); }
        }
        if (op.neq !== undefined) {
          if (op.neq === null) clauses.push(`${safeKey} IS NOT NULL`);
          else { clauses.push(`${safeKey} != ${ph()}`); params.push(this.serializeValue(tableName, key, columns.get(key), op.neq)); }
        }

        if (op.gt !== undefined) { clauses.push(`${safeKey} > ${ph()}`); params.push(this.serializeValue(tableName, key, columns.get(key), op.gt)); }
        if (op.gte !== undefined) { clauses.push(`${safeKey} >= ${ph()}`); params.push(this.serializeValue(tableName, key, columns.get(key), op.gte)); }
        if (op.lt !== undefined) { clauses.push(`${safeKey} < ${ph()}`); params.push(this.serializeValue(tableName, key, columns.get(key), op.lt)); }
        if (op.lte !== undefined) { clauses.push(`${safeKey} <= ${ph()}`); params.push(this.serializeValue(tableName, key, columns.get(key), op.lte)); }

        if (op.like !== undefined) {
          // Goes through the dialect like contains/startsWith/endsWith do:
          // SQLite's LIKE is ASCII case-insensitive, Postgres' LIKE is not,
          // so Postgres needs ILIKE here to match. The hardcoded LIKE this
          // replaced was a Postgres-parity bug, not a SQLite behaviour.
          clauses.push(this.dialect.compileLikePredicate(safeKey, ph(), false));
          params.push(String(op.like));
        }
        if (op.contains !== undefined) {
          clauses.push(this.dialect.compileLikePredicate(safeKey, ph(), true));
          params.push(`%${escapeLike(String(op.contains))}%`);
        }
        if (op.startsWith !== undefined) {
          clauses.push(this.dialect.compileLikePredicate(safeKey, ph(), true));
          params.push(`${escapeLike(String(op.startsWith))}%`);
        }
        if (op.endsWith !== undefined) {
          clauses.push(this.dialect.compileLikePredicate(safeKey, ph(), true));
          params.push(`%${escapeLike(String(op.endsWith))}`);
        }

        if (op.isNull === true) clauses.push(`${safeKey} IS NULL`);
        if (op.isNull === false) clauses.push(`${safeKey} IS NOT NULL`);

        if (op.in !== undefined) {
          if (!Array.isArray(op.in)) throw new YattaError(`"in" filter on "${key}" must be an array`);
          assertInList(op.in, "in");
          if (op.in.length === 0) {
            clauses.push("0 = 1");
          } else {
            /*
             * Pinned semantics: a null list member matches the null rows.
             * SQL three-valued logic says otherwise — `col IN ('x', NULL)`
             * never matches a NULL row — so the null is split out and the
             * clause becomes `(col IN (non-nulls) OR col IS NULL)`, the
             * same answer `eq: null` gives. An all-null list is just
             * `IS NULL`. (SurrealDB's buildWhere pins the same split, so
             * the drivers agree.)
             */
            const nonNull = (op.in as unknown[]).filter((v) => v !== null);
            const hasNull = nonNull.length < op.in.length;
            if (nonNull.length === 0) {
              clauses.push(`${safeKey} IS NULL`);
            } else if (hasNull) {
              clauses.push(
                `(${safeKey} IN (${nonNull.map(() => ph()).join(", ")}) OR ${safeKey} IS NULL)`,
              );
              params.push(...nonNull.map((v) => this.serializeValue(tableName, key, columns.get(key), v)));
            } else {
              clauses.push(`${safeKey} IN (${op.in.map(() => ph()).join(", ")})`);
              params.push(...op.in.map((v) => this.serializeValue(tableName, key, columns.get(key), v)));
            }
          }
        }
        if (op.notIn !== undefined) {
          if (!Array.isArray(op.notIn)) throw new YattaError(`"notIn" filter on "${key}" must be an array`);
          assertInList(op.notIn, "notIn");
          if (op.notIn.length === 0) {
            clauses.push("1 = 1");
          } else {
            /*
             * Pinned semantics: a null list member means "and the column
             * is not null". `col NOT IN ('x', NULL)` is never true in SQL
             * (and the drivers used to disagree about it), so the null is
             * split out and the clause becomes `(col NOT IN (non-nulls)
             * AND col IS NOT NULL)` — consistent with `neq: null` giving
             * `IS NOT NULL`. An all-null list is just `IS NOT NULL`.
             */
            const nonNull = (op.notIn as unknown[]).filter((v) => v !== null);
            const hasNull = nonNull.length < op.notIn.length;
            if (nonNull.length === 0) {
              clauses.push(`${safeKey} IS NOT NULL`);
            } else if (hasNull) {
              clauses.push(
                `(${safeKey} NOT IN (${nonNull.map(() => ph()).join(", ")}) AND ${safeKey} IS NOT NULL)`,
              );
              params.push(...nonNull.map((v) => this.serializeValue(tableName, key, columns.get(key), v)));
            } else {
              clauses.push(`${safeKey} NOT IN (${op.notIn.map(() => ph()).join(", ")})`);
              params.push(...op.notIn.map((v) => this.serializeValue(tableName, key, columns.get(key), v)));
            }
          }
        }

        if (clauses.length === clausesBefore) {
          throw new YattaError(
            `Filter on "${tableName}.${key}" produced no condition. ` +
              `Check the operator values, or omit the key.`,
          );
        }
      } else {
        clauses.push(`${safeKey} = ${ph()}`);
        params.push(this.serializeValue(tableName, key, columns.get(key), val));
      }
    }

    return { clause: clauses.join(" AND "), params, nextParam };
  }

  // ── ORDER BY ───────────────────────────────────────────────────────────

  compileOrderBy(
    tableName: string,
    columns: Map<string, ColumnDefinition>,
    orderBy?: OrderBy<any> | OrderBy<any>[],
  ): string {
    if (!orderBy) return "";
    const orders = Array.isArray(orderBy) ? orderBy : [orderBy];
    const parts: string[] = [];

    for (const ord of orders) {
      for (const [column, dir] of Object.entries(ord)) {
        if (columns.size > 0 && !columns.has(column)) {
          throw new YattaError(`Column "${column}" does not exist on table "${tableName}"`);
        }
        const cleanDir = String(dir).toUpperCase();
        if (cleanDir !== "ASC" && cleanDir !== "DESC") {
          throw new YattaError(`Invalid order direction "${dir}" for column "${column}"`);
        }
        parts.push(`"${column.replace(/"/g, '""')}" ${cleanDir}${this.dialect.compileOrderNulls(cleanDir)}`);
      }
    }
    return parts.length > 0 ? `ORDER BY ${parts.join(", ")}` : "";
  }

  // ── SELECT ─────────────────────────────────────────────────────────────

  compileSelect(
    tableName: string,
    columns: Map<string, ColumnDefinition>,
    options: SelectOptions = {},
  ): CompiledSql {
    const shape = this.selectShape(tableName, columns, options);
    if (shape) {
      const hit = this.selectShapeCache.get(shape.key);
      if (hit) {
        return {
          sql: hit.sql,
          params: hit.paramKeys.map((k) =>
            this.serializeValue(tableName, k, columns.get(k), (options.where as any)[k]),
          ),
        };
      }
      const compiled = this.compileSelectUncached(tableName, columns, options);
      if (this.selectShapeCache.size >= 512) this.selectShapeCache.clear();
      this.selectShapeCache.set(shape.key, {
        sql: compiled.sql,
        paramKeys: shape.paramKeys,
      });
      return compiled;
    }
    return this.compileSelectUncached(tableName, columns, options);
  }

  /**
   * Shape signature for the cache above, or null when the query is not
   * a simple scalar-equality select. Eligibility mirrors compileWhere's
   * scalar branch exactly: anything it would validate specially
   * (undefined, NaN/Infinity, operator objects, arrays, AND/OR) is
   * ineligible and keeps the full compile, errors included.
   */
  private selectShape(
    tableName: string,
    columns: Map<string, ColumnDefinition>,
    options: SelectOptions,
  ): { key: string; paramKeys: string[] } | null {
    const where = options.where;
    const paramKeys: string[] = [];
    let whereShape = "";
    if (where !== undefined && where !== null) {
      if (typeof where !== "object" || Array.isArray(where)) return null;
      const parts: string[] = [];
      for (const [key, val] of Object.entries(where)) {
        if (key === "AND" || key === "OR") return null;
        // Unknown columns keep the full compile (which throws the typo
        // error) — and a crafted key containing shape separators can
        // never collide with a cached valid shape.
        if (columns.size > 0 && !columns.has(key)) return null;
        if (val === null) {
          parts.push(`${key}:n`);
        } else if (
          typeof val === "string" ||
          typeof val === "boolean" ||
          val instanceof Date ||
          (typeof val === "number" && Number.isFinite(val))
        ) {
          parts.push(`${key}:v`);
          paramKeys.push(key);
        } else {
          return null;
        }
      }
      whereShape = parts.join(",");
    }
    let orderShape = "";
    if (options.orderBy) {
      const orders = Array.isArray(options.orderBy)
        ? options.orderBy
        : [options.orderBy];
      const parts: string[] = [];
      for (const ord of orders) {
        for (const [column, dir] of Object.entries(ord)) {
          const cleanDir = String(dir).toUpperCase();
          if (columns.size > 0 && !columns.has(column)) return null;
          if (cleanDir !== "ASC" && cleanDir !== "DESC") return null;
          parts.push(`${column}:${cleanDir}`);
        }
      }
      orderShape = parts.join(",");
    }
    if (
      options.select !== undefined &&
      (!Array.isArray(options.select) ||
        options.select.some((c) => typeof c !== "string" || c.length === 0))
    ) {
      return null;
    }
    // Undefined (schema columns) and explicit ["*"] compile differently;
    // their shape tags must not collide.
    const selectShape =
      options.select === undefined ? "" : `=${options.select.join(",")}`;
    return {
      key: [
        tableName,
        this.fingerprint(columns),
        whereShape,
        selectShape,
        orderShape,
        options.take ?? "",
        options.skip ?? "",
      ].join("|"),
      paramKeys,
    };
  }

  private compileSelectUncached(
    tableName: string,
    columns: Map<string, ColumnDefinition>,
    options: SelectOptions = {},
  ): CompiledSql {
    const { clause, params, nextParam: _next } = this.compileWhere(tableName, columns, options.where, 1);
    void _next;
    const orderSql = this.compileOrderBy(tableName, columns, options.orderBy);

    // The LIMIT/OFFSET spelling is dialect-owned: SQLite uses LIMIT -1 for
    // an unbounded read, Postgres uses LIMIT ALL (a negative LIMIT is a
    // syntax error there). See SqlDialect.compileLimitOffset.
    const limitOffsetSql = this.dialect.compileLimitOffset(options.take, options.skip);

    let selectedCols: string;
    if (options.select === undefined) {
      selectedCols = this.returningColumns(columns);
    } else {
      if (!Array.isArray(options.select) || options.select.length === 0) {
        throw new YattaError(
          `select for "${tableName}" must be a non-empty array of column names (or omit it for all columns).`,
        );
      }
      const parts: string[] = [];
      for (const c of options.select) {
        if (typeof c !== "string" || c.length === 0) {
          throw new YattaError(
            `select for "${tableName}" must contain only non-empty column names.`,
          );
        }
        // "*" expands to the wildcard; quoting it ('"*"') selected the
        // literal string "*" as a column in SQLite.
        const rendered = c === "*" ? "*" : this.dialect.quoteIdent(c);
        if (!parts.includes(rendered)) parts.push(rendered);
      }
      selectedCols = parts.join(", ");
    }

    const sql = [
      `SELECT ${selectedCols} FROM ${this.dialect.quoteIdent(tableName)}`,
      clause ? `WHERE ${clause}` : "",
      orderSql,
      limitOffsetSql,
    ]
      .filter(Boolean)
      .join(" ")
      .concat(";");

    return { sql, params };
  }

  // ── INSERT ─────────────────────────────────────────────────────────────

  compileInsert(
    tableName: string,
    columns: Map<string, ColumnDefinition>,
    payload: Record<string, unknown>,
    startAt = 1,
  ): CompiledSql & { nextParam: number } {
    const qt = this.dialect.quoteIdent(tableName);
    const keys = Object.keys(payload);

    if (keys.length === 0) {
      // A row with no explicit columns is legitimate when every column has a
      // default — a pure audit row with a timestamp, for instance.
      return {
        sql: `INSERT INTO ${qt} DEFAULT VALUES${this.dialect.supportsReturning ? ` RETURNING ${this.returningColumns(columns)}` : ""};`,
        params: [],
        nextParam: startAt,
      };
    }

    const shapeKey = `i|${tableName}|${this.fingerprint(columns)}|${startAt}|${keys.join(",")}`;
    const hit = this.writeShapeCache.get(shapeKey);
    if (hit) {
      return {
        sql: hit.sql,
        params: keys.map((k) =>
          this.serializeValue(tableName, k, columns.get(k), payload[k]),
        ),
        nextParam: startAt + keys.length,
      };
    }

    let nextParam = startAt;
    const cols = keys.map((k) => this.dialect.quoteIdent(k)).join(", ");
    const placeholders = keys.map(() => this.dialect.placeholder(nextParam++)).join(", ");
    const values = keys.map((k) => this.serializeValue(tableName, k, columns.get(k), payload[k]));
    const sql = `INSERT INTO ${qt} (${cols}) VALUES (${placeholders})${this.dialect.supportsReturning ? ` RETURNING ${this.returningColumns(columns)}` : ""};`;
    this.storeWriteShape(shapeKey, sql, keys);

    return { sql, params: values, nextParam };
  }

  /**
   * One single-row INSERT per item, each numbered from $1. Kept for
   * callers that need per-row statements; insertMany uses
   * compileInsertBatch below.
   */
  compileInsertMany(
    tableName: string,
    columns: Map<string, ColumnDefinition>,
    items: Record<string, unknown>[],
  ): CompiledSql[] {
    return items.map((item) => this.compileInsert(tableName, columns, item, 1));
  }

  /**
   * Multi-row INSERT chunks: one statement per chunk of homogeneous rows
   * (same key set), sized so params stay under `maxParams`. Returns null
   * when rows are heterogeneous or empty-payload — caller falls back to
   * per-row insert(), preserving defaults/validation semantics exactly.
   */
  compileInsertBatch(
    tableName: string,
    columns: Map<string, ColumnDefinition>,
    items: Record<string, unknown>[],
    maxParams: number,
  ): CompiledSql[] | null {
    if (items.length === 0) return [];
    const keys = Object.keys(items[0]!);
    if (keys.length === 0) return null;
    const keySet = new Set(keys);
    for (const item of items) {
      const ks = Object.keys(item);
      if (ks.length !== keys.length || ks.some((k) => !keySet.has(k))) return null;
    }
    const perChunk = Math.max(1, Math.floor(maxParams / keys.length));
    const qt = this.dialect.quoteIdent(tableName);
    const cols = keys.map((k) => this.dialect.quoteIdent(k)).join(", ");
    const returning = this.dialect.supportsReturning ? " RETURNING *" : "";
    const out: CompiledSql[] = [];
    for (let i = 0; i < items.length; i += perChunk) {
      const chunk = items.slice(i, i + perChunk);
      let nextParam = 1;
      const tuples: string[] = [];
      const params: unknown[] = [];
      for (const item of chunk) {
        tuples.push(`(${keys.map(() => this.dialect.placeholder(nextParam++)).join(", ")})`);
        for (const k of keys) params.push(this.serializeValue(tableName, k, columns.get(k), item[k]));
      }
      out.push({ sql: `INSERT INTO ${qt} (${cols}) VALUES ${tuples.join(", ")}${returning};`, params });
    }
    return out;
  }

  // ── UPDATE / DELETE / COUNT / EXISTS ───────────────────────────────────

  compileSet(
    tableName: string,
    columns: Map<string, ColumnDefinition>,
    payload: Record<string, unknown>,
    startAt = 1,
  ): { setSql: string; params: unknown[]; nextParam: number } {
    let nextParam = startAt;
    const keys = Object.keys(payload);
    const setSql = keys.map((k) => `${this.dialect.quoteIdent(k)} = ${this.dialect.placeholder(nextParam++)}`).join(", ");
    const params = keys.map((k) => this.serializeValue(tableName, k, columns.get(k), payload[k]));
    return { setSql, params, nextParam };
  }

  compileUpdate(
    tableName: string,
    columns: Map<string, ColumnDefinition>,
    setPayload: Record<string, unknown>,
    where: WhereClause<any>,
    opts: { returning?: boolean; startAt?: number } = {},
  ): CompiledSql & { whereClause: string } {
    const startAt = opts.startAt ?? 1;
    const { setSql, params: setParams, nextParam } = this.compileSet(tableName, columns, setPayload, startAt);
    const { clause, params: whereParams } = this.compileWhere(tableName, columns, where, nextParam);
    const qt = this.dialect.quoteIdent(tableName);
    const returning = opts.returning && this.dialect.supportsReturning ? ` RETURNING ${this.returningColumns(columns)}` : "";
    const sql = `UPDATE ${qt} SET ${setSql}${clause ? ` WHERE ${clause}` : ""}${returning};`;
    // whereClause rides along so Table's allowAll guard reuses this
    // compile instead of compiling the WHERE a second time.
    return { sql, params: [...setParams, ...whereParams], whereClause: clause };
  }

  compileDelete(
    tableName: string,
    columns: Map<string, ColumnDefinition>,
    where: WhereClause<any>,
    startAt = 1,
  ): CompiledSql & { whereClause: string } {
    // Simple scalar-equality shapes (the deleteById shape) reuse a
    // cached template; anything richer takes the full compile.
    const shape = this.simpleWhereShape(columns, where);
    const shapeKey = shape
      ? `d|${tableName}|${this.fingerprint(columns)}|${startAt}|${shape.key}`
      : null;
    if (shapeKey && shape) {
      const hit = this.writeShapeCache.get(shapeKey);
      if (hit) {
        return {
          sql: hit.sql,
          params: hit.paramKeys.map((k) =>
            this.serializeValue(tableName, k, columns.get(k), where[k]),
          ),
          whereClause: hit.whereClause ?? "",
        };
      }
    }
    const { clause, params } = this.compileWhere(tableName, columns, where, startAt);
    const qt = this.dialect.quoteIdent(tableName);
    const sql = `DELETE FROM ${qt}${clause ? ` WHERE ${clause}` : ""};`;
    if (shapeKey && shape) {
      this.storeWriteShape(shapeKey, sql, shape.paramKeys, clause);
    }
    return { sql, params, whereClause: clause };
  }

  /**
   * Eligibility + shape key for the DELETE template cache, mirroring
   * the select cache: scalar/null/Date/boolean equality on known
   * columns only. Returns null for anything else (operators, AND/OR,
   * arrays, undefined, non-finite numbers, unknown columns) so those
   * always run the full validating compile.
   */
  private simpleWhereShape(
    columns: Map<string, ColumnDefinition>,
    where: WhereClause<any>,
  ): { key: string; paramKeys: string[] } | null {
    if (!where || typeof where !== "object") return null;
    const parts: string[] = [];
    const paramKeys: string[] = [];
    for (const [key, value] of Object.entries(where)) {
      if (!columns.has(key)) return null;
      if (value === null) {
        parts.push(`${key}:n`);
      } else if (
        typeof value === "string" ||
        typeof value === "boolean" ||
        value instanceof Date ||
        (typeof value === "number" && Number.isFinite(value))
      ) {
        parts.push(`${key}:v`);
        paramKeys.push(key);
      } else {
        return null;
      }
    }
    return { key: parts.join(","), paramKeys };
  }

  compileCount(
    tableName: string,
    columns: Map<string, ColumnDefinition>,
    where?: WhereClause<any>,
    startAt = 1,
  ): CompiledSql {
    const { clause, params } = this.compileWhere(tableName, columns, where, startAt);
    const qt = this.dialect.quoteIdent(tableName);
    return { sql: `SELECT COUNT(*) as count FROM ${qt}${clause ? ` WHERE ${clause}` : ""};`, params };
  }

  compileExists(
    tableName: string,
    columns: Map<string, ColumnDefinition>,
    where?: WhereClause<any>,
    startAt = 1,
  ): CompiledSql {
    const { clause, params } = this.compileWhere(tableName, columns, where, startAt);
    const qt = this.dialect.quoteIdent(tableName);
    return { sql: `SELECT 1 FROM ${qt}${clause ? ` WHERE ${clause}` : ""} LIMIT 1;`, params };
  }

  /** Primary keys of the rows a `where` filter matches, without loading the rows. */
  compilePkSelect(
    tableName: string,
    columns: Map<string, ColumnDefinition>,
    pkColumn: string,
    where: WhereClause<any>,
    startAt = 1,
  ): CompiledSql {
    const { clause, params } = this.compileWhere(tableName, columns, where, startAt);
    const qt = this.dialect.quoteIdent(tableName);
    const pk = this.dialect.quoteIdent(pkColumn);
    return { sql: `SELECT ${pk} AS pk FROM ${qt}${clause ? ` WHERE ${clause}` : ""};`, params };
  }
}
