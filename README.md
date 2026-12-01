# Crypto Site Backend

Node.js/Express backend for the crypto site, with Supabase (Postgres) persistence and Brevo transactional email (via `fetch`).

## Features

- **Support message** — `POST /api/contact` validates + sanitizes input, saves to the `contact_messages` table, and emails `CONTACT_EMAIL` via Brevo with `replyTo` set to the customer.
- **User registration & email verification** — `POST /api/auth/register` creates an unverified account (strong password required, bcrypt-hashed) and sends a 6-digit verification code (10-min expiry) via Brevo. `POST /api/auth/verify-code` activates the account. Login is blocked until the account is verified. Registration rate-limited to 5/hour per IP.
- **User login with code** — `POST /api/auth/login` (email + password). If valid, a 6-digit code is sent via Brevo. `POST /api/auth/verify-code` (email + code) validates the code and returns a JWT access+refresh token. `POST /api/auth/resend-code` resends the code with a 60-second cooldown. Login flow is limited to 10 attempts per 15 minutes.
- **Security** — helmet, CORS limited to `FRONTEND_URL`, `express-rate-limit` on login/OTP/register routes, contact rate limit (5/hour/IP), account lockout after 5 failed logins (15 min).

## Setup

```bash
npm install
cp .env.example .env   # fill in the values
npm start
```

## Environment variables

| Variable | Description |
| --- | --- |
| `PORT` | HTTP port (default 3000) |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (server-side only) |
| `JWT_SECRET` | Secret for signing JWTs |
| `BREVO_API_KEY` | Brevo API key (sent as `api-key` header) |
| `BREVO_SENDER_EMAIL` | Verified sender email in Brevo |
| `BREVO_SENDER_NAME` | Sender display name |
| `CONTACT_EMAIL` | Where contact messages are sent |
| `FRONTEND_URL` | Allowed CORS origin (the frontend URL) |

## Endpoints

### Contact
- `POST /api/contact` — body `{ name, email, subject, message }`

### Auth
- `POST /api/auth/register` — `{ name, email, password }` (strong password: ≥8 chars, letter + number) → `{ success, message }`
- `POST /api/auth/login` — `{ email, password }` → `{ success, message: "Code sent" }` (blocked until email verified)
- `POST /api/auth/verify-code` — `{ email, code }` → `{ success, accessToken, refreshToken, user }`
- `POST /api/auth/resend-code` — `{ email }` (60s cooldown) → `{ success, message }`

### Legacy currency converter (unchanged)
- `GET /currencies`, `GET /convert?from=USD&to=EUR&amount=100`, `GET /health`

## Deploying to Render

1. Push this folder to its own GitHub repository.
2. In Render, create a new **Web Service**, connect the repo, runtime `Node`, build `npm install`, start `npm start`.
3. Add the required environment variables in the Render dashboard (or use `render.yaml`):
   - `SUPABASE_URL` — Supabase project URL
   - `SUPABASE_SERVICE_ROLE_KEY` — Supabase service role key (server-side only)
   - `JWT_SECRET` — generate with `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"` (Render can auto-generate this)
    - `BREVO_API_KEY` — Brevo API key
    - `BREVO_SENDER_EMAIL` — verified sender email in Brevo
    - `CONTACT_EMAIL` — where contact-form messages are emailed
   - `FRONTEND_URL` — allowed CORS origin (the frontend URL)
   - `PORT` — Render sets this automatically
4. Run the Supabase SQL migrations (`supabase/migrations/*.sql`) in the Supabase SQL editor before deploying.
5. Deploy and use the public URL as the frontend `API_BASE_URL`.
