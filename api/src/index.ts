import { env } from "./env.js"; // must be first: loads api/.env before anything reads process.env
import { createApp } from "./app.js";

createApp().listen(env.port, () => {
  console.log(`SnapInvoice API on http://localhost:${env.port}  (health: /health)`);
});
