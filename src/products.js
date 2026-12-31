const db = require('./db');
const ui = require('./ui');

function toRow(r) {
    return {
        Kod: r.product_code,
        Produkt: r.product_name,
        Leverantör: r.supplier_name,
        Baspris: r.base_price,
        'Rabatt %': Number(r.discount_percent) > 0 ? Number(r.discount_percent) : '-',
        Pris: r.price,
        'I lager': r.quantity,
    };
}

// Hämtar en vara med produktkod, eller null
async function getByCode(productCode) {
    const { rows } = await db.query(
        'SELECT * FROM v_product_catalog WHERE product_code = $1', [productCode]);
    return rows[0] ?? null;
}

// Visar alla varor med dagens pris
async function listAll() {
    const { rows } = await db.query('SELECT * FROM v_product_catalog ORDER BY product_code');
    console.log('\nAlla produkter (Pris = dagens pris efter rabatt):');
    ui.printRows(rows.map(toRow), 'Det finns inga produkter.');
}

// Söker på kod, namn, leverantör eller pris med search_products
async function search() {
    const choice = ui.menu('Sök produkt', [
        'Produktkod',
        'Produktnamn (del av ord räcker)',
        'Leverantör (del av namn räcker)',
        'Prisintervall',
    ]);

    let code = null, name = null, supplier = null, minPrice = null, maxPrice = null;
    switch (choice) {
        case 0: code = ui.askInt('Produktkod (heltal)', { min: 1 }); break;
        case 1: name = ui.askRequired('Sök på namn, t.ex. vin'); break;
        case 2: supplier = ui.askRequired('Sök på leverantör, t.ex. brygge'); break;
        case 3:
            minPrice = ui.askNumber('Lägsta pris i kr', { min: 0 });
            maxPrice = ui.askNumber('Högsta pris i kr', { min: 0 });
            break;
        default: return;
    }

    const { rows } = await db.query(
        'SELECT * FROM search_products($1, $2, $3, $4, $5)',
        [code, name, supplier, minPrice, maxPrice]);
    console.log(`\nTräffar: ${rows.length}`);
    ui.printRows(rows.map(toRow), 'Inga produkter matchade sökningen.');
}

// Visar varor som har rabatt idag
async function listDiscounted() {
    const { rows } = await db.query('SELECT * FROM v_discounted_today ORDER BY product_code');
    console.log('\nRabatterade produkter idag:');
    ui.printRows(rows.map((r) => ({
        ...toRow(r),
        Rabattkod: r.discount_codes,
        'Gäller t.o.m.': r.discount_ends?.toLocaleDateString('sv-SE'),
    })), 'Inga produkter har rabatt idag.');
}

module.exports = { listAll, search, listDiscounted, getByCode };
