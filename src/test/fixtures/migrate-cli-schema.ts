// Small schema for the db-migrate CLI tests (scripts/db-migrate.ts).
// Kept as a fixture file so the CLI can load it with --schema.
import { col } from "../../types/db";

export const schema = {
  users: {
    id: col.id(),
    name: col.text(),
    age: col.integer(),
  },
  posts: {
    id: col.id(),
    title: col.text(),
    authorId: col.integer().references("users.id", { onDelete: "CASCADE" }),
  },
};
