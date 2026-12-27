import { z } from 'zod';

const emptyToUndefined = (val) => (val === '' ? undefined : val);

const optionalString = () => z.preprocess(emptyToUndefined, z.string().min(1).optional());

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(3000)),

  // Database (checked when pool/migrate runs so /api/health works without DB)
  DATABASE_URL: optionalString(),
  TEST_DATABASE_URL: optionalString(),

  // Auth (Phase 3)
  JWT_SECRET: optionalString(),
  ADMIN_EMAIL: optionalString(),
  ADMIN_PASSWORD: optionalString(),
  FAN_EMAIL: optionalString(),
  FAN_PASSWORD: optionalString(),

  // AI (Phase 5 & 6)
  GROQ_API_KEY: optionalString(),
  GROQ_MODEL: optionalString(),
  GEMINI_API_KEY: optionalString(),
  GEMINI_MODEL: optionalString(),

  // Simulator (Phase 1)
  BALL_INTERVAL_MS: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().positive().default(2500),
  ),
  SIM_SEED: z.preprocess(emptyToUndefined, z.string().min(1).default('krikbuzz-demo-2026')),
});

/**
 * Parse and validate environment variables.
 * @param {Record<string, string | undefined>} [env]
 * @returns {z.infer<typeof envSchema>}
 */
export function parseConfig(env = process.env) {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return result.data;
}

export const config = parseConfig();
