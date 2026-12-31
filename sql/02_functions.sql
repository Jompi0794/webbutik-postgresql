-- Hashar ett lösenord med salt (sha256)
CREATE OR REPLACE FUNCTION hash_password(p_password TEXT, p_salt TEXT)
RETURNS CHAR(64) LANGUAGE sql IMMUTABLE AS $$
    SELECT encode(sha256(convert_to(p_salt || p_password, 'UTF8')), 'hex');
$$;

-- Inloggning. Ger en rad vid rätt e-post + lösenord, annars ingen rad.
CREATE OR REPLACE FUNCTION login(p_email TEXT, p_password TEXT)
RETURNS TABLE (user_id INT, role VARCHAR, admin_id INT, customer_id INT)
LANGUAGE sql STABLE AS $$
    SELECT u.user_id, u.role, a.admin_id, c.customer_id
    FROM app_user u
    LEFT JOIN admin    a ON a.user_id = u.user_id
    LEFT JOIN customer c ON c.user_id = u.user_id
    WHERE lower(u.email) = lower(p_email)
      AND u.password_hash = hash_password(p_password, u.salt);
$$;

-- Registrerar en kund: skapar app_user och customer
CREATE OR REPLACE FUNCTION register_customer(
    p_email TEXT, p_password TEXT, p_f_name TEXT, p_l_name TEXT,
    p_address TEXT, p_city TEXT, p_country TEXT, p_phone TEXT)
RETURNS INT LANGUAGE plpgsql AS $$
DECLARE
    v_salt    TEXT := md5(random()::text);
    v_user_id INT;
    v_cust_id INT;
BEGIN
    IF length(p_password) < 4 THEN
        RAISE EXCEPTION 'Lösenordet måste vara minst 4 tecken';
    END IF;
    INSERT INTO app_user (email, password_hash, salt, role)
    VALUES (lower(trim(p_email)), hash_password(p_password, v_salt), v_salt, 'customer')
    RETURNING user_id INTO v_user_id;

    INSERT INTO customer (user_id, f_name, l_name, address, city, country, phone_number)
    VALUES (v_user_id, trim(p_f_name), trim(p_l_name), trim(p_address),
            trim(p_city), trim(p_country), trim(p_phone))
    RETURNING customer_id INTO v_cust_id;
    RETURN v_cust_id;
END;
$$;

-- Högsta rabattprocenten för en produkttyp ett visst datum (0 om ingen)
CREATE OR REPLACE FUNCTION discount_percent(p_product_id INT, p_date DATE)
RETURNS NUMERIC LANGUAGE sql STABLE AS $$
    SELECT COALESCE(MAX(pd.percent), 0)
    FROM discounted_product dp
    JOIN product_discount pd ON pd.pd_id = dp.pd_id
    WHERE dp.product_id = p_product_id
      AND p_date BETWEEN pd.start_date AND pd.end_date;
$$;

-- Styckpris för en vara vid en viss tidpunkt (baspris minus rabatt).
CREATE OR REPLACE FUNCTION item_price(p_product_code INT, p_at TIMESTAMP)
RETURNS NUMERIC LANGUAGE sql STABLE AS $$
    SELECT round(ps.base_price * (1 - discount_percent(ps.product_id, p_at::date) / 100), 2)
    FROM product_supplier ps
    WHERE ps.product_code = p_product_code;
$$;

-- Alla varor med leverantör, lager, dagens rabatt och pris.
CREATE OR REPLACE VIEW v_product_catalog AS
SELECT ps.product_code,
       p.product_id,
       p.name                                   AS product_name,
       s.name                                   AS supplier_name,
       ps.base_price,
       ps.quantity,
       discount_percent(p.product_id, current_date) AS discount_percent,
       item_price(ps.product_code, now()::timestamp) AS price
FROM product_supplier ps
JOIN product  p ON p.product_id  = ps.product_id
JOIN supplier s ON s.supplier_id = ps.supplier_id;

-- Rabatthistorik per vara: vilken rabatt, när, hur mycket, slutpris.
CREATE OR REPLACE VIEW v_discount_history AS
SELECT ps.product_code,
       p.name        AS product_name,
       s.name        AS supplier_name,
       d.code        AS discount_code,
       d.reason,
       pd.percent,
       pd.start_date,
       pd.end_date,
       ps.base_price,
       round(ps.base_price * (1 - pd.percent / 100), 2) AS final_price
