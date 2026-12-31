-- Obekräftade ordrar med kund och total
CREATE OR REPLACE VIEW v_pending_orders AS
SELECT o.order_id,
       o.order_time,
       c.f_name || ' ' || c.l_name AS customer_name,
       u.email,
       (SELECT COALESCE(SUM(oi.amount), 0) FROM order_item oi
        WHERE oi.order_id = o.order_id)          AS item_count,
       t.total
FROM customer_order o
JOIN customer      c ON c.customer_id = o.customer_id
JOIN app_user      u ON u.user_id     = c.user_id
JOIN v_order_total t ON t.order_id    = o.order_id
WHERE o.status = 'pending';
