const db = require('./db');
const ui = require('./ui');
const auth = require('./auth');
const products = require('./products');
const adminMenu = require('./admin/menu');
const customerMenu = require('./customer/menu');

async function main() {
    try {
        await db.query('SELECT 1');
    } catch (err) {
        console.log('Kunde inte ansluta till databasen. Kontrollera inställningarna i .env.');
        console.log(`(${err.message})`);
        return;
    }

    for (;;) {
        const choice = ui.menu('Online Store', [
            'Visa alla produkter',
            'Sök produkt',
            'Visa rabatterade produkter idag',
            'Logga in',
            'Registrera ny kund',
        ], 'Avsluta');

        try {
            switch (choice) {
                case 0: await products.listAll(); break;
                case 1: await products.search(); break;
                case 2: await products.listDiscounted(); break;
                case 3: {
                    const user = await auth.login();
                    if (user?.role === 'admin') await adminMenu.run(user);
                    else if (user?.role === 'customer') await customerMenu.run(user);
                    break;
                }
                case 4: await auth.register(); break;
                default: return;
            }
        } catch (err) {
            ui.printError(err);
        }
    }
}

main().finally(() => db.close());
