import express from 'express';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { db } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json());
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

const q = (sql) => db.prepare(sql);
const tokens = new Map(); // token -> userId

function auth(req, res, next) {
  const t = (req.headers.authorization || '').replace('Bearer ', '');
  const uid = tokens.get(t);
  if (!uid) return res.status(401).json({ error: 'unauthorized' });
  req.userId = uid;
  next();
}

// --- auth ---
app.post('/api/signup', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'username + password required' });
  try {
    const info = q('INSERT INTO users (username, password) VALUES (?, ?)').run(username, password);
    const token = crypto.randomBytes(16).toString('hex');
    tokens.set(token, info.lastInsertRowid);
    res.json({ token, user: { id: info.lastInsertRowid, username } });
  } catch {
    res.status(409).json({ error: 'username taken' });
  }
});

app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  const u = q('SELECT * FROM users WHERE username = ?').get(username);
  if (!u || u.password !== password) return res.status(401).json({ error: 'bad credentials' });
  const token = crypto.randomBytes(16).toString('hex');
  tokens.set(token, u.id);
  res.json({ token, user: { id: u.id, username: u.username } });
});

// --- products ---
app.get('/api/products', (req, res) => {
  res.json(q('SELECT * FROM products ORDER BY id').all());
});

app.get('/api/products/:id', (req, res) => {
  const p = q('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!p) return res.status(404).json({ error: 'not found' });
  res.json(p);
});

// --- cart (server-side, per user) ---
function cartFor(userId) {
  const items = q(`
    SELECT c.product_id, c.qty, p.name, p.price, p.image, p.stock,
           (c.qty * p.price) AS line_total
    FROM cart_items c JOIN products p ON p.id = c.product_id
    WHERE c.user_id = ? ORDER BY p.id`).all(userId);
  const total = items.reduce((s, i) => s + i.line_total, 0);
  return { items, total: Math.round(total * 100) / 100 };
}

app.get('/api/cart', auth, (req, res) => res.json(cartFor(req.userId)));

// add to cart (or set qty). qty<=0 removes.
app.post('/api/cart', auth, (req, res) => {
  const product_id = Number(req.body.product_id);
  const qty = Number(req.body.qty ?? 1);
  const p = q('SELECT * FROM products WHERE id = ?').get(product_id);
  if (!p) return res.status(404).json({ error: 'product not found' });
  const existing = q('SELECT qty FROM cart_items WHERE user_id = ? AND product_id = ?').get(req.userId, product_id);
  const newQty = (req.body.set ? 0 : (existing?.qty || 0)) + qty;
  if (newQty <= 0) {
    q('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(req.userId, product_id);
  } else if (newQty > p.stock) {
    return res.status(400).json({ error: `only ${p.stock} in stock` });
  } else if (existing) {
    q('UPDATE cart_items SET qty = ? WHERE user_id = ? AND product_id = ?').run(newQty, req.userId, product_id);
  } else {
    q('INSERT INTO cart_items (user_id, product_id, qty) VALUES (?, ?, ?)').run(req.userId, product_id, newQty);
  }
  res.json(cartFor(req.userId));
});

app.delete('/api/cart/:productId', auth, (req, res) => {
  q('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(req.userId, req.params.productId);
  res.json(cartFor(req.userId));
});

// --- checkout / order processing ---
app.post('/api/checkout', auth, (req, res) => {
  const cart = cartFor(req.userId);
  if (cart.items.length === 0) return res.status(400).json({ error: 'cart is empty' });

  // verify stock before charging
  for (const it of cart.items) {
    if (it.qty > it.stock) return res.status(409).json({ error: `"${it.name}" out of stock` });
  }

  const tx = db.prepare; // shorthand
  db.exec('BEGIN');
  try {
    const order = q('INSERT INTO orders (user_id, total) VALUES (?, ?)').run(req.userId, cart.total);
    const oid = order.lastInsertRowid;
    const insItem = q('INSERT INTO order_items (order_id, product_id, name, price, qty) VALUES (?,?,?,?,?)');
    const dec = q('UPDATE products SET stock = stock - ? WHERE id = ?');
    for (const it of cart.items) {
      insItem.run(oid, it.product_id, it.name, it.price, it.qty);
      dec.run(it.qty, it.product_id);
    }
    q('DELETE FROM cart_items WHERE user_id = ?').run(req.userId);
    db.exec('COMMIT');
    res.json({ order_id: oid, total: cart.total, status: 'paid' });
  } catch (e) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: 'checkout failed' });
  }
});

// --- order history ---
app.get('/api/orders', auth, (req, res) => {
  const orders = q('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC').all(req.userId);
  for (const o of orders) {
    o.items = q('SELECT name, price, qty FROM order_items WHERE order_id = ?').all(o.id);
  }
  res.json(orders);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Shop on http://localhost:${PORT}`));
