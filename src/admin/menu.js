const ui = require('../ui');
const products = require('../products');
const suppliers = require('./suppliers');
const inventory = require('./inventory');
const discounts = require('./discounts');
const orders = require('./orders');

async function run(user) {
    for (;;) {
        const choice = ui.menu('Admin', [
            'Visa alla produkter',
            'Sök produkt',
            'Lägg till leverantör',
            'Lägg till produkt',
            'Ändra lagersaldo',
            'Ta bort produkt',
            'Lägg till rabattkod',
            'Ge produkter rabatt (period)',
            'Rabatthistorik',
            'Obekräftade ordrar / bekräfta',
            'Mest sålda produkt per månad',
        ], 'Logga ut');

        try {
            switch (choice) {
                case 0: await products.listAll(); break;
                case 1: await products.search(); break;
                case 2: await suppliers.add(); break;
                case 3: await inventory.addProduct(); break;
                case 4: await inventory.changeStock(); break;
                case 5: await inventory.removeProduct(); break;
                case 6: await discounts.addCode(); break;
                case 7: await discounts.addPeriod(); break;
                case 8: await discounts.history(); break;
                case 9: await orders.listAndConfirm(); break;
                case 10: await orders.topPerMonth(); break;
                default: return;
            }
        } catch (err) {
            ui.printError(err);
        }
    }
}

module.exports = { run };
