WITH s AS (SELECT md5(random()::text) AS salt),
     u AS (
        INSERT INTO app_user (email, password_hash, salt, role)
        SELECT 'admin@shop.se', hash_password('admin123', s.salt), s.salt, 'admin' FROM s
        RETURNING user_id)
INSERT INTO admin (user_id) SELECT user_id FROM u;

SELECT register_customer('anna@mail.se', 'anna123', 'Anna', 'Andersson',
                         'Den stora gatan', 'Malmö', 'Sverige', '0701234567');
SELECT register_customer('erik@mail.se', 'erik123', 'Erik', 'Eriksson',
                         'Den lilla gatan', 'Lund', 'Sverige', '0707654321');

INSERT INTO supplier (name, phone_number, address) VALUES
    ('Dimmes brygge', '0123456789', 'Casa D, 445 67 Makedonien'),
    ('Rydinge gård',  '0987654321', 'GBGs fina kvarter, 111 33 Norge'),
    ('Polish gold',   '090-123456', 'Fabrichni miwchni, 768 96 Polen');

INSERT INTO product (name) VALUES
    ('IPA'), ('ALE'), ('Julöl'), ('Sangria'), ('Vittvin'), ('Rödvin'), ('Vodka');

INSERT INTO product_supplier (product_code, product_id, supplier_id, base_price, quantity) VALUES
    (1, 1, 1,  20.00, 200),
    (2, 2, 1,  25.00, 110),
    (3, 3, 1,  30.00,   6),
    (4, 4, 2,  75.00,  20),
    (5, 5, 2, 100.00,  30),
    (6, 6, 2, 125.00,  50),
    (7, 7, 3, 200.00,   5),
    (8, 1, 3,   5.00, 120);

INSERT INTO discount (code, reason) VALUES
    ('JUL',     'Julrea'),
    ('JANUARI', 'Januarirea'),
    ('LAGER',   'Lagerrensning');

INSERT INTO product_discount (discount_id, percent, start_date, end_date) VALUES
    (1, 20, '2025-12-10', '2025-12-24'),
    (2, 10, '2026-01-01', '2026-01-15'),
    (3, 15, current_date - 7, current_date + 7),
    (1, 25, current_date - 2, current_date + 10);

INSERT INTO discounted_product (pd_id, product_id) VALUES
    (1, 2), (1, 4), (1, 5),
    (2, 3), (2, 4),
    (3, 3), (3, 4),
    (4, 4);

INSERT INTO customer_order (customer_id, order_time, status) VALUES
    (1, '2025-12-12 10:15', 'confirmed'),
    (2, '2025-12-20 18:40', 'confirmed'),
    (1, '2026-01-05 09:00', 'confirmed'),
    (2, '2026-01-10 14:30', 'confirmed'),
    (1, now() - interval '1 day', 'pending'),
    (2, now() - interval '2 hours', 'pending');

INSERT INTO order_item (order_id, product_code, amount) VALUES
    (1, 5, 3), (1, 4, 2),
    (2, 5, 2), (2, 2, 1),
    (3, 3, 4), (3, 5, 6),
    (4, 5, 4), (4, 6, 2),
    (5, 1, 1), (5, 4, 5),
    (6, 3, 2);
