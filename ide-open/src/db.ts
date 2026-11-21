import { Database } from "bun:sqlite";
import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DEFAULT_IDE, isIdeId, type IdeId } from "./ide.ts";

export interface SavedRef {
  id: string;
  path: string;
  host: string;
  label: string;
  ide: IdeId;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertRefInput {
  path: string;
  host: string;
  label: string;
  ide: IdeId;
  notes: string;
}

export interface UpsertRefResult {
  ref: SavedRef;
  created: boolean;
}

interface RefRow {
  id: string;
  path: string;
  host: string;
  label: string;
  ide: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

function rowToRef(row: RefRow): SavedRef {
  const ide = isIdeId(row.ide) ? row.ide : DEFAULT_IDE;
  return {
    id: row.id,
    path: row.path,
    host: row.host,
    label: row.label,
    ide,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function generateId(): string {
  return randomBytes(6).toString("base64url");
}

export class RefStore {
  private readonly db: Database;

  constructor(dbPath: string) {
    if (dbPath !== ":memory:") {
      mkdirSync(dirname(dbPath), { recursive: true });
    }

    this.db = new Database(dbPath, { create: true });
    this.db.run("PRAGMA journal_mode = WAL;");
    this.db.run(`
      CREATE TABLE IF NOT EXISTS refs (
        id TEXT PRIMARY KEY,
        path TEXT NOT NULL,
        host TEXT NOT NULL,
        label TEXT NOT NULL,
        ide TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(host, path)
      );
    `);
  }

  list(): SavedRef[] {
    const stmt = this.db.query<RefRow, []>(`
      SELECT id, path, host, label, ide, notes, created_at, updated_at
      FROM refs
      ORDER BY updated_at DESC, label COLLATE NOCASE ASC
    `);
    const rows = stmt.all();
    return rows.map(rowToRef);
  }

  getById(id: string): SavedRef | null {
    const stmt = this.db.query<RefRow, [string]>(`
      SELECT id, path, host, label, ide, notes, created_at, updated_at
      FROM refs
      WHERE id = ?1
    `);
    const row = stmt.get(id);
    if (!row) return null;
    return rowToRef(row);
  }

  upsert(input: UpsertRefInput): UpsertRefResult {
    const now = new Date().toISOString();
    const existingStmt = this.db.query<RefRow, [string, string]>(`
      SELECT id, path, host, label, ide, notes, created_at, updated_at
      FROM refs
      WHERE host = ?1 AND path = ?2
    `);
    const existing = existingStmt.get(input.host, input.path);

    if (existing) {
      this.db.run(
        `
          UPDATE refs
          SET label = ?1, ide = ?2, notes = ?3, updated_at = ?4
          WHERE id = ?5
        `,
        [input.label, input.ide, input.notes, now, existing.id],
      );

      const updated: SavedRef = {
        id: existing.id,
        path: existing.path,
        host: existing.host,
        label: input.label,
        ide: input.ide,
        notes: input.notes,
        createdAt: existing.created_at,
        updatedAt: now,
      };
      return { ref: updated, created: false };
    }

    const id = generateId();
    this.db.run(
      `
        INSERT INTO refs (id, path, host, label, ide, notes, created_at, updated_at)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
      `,
      [id, input.path, input.host, input.label, input.ide, input.notes, now, now],
    );

    const createdRef: SavedRef = {
      id,
      path: input.path,
      host: input.host,
      label: input.label,
      ide: input.ide,
      notes: input.notes,
      createdAt: now,
      updatedAt: now,
    };
    return { ref: createdRef, created: true };
  }

  delete(id: string): boolean {
    const result = this.db.run("DELETE FROM refs WHERE id = ?1", [id]);
    return result.changes > 0;
  }

  close(): void {
    this.db.close();
  }
}
