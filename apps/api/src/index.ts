import { buildApp } from "./app.js";
import { loadEnv } from "./config/env.js";

async function start() {
  const env = loadEnv();
  const app = await buildApp(env);

  try {
    await app.listen({ port: env.API_PORT, host: env.API_HOST });
    app.log.info(
      `JusMonitor API rodando em http://${env.API_HOST}:${env.API_PORT}`
    );
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

start();
