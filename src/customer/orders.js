const db = require('../db');
const ui = require('../ui');

// Visar kundens ordrar och raderna i en vald order
async function listMine(user) {
    const { rows } = await db.query(
        `SELECT order_id, order_time, status, total
         FROM v_order_total
         WHERE customer_id = $1
         ORDER BY order_time DESC`,
        [user.customer_id]);
    console.log('\nMina ordrar:');
    ui.printRows(rows.map((r) => ({
        Order: r.order_id,
        Tid: r.order_time.toLocaleString('sv-SE'),
        Status: r.status === 'confirmed' ? 'bekräftad' : 'väntar',
        'Totalt (kr)': r.total,
    })), 'Du har inga ordrar än.');
    if (rows.length === 0) return;

    const orderId = ui.askInt('Ordernummer att visa detaljer för (0 = tillbaka)', { min: 0 });
    if (orderId === 0) return;

    const items = await db.query(
        `SELECT product_code, product_name, supplier_name, amount,
                base_price, discount_percent, unit_price, line_total
         FROM v_order_item_price
         WHERE order_id = $1 AND customer_id = $2
         ORDER BY product_code`,
        [orderId, user.customer_id]);
    ui.printRows(items.rows.map((r) => ({
        Kod: r.product_code,
        Produkt: r.product_name,
        Leverantör: r.supplier_name,
        Antal: r.amount,
        Baspris: r.base_price,
        'Rabatt %': Number(r.discount_percent) > 0 ? Number(r.discount_percent) : '-',
        'Pris/st': r.unit_price,
        Summa: r.line_total,
    })), `Du har ingen order med nummer ${orderId}.`);
}

// Tar bort en egen order som inte är bekräftad
async function deleteMine(user) {
    const orderId = ui.askInt('Ordernummer att ta bort (se Mina ordrar)', { min: 1 });
    if (!ui.confirm(`Ta bort order ${orderId}?`)) return;

    const res = await db.query(
        'DELETE FROM customer_order WHERE order_id = $1 AND customer_id = $2',
        [orderId, user.customer_id]);
    if (res.rowCount === 0) console.log(`\n  Du har ingen order med nummer ${orderId}.`);
    else console.log(`\n  Order ${orderId} är borttagen och varorna är tillbaka i lager.`);
}

module.exports = { listMine, deleteMine };
