import dns from "node:dns";

export type SrvPreflightResult = {
  ok: boolean;
  records: number;
  error?: { name: string; code: string; message: string; stack?: string };
};

function redact(value: string) {
  return value.replace(/(mongodb(?:\+srv)?:\/\/)([^/@\s]+)@/gi, "$1<redacted>@");
}

function errorDetails(error: unknown) {
  const source = error instanceof Error ? error : new Error(String(error));
  const candidate = error as { code?: unknown } | null;
  return {
    name: source.name,
    code: typeof candidate?.code === "string" ? candidate.code : source.name,
    message: redact(source.message),
    stack: redact(source.stack ?? ""),
  };
}

export function configureDns() {
  const servers = (process.env.VERIFY_DNS_SERVERS ?? "1.1.1.1,8.8.8.8")
    .split(",")
    .map((server) => server.trim())
    .filter(Boolean);
  try {
    dns.setServers(servers);
  } catch (error) {
    console.warn("Could not configure VERIFY_DNS_SERVERS; using the OS resolver settings.", error);
  }
}

export async function preflightMongoSrv(uri: string): Promise<SrvPreflightResult> {
  if (!uri.toLowerCase().startsWith("mongodb+srv://")) return { ok: true, records: 0 };

  console.log(`Node DNS servers: ${dns.getServers().join(", ")}`);
  let hostname: string;
  try {
    hostname = new URL(uri).hostname;
  } catch (error) {
    const details = errorDetails(error);
    console.error(`MongoDB SRV preflight failed (${details.code}).`);
    console.error("Node's resolver could not look up the SRV record. Try VERIFY_DNS_SERVERS, or use a non-SRV (mongodb://) connection string.");
    console.error(`MongoDB SRV preflight error: ${details.name} [${details.code}]: ${details.message}`);
    if (details.stack) console.error(details.stack);
    return { ok: false, records: 0, error: details };
  }

  try {
    const records = await dns.promises.resolveSrv(`_mongodb._tcp.${hostname}`);
    console.log(`MongoDB SRV records returned: ${records.length}`);
    if (records.length === 0) {
      const details = { name: "SRVEmpty", code: "SRV_EMPTY", message: "The SRV lookup returned zero records." };
      console.error("MongoDB SRV preflight failed (SRV_EMPTY).");
      console.error("Node's resolver could not look up the SRV record. Try VERIFY_DNS_SERVERS, or use a non-SRV (mongodb://) connection string.");
      console.error(`MongoDB SRV preflight error: ${details.name} [${details.code}]: ${details.message}`);
      return { ok: false, records: 0, error: details };
    }
    return { ok: true, records: records.length };
  } catch (error) {
    const details = errorDetails(error);
    console.error(`MongoDB SRV preflight failed (${details.code}).`);
    console.error("Node's resolver could not look up the SRV record. Try VERIFY_DNS_SERVERS, or use a non-SRV (mongodb://) connection string.");
    console.error(`MongoDB SRV preflight error: ${details.name} [${details.code}]: ${details.message}`);
    if (details.stack) console.error(details.stack);
    return { ok: false, records: 0, error: details };
  }
}

