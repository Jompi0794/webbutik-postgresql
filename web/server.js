const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { types } = require('pg');

types.setTypeParser(1082, (v) => v);

const db = require('../src/db');
const ui = require('../src/ui');
const products = require('../src/products');
const cart = require('../src/customer/cart');
const inventory = require('../src/admin/inventory');
const discounts = require('../src/admin/discounts');

const PORT = Number(process.env.WEB_PORT) || 3000;

const sessions = new Map();

function getSession(req) {
    const match = /(?:^|;\s*)sid=([a-f0-9]+)/.exec(req.headers.cookie || '');
    return match ? sessions.get(match[1]) : undefined;
}

/** Fel som visas för användaren med status 400. */
class UserError extends Error {}

function requireRole(session, role) {
    if (!session) throw new UserError('Du måste logga in först.');
    if (session.user.role !== role) throw new UserError('Det här kräver att du är inloggad som ' + (role === 'admin' ? 'admin.' : 'kund.'));
}

function int(value, field, { min = -2147483648, max = 2147483647 } = {}) {
    const n = Number(value);
    if (value === '' || value === null || value === undefined || !Number.isInteger(n) || n < min || n > max) {
        throw new UserError(`${field} måste vara ett heltal${min > -2147483648 ? ` från ${min}` : ''}${max < 2147483647 ? ` till ${max}` : ''}.`);
    }
    return n;
}
function num(value, field, { min = 0 } = {}) {
    const n = Number(String(value ?? '').replace(',', '.'));
    if (value === '' || value === null || value === undefined || !Number.isFinite(n) || n < min) {
        throw new UserError(`${field} måste vara ett tal (minst ${min}).`);
    }
    return n;
}
function text(value, field) {
    const s = String(value ?? '').trim();
    if (s === '') throw new UserError(`${field} får inte vara tomt.`);
    return s;
}
function date(value, field) {
    const s = String(value ?? '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(Date.parse(s))) throw new UserError(`${field} ska skrivas ÅÅÅÅ-MM-DD.`);
    return s;
}
const optional = (v) => (v === undefined || v === null || String(v).trim() === '' ? null : v);

// Gör om ett fel till ett meddelande som visas på sidan
function friendlyError(err) {
    if (err instanceof UserError) return err.message;
    if (err.constraint || err.code === 'P0001' || err.code === '22P02') return ui.errorMessage(err);
    console.error(err);
    return 'Något gick fel. Försök igen.';
}

const routes = [];
const route = (method, pattern, handler) => routes.push({ method, pattern, handler });

// Gäst: produkter, sök och rabatter
route('GET', /^\/api\/products$/, async () =>
    (await db.query('SELECT * FROM v_product_catalog ORDER BY product_code')).rows);

route('GET', /^\/api\/search$/, async (b, s, q) => {
    const code = optional(q.get('code'));
    const minPrice = optional(q.get('min'));
    const maxPrice = optional(q.get('max'));
    const { rows } = await db.query('SELECT * FROM search_products($1, $2, $3, $4, $5)', [
        code === null ? null : int(code, 'Produktkod', { min: 1 }),
        optional(q.get('name')),
        optional(q.get('supplier')),
        minPrice === null ? null : num(minPrice, 'Lägsta pris'),
        maxPrice === null ? null : num(maxPrice, 'Högsta pris'),
    ]);
    return rows;
});

route('GET', /^\/api\/discounted$/, async () =>
    (await db.query('SELECT * FROM v_discounted_today ORDER BY product_code')).rows);

// Inloggning och registrering
route('GET', /^\/api\/me$/, async (b, s) => (s ? { role: s.user.role, email: s.email } : null));

route('POST', /^\/api\/login$/, async (b, s, q, p, res) => {
    const { rows } = await db.query('SELECT * FROM login($1, $2)', [text(b.email, 'E-post'), String(b.password ?? '')]);
    if (rows.length === 0) throw new UserError('Fel e-post eller lösenord.');
    const sid = crypto.randomBytes(24).toString('hex');
    sessions.set(sid, { user: rows[0], email: b.email.trim(), cart: new Map() });
    res.setHeader('Set-Cookie', `sid=${sid}; HttpOnly; SameSite=Strict; Path=/`);
    return { role: rows[0].role, email: b.email.trim() };
});

route('POST', /^\/api\/logout$/, async (b, s, q, p, res, req) => {
    const match = /(?:^|;\s*)sid=([a-f0-9]+)/.exec(req.headers.cookie || '');
    if (match) sessions.delete(match[1]);
    res.setHeader('Set-Cookie', 'sid=; Max-Age=0; Path=/');
    return { ok: true };
});

route('POST', /^\/api\/register$/, async (b) => {
    const password = String(b.password ?? '');
    if (password.length < 4) throw new UserError('Lösenordet måste vara minst 4 tecken.');
    const { rows } = await db.query(
        'SELECT register_customer($1, $2, $3, $4, $5, $6, $7, $8) AS customer_id',
        [text(b.email, 'E-post'), password, text(b.f_name, 'Förnamn'), text(b.l_name, 'Efternamn'),
            text(b.address, 'Adress'), text(b.city, 'Stad'), text(b.country, 'Land'), text(b.phone, 'Telefonnummer')]);
    return { customer_id: rows[0].customer_id };
});

// Kund: varukorg och betalning
async function cartLines(session) {
    const lines = [];
    for (const [code, amount] of session.cart) {
        const item = await products.getByCode(code);
        if (item) lines.push({ ...item, amount, line_total: Math.round(Number(item.price) * amount * 100) / 100 });
    }
    return lines;
}

route('GET', /^\/api\/cart$/, async (b, s) => { requireRole(s, 'customer'); return cartLines(s); });

route('POST', /^\/api\/cart$/, async (b, s) => {
    requireRole(s, 'customer');
    const code = int(b.code, 'Produktkod', { min: 1 });
    const amount = int(b.amount, 'Antal', { min: 1 });
    const item = await products.getByCode(code);
    if (!item) throw new UserError(`Det finns ingen vara med kod ${code}.`);
    const inCart = s.cart.get(code) ?? 0;
    if (inCart + amount > item.quantity) {
        throw new UserError(`Det finns bara ${item.quantity} st i lager` + (inCart ? ` (du har redan ${inCart} st i korgen).` : '.'));
    }
    s.cart.set(code, inCart + amount);
    return cartLines(s);
});

route('DELETE', /^\/api\/cart$/, async (b, s) => { requireRole(s, 'customer'); s.cart.clear(); return []; });

route('POST', /^\/api\/checkout$/, async (b, s) => {
    requireRole(s, 'customer');
    if (s.cart.size === 0) throw new UserError('Varukorgen är tom.');
    const orderId = await cart.checkout(s.cart, s.user);
    s.cart.clear();
    return { order_id: orderId };
});

// Kund: mina ordrar
route('GET', /^\/api\/orders$/, async (b, s) => {
    requireRole(s, 'customer');
    return (await db.query(
        'SELECT order_id, order_time, status, total FROM v_order_total WHERE customer_id = $1 ORDER BY order_time DESC',
        [s.user.customer_id])).rows;
});

route('GET', /^\/api\/orders\/(\d+)$/, async (b, s, q, [id]) => {
    requireRole(s, 'customer');
    return (await db.query(
        'SELECT * FROM v_order_item_price WHERE order_id = $1 AND customer_id = $2 ORDER BY product_code',
        [int(id, 'Ordernummer'), s.user.customer_id])).rows;
});

route('DELETE', /^\/api\/orders\/(\d+)$/, async (b, s, q, [id]) => {
    requireRole(s, 'customer');
    const res = await db.query('DELETE FROM customer_order WHERE order_id = $1 AND customer_id = $2',
        [int(id, 'Ordernummer'), s.user.customer_id]);
    if (res.rowCount === 0) throw new UserError(`Du har ingen order med nummer ${id}.`);
    return { ok: true };
});

// Admin: leverantörer
route('GET', /^\/api\/admin\/suppliers$/, async (b, s) => {
    requireRole(s, 'admin');
    return (await db.query('SELECT * FROM supplier ORDER BY supplier_id')).rows;
});
route('POST', /^\/api\/admin\/suppliers$/, async (b, s) => {
    requireRole(s, 'admin');
    return (await db.query(
        'INSERT INTO supplier (name, phone_number, address) VALUES ($1, $2, $3) RETURNING *',
        [text(b.name, 'Namn'), text(b.phone, 'Telefonnummer'), text(b.address, 'Adress')])).rows[0];
});

// Admin: produkter och lager
route('POST', /^\/api\/admin\/products$/, async (b, s) => {
    requireRole(s, 'admin');
    return inventory.createProduct({
        code: int(b.code, 'Produktkod', { min: 1 }),
        name: text(b.name, 'Produktnamn'),
        supplierId: int(b.supplierId, 'Leverantör', { min: 1 }),
        basePrice: num(b.basePrice, 'Baspris'),
        quantity: int(b.quantity, 'Antal i lager', { min: 0 }),
    });
});
route('POST', /^\/api\/admin\/stock$/, async (b, s) => {
    requireRole(s, 'admin');
    const code = int(b.code, 'Produktkod', { min: 1 });
    const qty = await inventory.adjustStock(code, int(b.change, 'Ändring'));
    if (qty === null) throw new UserError(`Det finns ingen vara med kod ${code}.`);
    return { quantity: qty };
});
route('DELETE', /^\/api\/admin\/products\/(\d+)$/, async (b, s, q, [code]) => {
    requireRole(s, 'admin');
    if (!(await inventory.deleteProduct(int(code, 'Produktkod')))) throw new UserError(`Det finns ingen vara med kod ${code}.`);
    return { ok: true };
});

// Admin: rabatter
route('GET', /^\/api\/admin\/discounts$/, async (b, s) => {
    requireRole(s, 'admin');
    return (await db.query('SELECT * FROM discount ORDER BY discount_id')).rows;
});
route('POST', /^\/api\/admin\/discounts$/, async (b, s) => {
    requireRole(s, 'admin');
    return (await db.query('INSERT INTO discount (code, reason) VALUES ($1, $2) RETURNING *',
        [text(b.code, 'Kod').toUpperCase(), text(b.reason, 'Anledning')])).rows[0];
});
route('GET', /^\/api\/admin\/product-types$/, async (b, s) => {
    requireRole(s, 'admin');
    return (await db.query('SELECT * FROM product ORDER BY product_id')).rows;
});
route('POST', /^\/api\/admin\/periods$/, async (b, s) => {
    requireRole(s, 'admin');
    const productIds = Array.isArray(b.productIds) ? b.productIds.map((id) => int(id, 'Produkttyp', { min: 1 })) : [];
    if (productIds.length === 0) throw new UserError('Välj minst en produkttyp.');
    await discounts.createPeriod({
        discountId: int(b.discountId, 'Rabattkod', { min: 1 }),
        percent: num(b.percent, 'Procent', { min: 0.01 }),
        start: date(b.start, 'Från-datum'),
        end: date(b.end, 'Till-datum'),
        productIds,
    });
    return { ok: true };
});
route('GET', /^\/api\/admin\/discount-history$/, async (b, s, q) => {
    requireRole(s, 'admin');
    const code = optional(q.get('code'));
    return (await db.query(
        'SELECT * FROM v_discount_history WHERE ($1::int IS NULL OR product_code = $1) ORDER BY product_code, start_date',
        [code === null ? null : int(code, 'Produktkod', { min: 1 })])).rows;
});

// Admin: ordrar och statistik
route('GET', /^\/api\/admin\/pending-orders$/, async (b, s) => {
    requireRole(s, 'admin');
    return (await db.query('SELECT * FROM v_pending_orders ORDER BY order_time')).rows;
});
route('POST', /^\/api\/admin\/orders\/(\d+)\/confirm$/, async (b, s, q, [id]) => {
    requireRole(s, 'admin');
    const res = await db.query(
        "UPDATE customer_order SET status = 'confirmed' WHERE order_id = $1 AND status = 'pending'", [int(id, 'Ordernummer')]);
    if (res.rowCount === 0) throw new UserError(`Order ${id} finns inte eller är redan bekräftad.`);
    return { ok: true };
});
route('GET', /^\/api\/admin\/top-per-month$/, async (b, s) => {
    requireRole(s, 'admin');
    return (await db.query('SELECT * FROM v_top_product_per_month')).rows;
});

const STATIC = {
    '/': ['index.html', 'text/html; charset=utf-8'],
    '/style.css': ['style.css', 'text/css; charset=utf-8'],
    '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
};

function readBody(req) {
    return new Promise((resolve, reject) => {
        let data = '';
        req.on('data', (chunk) => {
            data += chunk;
            if (data.length > 100000) { reject(new UserError('För mycket data.')); req.destroy(); }
        });
        req.on('end', () => {
            try { resolve(data ? JSON.parse(data) : {}); } catch { reject(new UserError('Felaktig förfrågan.')); }
        });
    });
}

function send(res, status, body) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');

    if (req.method === 'GET' && STATIC[url.pathname]) {
        const [file, type] = STATIC[url.pathname];
        res.writeHead(200, { 'Content-Type': type });
        fs.createReadStream(path.join(__dirname, 'public', file)).pipe(res);
        return;
    }

    for (const r of routes) {
        const match = r.method === req.method && r.pattern.exec(url.pathname);
        if (!match) continue;
        try {
            const body = req.method === 'POST' ? await readBody(req) : {};
            const result = await r.handler(body, getSession(req), url.searchParams, match.slice(1), res, req);
            send(res, 200, result);
        } catch (err) {
            send(res, err instanceof UserError || err.code ? 400 : 500, { error: friendlyError(err) });
        }
        return;
    }
    send(res, 404, { error: 'Hittades inte.' });
});

server.listen(PORT, '127.0.0.1', () => {
    console.log(`Webbgränssnittet körs på http://localhost:${PORT}  (stoppa med Ctrl+C)`);
});
