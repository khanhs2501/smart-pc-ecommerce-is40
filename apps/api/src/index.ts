import { createApp } from "./app";
import { config } from "./config";

const app = createApp();

app.listen(config.port, () => {
  console.log(
    `[PCForge IS-40 API] Server listening on http://localhost:${config.port}/api/v1/health`
  );
});
