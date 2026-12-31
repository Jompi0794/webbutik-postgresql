// Bygger om databasen: kör sql/*.sql i nummerordning (raderar all data)
const fs = require('fs');
const path = require('path');
const db = require('../src/db');

(async () => {
    const dir = path.join(__dirname, '..', 'sql');
    const files = fs.readdirSync(dir).filter((f) => /^\d+_.*\.sql$/.test(f)).sort();
    try {
        for (const f of files) {
            process.stdout.write(`Kör ${f} ... `);
            await db.query(fs.readFileSync(path.join(dir, f), 'utf8'));
            console.log('ok');
        }
        console.log('Databasen är återställd.');
    } catch (err) {
        console.error(`\nFEL: ${err.message}`);
        process.exitCode = 1;
    } finally {
        await db.close();
    }
})();
