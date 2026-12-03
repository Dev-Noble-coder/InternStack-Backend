# Dashboard metrics contract

All responses use `{ "success": true, "data": ... }`. Admin metric routes require an authenticated `admin` or `super_admin`; the student route requires an authenticated `student`.

An invalid query is returned as HTTP 400 with this exact shape. For example, `GET /api/admin/metrics/overview?range=all` returns:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "fix": "Correct the listed fields and submit the request again.",
    "details": [{
      "path": "range",
      "message": "Range must be one of: 7d, 30d, 90d.",
      "fix": "Choose one of the accepted range values.",
      "code": "invalid_value"
    }]
  }
}
```

## Caching

The six admin metrics services are cached for five minutes in `metrics:` Redis keys, with the existing in-memory fallback when Redis is unavailable. `invalidateAdminMetrics()` clears the `admin:metrics:` prefix. Existing application, submission, vetting, authentication, admin-action, and extraction write paths call that helper. The student endpoint is not cached.

## Admin pipeline

`GET /api/admin/metrics/pipeline?range=30d` accepts `range: "7d" | "30d" | "90d"`, default `"30d"`.

```json
{"success":true,"data":{"applications":{"applied":12,"reviewed":8,"accepted":6,"rejected":5,"withdrawn":3,"placement confirmed":4},"submissions":{"pending":2,"processing":1,"failed":1,"reviewed":3,"approved":5,"rejected":2},"listings":{"published":7,"closed":3,"expired":2},"placementAnomalies":2,"placementRate":0.4}}
```

| Field | Type | Unit | Nullability |
|---|---|---|---|
| `applications` | object | counts | never null; all six keys are zero-filled |
| `applications.applied`, `reviewed`, `accepted`, `rejected`, `withdrawn`, `placement confirmed` | integer | applications | never null |
| `submissions` | object | counts | never null; six status keys are zero-filled |
| `listings` | object | counts | never null; `published`, `closed`, `expired` are zero-filled |
| `placementAnomalies` | integer | applications | never null; confirmed placements whose status is not accepted |
| `placementRate` | number | ratio | null when accepted plus confirmed is zero |

Applications and submissions are filtered by the current range (`appliedAt` and `createdAt`). Listing totals are not range-filtered. A placement is `placement.confirmed === true` and `status === "accepted"`. Pipeline buckets are exclusive: accepted-and-confirmed goes to `placement confirmed`; accepted without confirmation goes to `accepted`; other statuses remain in their status bucket. `placementRate` is confirmed divided by accepted plus confirmed, rounded to three decimals. Anomalies are confirmed applications with a non-accepted status.

## Admin overview

`GET /api/admin/metrics/overview?range=7d` accepts the same `range` values and default.

```json
{"success":true,"data":{"range":"7d","totals":{"signups":{"value":14,"delta":16.7},"applications":{"value":20,"delta":25},"placements":{"value":4,"delta":100},"newListings":{"value":3,"delta":50}},"series":[{"date":"2026-12-01","signups":2,"applications":3,"placements":1},{"date":"2026-12-02","signups":0,"applications":2,"placements":0},{"date":"2026-12-03","signups":1,"applications":4,"placements":1},{"date":"2026-12-04","signups":3,"applications":2,"placements":0},{"date":"2026-12-05","signups":4,"applications":5,"placements":1},{"date":"2026-12-06","signups":2,"applications":1,"placements":0},{"date":"2026-12-07","signups":2,"applications":3,"placements":1}]}}
```

The `series` contains one entry per Lagos calendar day in the range, ascending and zero-filled. `signups` counts student users by `createdAt`; `applications` uses `appliedAt`; `placements` uses `placement.confirmedAt` and the placement definition above; `newListings` uses listing `createdAt`. Totals use the same current window. Each `delta` is `((current - previous) / previous) * 100`, rounded to one decimal, and null when the previous value is zero. Previous windows have the same length immediately before the current window.

| Field | Type | Unit | Nullability |
|---|---|---|---|
| `range` | string | `7d`, `30d`, or `90d` | never null |
| `totals` | object | counts and percentages | never null |
| `totals.*.value` | integer | records | never null |
| `totals.*.delta` | number | percent | null when previous value is zero |
| `series` | array | Lagos days | never null; one entry per Lagos day in the range |
| `series[].date` | string | `YYYY-MM-DD` | never null |
| `series[].signups`, `applications`, `placements` | integer | records per day | never null |

The overview placement total and series use `confirmedAt`, while the pipeline placement bucket uses `appliedAt`; values can therefore differ at a window boundary even though both use the same placement definition.

## Admin review speed

`GET /api/admin/metrics/review-speed?range=30d` accepts the same range values and default.

```json
{"success":true,"data":{"applicationToReviewHours":{"median":18.5,"p90":42.1},"reviewToDecisionHours":{"median":9,"p90":20.5},"submissionToApprovalHours":{"median":6,"p90":14.4},"awaitingReviewOver48h":5,"slaHours":48,"missingResponseCount":2}}
```

| Field | Type | Unit | Nullability |
|---|---|---|---|
| `applicationToReviewHours` | object | hours | object never null; `median`/`p90` null with no values |
| `reviewToDecisionHours` | object | hours | object never null; `median`/`p90` null with no values |
| `submissionToApprovalHours` | object | hours | object never null; `median`/`p90` null with no values |
| `awaitingReviewOver48h` | integer | applications | never null |
| `slaHours` | number | hours | never null; configured `REVIEW_SLA_HOURS` |
| `missingResponseCount` | integer | applications | never null |

Application and approved-submission timing samples are range-filtered. A response for timing is `reviewedAt ?? decidedAt`; review-to-decision requires both timestamps. Median is the middle value, averaging the two middle values for an even sample. `p90` uses nearest rank `ceil(0.9 * n)`, with values rounded to one decimal. `awaitingReviewOver48h` is named historically but uses the configured SLA: all applications with `status: "applied"` and `appliedAt` older than now minus `REVIEW_SLA_HOURS`; it is not range-filtered. `missingResponseCount` is range-filtered and counts statuses reviewed, accepted, or rejected where both `reviewedAt` and `decidedAt` are null.

## Admin top companies

`GET /api/admin/metrics/top-companies?range=30d&limit=5` accepts `range` as above and `limit` as a coerced integer from 1 through 20, default 5.

```json
{"success":true,"data":[{"companyId":"665f305a8f1a2b3c4d5e6f70","name":"Example Labs","logo":"https://example.test/logo.png","openListings":3,"applications":12,"placements":4}]}
```

| Field | Type | Unit | Nullability |
|---|---|---|---|
| response | array | companies | empty when no in-range applications |
| `companyId` | ObjectId string | identifier | never null for returned rows |
| `name` | string | company name | never null for returned rows |
| `logo` | string or null | URL | null when company has no logo |
| `openListings` | integer | published listings | never null |
| `applications` | integer | applications | never null; range uses `appliedAt` |
| `placements` | integer | placements | never null; placement uses accepted plus confirmed and range uses `confirmedAt` |

Rows are ordered by applications descending, then company name ascending, and limited after ordering. Open listings are all currently published listings for the company, not range-filtered.

## Admin expiring listings

`GET /api/admin/metrics/expiring-listings?days=7` accepts `days` as a coerced integer from 1 through 30, default 7.

```json
{"success":true,"data":[{"listingId":"665f305a8f1a2b3c4d5e6f71","title":"Frontend Intern","companyName":"Example Labs","deadline":"2026-12-08","applications":6}]}
```

| Field | Type | Unit | Nullability |
|---|---|---|---|
| response | array | listings | empty when no matching listings |
| `listingId` | ObjectId string | identifier | never null for returned rows |
| `title` | string | listing title | never null |
| `companyName` | string or null | company name | null when the company document is absent |
| `deadline` | string | Lagos `YYYY-MM-DD` | never null |
| `applications` | integer | applications | never null |

Only published listings with `applicationDeadline >= now` and before the Lagos midnight ending the requested window are returned. Rows are ordered by deadline, then title ascending. Application counts include every application for the listing and are not range-filtered.

## Student metrics

`GET /api/student/metrics` has no query parameters and is available only to the authenticated student whose identity is in the access token. It is not cached.

```json
{"success":true,"data":{"activity":[{"week":"2026-10-12","applications":2,"responses":1},{"week":"2026-10-19","applications":0,"responses":0},{"week":"2026-10-26","applications":1,"responses":1},{"week":"2026-11-02","applications":0,"responses":0},{"week":"2026-11-09","applications":3,"responses":1},{"week":"2026-11-16","applications":0,"responses":0},{"week":"2026-11-23","applications":2,"responses":1},{"week":"2026-11-30","applications":1,"responses":0}],"responseRate":0.67,"medianResponseDays":2.5,"matchingListings":4,"deadlinesThisWeek":2,"profileChecklist":[{"key":"cv","label":"Upload your CV","done":true},{"key":"institution","label":"Add your institution","done":true},{"key":"matricNumber","label":"Add your matric number","done":false},{"key":"department","label":"Add your department","done":true},{"key":"level","label":"Select your level","done":false},{"key":"skills","label":"Add at least 5 skills","done":true},{"key":"preferredLocations","label":"Add preferred locations","done":true},{"key":"internshipStartPeriod","label":"Set your internship start date","done":false},{"key":"internshipEndPeriod","label":"Set your internship end date","done":false},{"key":"internshipType","label":"Choose your internship type","done":true},{"key":"faculty","label":"Add your faculty","done":false},{"key":"phone","label":"Add your phone number","done":false},{"key":"address","label":"Add your address","done":false},{"key":"bio","label":"Write a short bio","done":false},{"key":"profilePictureUrl","label":"Add a profile picture","done":false}]}}
```

| Field | Type | Unit | Nullability |
|---|---|---|---|
| `activity` | array of 8 objects | Lagos Monday-start weeks | never null |
| `activity[].week` | string | Monday `YYYY-MM-DD` | never null |
| `activity[].applications`, `responses` | integer | records per week | never null; zero-filled |
| `responseRate` | number | ratio | null when the non-withdrawn denominator is zero |
| `medianResponseDays` | number | days | null when no non-withdrawn application has a response timestamp |
| `matchingListings` | integer | published matching listings | null when the profile has neither preferred locations nor internship type |
| `deadlinesThisWeek` | integer | matching, unapplied listings | never null |
| `profileChecklist` | array of 15 objects | checklist | never null |
| `profileChecklist[].key`, `label` | string | identifier/text | never null |
| `profileChecklist[].done` | boolean | completion | never null |

`responseRate` uses non-withdrawn applications as denominator and statuses reviewed, accepted, or rejected as numerator; it is status-based, not timestamp-based, and rounded to two decimals. `medianResponseDays` uses the first timestamp `reviewedAt ?? decidedAt`, excludes withdrawn applications, and rounds to one decimal. Activity contains the last eight Lagos weeks including the current, partial week; each week runs from Monday 00:00 Lagos time up to, but not including, the following Monday, ascending. `activity[].responses` excludes withdrawn applications because the response aggregation filters `status: { $ne: "withdrawn" }`; it counts the first response timestamp `reviewedAt ?? decidedAt`. Matching listings use published listings matching preferred locations or internship type. `deadlinesThisWeek` counts those matches whose deadline is from now through the next Lagos seven-day window and for which the student has no non-withdrawn application. Checklist order and labels are exactly the 15 entries shown above.

## Admin breakdown

`GET /api/admin/metrics/breakdown?by=location|category|institution&range=30d` is available to `admin` and `super_admin` roles. `by` defaults to `institution`; `range` defaults to `30d` and accepts `7d`, `30d`, or `90d`.

```json
{"success":true,"data":[{"key":"Lagos","applications":512,"placements":31},{"key":"Other","applications":84,"placements":4}]}
```

Applications are filtered by `appliedAt`. Placements require accepted plus confirmed and are filtered by `placement.confirmedAt`. Location uses each listing location, category uses the listing category, and institution uses the linked student institution; missing values are `Other`. The eight largest application groups are retained and all remaining groups are summed into `Other`. Rows are ordered by applications descending, then key ascending.

## Empty states

- Pipeline: zero-filled application, submission, and listing buckets; `placementRate: null` when its denominator is zero.
- Overview: zero totals, null deltas when previous totals are zero, and zero-filled series entries.
- Review speed: null median/p90 summaries, zero awaiting/missing counts, and configured `slaHours`.
- Top companies: `[]` when there are no in-range applications.
- Expiring listings: `[]` when no published listing is in the requested deadline window.
- Student: eight zero-filled activity weeks, `responseRate: null` with no non-withdrawn applications, `medianResponseDays: null` with no responses, `matchingListings: null` without preferences, `deadlinesThisWeek: 0`, and a 15-item all-false checklist when the profile is empty.

## Extra fields

The extra fields are `placementRate`, `placementAnomalies` (pipeline), `slaHours`, and `missingResponseCount` (review speed).

## Differences from the original handoff

- `responseRate` can be null when there are no non-withdrawn applications; it is not always a 0..1 number.
- `matchingListings` can be null when the student has no preferences.
- Extra fields: `placementRate`, `placementAnomalies`, `slaHours`, and `missingResponseCount`.
- `awaitingReviewOver48h` uses the configurable `slaHours` value.
- A placement requires `placement.confirmed === true` and `status === "accepted"`.

