const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const incidents = require('./routes/incidents');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();
app.set('trust proxy', 1);
const isTest = process.env.NODE_ENV === 'test';
const origins = (process.env.CORS_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);

app.use(helmet());
app.use(cors(origins.length ? { origin: origins } : undefined));
if (!isTest) app.use(morgan('tiny'));
app.use(express.json({ limit: '10kb' }));
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, skip: () => isTest }));

app.get('/api/health', (req, res) =>
  res.json({ status: 'ok', db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected', uptime: process.uptime() })
);
app.use('/api/incidents', incidents);
app.use(notFound);
app.use(errorHandler);

module.exports = app;