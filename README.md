# Prisma Server — REST API

![Node](https://img.shields.io/badge/Node.js-24-green) ![Express](https://img.shields.io/badge/Express-5-gray) ![Prisma](https://img.shields.io/badge/Prisma-7-blue) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169e1) ![TypeScript](https://img.shields.io/badge/TypeScript-6.0-blue) ![License](https://img.shields.io/badge/license-ISC-yellow)

A production-style **Express + Prisma + PostgreSQL** REST API for a marketplace application with **users**, **categories**, **products**, and **reviews** — complete with JWT authentication (HTTP-only cookies), role-based access control, and soft-deletes.

> 🌍 **Live deployment:** [https://prisma-server-psi.vercel.app/](https://prisma-server-psi.vercel.app/)

---

## 🔐 Demo Admin Login

| Field      | Value            |
| ---------- | ---------------- |
| **Email**  | `admin@admin.com` |
| **Password** | `Admin1234`     |

---

## 📦 Tech Stack

| Layer      | Technology                                                    |
| ---------- | ------------------------------------------------------------- |
| **Runtime**| Node.js 24                                                    |
| **Framework**| Express 5                                                    |
| **Database**| PostgreSQL 16                                                 |
| **ORM**     | Prisma 7 (`prisma-client` generator + `@prisma/adapter-pg` driver adapter) |
| **Language**| TypeScript 6.0 (run directly via `tsx`)                       |
| **Auth**    | JSON Web Token (JWT) — stored in an HTTP-only cookie           |
| **Hosting** | Vercel (serverless)                                           |

---

## ✨ Features

- ✅ **JWT authentication** via HTTP-only, `sameSite=lax` cookies
- ✅ **Role-based access control** — `USER` vs `ADMIN`
- ✅ **Ownership checks** — users can only modify their own content (admins override)
- ✅ **Soft deletes** (`isDeleted`) everywhere — no destructive deletes
- ✅ **Review restore** — deleting a review and re-adding it to the same product restores the original row
- ✅ **Unique review guard** — one active review per (user, product) pair
- ✅ **Validation** — required fields, email/password rules, rating bounds (1–5), decimal prices
- ✅ **Query filters** — by `categoryId`, `status`, `productId`, `userId`
- ✅ **Prisma 7 driver adapter** (`@prisma/adapter-pg`) — no binary engine needed

---

## 🚀 Getting Started

### Prerequisites

- Node.js **>= 18** (24 recommended)
- PostgreSQL instance (local, Docker, or a hosted one — e.g. Neon / Prisma Postgres)

### Setup

```bash
# 1. Install dependencies
npm install

# 2. Create the environment file
cp .env.example .env     # then fill in your values (see table below)

# 3. Generate the Prisma client
npm run prisma:generate

# 4. (Optional) Apply migrations / create the schema
npm run prisma:migrate

# 5. Start the API
npm run dev              # development (watch mode)
# or
npm start                # production-style (runs TS directly via tsx)
```

### Verification

```bash
curl http://localhost:5000/
# {"success":true,"message":"API is running"}
```

---

## 🔐 Environment Variables

| Variable         | Required | Description                                                          |
| ---------------- | -------- | -------------------------------------------------------------------- |
| `DATABASE_URL`   | ✅       | PostgreSQL connection string (Prisma pool / connection pool format)  |
| `JWT_SECRET`     | ✅       | Secret used to sign/verify JWT tokens                                |
| `JWT_EXPIRES_IN` | ❌       | Token lifetime (default: `7d`)                                       |
| `PORT`           | ❌       | Server port (default: `5000`)                                        |

> ⚠️ `.env` is git-ignored — never commit secrets. Add a `.env.example` as a template for the team.

---

## 🗄️ Data Model

```
┌─────────┐  1:N   ┌─────────┐   1:N   ┌─────────┐
│  User   │────────│ Product │─────────│ Review  │
│  (role) │        │ (seller)│         │(author) │
└─────────┘        └────┬────┘         └─────────┘
                        │ 1:N
                        ▼
                 ┌─────────────┐
                 │  Category   │
                 └─────────────┘
```

### Entities

#### `User`
| Field       | Type       | Notes                           |
| ----------- | ---------- | ------------------------------- |
| `id`        | String     | cuid, PK                        |
| `name`      | String     | required                        |
| `email`     | String     | unique, normalized to lowercase |
| `password`  | String     | bcrypt hash                     |
| `role`      | `USER \| ADMIN` | default `USER`             |
| `isDeleted` | Boolean    | soft delete flag                |
| `createdAt` / `updatedAt` | DateTime | auto          |

#### `Category`
| Field       | Type       | Notes            |
| ----------- | ---------- | ---------------- |
| `id`        | String     | cuid, PK         |
| `name`      | String     | unique           |
| `isDeleted` | Boolean    | soft delete flag |

#### `Product`
| Field     | Type                           | Notes                       |
| --------- | ------------------------------ | --------------------------- |
| `id`      | String                         | cuid, PK                    |
| `name`    | String                         | required                    |
| `description` | String?                   | optional                    |
| `price`   | Decimal(10,2)                  | non-negative                |
| `image`   | String?                        | optional URL                |
| `status`  | `ACTIVE \| INACTIVE \| ARCHIVED` | default `ACTIVE`          |
| `categoryId` | String                      | FK → Category               |
| `sellerId`   | String                      | FK → User                   |
| `isDeleted`  | Boolean                      | soft delete flag            |

#### `Review`
| Field      | Type                        | Notes                                  |
| ---------- | --------------------------- | -------------------------------------- |
| `id`       | String                      | cuid, PK                               |
| `rating`   | Int                         | 1–5                                    |
| `comment`  | String?                     | optional                               |
| `status`   | `PENDING \| APPROVED \| REJECTED` | default `PENDING`              |
| `userId`   | String                      | FK → User                              |
| `productId`| String                      | FK → Product                           |
| `isDeleted`| Boolean                     | soft delete flag                       |
| `@@unique` | —                           | one active review per (user, product)  |

---

## 📖 API Reference

**Base URL:** `http://localhost:5000/api` (local) · `https://prisma-server-psi.vercel.app/api` (prod)

**Conventions**
- All responses use `{ success, message, data? }`
- `data` is omitted/modified on error responses
- Auth routes require the JWT cookie named `token` (set automatically after login/register)

### 🧍 Users

| Method | Endpoint          | Auth             | Description                         |
| ------ | ----------------- | ---------------- | ----------------------------------- |
| POST   | `/users/register` | Public           | Create account + set auth cookie    |
| POST   | `/users/login`    | Public           | Log in + set auth cookie            |
| POST   | `/users/logout`   | Public           | Clear auth cookie                   |
| GET    | `/users/me`       | Logged in        | Current user (+ their products/reviews) |
| GET    | `/users`          | Logged in        | List users (`?includeDeleted=true` admin-only) |
| GET    | `/users/:id`      | Logged in        | Get a single user                   |
| PATCH  | `/users/:id`      | Owner or Admin   | Update `name` / `email`             |
| DELETE | `/users/:id`      | Owner or Admin   | Soft delete account                 |

#### Request body schema — Users

| Endpoint        | Field      | Type     | Required | Validation / Notes                          |
| --------------- | ---------- | -------- | :------: | ------------------------------------------- |
| **POST** `/users/register` | `name`     | string   | ✅       | trimmed; cannot be empty                    |
|                 | `email`    | string   | ✅       | trimmed + lowercased; must be unique        |
|                 | `password` | string   | ✅       | min **6** characters                        |
| **POST** `/users/login`    | `email`    | string   | ✅       | trimmed + lowercased                        |
|                 | `password` | string   | ✅       | matched against bcrypt hash                 |
| **PATCH** `/users/:id`     | `name`     | string   | ❌       | cannot be empty                             |
|                 | `email`    | string   | ❌       | must be unique; regenerates JWT cookie if changed |

> `GET /users?includeDeleted=true` — query param (admin only). Omit for active users only. Response format for all GETs is the User shape.
> `role` is **never** accepted from the client; it is set server-side.

<details>
<summary><strong>POST /users/register — request & response</strong></summary>

```bash
curl -c cookies.txt -X POST http://localhost:5000/api/users/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Alice","email":"alice@test.dev","password":"secret123"}'
```

```json
{
  "success": true,
  "message": "Signup successful",
  "data": {
    "user": {
      "id": "cmsnh8abc00000gsuhw9emj55l",
      "name": "Alice",
      "email": "alice@test.dev",
      "role": "USER",
      "isDeleted": false,
      "createdAt": "2026-08-10T17:15:51.264Z",
      "updatedAt": "2026-08-10T17:15:51.264Z"
    }
  }
}
```
Errors: `400` missing/invalid fields · `409` email already exists
</details>

<details>
<summary><strong>POST /users/login</strong></summary>

```bash
curl -c cookies.txt -X POST http://localhost:5000/api/users/login \
  -H "Content-Type: application/json" \
  -d '{"email":"alice@test.dev","password":"secret123"}'
```

```json
{
  "success": true,
  "message": "Login successful",
  "data": { "user": { "id": "…", "name": "Alice", "email": "alice@test.dev", "role": "USER" } }
}
```
Errors: `401` invalid credentials
</details>

<details>
<summary><strong>GET /users/me</strong></summary>

```bash
curl -b cookies.txt http://localhost:5000/api/users/me
```
Returns the current user plus their non-deleted `products[]` and `reviews[]`.
Errors: `401` not authenticated · `404` user not found
</details>

<details>
<summary><strong>PATCH /users/:id</strong></summary>

```bash
curl -b cookies.txt -X PATCH http://localhost:5000/api/users/cmsn8… \
  -H "Content-Type: application/json" -d '{"name":"Alice Updated"}'
```
Only `name` and `email` are writable. Role changes are **not** allowed via API. A regenerated JWT cookie is returned when the email changes.
Errors: `403` not owner/admin · `404` user not found · `409` email in use · `400` empty field
</details>

### 🏷️ Categories

| Method | Endpoint              | Auth    | Description                  |
| ------ | --------------------- | ------- | ---------------------------- |
| POST   | `/categories`         | Admin   | Create category              |
| GET    | `/categories`         | Public  | List active categories + products counts |
| GET    | `/categories/:id`     | Public  | Get category + products      |
| PATCH  | `/categories/:id`     | Admin   | Rename category              |
| DELETE | `/categories/:id`     | Admin   | Soft delete                  |

```bash
# Create (admin only)
curl -b cookies.txt -X POST http://localhost:5000/api/categories \
  -H "Content-Type: application/json" -d '{"name":"Electronics"}'

# List (public)
curl http://localhost:5000/api/categories
```
Errors: `403` non-admin · `400` missing name · `409` duplicate name · `404` not found

#### Request body schema — Categories

| Endpoint            | Field  | Type   | Required | Validation / Notes        |
| ------------------- | ------ | ------ | :------: | ------------------------- |
| **POST** `/categories`   | `name` | string | ✅       | trimmed; must be unique   |
| **PATCH** `/categories/:id` | `name` | string | ✅       | trimmed; must be unique   |

### 📦 Products

| Method | Endpoint          | Auth        | Description                         |
| ------ | ----------------- | ----------- | ----------------------------------- |
| POST   | `/products`       | Logged in   | Create product (JWT user = seller)  |
| GET    | `/products`       | Public      | List products (`?categoryId=` `?status=`) |
| GET    | `/products/:id`   | Public      | Get product + active reviews        |
| PATCH  | `/products/:id`   | Owner/Admin | Update product fields               |
| DELETE | `/products/:id`   | Owner/Admin | Soft delete                         |

```bash
# Create — sellerId comes from the JWT, do NOT send it
curl -b cookies.txt -X POST http://localhost:5000/api/products \
  -H "Content-Type: application/json" \
  -d '{"name":"Smartphone","description":"Great phone","price":599.99,"categoryId":"cmsn…","status":"ACTIVE"}'

# List with filters (public)
curl "http://localhost:5000/api/products?categoryId=cmsn…&status=ACTIVE"
```
Errors: `400` missing/invalid fields · `401` not authenticated · `404` category/product not found · `403` not owner/admin

#### Request body schema — Products

| Endpoint              | Field        | Type                            | Required | Validation / Notes                          |
| --------------------- | ------------ | ------------------------------- | :------: | ------------------------------------------- |
| **POST** `/products`      | `name`       | string                          | ✅       | trimmed; cannot be empty                    |
|                       | `description`| string                          | ❌       | optional                                    |
|                       | `price`      | number                          | ✅       | numeric; must not be **negative**           |
|                       | `image`      | string                          | ❌       | optional URL/image ref                      |
|                       | `status`     | `ACTIVE` \| `INACTIVE` \| `ARCHIVED` | ❌   | defaults to `ACTIVE`                        |
|                       | `categoryId` | string                          | ✅       | must reference an existing **active** category |
|                       | `sellerId`   | —                               | ❌       | **never sent** — taken from the JWT         |
| **PATCH** `/products/:id` | `name`       | string                          | ❌       | cannot be empty                             |
|                       | `description`| string                          | ❌       | optional                                    |
|                       | `price`      | number                          | ❌       | numeric; must not be negative               |
|                       | `image`      | string                          | ❌       | optional                                    |
|                       | `status`     | enum (above)                    | ❌       | optional                                    |
|                       | `categoryId` | string                          | ❌       | must reference an existing active category  |

> Query params — `GET /products`: `?categoryId=<id>` optional, `?status=<ACTIVE|INACTIVE|ARCHIVED>` optional.

### ⭐ Reviews

| Method | Endpoint          | Auth        | Description                                |
| ------ | ----------------- | ----------- | ------------------------------------------ |
| POST   | `/reviews`        | Logged in   | Create review (restores a deleted one)     |
| GET    | `/reviews`        | Public      | List reviews (`?productId=` `?userId=` `?status=`) |
| GET    | `/reviews/:id`    | Public      | Get single review                          |
| PATCH  | `/reviews/:id`    | Owner/Admin | Update rating/comment (`status` = admin-only) |
| DELETE | `/reviews/:id`    | Owner/Admin | Soft delete                                |

```bash
# Create (JWT user = author)
curl -b cookies.txt -X POST http://localhost:5000/api/reviews \
  -H "Content-Type: application/json" \
  -d '{"rating":5,"comment":"Excellent!","productId":"cmsn…"}'

# Admin approving a review
curl -b cookies.txt -X PATCH http://localhost:5000/api/reviews/cmsn… \
  -H "Content-Type: application/json" -d '{"status":"APPROVED"}'
```
Errors: `400` rating not 1–5 · `401` not authenticated · `404` user/product not found · `409` already reviewed · `403` not owner/admin (or non-admin changing status)

#### Request body schema — Reviews

| Endpoint              | Field      | Type                          | Required | Validation / Notes                                |
| --------------------- | ---------- | ----------------------------- | :------: | ------------------------------------------------- |
| **POST** `/reviews`       | `rating`   | number                        | ✅       | integer **1–5**                                  |
|                       | `comment`  | string                        | ❌       | optional text                                    |
|                       | `productId`| string                        | ✅       | must reference an existing **active** product     |
|                       | `userId`   | —                             | ❌       | **never sent** — taken from the JWT               |
| **PATCH** `/reviews/:id`  | `rating`   | number                        | ❌       | integer 1–5                                      |
|                       | `comment`  | string                        | ❌       | optional                                         |
|                       | `status`   | `PENDING` \| `APPROVED` \| `REJECTED` | ❌ | **admin only**; ignored for normal users          |

> Query params — `GET /reviews`: `?productId=<id>` optional, `?userId=<id>` optional, `?status=<PENDING|APPROVED|REJECTED>` optional.
> `status` is set to `PENDING` on every create/restore and can only be changed to `APPROVED`/`REJECTED` by an admin.

---

## 🔑 Authentication & Authorization Matrix

| Action                | Public | User (self) | User (others) | Admin |
| --------------------- | :----: | :---------: | :-----------: | :---: |
| Register / Login / Logout | ✅  | —           | —             | —     |
| View users/products/categories/reviews | ✅ | ✅       | ✅            | ✅    |
| Update/delete own user | —      | ✅          | ❌            | ✅    |
| Create product/review  | ❌     | ✅          | —             | ✅    |
| Update/delete product  | ❌     | ✅ (own)    | ❌            | ✅    |
| Create/update/delete category | ❌ | ❌        | ❌            | ✅    |
| Change review status   | ❌     | ❌          | ❌            | ✅    |

---

## 📁 Project Structure

```
prisma-server
├── prisma/
│   └── schema.prisma          # Data model (User, Category, Product, Review)
├── prisma.config.ts           # Prisma 7 CLI config (datasource URL)
├── src/
│   ├── server.ts              # Entry point — boots the Express app
│   ├── app.ts                 # Express app (CORS, JSON, cookies, /api router)
│   ├── generated/prisma/      # Prisma client (generated, git-ignored)
│   ├── lib/
│   │   ├── prisma.ts          # Prisma client + Pg adapter singleton
│   │   └── jwt.ts             # JWT sign / verify (+ payload type)
│   ├── middleware/
│   │   └── auth.ts            # JWT cookie verification middleware
│   ├── routes/
│   │   └── index.ts           # Mounts all service routers under /api
│   └── services/
│       ├── users.ts           # User routes
│       ├── categories.ts      # Category routes
│       ├── products.ts        # Product routes
│       └── reviews.ts         # Review routes
├── tsconfig.json
├── package.json
└── .env                       # secrets (git-ignored)
```

---

## 🛠️ Scripts

| Script              | Command                 | Purpose                              |
| ------------------- | ----------------------- | ------------------------------------ |
| `npm run dev`       | `tsx watch src/server.ts` | Run with hot-reload (development)  |
| `npm start`         | `tsx src/server.ts`       | Run TypeScript directly (production) |
| `npm run build`     | `prisma generate && tsc`  | Generate client + type-check        |
| `npm run prisma:generate` | `prisma generate`    | Regenerate Prisma client            |
| `npm run prisma:migrate`  | `prisma migrate dev` | Create/apply migrations            |
| `npm run prisma:studio`   | `prisma studio`      | Open Prisma Studio (DB GUI)        |

---

## ⚠️ Notes & Troubleshooting

- **Prisma 7 + driver adapters:** the generated client is loaded with the `@prisma/adapter-pg` driver adapter (`src/lib/prisma.ts`) — no binary engine is downloaded. The client generator **outputs to `src/generated/prisma`**, which is git-ignored and regenerated on build.
- **TypeScript version:** `typescript` is pinned to **`~6.0.3`**. TypeScript 7.x is the Go-native compiler and drops the JavaScript Compiler API (`ts.sys`), which breaks Vercel's build pipeline (`Cannot read properties of undefined (reading 'readFile')`). Keep it pinned to 6.x.
- **Running from source:** `npm start` runs the API straight from TypeScript via `tsx`. If you prefer compiled output, run `npm run build` then `node dist/server.js` — note the generated client is ESM-only, so the project must stay in a TS/ESM-compatible runtime.
- **Vercel deploy:** settings are default — the build command is `npm run build` and the start command uses `tsx src/server.ts`. Ensure `DATABASE_URL` and `JWT_SECRET` are set in Vercel project environment variables.
- **Soft delete semantics:** all `DELETE` routes set `isDeleted=true`. Deleted rows are excluded from every query automatically.

---

## 📄 License

ISC