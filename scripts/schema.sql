-- Database schema for Stockly Inventory Management
-- Only table structure is defined here. No sample/fictitious data is inserted.
-- This file is idempotent and safe to re-run on existing databases.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Categories table (created before products because products references it)
CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) UNIQUE NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Users and roles. Passwords are stored only as bcrypt hashes.
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'employee' CHECK (role IN ('admin', 'employee')),
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON users (lower(email));

-- Defense in depth: the database rejects any value that is not a bcrypt hash.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'users_password_hash_bcrypt'
      AND conrelid = 'users'::regclass
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT users_password_hash_bcrypt
      CHECK (
        password_hash LIKE '$2a$%'
        OR password_hash LIKE '$2b$%'
        OR password_hash LIKE '$2y$%'
      );
  END IF;
END $$;

-- Server-side sessions. Only a SHA-256 hash of the cookie token is stored.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  user_agent TEXT
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

-- Products table.
-- category_id is the only category field: products point to categories by id.
-- The old text column is migrated below and removed, so category names are
-- never duplicated inside products.
CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  sku VARCHAR(50) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  price DECIMAL(10,2) NOT NULL DEFAULT 0,
  cost DECIMAL(10,2),
  stock INTEGER NOT NULL DEFAULT 0,
  min_stock INTEGER NOT NULL DEFAULT 8,
  icon VARCHAR(100) NOT NULL DEFAULT 'Package',
  tone VARCHAR(50) NOT NULL DEFAULT 'violet',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- This view referenced the old text column, so it must be dropped before the
-- migration removes that column. It is recreated at the end of this file.
DROP VIEW IF EXISTS product_summary;

-- Migration for databases created before category_id existed.
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL;

-- Move any remaining category names from the legacy text column into the
-- catalog, link the products and then remove the duplicated text column.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'products'
      AND column_name = 'category'
  ) THEN
    INSERT INTO categories (name)
    SELECT DISTINCT ON (lower(btrim(category))) btrim(category)
    FROM products
    WHERE category IS NOT NULL
      AND btrim(category) <> ''
    ORDER BY lower(btrim(category)), btrim(category)
    ON CONFLICT DO NOTHING;

    UPDATE products p
    SET category_id = c.id
    FROM categories c
    WHERE p.category_id IS NULL
      AND p.category IS NOT NULL
      AND lower(btrim(p.category)) = lower(c.name);

    ALTER TABLE products DROP COLUMN category;
  END IF;
END $$;

-- Merge case-insensitive duplicate categories into the row with the most
-- products (ties keep the lowest id). Safe to run on every deploy.
DO $$
DECLARE
  grp RECORD;
  keep_id INTEGER;
BEGIN
  FOR grp IN
    SELECT lower(name) AS name_key
    FROM categories
    GROUP BY lower(name)
    HAVING COUNT(*) > 1
  LOOP
    SELECT c.id
    INTO keep_id
    FROM categories c
    LEFT JOIN products p ON p.category_id = c.id
    WHERE lower(c.name) = grp.name_key
    GROUP BY c.id
    ORDER BY COUNT(p.id) DESC, c.id ASC
    LIMIT 1;

    UPDATE products
    SET category_id = keep_id
    WHERE category_id IN (
      SELECT c.id
      FROM categories c
      WHERE lower(c.name) = grp.name_key AND c.id <> keep_id
    );

    DELETE FROM categories c
    WHERE lower(c.name) = grp.name_key AND c.id <> keep_id;
  END LOOP;
END $$;

-- Prevent future case-insensitive duplicates at the database level.
CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_name_lower ON categories (lower(name));

CREATE INDEX IF NOT EXISTS idx_products_sku ON products(sku);
CREATE INDEX IF NOT EXISTS idx_products_category_id ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_stock ON products(stock);
CREATE INDEX IF NOT EXISTS idx_products_category_id_stock ON products(category_id, stock);

-- Remove indexes from the old text column if they survived the migration.
DROP INDEX IF EXISTS idx_products_category;
DROP INDEX IF EXISTS idx_products_category_stock;

-- Movements table
CREATE TABLE IF NOT EXISTS movements (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
  type VARCHAR(10) CHECK (type IN ('in', 'out')) NOT NULL,
  quantity INTEGER NOT NULL,
  date TIMESTAMP NOT NULL,
  reason VARCHAR(255),
  supplier VARCHAR(255),
  reference VARCHAR(255),
  responsible VARCHAR(100),
  notes TEXT,
  previous_stock INTEGER NOT NULL,
  resulting_stock INTEGER NOT NULL,
  source VARCHAR(50) DEFAULT 'manual',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_movements_product_id ON movements(product_id);
CREATE INDEX IF NOT EXISTS idx_movements_type ON movements(type);
CREATE INDEX IF NOT EXISTS idx_movements_date ON movements(date);
CREATE INDEX IF NOT EXISTS idx_movements_created_at ON movements(created_at);
CREATE INDEX IF NOT EXISTS idx_movements_product_date ON movements(product_id, date);

-- Settings table
CREATE TABLE IF NOT EXISTS settings (
  id SERIAL PRIMARY KEY,
  business_name VARCHAR(255) NOT NULL DEFAULT 'Stockly',
  business_type VARCHAR(100) NOT NULL DEFAULT 'Tecnología y electrónica',
  timezone VARCHAR(100) NOT NULL DEFAULT 'Ciudad de México',
  default_minimum VARCHAR(10) NOT NULL DEFAULT '8',
  show_out_of_stock BOOLEAN NOT NULL DEFAULT true,
  low_stock_alerts BOOLEAN NOT NULL DEFAULT true,
  weekly_summary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Reporting views
CREATE VIEW product_summary AS
SELECT
  p.id, p.sku, p.name, p.description,
  p.price, p.cost, p.stock, p.min_stock, p.icon, p.tone,
  p.created_at, p.updated_at, c.name as category_name, p.category_id
FROM products p
LEFT JOIN categories c ON p.category_id = c.id;

CREATE OR REPLACE VIEW category_summary AS
SELECT
  c.id, c.name,
  COUNT(p.id) as product_count,
  COALESCE(SUM(p.stock), 0) as total_units,
  COALESCE(SUM(p.price * p.stock), 0) as total_value
FROM categories c
LEFT JOIN products p ON p.category_id = c.id
GROUP BY c.id, c.name;

CREATE OR REPLACE VIEW movement_summary AS
SELECT
  m.id, m.product_id, m.type, m.quantity, m.date, m.reason,
  m.supplier, m.reference, m.responsible, m.notes,
  m.previous_stock, m.resulting_stock, m.source, m.created_at,
  p.name as product_name, p.sku as product_sku
FROM movements m
JOIN products p ON m.product_id = p.id;
