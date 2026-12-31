const db = require('../db');
const ui = require('../ui');
const suppliers = require('./suppliers');

// Skapar produkttypen om den saknas och sedan varan, i en transaktion
async function createProduct({ code, name, supplierId, basePrice, quantity }) {
    return db.transaction(async (client) => {
        let { rows } = await client.query(
            'SELECT product_id, name FROM product WHERE lower(name) = lower($1)', [name]);
        let isNew = false;
        if (rows.length === 0) {
            ({ rows } = await client.query(
                'INSERT INTO product (name) VALUES ($1) RETURNING product_id, name', [name]));
            isNew = true;
        }
        await client.query(
            `INSERT INTO product_supplier (product_code, product_id, supplier_id, base_price, quantity)
             VALUES ($1, $2, $3, $4, $5)`,
            [code, rows[0].product_id, supplierId, basePrice, quantity]);
        return { isNew, typeName: rows[0].name };
    });
}

// Ändrar lagret och returnerar nytt saldo, eller null om varan saknas
async function adjustStock(code, change) {
    const { rows } = await db.query(
        `UPDATE product_supplier SET quantity = quantity + $2
         WHERE product_code = $1
         RETURNING quantity`,
        [code, change]);
    return rows.length ? rows[0].quantity : null;
}

// Tar bort en vara som inte har sålts
async function deleteProduct(code) {
    const res = await db.query('DELETE FROM product_supplier WHERE product_code = $1', [code]);
    return res.rowCount > 0;
}

async function addProduct() {
    console.log('\n=== Lägg till produkt ===');
    console.log('Leverantörer:');
    const supplierRows = await suppliers.list();
    if (supplierRows.length === 0) {
        console.log('  Lägg till en leverantör först.');
        return;
    }

    const code = ui.askInt('Produktkod (heltal, måste vara unik)', { min: 1 });
    const name = ui.askRequired('Produktnamn, t.ex. Vodka (finns typen redan används den)');
    const supplierId = ui.askInt('Leverantörens id (se listan ovan)', { min: 1 });
    const basePrice = ui.askNumber('Baspris i kr', { min: 0 });
    const quantity = ui.askInt('Antal i lager', { min: 0 });

    const created = await createProduct({ code, name, supplierId, basePrice, quantity });
    console.log(`\n  Produkten med kod ${code} är tillagd.`
        + (created.isNew ? ` Ny produkttyp "${created.typeName}" skapades.`
            : ` Produkttypen "${created.typeName}" fanns redan.`));
}

async function changeStock() {
    const code = ui.askInt('Produktkod', { min: 1 });
    const change = ui.askInt('Ändring (t.ex. 10 för att öka, -5 för att minska)');

    const qty = await adjustStock(code, change);
    if (qty === null) console.log(`\n  Det finns ingen vara med kod ${code}.`);
    else console.log(`\n  Lagret för vara ${code} är nu ${qty} st.`);
}

async function removeProduct() {
    const code = ui.askInt('Produktkod att ta bort', { min: 1 });
    if (!ui.confirm(`Ta bort vara ${code}?`)) return;

    if (await deleteProduct(code)) console.log(`\n  Vara ${code} är borttagen.`);
    else console.log(`\n  Det finns ingen vara med kod ${code}.`);
}

module.exports = { addProduct, changeStock, removeProduct, createProduct, adjustStock, deleteProduct };
