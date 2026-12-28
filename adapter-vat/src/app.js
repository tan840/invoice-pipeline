import express from 'express';
import swaggerUi from 'swagger-ui-express';
import apiSpec from '../openapi.json' with { type: 'json' };
import { createRoutes } from './routes.js';

/**
 * Builds the Express app without starting a server, so tests can use it
 * with a fake VIES client.
 * @param viesClient An object implementing the client interface (see viesClient.js).
 */
export function createApp(viesClient) {
  const app = express();
  // Interactive API documentation, from openapi.json
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(apiSpec));
  app.use(createRoutes(viesClient));

  // Error handler: must be added last and must take 4 arguments.
  // It makes sure every error is answered with JSON, never HTML or a stack trace.
  app.use((err, req, res, next) => {
    // Express reports a broken URL (for example /vat/%E0) with status 400
    if (err.status === 400) {
      return res.status(400).json({ error: 'Bad request' });
    }
    console.error(err);
    res.status(500).json({ error: 'Internal error' });
  });

  return app;
}
