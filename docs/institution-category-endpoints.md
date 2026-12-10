# Institution and listing-category endpoint reference

This documents the routes currently mounted by the backend. Several names from the
earlier frontend plan do not match the live paths; those differences are called out
below.

## Institutions

### List active institutions

The planned `GET /api/institutions?search=` route does not exist. The live route is:

`GET /api/student/institutions?search=<text>`

It requires an authenticated `student` role. `search` is optional. When supplied, it
is trimmed, escaped, and matched case-insensitively against `name`, `shortName`, and
`aliases`. Results contain active institutions only, are sorted by `name`, and are
limited to 50. There is no pagination envelope.

```json
{
  "success": true,
  "data": [
    {
      "_id": "665f2c9e8f1a2b3c4d5e6f70",
      "name": "University of Lagos, Lagos",
      "shortName": "UNILAG",
      "aliases": ["University of Lagos"],
      "type": "university",
      "active": true
    }
  ]
}
```

`_id` is the institution identifier. `Other` is not returned as a special catalog
record. It exists in the original waitlist option data, but the canonical catalog
explicitly removes it. A student choosing an unlisted institution sends free text in
`institution`; the backend marks it as `institutionSource: "other"`,
`institutionStatus: "pending_review"`, and creates a proposal.

### Student profile institution fields

`PUT /api/student/profile` accepts these fields:

- `institutionId`: optional 24-character hexadecimal MongoDB ObjectId. It must refer
  to an active catalog institution.
- `institution`: optional trimmed string, maximum 200 characters. This is the free
  text/display value and is also used to resolve an institution or create a proposal.
- `institutionOther` is not a supported field; the strict Zod schema rejects it.

The fields are not mutually exclusive at validation time. Both may be sent. If a
valid `institutionId` is present, it takes precedence: the controller validates that
ID and marks the profile as `institutionSource: "catalog"` and
`institutionStatus: "matched"`. The supplied `institution` text is not removed.

If `institutionId` is absent and `institution` resolves to an active catalog record,
the controller fills `institutionId` and marks the profile as catalog/matched. If it
does not resolve, it removes `institutionId`, keeps the text, marks the profile as
other/pending review, and creates or reuses a pending proposal.

### Pending institution proposals

The planned `GET /api/admin/institutions/pending` route does not exist. The live route
is:

`GET /api/admin/institution-proposals`

It requires `admin` or `super_admin` and returns all pending proposals, oldest first:

```json
{
  "success": true,
  "data": [
    {
      "_id": "665f2c9e8f1a2b3c4d5e6f71",
      "submittedText": "Example University",
      "normalizedText": "example university",
      "submittedBy": {
        "_id": "665f2c9e8f1a2b3c4d5e6f70",
        "firstName": "Ada",
        "lastName": "Lovelace",
        "email": "ada@example.com"
      },
      "status": "pending",
      "suggestedMatches": [
        {
          "_id": "665f2c9e8f1a2b3c4d5e6f72",
          "name": "Example University, Lagos",
          "shortName": "EU",
          "aliases": [],
          "type": "university",
          "active": true,
          "score": 0.8
        }
      ],
      "createdAt": "2026-12-10T10:00:00.000Z",
      "updatedAt": "2026-12-10T10:00:00.000Z"
    }
  ]
}
```

`suggestedMatches` contains up to three active institutions, scored by normalized
token similarity and sorted by score descending, then name ascending. The `submittedBy`
reference is populated with `_id`, `firstName`, `lastName`, and `email`.

### Approve a proposal

`PATCH /api/admin/institution-proposals/:id/approve`

Body fields are all optional:

```json
{
  "institutionId": "665f2c9e8f1a2b3c4d5e6f72",
  "name": "Example University, Lagos",
  "shortName": "EU",
  "aliases": ["Example University"],
  "type": "university"
}
```

`institutionId` reuses an existing active institution. Without it, the backend uses
`name` or the proposal's original text, creates or reactivates the institution as
needed, and uses `type: "university"` by default. `type` accepts `university`,
`polytechnic`, or `college_of_education`. The response is
`{ "success": true, "data": <updated proposal> }`, with `status: "approved"`,
`institutionId`, `reviewedBy`, and `reviewedAt` set.

### Merge a proposal

`PATCH /api/admin/institution-proposals/:id/merge`

Body:

```json
{
  "institutionId": "665f2c9e8f1a2b3c4d5e6f72",
  "saveAsAlias": true
}
```

`institutionId` is required and must identify an active institution. `saveAsAlias`
defaults to `false`; when `true`, the submitted text is added as an alias when it is
not already the institution's normalized name or alias. The response has the same
`{ success, data }` shape as approve, with the proposal marked approved.

## Listing categories

### List categories

The planned `GET /api/listing-categories` route does not exist. The live public route
is:

`GET /api/categories`

It returns active database `Category` documents, sorted by `order` and then `key`:

```json
{
  "success": true,
  "data": [
    {
      "_id": "665f2c9e8f1a2b3c4d5e6f73",
      "key": "software-engineering",
      "label": "Software engineering",
      "active": true,
      "order": 1,
      "createdAt": "2026-12-10T10:00:00.000Z",
      "updatedAt": "2026-12-10T10:00:00.000Z"
    }
  ]
}
```

The seed currently defines 12 categories, including `other`, but this endpoint is
not a hard-coded 12-item response: it returns whatever active category documents are
present, including their MongoDB IDs and timestamps.

### Category on admin listing writes

The field is `category` on both `POST /api/admin/listings` and
`PUT /api/admin/listings/:id`.

- Create requires a non-empty trimmed string and then checks that the key is an
  active `Category` document.
- Update accepts an optional non-empty trimmed string. If supplied, it must be an
  active category key. Updating a listing that has no existing category requires a
  category.
- There is no Zod enum of the 12 seed keys. Category validity is database-backed,
  so an active category added later is valid too.

### Category filter on public listings

`GET /api/listings?category=<key>` adds an exact equality filter on `Listing.category`
alongside the existing `status: "published"` filter. It does not normalize or
validate the query value and returns the normal paginated listing shape:

```json
{
  "success": true,
  "data": {
    "items": [],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 0,
      "pages": 0,
      "hasNext": false,
      "hasPrevious": false
    }
  }
}
```
