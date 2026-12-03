# Shipment Issue Notifications Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Notify the other party in the existing inbox whenever a shipment issue is reported, updated, responded to, resolved, or reopened.

**Architecture:** Append stable, role-tagged events to each shipment issue in the existing request JSON. `requestNotices` derives a notice per event for the intended audience; the existing read table and archive flow remain responsible for read state and history. `NotificationInbox` adds the event kind and links to the affected shipment.

**Tech Stack:** TypeScript, Vue/Nuxt, Cloudflare D1 JSON persistence, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-02-shipment-issue-notifications-design.md`

## Global Constraints

- Store events in the existing D1 request JSON and preserve guarded request writes.
- Keep request access and role checks as the source of authorization.
- Use the existing in-app inbox; no new notification channel or database migration.
- Notify the other party, not the actor.

## Review Focus

- Repeated edits and responses must each have distinct, stable notice IDs; cover with `requestFollowup.test.ts`.
- Updating, responding to, resolving, or reopening an issue must preserve earlier event history; cover with `shipmentIssues.test.ts`.
- The actor must not receive their own event, and another agency must not receive it; cover with `requestFollowup.test.ts`.
- Deleted issue snapshots must retain unread earlier events, while deletion itself creates no new event; cover with `requestFollowup.test.ts`.
- Marking a notice read must keep the event in notification history with its affected request; cover with `notificationHistory.test.ts`.

---

### Task 1: Record shipment issue events

**Files:**
- Modify: `shared/domain.ts` — add a typed issue event array containing `id`, `action`, `actorSide`, `issueType`, and `createdAt`.
- Create: `shared/shipmentIssueEvents.ts` — centralize event append behavior used by the distinct issue-writing workflows.
- Modify: `shared/shipmentIssues.ts` — append events for `report`, `update`, `respond`, `resolve`, `resolve-received`, and `reopen`; preserve existing events while changing issue fields. Do not create events for `delete`.
- Modify: `shared/shipmentReceipts.ts`, `shared/simpleShipmentReceipts.ts`, `shared/shipmentCaseTracking.ts` — record report/update/resolve/reopen events when actual receipt or case-count actions create or change issues.
- Modify: `server/features/requests/shipmentReceipts.ts`, `server/features/requests/shipmentActions.ts`, `server/api/requests/[id].put.ts` — pass the authenticated actor side into those workflows.
- Test: `test/shipmentIssues.test.ts`
- Test: `test/shipmentReceipts.test.ts`
- Test: `test/shipmentCaseTracking.test.ts`

**Interfaces:**
- Consumes: existing `applyShipmentIssue(request, command, actorId, now, senderType)` command interface.
- Produces: each supported issue action stores one new event with actor side `agency` or `reviewer` and a UUID event ID.

- [ ] **Step 1: Write tests** asserting event contents for issue commands and receipt-driven issue creation/update/resolution; assert deletion creates no event and archived issue snapshots keep earlier events.
- [ ] **Step 2: Run** `npx vitest run test/shipmentIssues.test.ts test/shipmentReceipts.test.ts test/shipmentCaseTracking.test.ts` and verify new assertions fail before implementation.
- [ ] **Step 3: Implement** typed append-only event recording in the issue command and receipt/case-count paths, passing the authenticated actor side without changing authorization or inventory behavior.
- [ ] **Step 4: Run** `npx vitest run test/shipmentIssues.test.ts test/shipmentReceipts.test.ts test/shipmentCaseTracking.test.ts`; all tests pass.

### Task 2: Derive recipient-scoped notices

**Files:**
- Modify: `server/utils/requestNotices.ts` — create one `shipment-issue` notice per event for the opposite party, using event ID in the notice ID; include request, formula, shipment, action, and issue type context.
- Test: `test/requestFollowup.test.ts`

**Interfaces:**
- Consumes: typed issue event history from Task 1; existing `requestNotices(db, user, medicalDocumentationExtensions)` result contract.
- Produces: notice IDs `shipment-issue:<requestId>:<eventId>` with `kind: 'shipment-issue'`, `request_id`, optional `shipment_id`, `shipment_index`, `action`, `issue_type`, title, notes, and `is_read`.

- [ ] **Step 1: Write tests** for agency-to-reviewer and reviewer-to-agency routing, per-event unread/read state, no self-notice, and agency scoping.
- [ ] **Step 2: Run** `npx vitest run test/requestFollowup.test.ts` and verify new assertions fail before implementation.
- [ ] **Step 3: Implement** notice derivation for current issues and `deletedIssues` snapshots; preserve previous event notices after issue deletion.
- [ ] **Step 4: Run** `npx vitest run test/requestFollowup.test.ts`; all tests pass.

### Task 3: Display and archive issue notices

**Files:**
- Modify: `app/components/NotificationInbox.vue` — add a readable event label/message and a `View Shipment` link to the request's shipment section.
- Modify: `shared/notificationHistory.ts` — add the shipment issue archive title and fallback message.
- Modify: `docs/feature-map.md` — add the inbox and notice-builder dependencies to the shipment workflow row.
- Test: `test/requestOperationsUi.test.ts`
- Test: `test/notificationHistory.test.ts` — create behavioral coverage for the archive summary.
- Test: `test/notificationInboxPresentation.test.ts`

**Interfaces:**
- Consumes: Task 2's `shipment-issue` notice fields and the existing `read` action.
- Produces: issue notices rendered and archived like other request notices, retaining the request ID in history.

- [ ] **Step 1: Write tests** asserting the inbox renders issue notices with a View Shipment link and `archiveNotification` produces the issue title, message, and request ID.
- [ ] **Step 2: Run** `npx vitest run test/requestOperationsUi.test.ts test/notificationInboxPresentation.test.ts test/notificationHistory.test.ts` and verify new assertions fail before implementation.
- [ ] **Step 3: Implement** the notice presentation and archive label using the existing inbox patterns.
- [ ] **Step 4: Run** `npx vitest run test/requestOperationsUi.test.ts test/notificationInboxPresentation.test.ts test/notificationHistory.test.ts`; all tests pass.

### Task 4: Integration verification

**Files:**
- Test: `test/requestFollowup.test.ts`, `test/shipmentIssues.test.ts`, `test/requestOperationsUi.test.ts`, `test/notificationInboxPresentation.test.ts`, `test/notificationHistory.test.ts`

- [ ] **Step 1: Run** `npx vitest run test/shipmentIssues.test.ts test/shipmentReceipts.test.ts test/shipmentCaseTracking.test.ts test/requestFollowup.test.ts test/requestOperationsUi.test.ts test/notificationInboxPresentation.test.ts test/notificationHistory.test.ts`.
- [ ] **Step 2: Run** `npm test` and `npm run build` because the shared request JSON contract and notice result contract changed.
- [ ] **Step 3: Review** the final diff for role scoping, stable notice IDs, request read/archive flow, and preserving prior issue events.
