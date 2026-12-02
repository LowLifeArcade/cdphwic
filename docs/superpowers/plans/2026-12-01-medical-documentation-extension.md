# Medical Documentation Extension Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Let CDPH/WIC or Admin offer a Local Agency an extension request that reuses a still-valid medical document, while enforcing the document’s six-month duration and participant age-out date.

**Architecture:** Add a default-off public feature flag, server-owned offer and source-request metadata, shared policy helpers, and an in-app reminder. The agency reviews a prefilled extension form and submits a new linked request through a server route that revalidates offer state, request ownership, age-out, and remaining authorized months.

**Tech Stack:** Nuxt 4, Vue 3, TypeScript, Cloudflare Workers, D1 request JSON, R2 medical attachments, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-medical-documentation-extension-design.md`

## Global Constraints

- `NUXT_PUBLIC_MEDICAL_DOCUMENTATION_EXTENSIONS` defaults to false and gates the complete extension workflow.
- Medical-document `durationMonths` remains capped at six; the 12-month renewal interval does not increase this duration.
- Allow the participant’s fifth-birthday month only when Benefits Start Date is on or before the exact fifth birthday date; block starts after that date and requested benefit months after the birthday month.
- Count distinct calendar months with positive saved benefit authorization quantities across the source request and linked extensions against the source document duration. Reserve requested months from any non-denied extension while it is under review to prevent duplicate pending requests.
- Store optional source and offer data in existing request JSON; do not add a D1 migration.
- The browser never chooses a prescription storage key. The server resolves and reuses the source request’s attachment.
- Only Admin/CDPH-WIC can enable or withdraw an offer; only the source agency can submit it.
- Preserve request identity, revision guards, agency scope, and inventory transaction boundaries; do not copy old authorizations, shipments, or surplus activity into a new extension request.
- Send an in-app reminder through `requestNotices` and the existing `surplusNotices` inbox route. Extend `NotificationInbox.vue` only for the extension notice's display and CTA. Do not add a second inbox route or send email.

## Review Focus

- Feature flag defaults off; hidden UI, notices, and direct extension API calls are all gated.
- Wrong-agency users cannot view, enable, or submit an extension for another agency’s request.
- Duplicate authorized months across formulas count once; linked extension requests count toward the original document’s remaining duration.
- The fifth-birthday month is accepted only when Benefits Start Date is on or before the exact fifth birthday date; later starts and later benefit months are rejected.
- Concurrent offer withdrawal or another extension consuming the remaining duration is rechecked on submit; stale revisions or retries cannot create duplicate extension requests.

---

### Task 1: Add the feature flag and shared duration policy

**Files:**
- Modify: `shared/featureFlags.ts`
- Modify: `nuxt.config.ts`
- Create: `shared/documentationExtensions.ts`
- Modify: `shared/domain.ts`
- Test: `test/documentationExtensionPolicy.test.ts`
- Test: `test/documentationExtensionFeatureFlag.test.ts`

**Interfaces:**
- Export `documentationExtensionFeatureDefaults = { medicalDocumentationExtensions: false }` and `documentationExtensionFeatureFlags(config).medicalDocumentationExtensions`.
- Export a policy helper that accepts a source request, its linked extension requests, a Benefits Start Date, and requested benefit months; return remaining months and a validation error. Keep the six-month duration cap and age-out boundary in this helper.
- Add optional `documentationExtensionSourceRequestId` to child requests and optional offer state `{ enabled: boolean; updatedAt: string; updatedBy: number }` to source requests.

- [x] **Step 1: Write failing tests** for feature flag default/off/on behavior, remaining months across linked requests, duplicate month counting, six-month cap, fifth-birthday-month inclusion, start after age-out, and benefit months after age-out.
- [x] **Step 2: Run** `npx vitest run test/documentationExtensionFeatureFlag.test.ts test/documentationExtensionPolicy.test.ts` and confirm the missing exports or policy behavior fails.
- [x] **Step 3: Implement** the default-off feature flag and pure policy helper; include the feature defaults in `nuxt.config.ts` public runtime config.
- [x] **Step 4: Run** the same focused tests and confirm they pass.

### Task 2: Let staff offer extensions and notify the agency

**Files:**
- Modify: `app/components/RequestDetailDrawer.vue`
- Modify: `server/api/requests/[id].put.ts`
- Modify: `server/utils/requestNotices.ts`
- Modify: `app/components/NotificationInbox.vue`
- Test: `test/requestOperationsUi.test.ts`
- Test: `test/requestFollowup.test.ts`
- Test: `test/submissionRoutes.test.ts`
- Test: `test/notificationInboxPresentation.test.ts`

**Interfaces:**
- Staff update requests with an offer state carrying `enabled`, `updatedAt`, and `updatedBy`; the API derives the actor and timestamp and does not trust those fields from the client.
- The agency notice is associated with the source request and a specific enable event so withdrawing and re-enabling creates a new reminder.

- [x] **Step 1: Write failing tests** for authorized staff offer changes, agency rejection, feature-flag rejection, offer notice creation, withdrawn-offer notice removal, and read-state identity.
- [x] **Step 2: Run** `npx vitest run test/requestOperationsUi.test.ts test/requestFollowup.test.ts test/notificationInboxPresentation.test.ts` and confirm the offer control and notice behavior fail.
- [x] **Step 3: Add** the staff offer/withdraw control in Next Steps and persist it through the guarded request update path; add a linked in-app notice while the offer is active.
- [x] **Step 4: Run** the focused tests and confirm they pass.

### Task 3: Build the agency review and submission flow

**Files:**
- Create: `app/pages/requests/extensions/[id].vue`
- Create: `app/features/requests/composables/useDocumentationExtension.ts`
- Create: `server/api/requests/[id]/extensions.get.ts`
- Create: `server/api/requests/[id]/extensions.post.ts`
- Create or modify: `server/features/requests/documentationExtensions.ts`
- Modify: `app/components/RequestDetailDrawer.vue`
- Test: `test/documentationExtensionRoute.test.ts`
- Test: `test/documentationExtensionUi.test.ts`

**Interfaces:**
- `GET /api/requests/:id/extensions` returns a source request and computed remaining/eligible benefit months only when the flag is enabled, the caller belongs to the source agency, and the staff offer is active.
- `POST /api/requests/:id/extensions` accepts only `operationId`, `sourceRevision`, `benefitsStartDate`, `benefitMonthsRequested`, and an extension note. The server copies the allowed participant, provider, formula, shipping, and medical-document fields from the source.
- The created request uses a new immutable ID, `requestKind: 'extension'`, and `documentationExtensionSourceRequestId`; it shares the source attachment reference and creates attachment metadata for the new request.

- [x] **Step 1: Write failing tests** for prefilled view access, source-agency scoping, restricted editable fields, required source offer, duration/age validation, shared attachment linkage, clean new authorization/shipment state, and duplicate-submit protection.
- [x] **Step 2: Run** `npx vitest run test/documentationExtensionRoute.test.ts test/documentationExtensionUi.test.ts` and confirm the route and review flow are absent.
- [x] **Step 3: Implement** the dedicated review form and server endpoints. Recheck feature flag, offer state, agency ownership, source revision, and remaining duration at submission; do not copy surplus entries, prior authorizations, shipments, or issuance state.
- [x] **Step 4: Run** the focused extension tests and confirm they pass.

### Task 4: Finish feature documentation and integration verification

**Files:**
- Create: `docs/medical-documentation-extension-feature-flag.md`
- Modify: `docs/feature-map.md`
- Test: focused tests from Tasks 1–3

- [x] **Step 1: Document** the default-off `NUXT_PUBLIC_MEDICAL_DOCUMENTATION_EXTENSIONS` flag, staff offer flow, agency reminder, six-month cap, age-out rule, and linked request behavior.
- [x] **Step 2: Update** the feature map with the owner modules and focused tests for documentation extensions.
- [x] **Step 3: Run** `npm test` and `npm run build` and review the changed files for access-control gaps, source attachment confusion, duplicate notices, and unintended inventory changes.

