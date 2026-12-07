import 'dotenv/config';

import express from 'express';

// Import routes
import taxCalculatorRouter from './routes/tax.calculator.route.js';
import { logger } from './utils/logger.utils.js';

const PORT = 8080;

// Create the express app
const app = express();

// Define configurations
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Define routes
app.use('/', taxCalculatorRouter);

// Listen the application
const server = app.listen(PORT, () => {
  logger.info(`⚡️ Event application listening on port ${PORT}`);
});

export default server;
