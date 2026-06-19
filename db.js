// SQLite store using Node built-in node:sqlite (Node 22+).
import { DatabaseSync } from 'node:sqlite';

export const db = new DatabaseSync('shop.db');

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    username  TEXT UNIQUE NOT NULL,
    password  TEXT NOT NULL,          -- plain text: demo only, do NOT ship
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS products (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    description TEXT DEFAULT '',
    price       REAL NOT NULL,         -- in dollars
    image       TEXT DEFAULT '',
    stock       INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS cart_items (
    user_id    INTEGER NOT NULL REFERENCES users(id),
    product_id INTEGER NOT NULL REFERENCES products(id),
    qty        INTEGER NOT NULL,
    PRIMARY KEY (user_id, product_id)
  );

  CREATE TABLE IF NOT EXISTS orders (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id),
    total      REAL NOT NULL,
    status     TEXT NOT NULL DEFAULT 'paid',
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS order_items (
    order_id   INTEGER NOT NULL REFERENCES orders(id),
    product_id INTEGER NOT NULL REFERENCES products(id),
    name       TEXT NOT NULL,          -- snapshot at purchase time
    price      REAL NOT NULL,
    qty        INTEGER NOT NULL
  );
`);

// --- seed products once ---
const count = db.prepare('SELECT COUNT(*) c FROM products').get().c;
if (count === 0) {
  const seed = [
    ['Wireless Headphones', 'Over-ear, noise cancelling, 30h battery.', 129.99, '🎧', 25],
    ['Mechanical Keyboard', 'Hot-swappable switches, RGB, compact 75%.', 89.50, '⌨️', 40],
    ['USB-C Hub', '7-in-1, 4K HDMI, 100W passthrough.', 39.00, '🔌', 60],
    ['Laptop Stand', 'Aluminium, adjustable, foldable.', 27.95, '💻', 35],
    ['Webcam 1080p', 'Auto-focus, dual mics, privacy cover.', 54.00, '📷', 20],
    ['Desk Lamp', 'LED, 3 color modes, USB charging port.', 22.40, '💡', 50],
    ['Ergonomic Mouse', 'Vertical, silent click, 6 buttons.', 33.99, '🖱️', 45],
    ['Monitor Light Bar', 'Asymmetric glare-free, touch dimming.', 49.99, '🖥️', 18],
  ];
  const ins = db.prepare('INSERT INTO products (name, description, price, image, stock) VALUES (?,?,?,?,?)');
  for (const s of seed) ins.run(...s);
}
