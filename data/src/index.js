import { createApp } from './app.js';
import { createStorage } from './storage/index.js';

const app = createApp(createStorage());

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Data service running on http://localhost:${PORT}`);
});
