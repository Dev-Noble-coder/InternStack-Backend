export function databaseNameFromUri(uri: string) {
  const parsed = new URL(uri);
  if (!/^mongodb(?:\+srv)?:$/i.test(parsed.protocol)) {
    throw new Error("MONGODB_URI must use the mongodb:// or mongodb+srv:// scheme.");
  }
  const pathname = parsed.pathname.replace(/^\/+/, "");
  return decodeURIComponent(pathname.split("/")[0] ?? "");
}

export function assertVerifyDatabase(uri: string) {
  let databaseName: string;
  try {
    databaseName = databaseNameFromUri(uri);
  } catch {
    throw new Error("MONGODB_URI is not a valid MongoDB connection string.");
  }
  const normalized = databaseName.toLowerCase();
  if (!databaseName || !normalized.endsWith("_verify") || ["prod", "production", "dev"].includes(normalized)) {
    throw new Error(`Refusing to write database "${databaseName || "(missing)"}". The database name must end with "_verify".`);
  }
  return databaseName;
}

export function assertInstitutionSeedDatabase(uri: string, allowProduction = false) {
  let databaseName: string;
  try {
    databaseName = databaseNameFromUri(uri);
  } catch {
    throw new Error("MONGODB_URI is not a valid MongoDB connection string.");
  }
  const normalized = databaseName.toLowerCase();
  if (normalized === "prod" && allowProduction) return databaseName;
  if (!databaseName || !normalized.endsWith("_verify")) {
    throw new Error(
      `Refusing to write database "${databaseName || "(missing)"}". Use a database ending in "_verify", or pass --allow-production for the database named "prod".`,
    );
  }
  return databaseName;
}

