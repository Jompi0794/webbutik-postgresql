CREATE SCHEMA IF NOT EXISTS onlineshop;

DROP TABLE IF EXISTS order_item, customer_order, discounted_product,
    product_discount, discount, product_supplier, product, supplier,
    customer, admin, app_user CASCADE;

CREATE TABLE app_user (
    user_id       SERIAL PRIMARY KEY,
    email         VARCHAR(100) NOT NULL UNIQUE
                  CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
    password_hash CHAR(64)     NOT NULL,
    salt          VARCHAR(32)  NOT NULL,
    role          VARCHAR(10)  NOT NULL CHECK (role IN ('admin', 'customer'))
);

CREATE TABLE admin (
    admin_id SERIAL PRIMARY KEY,
    user_id  INT NOT NULL UNIQUE REFERENCES app_user (user_id) ON DELETE CASCADE
);

CREATE TABLE customer (
    customer_id  SERIAL PRIMARY KEY,
    user_id      INT          NOT NULL UNIQUE REFERENCES app_user (user_id) ON DELETE CASCADE,
    f_name       VARCHAR(50)  NOT NULL CHECK (length(trim(f_name)) > 0),
    l_name       VARCHAR(50)  NOT NULL CHECK (length(trim(l_name)) > 0),
    address      VARCHAR(100) NOT NULL CHECK (length(trim(address)) > 0),
    city         VARCHAR(50)  NOT NULL CHECK (length(trim(city)) > 0),
    country      VARCHAR(50)  NOT NULL CHECK (length(trim(country)) > 0),
    phone_number VARCHAR(20)  NOT NULL CHECK (phone_number ~ '^\+?[0-9 -]{5,20}$')
);

CREATE TABLE supplier (
    supplier_id  SERIAL PRIMARY KEY,
    name         VARCHAR(100) NOT NULL UNIQUE CHECK (length(trim(name)) > 0),
    phone_number VARCHAR(20)  NOT NULL CHECK (phone_number ~ '^\+?[0-9 -]{5,20}$'),
    address      VARCHAR(150) NOT NULL CHECK (length(trim(address)) > 0)
);

CREATE TABLE product (
    product_id SERIAL PRIMARY KEY,
    name       VARCHAR(100) NOT NULL UNIQUE CHECK (length(trim(name)) > 0)
);

CREATE TABLE product_supplier (
    product_code INT           PRIMARY KEY CHECK (product_code > 0),
    product_id   INT           NOT NULL REFERENCES product (product_id),
    supplier_id  INT           NOT NULL REFERENCES supplier (supplier_id),
    base_price   NUMERIC(10,2) NOT NULL CHECK (base_price >= 0),
    quantity     INT           NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    UNIQUE (product_id, supplier_id)
);

CREATE TABLE discount (
    discount_id SERIAL PRIMARY KEY,
    code        VARCHAR(30)  NOT NULL UNIQUE CHECK (length(trim(code)) > 0),
    reason      VARCHAR(200) NOT NULL CHECK (length(trim(reason)) > 0)
);

CREATE TABLE product_discount (
    pd_id       SERIAL PRIMARY KEY,
    discount_id INT          NOT NULL REFERENCES discount (discount_id),
    percent     NUMERIC(5,2) NOT NULL CHECK (percent > 0 AND percent <= 100),
    start_date  DATE         NOT NULL,
    end_date    DATE         NOT NULL,
    CHECK (end_date >= start_date)
);

CREATE TABLE discounted_product (
    pd_id      INT NOT NULL REFERENCES product_discount (pd_id) ON DELETE CASCADE,
    product_id INT NOT NULL REFERENCES product (product_id),
    PRIMARY KEY (pd_id, product_id)
);

CREATE TABLE customer_order (
    order_id    SERIAL      PRIMARY KEY,
    customer_id INT         NOT NULL REFERENCES customer (customer_id),
    order_time  TIMESTAMP   NOT NULL DEFAULT now(),
    status      VARCHAR(10) NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'confirmed'))
);

CREATE TABLE order_item (
    order_id     INT NOT NULL REFERENCES customer_order (order_id) ON DELETE CASCADE,
    product_code INT NOT NULL REFERENCES product_supplier (product_code) ON DELETE RESTRICT,
    amount       INT NOT NULL CHECK (amount > 0),
    PRIMARY KEY (order_id, product_code)
);

CREATE INDEX idx_customer_order_status   ON customer_order (status);
CREATE INDEX idx_customer_order_customer ON customer_order (customer_id);
CREATE INDEX idx_order_item_product_code ON order_item (product_code);
CREATE INDEX idx_product_lower_name      ON product (lower(name));
CREATE INDEX idx_discounted_product_pid  ON discounted_product (product_id);
