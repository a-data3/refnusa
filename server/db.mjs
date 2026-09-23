import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const DEFAULT_DB = fileURLToPath(new URL('../build/refnusa.db', import.meta.url));

// Read-only: the service never writes; the file is rebuilt by npm run build and shipped by the deploy.
export function openDb(path = process.env.DB_PATH || DEFAULT_DB) {
  if (!existsSync(path)) throw new Error(`database not found at ${path}; run: npm run build`);
  return new DatabaseSync(path, { readOnly: true });
}
