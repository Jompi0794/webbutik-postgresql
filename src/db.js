require('dotenv').config({ quiet: true });
const { Pool } = require('pg');

const pool = new Pool({ max: 1, options: '-c search_path=onlineshop' });

pool.on('error', () => {
    console.log('\n  (Anslutningen till databasen bröts. Den öppnas igen vid nästa val.)');
});

// Kör en SQL-fråga med parametrar ($1, $2 ...)
async function query(sql, params = []) {
    return pool.query(sql, params);
}

// Kör fn i en transaktion: COMMIT om allt går bra, annars ROLLBACK
async function transaction(fn) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

async function close() {
    await pool.end();
}

module.exports = { query, transaction, close };
