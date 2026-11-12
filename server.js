const express = require('express');
const cors = require('cors');
const axios = require('axios');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const FRANKFURTER_BASE = process.env.FRANKFURTER_BASE_URL || 'https://api.frankfurter.app';

app.use(cors());
app.use(express.json());

app.get('/currencies', async (req, res) => {
  try {
    const response = await axios.get(`${FRANKFURTER_BASE}/currencies`);
    res.json(response.data);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch currencies' });
  }
});

app.get('/convert', async (req, res) => {
  const { from, to, amount } = req.query;
  if (!from || !to || !amount) {
    return res.status(400).json({ error: 'from, to, and amount are required' });
  }
  try {
    const response = await axios.get(`${FRANKFURTER_BASE}/convert`, {
      params: { from, to, amount },
    });
    res.json(response.data);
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
