import { config } from "../src/config";
import { Application, AuditLog } from "../src/models";
import { invalidateAdminMetrics } from "../src/services/metrics/cache";
import { isRedisConfigured } from "../src/services/redisClient";
import mongoose, { Types } from "mongoose";

const BATCH_SIZE = 500;
const DECISION_ACTIONS = new Set([
  "APPLICATION_ACCEPTED",
  "APPLICATION_REJECTED",
]);

type ApplicationRow = {
  _id: Types.ObjectId;
  status: string;
  reviewedAt?: Date | null;
  decidedAt?: Date | null;
};

type AuditRow = {
  targetId: Types.ObjectId;
  action: string;
  timestamp: Date;
};

export type BackfillSummary = {
  applicationsScanned: number;
  wouldUpdateReviewedAt: number;
  wouldUpdateDecidedAt: number;
  skippedReviewedAtNoAuditEntry: number;
  skippedDecidedAtNoMatchingAuditEntry: number;
  skippedDecidedAtStatusMismatch: number;
  batchesProcessed: number;
  appliedFieldUpdates: number;
};

const isMissing = (value: Date | null | undefined) => value == null;

export async function backfillApplicationTimestamps(
  apply = false,
  log: (message: string) => void = console.log,
): Promise<BackfillSummary> {
  const summary: BackfillSummary = {
    applicationsScanned: 0,
    wouldUpdateReviewedAt: 0,
    wouldUpdateDecidedAt: 0,
    skippedReviewedAtNoAuditEntry: 0,
    skippedDecidedAtNoMatchingAuditEntry: 0,
    skippedDecidedAtStatusMismatch: 0,
    batchesProcessed: 0,
    appliedFieldUpdates: 0,
  };
  const cursor = Application.find({
    $or: [{ reviewedAt: null }, { decidedAt: null }],
  })
    .select("_id status +reviewedAt +decidedAt")
    .cursor({ batchSize: BATCH_SIZE });

  let batch: ApplicationRow[] = [];
  for await (const application of cursor) {
    batch.push(application as unknown as ApplicationRow);
    if (batch.length >= BATCH_SIZE) {
      await processBatch(batch, summary, apply);
      logProgress(log, summary, apply);
      batch = [];
    }
  }
  if (batch.length > 0) {
    await processBatch(batch, summary, apply);
    logProgress(log, summary, apply);
  }

  log(
    `${apply ? "Applied" : "Dry run complete"}: applications scanned=${summary.applicationsScanned}, ` +
      `would-update reviewedAt=${summary.wouldUpdateReviewedAt}, ` +
      `would-update decidedAt=${summary.wouldUpdateDecidedAt}, ` +
      `skipped reviewedAt (no audit entry)=${summary.skippedReviewedAtNoAuditEntry}, ` +
      `skipped decidedAt (no matching audit entry)=${summary.skippedDecidedAtNoMatchingAuditEntry}, ` +
      `skipped decidedAt (status mismatch)=${summary.skippedDecidedAtStatusMismatch}, ` +
      `field updates applied=${summary.appliedFieldUpdates}`,
  );
  return summary;
}

async function processBatch(
  applications: ApplicationRow[],
  summary: BackfillSummary,
  apply: boolean,
) {
  summary.batchesProcessed += 1;
  summary.applicationsScanned += applications.length;

  const auditEntries = (await AuditLog.find({
    targetType: "Application",
    targetId: { $in: applications.map(({ _id }) => _id) },
    action: {
      $in: ["APPLICATION_REVIEWED", ...DECISION_ACTIONS],
    },
  })
    .select("targetId action timestamp")
    .lean()) as unknown as AuditRow[];

  const auditsByApplication = new Map<string, AuditRow[]>();
  for (const entry of auditEntries) {
    const id = entry.targetId.toString();
    const entries = auditsByApplication.get(id) ?? [];
    entries.push(entry);
    auditsByApplication.set(id, entries);
  }

  const operations: Array<{
    updateOne: {
      filter: Record<string, unknown>;
      update: { $set: Record<string, Date> };
    };
  }> = [];

  for (const application of applications) {
    const entries = auditsByApplication.get(application._id.toString()) ?? [];
    const reviewedEntries = entries
      .filter((entry) => entry.action === "APPLICATION_REVIEWED")
      .sort((left, right) => left.timestamp.getTime() - right.timestamp.getTime());
    const decisionEntries = entries
      .filter((entry) => DECISION_ACTIONS.has(entry.action))
      .sort((left, right) => right.timestamp.getTime() - left.timestamp.getTime());
    const updates: Record<string, Date> = {};

    if (isMissing(application.reviewedAt)) {
      if (reviewedEntries[0]) {
        updates.reviewedAt = reviewedEntries[0].timestamp;
        summary.wouldUpdateReviewedAt += 1;
      } else {
        summary.skippedReviewedAtNoAuditEntry += 1;
      }
    }

    if (isMissing(application.decidedAt)) {
      const latestDecision = decisionEntries[0];
      if (!latestDecision) {
        summary.skippedDecidedAtNoMatchingAuditEntry += 1;
      } else {
        const matchesCurrentStatus =
          (application.status === "accepted" &&
            latestDecision.action === "APPLICATION_ACCEPTED") ||
          (application.status === "rejected" &&
            latestDecision.action === "APPLICATION_REJECTED");
        if (matchesCurrentStatus) {
          updates.decidedAt = latestDecision.timestamp;
          summary.wouldUpdateDecidedAt += 1;
        } else {
          summary.skippedDecidedAtStatusMismatch += 1;
        }
      }
    }

    for (const [field, value] of Object.entries(updates)) {
      // Native collection writes bypass Mongoose timestamp middleware. The null filter
      // matches either a missing field or explicit null and prevents overwriting a race.
      operations.push({
        updateOne: {
          filter: { _id: application._id, [field]: null },
          update: { $set: { [field]: value } },
        },
      });
    }
  }

  if (apply && operations.length > 0) {
    const result = await Application.collection.bulkWrite(operations, {
      ordered: false,
    });
    summary.appliedFieldUpdates += result.modifiedCount;
  }
}

function logProgress(
  log: (message: string) => void,
  summary: BackfillSummary,
  apply: boolean,
) {
  log(
    `${apply ? "Applied" : "Scanned"} batch ${summary.batchesProcessed}: ` +
      `${summary.applicationsScanned} applications; ` +
      `would-update reviewedAt=${summary.wouldUpdateReviewedAt}, ` +
      `decidedAt=${summary.wouldUpdateDecidedAt}`,
  );
}

async function main() {
  const apply = process.argv.includes("--apply");
  await mongoose.connect(config.MONGODB_URI);
  try {
    await backfillApplicationTimestamps(apply);
    if (apply && isRedisConfigured()) await invalidateAdminMetrics();
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error("Application timestamp backfill failed", error);
    process.exitCode = 1;
  });
}
