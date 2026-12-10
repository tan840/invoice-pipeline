import express from 'express';
import { createStorage } from './storage/index.js';
import { createRoutes } from './routes.js';

const app = express();
app.use(express.json());

const storage = createStorage();
app.use(createRoutes(storage));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Data service running on http://localhost:${PORT}`);
});