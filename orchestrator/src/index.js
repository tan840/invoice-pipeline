import { createApp } from './app.js';
import { createServices } from './services.js';

const app = createApp(createServices());

const PORT = process.env.PORT || 3005;
app.listen(PORT, () => {
  console.log(`Orchestrator running on http://localhost:${PORT}`);
});
