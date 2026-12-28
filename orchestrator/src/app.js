import express from 'express';
import swaggerUi from 'swagger-ui-express';
import apiSpec from '../openapi.json' with { type: 'json' };
import { requireApiKey } from './requireApiKey.js';
import { createRoutes } from './routes.js';

/**
 * Builds the Express app without starting a server, so tests can use it
 * with fake services.
 * @param services An object implementing the interface in services.js.
 * @param {object} options
 * @param {string} options.apiKey The key clients must send to process an invoice.
 */
export function createApp(services, { apiKey }) {
  const app = express();
  // Interactive API documentation, from openapi.json
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(apiSpec));
  app.use(createRoutes(services, requireApiKey(apiKey)));

  // Error handler: must be added last and must take 4 arguments.
  // It makes sure every error is answered with JSON, never HTML or a stack trace.
  app.use((err, req, res, next) => {
    // Client errors found by Express, for example a file that is too large
    if (err.status >= 400 && err.status < 500) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error(err);
    res.status(500).json({ error: 'Internal error' });
  });

  return app;
}
