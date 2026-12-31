const ui = require('../ui');
const products = require('../products');
const cart = require('./cart');
const orders = require('./orders');

async function run(user) {
    const myCart = new Map();

    for (;;) {
        const choice = ui.menu(`Kund (varukorg: ${myCart.size} olika varor)`, [
            'Visa alla produkter',
            'Sök produkt',
            'Rabatterade produkter idag',
            'Lägg vara i varukorgen',
            'Visa varukorg / betala',
            'Mina ordrar',
            'Ta bort order',
        ], 'Logga ut');

        try {
            switch (choice) {
                case 0: await products.listAll(); break;
                case 1: await products.search(); break;
                case 2: await products.listDiscounted(); break;
                case 3: await cart.addItem(myCart); break;
                case 4: await cart.showAndPay(myCart, user); break;
                case 5: await orders.listMine(user); break;
                case 6: await orders.deleteMine(user); break;
                default:
                    if (myCart.size > 0 && !ui.confirm('Varukorgen töms när du loggar ut. Logga ut ändå?')) break;
                    return;
            }
        } catch (err) {
            ui.printError(err);
        }
    }
}

module.exports = { run };
