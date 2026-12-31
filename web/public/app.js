// Webbsidans JavaScript: visar flikar och tabeller och skickar formulär till
// servern (web/server.js). All logik om pris, rabatt, lager och regler finns
// i databasen; här visas bara resultatet och eventuella felmeddelanden.

const $ = (sel, root = document) => root.querySelector(sel);
let me = null; // null = gäst, annars { role, email }

// ---------------------------------------------------------------------
// Hjälpfunktioner
// ---------------------------------------------------------------------
async function api(method, url, body) {
    const res = await fetch(url, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Något gick fel.');
    return data;
}

function showMessage(text, isError = false) {
    const el = $('#message');
    el.textContent = text;
    el.className = isError ? 'error' : '';
    el.hidden = false;
    clearTimeout(showMessage.timer);
    showMessage.timer = setTimeout(() => { el.hidden = true; }, 6000);
}

const kr = (x) => `${Number(x).toFixed(2).replace('.', ',')} kr`;
const pct = (x) => (Number(x) > 0 ? `${Number(x)} %` : '–');
const dateTime = (s) => new Date(s).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' });
const formData = (form) => Object.fromEntries(new FormData(form));

/**
 * Bygg en tabell. columns: [{ label, value(row), num }].
 * actions(row) kan returnera knappar för en sista kolumn; onClick(row) gör raden klickbar.
 */
function renderTable(container, rows, columns, { empty = 'Inga rader.', actions, onClick } = {}) {
    container.replaceChildren();
    if (rows.length === 0) {
        const p = document.createElement('p');
        p.className = 'empty';
        p.textContent = empty;
        container.append(p);
        return;
    }
    const table = document.createElement('table');
    const head = table.createTHead().insertRow();
    for (const c of columns) {
        const th = document.createElement('th');
        th.textContent = c.label;
        if (c.num) th.className = 'num';
        head.append(th);
    }
    if (actions) head.append(document.createElement('th'));
    const body = table.createTBody();
    for (const row of rows) {
        const tr = body.insertRow();
        for (const c of columns) {
            const td = tr.insertCell();
            const v = c.value(row);
            if (v instanceof Node) td.append(v); else td.textContent = v ?? '';
            if (c.num) td.className = 'num';
        }
        if (actions) tr.insertCell().append(...actions(row));
        if (onClick) { tr.className = 'clickable'; tr.addEventListener('click', () => onClick(row)); }
    }
    container.append(table);
}

function badge(text, kind) {
    const span = document.createElement('span');
    span.className = `badge ${kind}`;
    span.textContent = text;
    return span;
}

function button(text, onClick, cls = 'small') {
    const b = document.createElement('button');
    b.className = cls;
    b.textContent = text;
    b.addEventListener('click', (e) => { e.stopPropagation(); run(onClick); });
    return b;
}

/** Kör en åtgärd och visa ett eventuellt fel i stället för att sidan slutar fungera. */
async function run(fn) {
    try { await fn(); } catch (err) { showMessage(err.message, true); }
}

/** Koppla ett formulär till en funktion som får formulärets värden. */
function onSubmit(id, fn) {
    $(id).addEventListener('submit', (e) => {
        e.preventDefault();
        run(() => fn(formData(e.target), e.target));
    });
}

// ---------------------------------------------------------------------
// Produkttabellen (används av gäst, kund och admin)
// ---------------------------------------------------------------------
const catalogColumns = [
    { label: 'Kod', value: (r) => r.product_code, num: true },
    { label: 'Produkt', value: (r) => r.product_name },
    { label: 'Leverantör', value: (r) => r.supplier_name },
    { label: 'Baspris', value: (r) => kr(r.base_price), num: true },
    { label: 'Rabatt', value: (r) => (Number(r.discount_percent) > 0 ? badge(pct(r.discount_percent), 'sale') : '–') },
    { label: 'Pris idag', value: (r) => kr(r.price), num: true },
    { label: 'I lager', value: (r) => r.quantity, num: true },
];

function showCatalog(container, rows, empty) {
    renderTable(container, rows, catalogColumns, {
        empty,
        // Inloggade kunder kan lägga varor i korgen direkt från listan.
        actions: me?.role === 'customer'
            ? (r) => (r.quantity > 0 ? [button('Lägg i korgen', () => addToCart(r.product_code, 1))] : [badge('Slut', 'wait')])
            : undefined,
    });
}

// ---------------------------------------------------------------------
// Flikarna: vilken data som laddas när fliken visas
// ---------------------------------------------------------------------
const loaders = {
    async products() {
        showCatalog($('#products .table'), await api('GET', '/api/products'), 'Det finns inga produkter.');
    },
    async search() { /* söker när formuläret skickas */ },
    async discounted() {
        const rows = await api('GET', '/api/discounted');
        renderTable($('#discounted .table'), rows, [
            ...catalogColumns,
            { label: 'Rabattkod', value: (r) => r.discount_codes },
            { label: 'Gäller t.o.m.', value: (r) => r.discount_ends },
        ], { empty: 'Inga produkter har rabatt idag.' });
    },
    async login() {},
    async register() {},
    async cart() {
        const rows = await api('GET', '/api/cart');
        renderTable($('#cart .table'), rows, [
            { label: 'Kod', value: (r) => r.product_code, num: true },
            { label: 'Produkt', value: (r) => r.product_name },
            { label: 'Leverantör', value: (r) => r.supplier_name },
            { label: 'Pris/st', value: (r) => kr(r.price), num: true },
            { label: 'Rabatt', value: (r) => pct(r.discount_percent) },
            { label: 'Antal', value: (r) => r.amount, num: true },
            { label: 'Summa', value: (r) => kr(r.line_total), num: true },
        ], { empty: 'Varukorgen är tom. Lägg till varor via koden ovan eller från "Alla produkter".' });
        const total = rows.reduce((s, r) => s + r.line_total, 0);
        $('#cart-total').textContent = rows.length ? `Totalt att betala: ${kr(total)}` : '';
        $('#checkout').disabled = rows.length === 0;
    },
    async orders() {
        $('#order-items').replaceChildren();
        const rows = await api('GET', '/api/orders');
        renderTable($('#orders .table'), rows, [
            { label: 'Order', value: (r) => r.order_id, num: true },
            { label: 'Tid', value: (r) => dateTime(r.order_time) },
            { label: 'Status', value: (r) => (r.status === 'confirmed' ? badge('bekräftad', 'ok') : badge('väntar', 'wait')) },
            { label: 'Totalt', value: (r) => kr(r.total), num: true },
        ], {
            empty: 'Du har inga ordrar än.',
            onClick: (r) => run(() => showOrderItems(r.order_id)),
            actions: (r) => (r.status === 'pending'
                ? [button('Ta bort', async () => {
                    if (!confirm(`Ta bort order ${r.order_id}?`)) return;
                    await api('DELETE', `/api/orders/${r.order_id}`);
                    showMessage(`Order ${r.order_id} är borttagen och varorna är tillbaka i lager.`);
                    await loaders.orders();
                }, 'small danger')]
                : []),
        });
    },
    async suppliers() {
        renderTable($('#suppliers .table'), await api('GET', '/api/admin/suppliers'), [
            { label: 'Id', value: (r) => r.supplier_id, num: true },
            { label: 'Namn', value: (r) => r.name },
            { label: 'Telefon', value: (r) => r.phone_number },
            { label: 'Adress', value: (r) => r.address },
        ], { empty: 'Det finns inga leverantörer.' });
    },
    async inventory() {
        const suppliers = await api('GET', '/api/admin/suppliers');
        const select = $('#product-form select');
        select.replaceChildren(...suppliers.map((s) => new Option(`${s.supplier_id} – ${s.name}`, s.supplier_id)));
        showCatalog($('#inventory .table'), await api('GET', '/api/products'), 'Det finns inga produkter.');
    },
    async discounts() {
        const codes = await api('GET', '/api/admin/discounts');
        $('#period-form select').replaceChildren(...codes.map((d) => new Option(`${d.code} – ${d.reason}`, d.discount_id)));
        const types = await api('GET', '/api/admin/product-types');
        $('#type-boxes').replaceChildren(...types.map((t) => {
            const label = document.createElement('label');
            const box = document.createElement('input');
            box.type = 'checkbox';
            box.value = t.product_id;
            label.append(box, ` ${t.name}`);
            return label;
        }));
        await showHistory('');
    },
    async pending() {
        renderTable($('#pending .table'), await api('GET', '/api/admin/pending-orders'), [
            { label: 'Order', value: (r) => r.order_id, num: true },
            { label: 'Tid', value: (r) => dateTime(r.order_time) },
            { label: 'Kund', value: (r) => r.customer_name },
            { label: 'E-post', value: (r) => r.email },
            { label: 'Antal varor', value: (r) => r.item_count, num: true },
            { label: 'Totalt', value: (r) => kr(r.total), num: true },
        ], {
            empty: 'Det finns inga obekräftade ordrar.',
            actions: (r) => [button('Bekräfta', async () => {
                await api('POST', `/api/admin/orders/${r.order_id}/confirm`);
                showMessage(`Order ${r.order_id} är bekräftad.`);
                await loaders.pending();
            })],
        });
    },
    async top() {
        renderTable($('#top .table'), await api('GET', '/api/admin/top-per-month'), [
            { label: 'År', value: (r) => r.year },
            { label: 'Månad', value: (r) => r.month },
            { label: 'Produkt', value: (r) => r.product_name },
            { label: 'Antal beställda', value: (r) => r.total_amount, num: true },
        ], { empty: 'Det finns inga ordrar än.' });
    },
};

async function showOrderItems(orderId) {
    const rows = await api('GET', `/api/orders/${orderId}`);
    const box = $('#order-items');
    box.replaceChildren();
    const h = document.createElement('h2');
    h.textContent = `Order ${orderId} (priser vid ordertillfället)`;
    const div = document.createElement('div');
    div.className = 'table';
    box.append(h, div);
    renderTable(div, rows, [
        { label: 'Kod', value: (r) => r.product_code, num: true },
        { label: 'Produkt', value: (r) => r.product_name },
        { label: 'Leverantör', value: (r) => r.supplier_name },
        { label: 'Antal', value: (r) => r.amount, num: true },
        { label: 'Baspris', value: (r) => kr(r.base_price), num: true },
        { label: 'Rabatt', value: (r) => pct(r.discount_percent) },
        { label: 'Pris/st', value: (r) => kr(r.unit_price), num: true },
        { label: 'Summa', value: (r) => kr(r.line_total), num: true },
    ]);
}

async function showHistory(code) {
    const rows = await api('GET', `/api/admin/discount-history?code=${encodeURIComponent(code)}`);
    renderTable($('#discounts .table'), rows, [
        { label: 'Kod', value: (r) => r.product_code, num: true },
        { label: 'Produkt', value: (r) => r.product_name },
        { label: 'Leverantör', value: (r) => r.supplier_name },
        { label: 'Rabattkod', value: (r) => r.discount_code },
        { label: 'Anledning', value: (r) => r.reason },
        { label: 'Rabatt', value: (r) => pct(r.percent) },
        { label: 'Från', value: (r) => r.start_date },
        { label: 'Till', value: (r) => r.end_date },
        { label: 'Baspris', value: (r) => kr(r.base_price), num: true },
        { label: 'Slutpris', value: (r) => kr(r.final_price), num: true },
    ], { empty: 'Ingen rabatthistorik hittades.' });
}

async function addToCart(code, amount) {
    await api('POST', '/api/cart', { code, amount });
    showMessage(`Lade ${amount} st av vara ${code} i varukorgen.`);
}

// ---------------------------------------------------------------------
// Navigering: vilka flikar som syns beror på om man är gäst, kund eller admin
// ---------------------------------------------------------------------
let current = 'products';

function buildNav() {
    const role = me ? me.role : 'guest';
    $('#who').textContent = me ? `${me.email} (${me.role === 'admin' ? 'admin' : 'kund'})` : 'Gäst';
    $('#logout').hidden = !me;
    const nav = $('#nav');
    nav.replaceChildren();
    for (const section of document.querySelectorAll('main section')) {
        const forWho = section.dataset.for;
        if (forWho !== 'all' && forWho !== role) continue;
        const b = document.createElement('button');
        b.textContent = section.dataset.title;
        b.dataset.id = section.id;
        b.addEventListener('click', () => show(section.id));
        nav.append(b);
    }
}

function show(id) {
    current = id;
    for (const s of document.querySelectorAll('main section')) s.classList.toggle('visible', s.id === id);
    for (const b of document.querySelectorAll('#nav button')) b.classList.toggle('active', b.dataset.id === id);
    run(() => loaders[id]());
}

// ---------------------------------------------------------------------
// Formulären
// ---------------------------------------------------------------------
onSubmit('#search-form', async (f) => {
    const q = new URLSearchParams(f).toString();
    showCatalog($('#search .table'), await api('GET', `/api/search?${q}`), 'Inga produkter matchade sökningen.');
});

onSubmit('#login-form', async (f, form) => {
    me = await api('POST', '/api/login', f);
    form.reset();
    showMessage(`Inloggad som ${me.email}.`);
    buildNav();
    show('products');
});

$('#logout').addEventListener('click', () => run(async () => {
    await api('POST', '/api/logout');
    me = null;
    showMessage('Du är utloggad.');
    buildNav();
    show('products');
}));

onSubmit('#register-form', async (f, form) => {
    const r = await api('POST', '/api/register', f);
    form.reset();
    showMessage(`Klart! Du är registrerad (kundnummer ${r.customer_id}). Logga in för att handla.`);
    show('login');
});

onSubmit('#cart-form', async (f, form) => {
    await addToCart(Number(f.code), Number(f.amount));
    form.reset();
    await loaders.cart();
});

$('#checkout').addEventListener('click', () => run(async () => {
    try {
        const r = await api('POST', '/api/checkout');
        showMessage(`Tack för din beställning! Ordernummer ${r.order_id}. Den väntar på bekräftelse.`);
    } catch (err) {
        showMessage(`Betalningen avbröts, ingen order skapades: ${err.message}`, true);
    }
    await loaders.cart();
}));

$('#empty-cart').addEventListener('click', () => run(async () => {
    await api('DELETE', '/api/cart');
    await loaders.cart();
}));

onSubmit('#supplier-form', async (f, form) => {
    const s = await api('POST', '/api/admin/suppliers', f);
    form.reset();
    showMessage(`Leverantören "${s.name}" är tillagd (id ${s.supplier_id}).`);
    await loaders.suppliers();
});

onSubmit('#product-form', async (f, form) => {
    const r = await api('POST', '/api/admin/products', f);
    form.reset();
    showMessage(`Produkten med kod ${f.code} är tillagd. `
        + (r.isNew ? `Ny produkttyp "${r.typeName}" skapades.` : `Produkttypen "${r.typeName}" fanns redan.`));
    await loaders.inventory();
});

onSubmit('#stock-form', async (f, form) => {
    const r = await api('POST', '/api/admin/stock', f);
    form.reset();
    showMessage(`Lagret för vara ${f.code} är nu ${r.quantity} st.`);
    await loaders.inventory();
});

onSubmit('#delete-form', async (f, form) => {
    if (!confirm(`Ta bort vara ${f.code}?`)) return;
    await api('DELETE', `/api/admin/products/${encodeURIComponent(f.code)}`);
    form.reset();
    showMessage(`Vara ${f.code} är borttagen.`);
    await loaders.inventory();
});

onSubmit('#code-form', async (f, form) => {
    const d = await api('POST', '/api/admin/discounts', f);
    form.reset();
    showMessage(`Rabattkoden ${d.code} är tillagd.`);
    await loaders.discounts();
});

onSubmit('#period-form', async (f, form) => {
    const productIds = [...document.querySelectorAll('#type-boxes input:checked')].map((b) => Number(b.value));
    await api('POST', '/api/admin/periods', { ...f, productIds });
    form.reset();
    showMessage(`Rabatten ${f.percent} % gäller ${f.start} – ${f.end} för ${productIds.length} produkttyp(er).`);
    await loaders.discounts();
});

onSubmit('#history-form', async (f) => showHistory(f.code));

// ---------------------------------------------------------------------
// Start: kolla om man redan är inloggad (t.ex. efter omladdning)
// ---------------------------------------------------------------------
run(async () => {
    me = await api('GET', '/api/me');
    buildNav();
    show(current);
});
