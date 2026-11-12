# Currency Converter Backend

Node.js/Express API that converts between currencies using the Frankfurter API.

## Endpoints

- `GET /currencies` — list supported currencies
- `GET /convert?from=USD&to=EUR&amount=100` — convert an amount
- `GET /health` — health check

## Local setup

```bash
npm install
cp .env.example .env
npm start
```

## Deploy on Render

1. Push this folder to its own GitHub repository.
2. In Render, create a new **Web Service** and connect the repo.
3. Runtime: `Node`, Build command: `npm install`, Start command: `npm start`.
4. Add env vars from `.env.example` if needed (PORT, FRANKFURTER_BASE_URL).
5. Deploy and note the public URL — use it as the frontend `API_BASE_URL`.
