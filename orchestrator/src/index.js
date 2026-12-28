import { createApp } from './app.js';
import { createServices } from './services.js';

const apiKey = process.env.API_KEY;
if (!apiKey) {
  console.error('Set the environment variable API_KEY, or start everything with "npm start" in the main folder');
  process.exit(1);
}

const app = createApp(createServices(), { apiKey });

const PORT = process.env.PORT || 3005;
app.listen(PORT, () => {
  console.log(`Orchestrator running on http://localhost:${PORT}`);
});