FROM discounted_product dp
JOIN product_discount pd ON pd.pd_id       = dp.pd_id
JOIN discount         d  ON d.discount_id  = pd.discount_id
JOIN product          p  ON p.product_id   = dp.product_id
JOIN product_supplier ps ON ps.product_id  = p.product_id
JOIN supplier         s  ON s.supplier_id  = ps.supplier_id;

-- Orderrader med pris räknat vid ordertidpunkten
CREATE OR REPLACE VIEW v_order_item_price AS
SELECT oi.order_id,
       o.customer_id,
       oi.product_code,
       p.name  AS product_name,
       s.name  AS supplier_name,
       oi.amount,
       ps.base_price,
       discount_percent(ps.product_id, o.order_time::date) AS discount_percent,
       item_price(oi.product_code, o.order_time)           AS unit_price,
       item_price(oi.product_code, o.order_time) * oi.amount AS line_total
FROM order_item oi
JOIN customer_order   o  ON o.order_id      = oi.order_id
JOIN product_supplier ps ON ps.product_code = oi.product_code
JOIN product          p  ON p.product_id    = ps.product_id
JOIN supplier         s  ON s.supplier_id   = ps.supplier_id;

-- Total per order.
CREATE OR REPLACE VIEW v_order_total AS
SELECT o.order_id, o.customer_id, o.order_time, o.status,
       COALESCE(SUM(v.line_total), 0) AS total
FROM customer_order o
LEFT JOIN v_order_item_price v ON v.order_id = o.order_id
GROUP BY o.order_id;

-- Mest beställda produkttyp per månad
CREATE OR REPLACE VIEW v_top_product_per_month AS
WITH per_month AS (
    SELECT date_part('year',  o.order_time)::int AS year,
           date_part('month', o.order_time)::int AS month,
           ps.product_id,
           SUM(oi.amount) AS total_amount
    FROM order_item oi
    JOIN customer_order   o  ON o.order_id      = oi.order_id
    JOIN product_supplier ps ON ps.product_code = oi.product_code
    GROUP BY 1, 2, 3
), ranked AS (
    SELECT *, rank() OVER (PARTITION BY year, month ORDER BY total_amount DESC) AS rnk
    FROM per_month
)
SELECT r.year, r.month, r.product_id, p.name AS product_name, r.total_amount
FROM ranked r
JOIN product p ON p.product_id = r.product_id
WHERE r.rnk = 1
ORDER BY r.year, r.month, p.name;

-- Trigger: kontrollerar och drar av lagret vid köp, lägger tillbaka när en order tas bort
CREATE OR REPLACE FUNCTION trg_order_item_stock()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    v_qty INT;
BEGIN
    IF TG_OP = 'DELETE' THEN
        UPDATE product_supplier SET quantity = quantity + OLD.amount
        WHERE product_code = OLD.product_code;
        RETURN OLD;
    END IF;

    SELECT quantity INTO v_qty FROM product_supplier
    WHERE product_code = NEW.product_code
    FOR UPDATE;

    IF v_qty IS NULL THEN
        RAISE EXCEPTION 'Varan med kod % finns inte', NEW.product_code;
    END IF;
    IF NEW.amount > v_qty THEN
        RAISE EXCEPTION 'Endast % st i lager av vara %', v_qty, NEW.product_code;
    END IF;

    UPDATE product_supplier SET quantity = quantity - NEW.amount
    WHERE product_code = NEW.product_code;
    RETURN NEW;
END;
$$;

CREATE TRIGGER order_item_stock
BEFORE INSERT OR DELETE ON order_item
FOR EACH ROW EXECUTE FUNCTION trg_order_item_stock();

-- Trigger: en bekräftad order kan varken ändras eller tas bort
CREATE OR REPLACE FUNCTION trg_protect_confirmed_order()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.status = 'confirmed' THEN
        RAISE EXCEPTION 'Order % är bekräftad och kan inte ändras eller tas bort', OLD.order_id;
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER protect_confirmed_order
BEFORE UPDATE OR DELETE ON customer_order
FOR EACH ROW EXECUTE FUNCTION trg_protect_confirmed_order();
