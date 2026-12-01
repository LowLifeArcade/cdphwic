# Request More Info documents Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let agencies attach documents to Request More Info replies, display them to agency and staff users, expose a merged request PDF, and restore legacy reviewer-message visibility.

**Architecture:** Store uploaded file bytes in the private `PRESCRIPTIONS` R2 bucket and attachment metadata in the response record. Add authorized upload/read/complete-file endpoints. Generate the complete PDF on demand with `pdf-lib`, including the Authorization only after all active order and transfer shipments are verified received. Resolve missing legacy sender roles from known account identities when returning requests and notices.

**Tech Stack:** Nuxt server routes, Vue, shared TypeScript domain, Cloudflare D1/R2, `pdf-lib`, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-request-more-info-documents-design.md`

## Global Constraints

- Keep uploads in private R2 and check request access for every read/write.
- Preserve request identity, revision checks, and D1 guarded writes.
- Accept PDF, JPG, PNG, and WEBP uploads at up to 10 MB each; convert images to PDF pages where required.
- Include the Authorization form only after every non-replaced order/transfer shipment is verified received.

## Review Focus

- Legacy responses without `respondedAs` must be attributed to the actual sender role in the thread and notifications.
- Stale revisions or unauthorized agencies must not attach or retrieve files.
- R2 uploads must be removed if the guarded request write fails.
- Unsupported/corrupt files must fail cleanly without producing partial PDFs.
- Replaced shipments must not block the received gate; any outstanding active shipment must.

### Task 1: Normalize legacy message roles

**Files:** `server/features/requests/persistence.ts`, `server/utils/requestNotices.ts`, `shared/domain.ts`, `test/requestFollowup.test.ts`

- [ ] Add failing tests for legacy reviewer replies appearing in agency notices and legacy agency replies remaining correctly attributed.
- [ ] Run the focused tests and confirm failure.
- [ ] Normalize missing `respondedAs` from the recorded sender identity when reading persisted request data and notices.
- [ ] Run `npx vitest run test/requestFollowup.test.ts test/requestConversationSync.test.ts`.

### Task 2: Reply attachments and secure file retrieval

**Files:** `shared/domain.ts`, `server/features/requests/conversation.ts`, `server/api/requests/[id]/more-info-reply.post.ts`, `server/api/requests/[id]/more-info-attachments/[attachmentId].get.ts`, `server/utils/prescriptionStorage.ts`, `test/requestFollowup.test.ts`, new route tests

- [ ] Add failing tests for reply metadata, type/size validation, cross-agency denial, stale revision cleanup, and authorized download.
- [ ] Run the focused tests and confirm failure.
- [ ] Add a multipart reply route that stores files in R2, writes metadata through the existing guarded conversation flow, and deletes newly stored objects if the write fails.
- [ ] Add an authorized attachment read route that resolves only attachment keys recorded on the request.
- [ ] Run focused conversation and upload route tests.

### Task 3: Complete PDF generation and header access

**Files:** `server/api/requests/[id]/complete-file.pdf.get.ts`, `server/utils/completeRequestPdf.ts`, `app/components/RequestDetailDrawer.vue`, `app/components/RequestMoreInfoAttachments.vue`, `test/authorizationForm.test.ts`, new route tests

- [ ] Add failing PDF tests for source order, images, current Authorization inclusion only after all active shipments are received, and exclusion while any active shipment is outstanding.
- [ ] Run tests and confirm failure.
- [ ] Generate a merged PDF from prescription, More Info uploads, and conditionally the current Authorization form.
- [ ] Add a document control next to Rx with links to individual uploads and the complete PDF; display upload controls with Local Agency replies.
- [ ] Run focused PDF, route, and UI checks.

### Task 4: Integration verification

**Files:** `docs/feature-map.md`

- [ ] Update the feature map with the upload and complete-file owner and focused checks.
- [ ] Run `npm test` and `npm run build`.
- [ ] Review `git diff --check` and confirm no unrelated files changed.
