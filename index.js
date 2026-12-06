import dotenv from "dotenv";
import { createStandaloneApp, initBackendDatabase } from "./app.js";

dotenv.config();

const PORT = Number(process.env.PORT || 5000);

async function start() {
  const dbStatus = await initBackendDatabase();
  const app = createStandaloneApp();

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Sahulat API server running on port ${PORT} (${dbStatus.mode} store)`);
  });
}

start().catch((err) => {
  console.error("Failed to start Sahulat backend:", err);
  process.exit(1);
});
