const express = require('express');
const cors = require('cors');
const axios = require('axios');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const RATES_URL = process.env.RATES_BASE_URL || 'https://open.er-api.com/v6/latest';
const CACHE_MS = 60 * 60 * 1000; // 1 hour

app.use(cors());
app.use(express.json());

const cache = {};

async function getRates(base) {
  const hit = cache[base];
  if (hit && Date.now() - hit.time < CACHE_MS) return hit.data;
  const response = await axios.get(`${RATES_URL}/${base}`);
  if (response.data.result !== 'success') throw new Error('Rates unavailable');
  cache[base] = { time: Date.now(), data: response.data };
  return response.data;
}

function currencyName(code) {
  try {
    return new Intl.DisplayNames(['en'], { type: 'currency' }).of(code) || code;
  } catch {
    return code;
  }
}

app.get('/', (req, res) => {
  res.json({ status: 'ok', message: 'Currency converter API is running' });
});

app.get('/currencies', async (req, res) => {
  try {
    const data = await getRates('USD');
    const list = {};
    Object.keys(data.rates).sort().forEach((code) => {
      list[code] = currencyName(code);
    });
    res.json(list);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch currencies' });
  }
});

app.get('/convert', async (req, res) => {
  const from = (req.query.from || '').toUpperCase();
  const to = (req.query.to || '').toUpperCase();
  const amount = parseFloat(req.query.amount);
  if (!from || !to || Number.isNaN(amount)) {
    return res.status(400).json({ error: 'from, to, and amount are required' });
  }
  try {
    const data = await getRates(from);
    const rate = data.rates[to];
    if (!rate) return res.status(400).json({ error: 'Unsupported currency' });
    res.json({ from, to, amount, rate, result: amount * rate, date: data.time_last_update_utc });
  } catch (error) {
    res.status(500).json({ error: 'Conversion failed' });
  }
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.listen(PORT, () => {
  console.log(`Currency converter backend running on port ${PORT}`);
});