const DEV_JWT_SECRET = "topping-crm-secret-2024";

/** Refuse to start in production with the dev JWT secret. */
export function assertProductionSecrets() {
  if (process.env.NODE_ENV !== "production") return;

  const secret = process.env.JWT_SECRET;
  if (!secret || secret === DEV_JWT_SECRET) {
    throw new Error(
      "JWT_SECRET must be set to a strong unique value in production (not the dev default).",
    );
  }
}
