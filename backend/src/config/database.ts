// ============================================================
// Paper Lots Backend — Database Configuration (PostgreSQL)
// ============================================================

import { Pool } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://paperlots:paperlots@localhost:5432/paperlots',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL error:', err);
});

export async function connectDB(): Promise<void> {
  try {
    const client = await pool.connect();
    console.log('✅ PostgreSQL connected');
    client.release();
  } catch (err: any) {
    console.error('❌ PostgreSQL connection error:', err.message);
    console.log('⚠️  Running in memory-only mode (no persistence)');
  }
}

export async function query(text: string, params?: any[]) {
  try {
    return await pool.query(text, params);
  } catch (err: any) {
    console.error('Database query error:', err.message);
    throw err;
  }
}

export default pool;
