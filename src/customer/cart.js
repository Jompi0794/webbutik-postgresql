const db = require('../db');
const ui = require('../ui');
const products = require('../products');

// Lägger en vara i varukorgen om lagret räcker
async function addItem(cart) {
    const code = ui.askInt('Produktkod att lägga i varukorgen (se produktlistan)', { min: 1 });
    const item = await products.getByCode(code);
    if (!item) {
        console.log(`\n  Det finns ingen vara med kod ${code}.`);
        return;
    }

    const inCart = cart.get(code) ?? 0;
    const available = item.quantity - inCart;
    if (available <= 0) {
        console.log(`\n  ${item.product_name} (${item.supplier_name}) är slut i lager`
            + (inCart > 0 ? ` (du har redan ${inCart} st i korgen).` : '.'));
        return;
    }

    console.log(`  ${item.product_name} från ${item.supplier_name}, ${item.price} kr/st, ${available} st kan läggas till.`);
    const amount = ui.askInt(`Antal (1–${available})`, { min: 1, max: available });
    cart.set(code, inCart + amount);
    console.log(`\n  Lade till ${amount} st. Du har nu ${inCart + amount} st av vara ${code} i korgen.`);
}

// Hämtar varukorgens rader med dagens pris
async function getCartLines(cart) {
    const lines = [];
    for (const [code, amount] of cart) {
        const item = await products.getByCode(code);
        if (!item) continue;
        lines.push({
            Kod: code,
            Produkt: item.product_name,
            Leverantör: item.supplier_name,
            'Pris/st': Number(item.price),
            'Rabatt %': Number(item.discount_percent) > 0 ? Number(item.discount_percent) : '-',
            Antal: amount,
            Summa: Math.round(Number(item.price) * amount * 100) / 100,
        });
    }
    return lines;
}

// Skapar ordern och alla orderrader i en transaktion
async function checkout(cart, user) {
    return db.transaction(async (client) => {
        const { rows } = await client.query(
            'INSERT INTO customer_order (customer_id) VALUES ($1) RETURNING order_id',
            [user.customer_id]);
        const id = rows[0].order_id;
        for (const [code, amount] of cart) {
            await client.query(
                'INSERT INTO order_item (order_id, product_code, amount) VALUES ($1, $2, $3)',
                [id, code, amount]);
        }
        return id;
    });
}

async function showAndPay(cart, user) {
    if (cart.size === 0) {
        console.log('\n  Varukorgen är tom. Lägg till varor först.');
        return;
    }

    const lines = await getCartLines(cart);
    const total = lines.reduce((sum, l) => sum + l.Summa, 0);
    console.log('\nDin varukorg (dagens priser):');
    ui.printRows(lines);
    console.log(`  Totalt att betala: ${total.toFixed(2)} kr`);

    const choice = ui.menu('Varukorg', ['Betala', 'Töm varukorgen']);
    if (choice === 0) {
        try {
            const orderId = await checkout(cart, user);
            cart.clear();
            console.log(`\n  Tack för din beställning! Ordernummer ${orderId}. Den väntar nu på bekräftelse från butiken.`);
        } catch (err) {
            console.log('\n  Betalningen avbröts, ingen order skapades. Varukorgen finns kvar.');
            throw err;
        }
    } else if (choice === 1) {
        cart.clear();
        console.log('\n  Varukorgen är tömd.');
    }
}

module.exports = { addItem, showAndPay, checkout };
