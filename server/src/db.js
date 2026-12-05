const { Pool } = require('pg');
if (!process.env.DATABASE_URL) throw new Error('Falta DATABASE_URL');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: true } : undefined, max: 15, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 });
module.exports = { pool };
