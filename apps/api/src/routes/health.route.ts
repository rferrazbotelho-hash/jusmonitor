import type { FastifyInstance } from "fastify";

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get("/health", async () => {
    return {
      status: "ok",
      service: "@jusmonitor/api",
      deterministicEngine: true,
      timestamp: new Date().toISOString(),
    };
  });
}
