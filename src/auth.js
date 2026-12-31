const db = require('./db');
const ui = require('./ui');

// Loggar in och returnerar användaren, eller null vid fel lösenord
async function login() {
    const email = ui.askRequired('E-post');
    const password = ui.askPassword();
    const { rows } = await db.query('SELECT * FROM login($1, $2)', [email, password]);
    if (rows.length === 0) {
        console.log('\n  Fel e-post eller lösenord.');
        return null;
    }
    console.log(`\n  Inloggad som ${email} (${rows[0].role}).`);
    return rows[0];
}

// Registrerar en ny kund med SQL-funktionen register_customer
async function register() {
    console.log('\n=== Registrera ny kund ===  (alla fält måste fyllas i)');
    const email = ui.askRequired('E-post (t.ex. namn@mail.se)');
    const password = ui.askPassword('Lösenord (minst 4 tecken)');
    const fName = ui.askRequired('Förnamn');
    const lName = ui.askRequired('Efternamn');
    const address = ui.askRequired('Gatuadress');
    const city = ui.askRequired('Stad');
    const country = ui.askRequired('Land');
    const phone = ui.askRequired('Telefonnummer (siffror, t.ex. 0701234567)');

    const { rows } = await db.query(
        'SELECT register_customer($1, $2, $3, $4, $5, $6, $7, $8) AS customer_id',
        [email, password, fName, lName, address, city, country, phone]);
    console.log(`\n  Klart! Du är registrerad (kundnummer ${rows[0].customer_id}). Logga in för att handla.`);
}

module.exports = { login, register };
