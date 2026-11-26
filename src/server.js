require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');
const axios = require('axios');

const { loadEnv } = require('./config/env');
const { connectDB } = require('./config/db');
const apiRoutes = require('./routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { asyncHandler, ApiError } = require('./utils/errors');

const env = loadEnv();

const app = express();

app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: env.frontendUrl }));
app.use(express.json({ limit: '16kb' }));

app.get('/', asyncHandler(async (req, res) => {
  res.json({ status: 'ok', message: 'Crypto site API' });
}));

app.get('/health', asyncHandler(async (req, res) => {
  res.json({ status: 'ok' });
}));

const CACHE_MS = 60 * 60 * 1000;
const RATES_BASE = process.env.RATES_BASE_URL || 'https://open.er-api.com/v6/latest';
const cache = {};

function currencyName(code) {
  try {
    return new Intl.DisplayNames(['en'], { type: 'currency' }).of(code) || code;
  } catch {
    return code;
  }
}

async function getRates(base) {
  const hit = cache[base];
  if (hit && Date.now() - hit.time < CACHE_MS) return hit.data;
  const response = await axios.get(`${RATES_BASE}/${base}`);
  if (response.data.result !== 'success') throw new ApiError(502, 'Rates unavailable');
  cache[base] = { time: Date.now(), data: response.data };
  return response.data;
}

app.get('/currencies', asyncHandler(async (req, res) => {
  const data = await getRates('USD');
  const list = {};
  Object.keys(data.rates).sort().forEach((code) => { list[code] = currencyName(code); });
  res.json(list);
}));

app.get('/convert', asyncHandler(async (req, res) => {
  const from = (req.query.from || '').toUpperCase();
  const to = (req.query.to || '').toUpperCase();
  const amount = parseFloat(req.query.amount);
  if (!from || !to || Number.isNaN(amount)) throw new ApiError(400, 'from, to, and amount are required');
  const data = await getRates(from);
  const rate = data.rates[to];
  if (!rate) throw new ApiError(400, 'Unsupported currency');
  res.json({ from, to, amount, rate, result: amount * rate, date: data.time_last_update_utc });
}));

app.use('/api', apiRoutes);

app.use(notFound);
app.use(errorHandler);

async function start() {
  try {
    await connectDB();
  } catch (e) {
    console.error('Failed to connect to MongoDB:', e.message);
    process.exit(1);
  }
  app.listen(env.port, () => {
    console.log(`Server running on port ${env.port}`);
  });
}

start();

module.exports = app;