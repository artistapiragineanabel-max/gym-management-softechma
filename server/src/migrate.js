require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { pool } = require('./db');

(async () => {
  const dir = path.join(__dirname, '../sql');
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock(hashtext($1))', ['softechma-gym-management-migrations']);
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      filename text PRIMARY KEY,
      checksum text NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const files = fs.readdirSync(dir).filter(f => /^\d+.*\.sql$/.test(f)).sort();
    for (const filename of files) {
      const sql = fs.readFileSync(path.join(dir, filename), 'utf8');
      const checksum = crypto.createHash('sha256').update(sql).digest('hex');
      const prior = await client.query('SELECT checksum FROM schema_migrations WHERE filename=$1', [filename]);
      if (prior.rowCount) {
        if (prior.rows[0].checksum !== checksum) throw new Error(`La migración aplicada ${filename} fue modificada. Crear una nueva migración en lugar de editarla.`);
        console.log(`Migración ${filename}: ya aplicada.`);
        continue;
      }
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations(filename,checksum) VALUES($1,$2)', [filename, checksum]);
        await client.query('COMMIT');
        console.log(`Migración ${filename}: aplicada.`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error(`Falló ${filename}: ${error.message}`);
      }
    }
  } catch (error) {
    console.error('Falló el proceso de migraciones:', error.message);
    process.exitCode = 1;
  } finally {
    try { await client.query('SELECT pg_advisory_unlock(hashtext($1))', ['softechma-gym-management-migrations']); } catch {}
    client.release();
    await pool.end();
  }
})();
