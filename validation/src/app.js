import express from 'express';
import swaggerUi from 'swagger-ui-express';
import apiSpec from '../openapi.json' with { type: 'json' };
import { createRoutes } from './routes.js';

/** Builds the Express app without starting a server, so tests can use it. */
export function createApp() {
  const app = express();
  app.use(express.json());
  // Interactive API documentation, from openapi.json
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(apiSpec));
  app.use(createRoutes());

  // Error handler: must be added last and must take 4 arguments.
  // It makes sure every error is answered with JSON, never HTML or a stack trace.
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Malformed JSON' });
    }
    // Other client errors found by Express, for example a body that is too large
    if (err.status >= 400 && err.status < 500) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error(err);
    res.status(500).json({ error: 'Internal error' });
  });

  return app;
}
