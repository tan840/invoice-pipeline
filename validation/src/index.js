import { createApp } from './app.js';

const app = createApp();

const PORT = process.env.PORT || 3003;
app.listen(PORT, () => {
  console.log(`Validation service running on http://localhost:${PORT}`);
});
