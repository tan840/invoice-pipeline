import { createApp } from './app.js';
import { createModelClient } from './modelClient.js';

const app = createApp(createModelClient());

const PORT = process.env.PORT || 3004;
app.listen(PORT, () => {
  console.log(`Extraction adapter running on http://localhost:${PORT}`);
});
