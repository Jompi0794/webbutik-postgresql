const db = require('../db');
const ui = require('../ui');

// Visar obekräftade ordrar och låter admin bekräfta en
async function listAndConfirm() {
    const { rows } = await db.query('SELECT * FROM v_pending_orders ORDER BY order_time');
    console.log('\nObekräftade ordrar:');
    ui.printRows(rows.map((r) => ({
        Order: r.order_id,
        Tid: r.order_time.toLocaleString('sv-SE'),
        Kund: r.customer_name,
        'E-post': r.email,
        'Antal varor': Number(r.item_count),
        'Totalt (kr)': r.total,
    })), 'Det finns inga obekräftade ordrar.');
    if (rows.length === 0) return;

    const orderId = ui.askInt('Ordernummer att bekräfta (0 = tillbaka)', { min: 0 });
    if (orderId === 0) return;

    const res = await db.query(
        "UPDATE customer_order SET status = 'confirmed' WHERE order_id = $1 AND status = 'pending'",
        [orderId]);
    if (res.rowCount === 0) console.log(`\n  Order ${orderId} finns inte eller är redan bekräftad.`);
    else console.log(`\n  Order ${orderId} är bekräftad.`);
}

// Visar den mest sålda produkttypen per månad
async function topPerMonth() {
    const { rows } = await db.query('SELECT * FROM v_top_product_per_month');
    console.log('\nMest beställda produkt per månad (vid lika antal visas alla):');
    ui.printRows(rows.map((r) => ({
        År: r.year,
        Månad: r.month,
        Produkt: r.product_name,
        'Antal beställda': Number(r.total_amount),
    })), 'Det finns inga ordrar än.');
}

module.exports = { listAndConfirm, topPerMonth };
