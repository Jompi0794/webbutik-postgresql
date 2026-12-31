const db = require('../db');
const ui = require('../ui');

// Lägger till en rabattkod
async function addCode() {
    console.log('\n=== Lägg till rabattkod ===');
    const code = ui.askRequired('Kod, t.ex. SOMMAR');
    const reason = ui.askRequired('Anledning, t.ex. Sommarrea');
    await db.query('INSERT INTO discount (code, reason) VALUES ($1, $2)', [code.toUpperCase(), reason]);
    console.log(`\n  Rabattkoden ${code.toUpperCase()} är tillagd.`);
}

// Läser en lista med id:n, t.ex. "1, 3, 4"
function askIdList(question) {
    for (;;) {
        const answer = ui.ask(question);
        const ids = answer.split(',').map((s) => Number(s.trim()));
        if (answer !== '' && ids.every((n) => Number.isInteger(n) && n > 0)) return [...new Set(ids)];
        console.log('  Skriv ett eller flera id:n åtskilda med komma, t.ex. 1, 3, 4.');
    }
}

// Skapar en rabattperiod och kopplar den till produkttyper i en transaktion
async function createPeriod({ discountId, percent, start, end, productIds }) {
    await db.transaction(async (client) => {
        const { rows } = await client.query(
            `INSERT INTO product_discount (discount_id, percent, start_date, end_date)
             VALUES ($1, $2, $3, $4) RETURNING pd_id`,
            [discountId, percent, start, end]);
        for (const productId of productIds) {
            await client.query(
                'INSERT INTO discounted_product (pd_id, product_id) VALUES ($1, $2)',
                [rows[0].pd_id, productId]);
        }
    });
}

async function addPeriod() {
    console.log('\n=== Ge produkter rabatt ===');
    const codes = await db.query('SELECT discount_id AS "Id", code AS "Kod", reason AS "Anledning" FROM discount ORDER BY discount_id');
    ui.printRows(codes.rows, 'Det finns inga rabattkoder. Lägg till en först.');
    if (codes.rows.length === 0) return;
    const discountId = ui.askInt('Rabattkodens id', { min: 1 });
    const percent = ui.askNumber('Rabatt i procent (1–100)', { min: 0.01 });
    const start = ui.askDate('Från och med');
    const end = ui.askDate('Till och med');

    const types = await db.query('SELECT product_id AS "Id", name AS "Produkttyp" FROM product ORDER BY product_id');
    ui.printRows(types.rows);
    const productIds = askIdList('Vilka produkttyper (id:n åtskilda med komma)');

    await createPeriod({ discountId, percent, start, end, productIds });
    console.log(`\n  Rabatten ${percent} % gäller ${start} – ${end} för ${productIds.length} produkttyp(er).`);
}

// Visar rabatthistoriken med slutpris
async function history() {
    const code = ui.askInt('Produktkod att visa historik för (0 = alla)', { min: 0 }) || null;
    const { rows } = await db.query(
        `SELECT * FROM v_discount_history
         WHERE ($1::int IS NULL OR product_code = $1)
         ORDER BY product_code, start_date`,
        [code]);
    ui.printRows(rows.map((r) => ({
        Kod: r.product_code,
        Produkt: r.product_name,
        Leverantör: r.supplier_name,
        Rabattkod: r.discount_code,
        Anledning: r.reason,
        'Rabatt %': Number(r.percent),
        Från: r.start_date.toLocaleDateString('sv-SE'),
        Till: r.end_date.toLocaleDateString('sv-SE'),
        Baspris: r.base_price,
        Slutpris: r.final_price,
    })), 'Ingen rabatthistorik hittades.');
}

module.exports = { addCode, addPeriod, history, createPeriod };
