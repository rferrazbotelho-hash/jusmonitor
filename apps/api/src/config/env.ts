import { z } from "zod";

const envSchema = z.object({
  API_PORT: z.coerce.number().int().positive().default(4000),
  API_HOST: z.string().default("127.0.0.1"),
  DATABASE_URL: z
    .string()
    .default("postgresql://jusmonitor:jusmonitor@localhost:5432/jusmonitor?schema=public"),
  AGENT_API_KEY: z.string().min(8).default("dev-jusmonitor-agent-key-change-me"),
  AGENT_HMAC_SECRET: z.string().min(8).default("dev-jusmonitor-hmac-secret-change-me"),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default("gemini-2.5-flash"),
  DATAJUD_API_KEY: z.string().optional(),
  CORS_ALLOWED_ORIGINS: z
    .string()
    .default("http://localhost:3000,http://127.0.0.1:3000"),
  RATE_LIMIT_MAX_PER_MIN: z.coerce.number().int().positive().default(180),
  REPLAY_WINDOW_MINUTES: z.coerce.number().int().positive().default(15),
  LOCAL_DATA_FILE: z.string().optional(),
});

export type ApiEnv = z.infer<typeof envSchema>;

export function loadEnv(): ApiEnv {
  return envSchema.parse(process.env);
}
