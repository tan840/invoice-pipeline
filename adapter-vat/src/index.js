import { createApp } from './app.js';
import { createViesClient } from './viesClient.js';

const app = createApp(createViesClient());

const PORT = process.env.PORT || 3002;
app.listen(PORT, () => {
  console.log(`VAT adapter running on http://localhost:${PORT}`);
});
