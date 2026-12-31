const readline = require('readline-sync');

function ask(question) {
    return readline.question(`${question}: `).trim();
}

function askRequired(question) {
    for (;;) {
        const answer = ask(question);
        if (answer !== '') return answer;
        console.log('  Fältet får inte vara tomt.');
    }
}

// Heltal mellan min och max. Frågar igen tills svaret är giltigt.
function askInt(question, { min = -Infinity, max = Infinity } = {}) {
    for (;;) {
        const answer = ask(question);
        const n = Number(answer);
        if (Number.isInteger(n) && Math.abs(n) > 2147483647) { console.log('  Talet är för stort.'); continue; }
        if (answer !== '' && Number.isInteger(n) && n >= min && n <= max) return n;
        console.log(`  Ange ett heltal${min > -Infinity ? ` från ${min}` : ''}${max < Infinity ? ` till ${max}` : ''}.`);
    }
}

// Decimaltal, både 12.5 och 12,5 går bra
function askNumber(question, { min = -Infinity } = {}) {
    for (;;) {
        const answer = ask(question).replace(',', '.');
        const n = Number(answer);
        if (answer !== '' && Number.isFinite(n) && n >= min) return n;
        console.log(`  Ange ett tal${min > -Infinity ? ` (minst ${min})` : ''}.`);
    }
}

function askDate(question) {
    for (;;) {
        const answer = ask(`${question} (ÅÅÅÅ-MM-DD)`);
        const d = new Date(answer);
        if (/^\d{4}-\d{2}-\d{2}$/.test(answer) && !isNaN(d) && d.toISOString().startsWith(answer)) return answer;
        console.log('  Skriv ett giltigt datum som ÅÅÅÅ-MM-DD, t.ex. 2026-12-24.');
    }
}

function askPassword(question = 'Lösenord') {
    return readline.question(`${question}: `, { hideEchoBack: true, mask: '*' });
}

function confirm(question) {
    return readline.keyInYNStrict(question);
}

// Returnerar index för valet, eller -1 för Tillbaka/Avsluta
function menu(title, options, cancel = 'Tillbaka') {
    console.log(`\n=== ${title} ===`);
    return readline.keyInSelect(options, 'Välj', { cancel, guide: false });
}

function printRows(rows, emptyText = '(inga rader)') {
    if (rows.length === 0) console.log(emptyText);
    else console.table(rows);
}

// Svenska felmeddelanden per constraint-namn
const CONSTRAINT_MESSAGES = {
    app_user_email_key: 'Det finns redan ett konto med den e-postadressen.',
    app_user_email_check: 'E-postadressen har fel format (ska vara t.ex. namn@mail.se).',
    customer_phone_number_check: 'Telefonnumret får bara innehålla siffror, mellanslag, - och + (5–20 tecken).',
    supplier_phone_number_check: 'Telefonnumret får bara innehålla siffror, mellanslag, - och + (5–20 tecken).',
    supplier_name_key: 'Det finns redan en leverantör med det namnet.',
    product_name_key: 'Det finns redan en produkttyp med det namnet.',
    product_supplier_pkey: 'Det finns redan en vara med den produktkoden.',
    product_supplier_product_id_supplier_id_key: 'Leverantören har redan den produkttypen.',
    product_supplier_supplier_id_fkey: 'Det finns ingen leverantör med det id:t.',
    product_supplier_quantity_check: 'Lagret kan inte bli mindre än 0.',
    order_item_product_code_fkey: 'Varan har sålts och kan därför inte tas bort.',
    discount_code_key: 'Det finns redan en rabattkod med den koden.',
    product_discount_check: 'Slutdatum kan inte vara före startdatum.',
    product_discount_percent_check: 'Procent måste vara större än 0 och högst 100.',
    product_discount_discount_id_fkey: 'Det finns ingen rabattkod med det id:t.',
    discounted_product_product_id_fkey: 'Minst ett av produkttypernas id finns inte.',
};

// Gör om ett databasfel till ett svenskt meddelande
function errorMessage(err) {
    return CONSTRAINT_MESSAGES[err.constraint] ?? {
        '23505': 'Det finns redan en post med det värdet (måste vara unikt).',
        '23503': 'Posten används av något annat, eller hänvisar till något som inte finns.',
        '23514': 'Ett värde uppfyller inte kraven (t.ex. negativt antal eller felaktigt format).',
        '22P02': 'Felaktigt format på inmatningen.',
    }[err.code] ?? err.message;
}

function printError(err) {
    console.log(`\n  FEL: ${errorMessage(err)}`);
}

module.exports = {
    ask, askRequired, askInt, askNumber, askDate, askPassword,
    confirm, menu, printRows, printError, errorMessage,
};
