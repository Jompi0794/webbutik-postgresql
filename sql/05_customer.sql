-- Söker varor på kod, namn, leverantör och pris (NULL = används inte)
CREATE OR REPLACE FUNCTION search_products(
    p_code      INT,
    p_name      TEXT,
    p_supplier  TEXT,
    p_min_price NUMERIC,
    p_max_price NUMERIC)
RETURNS SETOF v_product_catalog LANGUAGE sql STABLE AS $$
    SELECT *
    FROM v_product_catalog
    WHERE (p_code      IS NULL OR product_code  = p_code)
      AND (p_name      IS NULL OR product_name  ILIKE '%' || p_name || '%')
      AND (p_supplier  IS NULL OR supplier_name ILIKE '%' || p_supplier || '%')
      AND (p_min_price IS NULL OR price >= p_min_price)
      AND (p_max_price IS NULL OR price <= p_max_price)
    ORDER BY product_code;
$$;

-- Varor med rabatt idag, med rabattkoder och sista giltighetsdag
CREATE OR REPLACE VIEW v_discounted_today AS
SELECT c.product_code,
       c.product_name,
       c.supplier_name,
       c.base_price,
       c.discount_percent,
       c.price,
       c.quantity,
       string_agg(d.code, ', ' ORDER BY d.code) AS discount_codes,
       max(pd.end_date)                         AS discount_ends
FROM v_product_catalog c
JOIN discounted_product dp ON dp.product_id = c.product_id
JOIN product_discount   pd ON pd.pd_id      = dp.pd_id
JOIN discount           d  ON d.discount_id = pd.discount_id
WHERE current_date BETWEEN pd.start_date AND pd.end_date
GROUP BY c.product_code, c.product_name, c.supplier_name, c.base_price,
         c.discount_percent, c.price, c.quantity;
