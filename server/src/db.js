'use strict';
/**
 * Database pool (Postgres via `pg`).
 * In production the pool is created from DATABASE_URL (Render / Supabase).
 * Tests inject their own pool (pg-mem) with setPool().
 */
const { Pool } = require('pg');

let pool = null;

function createPool() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set. Copy server/.env.example to server/.env and fill it in.');
  }
  return new Pool({
    connectionString: process.env.DATABASE_URL,
    // Render free Postgres needs SSL; Supabase pooler too. Local Postgres does not.
    ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 30000,
    // Stage32: a stalled pooler must fail fast, never hang Continue
    // at "Checking server" (live getsession gave no answer in 20s).
    connectionTimeoutMillis: 5000,
    query_timeout: 8000,
    statement_timeout: 8000,
  });
}

function getPool() {
  if (!pool) pool = createPool();
  return pool;
}

function setPool(p) { pool = p; }

module.exports = { getPool, setPool, createPool };
