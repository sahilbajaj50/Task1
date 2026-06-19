# Task 1 — Simple E-commerce Store

Product listings, product details, shopping cart, checkout/order processing, user registration + login. Express.js backend, SQLite (`node:sqlite`), vanilla HTML/CSS/JS frontend.

## Run
```bash
cd "task 1"
npm install
npm start          # http://localhost:3000  (PORT env to change)
```
8 products are auto-seeded on first run. Browse without login; cart + checkout require an account.

## Features
- **Products:** grid + per-product detail (price, stock, description)
- **Cart:** server-side per user — add, change qty, remove; stock-limited
- **Checkout:** atomic order processing — creates order, snapshots item prices, decrements stock, clears cart (DB transaction with rollback)
- **Orders:** per-user order history
- **Auth:** signup/login → bearer token
- **Guards:** overstock rejected, empty-cart checkout rejected, cart endpoints `401` without auth

## Stack
- **Backend:** Express.js (`server.js`)
- **DB:** SQLite via `node:sqlite` (`db.js`, file `shop.db`) — tables: `users, products, cart_items, orders, order_items`
- **Frontend:** single-page `index.html` (grid + detail/cart/orders modals)

## Key API
| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/signup` · `/api/login` | – | auth |
| GET | `/api/products` | – | list |
| GET | `/api/products/:id` | – | one product |
| GET | `/api/cart` | ✓ | current cart + total |
| POST | `/api/cart` | ✓ | add/update qty (`set:true` to overwrite) |
| DELETE | `/api/cart/:productId` | ✓ | remove line |
| POST | `/api/checkout` | ✓ | place order, decrement stock |
| GET | `/api/orders` | ✓ | order history |

## Notes
Demo only: passwords plain, tokens in-memory, fake "paid" status (no real payment). Not production.
