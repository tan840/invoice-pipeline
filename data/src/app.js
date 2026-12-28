import express from 'express';
import swaggerUi from 'swagger-ui-express';
import apiSpec from '../openapi.json' with { type: 'json' };
import { createRoutes } from './routes.js';

/**
 * Builds the Express app without starting a server, so tests can use it
 * with their own storage (for example, a temporary database).
 * @param storage An object implementing the storage interface (see storage/index.js).
 */
export function createApp(storage) {
  const app = express();
  app.use(express.json());
  // Interactive API documentation, from openapi.json
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(apiSpec));
  app.use(createRoutes(storage));

  // Error handler: must be added last and must take 4 arguments.
  // It makes sure every error is answered with JSON, never HTML or a stack trace.
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Malformed JSON' });
    }
    console.error(err);
    res.status(500).json({ error: 'Internal error' });
  });

  return app;
}
