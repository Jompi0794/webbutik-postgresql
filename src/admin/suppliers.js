const db = require('../db');
const ui = require('../ui');

// Visar alla leverantörer
async function list() {
    const { rows } = await db.query(
        'SELECT supplier_id AS "Id", name AS "Namn", phone_number AS "Telefon", address AS "Adress" FROM supplier ORDER BY supplier_id');
    ui.printRows(rows, 'Det finns inga leverantörer än.');
    return rows;
}

// Lägger till en leverantör
async function add() {
    console.log('\n=== Lägg till leverantör ===  (alla fält måste fyllas i)');
    const name = ui.askRequired('Namn');
    const phone = ui.askRequired('Telefonnummer (siffror, t.ex. 040-123456)');
    const address = ui.askRequired('Adress');

    const { rows } = await db.query(
        'INSERT INTO supplier (name, phone_number, address) VALUES ($1, $2, $3) RETURNING supplier_id',
        [name, phone, address]);
    console.log(`\n  Leverantören "${name}" är tillagd (id ${rows[0].supplier_id}).`);
}

module.exports = { list, add };
