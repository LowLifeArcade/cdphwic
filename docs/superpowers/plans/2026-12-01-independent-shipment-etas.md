# Independent Shipment ETAs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let staff send any planned shipment ETA as soon as it is ready, with later receipt and issue actions still attached to that shipment.

**Architecture:** Add an immutable `shipmentId` to shipment plan and published rows. Keep planned display order separate from publication order, join draft and published rows by ID, and make shipment-specific commands target IDs. Preserve index-based interpretation for existing records and requests that omit IDs.

**Tech Stack:** Nuxt/Vue, TypeScript, shared workflow modules, Nitro API handlers, D1 JSON request records, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-independent-shipment-etas-design.md`

## Global Constraints

- Keep request/product changes in focused feature modules.
- Preserve UI, HTTP payloads, authorization, request revisions and immutable identity, D1 JSON format, and inventory transaction boundaries unless explicitly changing them.
- Preserve compatibility for existing records that do not yet have shipment IDs.
- Keep unsent shipment details private as drafts; do not publish blank placeholders or another shipment's unsent details.
- Do not deploy, migrate a remote database, or change production data.

## Review Focus

- Sending shipment 2 before shipment 1, then sending shipment 1, must preserve both shipment identities and status. Pin in `test/shipmentPublishing.test.ts`.
- An unsent plan must not appear in an agency response when a different shipment is sent. Pin in `test/shipmentPublishing.test.ts`.
- Receipts, issues, and case actions after out-of-order publication must affect the intended shipment. Pin in `test/shipmentReceipts.test.ts`, `test/shipmentCaseTracking.test.ts`, and `test/shipmentIssues.test.ts`.
- An old record or old client command without `shipmentId` must retain its existing index-based behavior. Pin in `test/shipmentPublishing.test.ts` and `test/submissionRoutes.test.ts`.
- A stale request revision or shipment ID must not attach changes to another shipment or bypass write guards. Pin in `test/submissionRoutes.test.ts`.

---

### Task 1: Add stable IDs to shipment plans

**Files:**
- Modify: `shared/domain.ts`
- Modify: `shared/requestShipments.ts`
- Modify: `shared/shipmentPublishing.ts`
- Test: `test/requestShipments.test.ts`
- Test: `test/shipmentPublishing.test.ts`

**Interfaces:**
- Add optional `shipmentId?: string` to the shipment row type for legacy JSON compatibility.
- Add a shared helper that resolves a draft row to its published row by `shipmentId`, falling back to the old index only when IDs are absent.
- New draft IDs are assigned by the server on first persistence and retained on subsequent saves.

- [ ] **Step 1: Write failing tests** for assigning IDs to new draft rows, preserving IDs across saves, matching drafts to published rows when publication order differs, and retaining legacy index matching.
- [ ] **Step 2: Run** `npx vitest run test/requestShipments.test.ts test/shipmentPublishing.test.ts`; confirm the new assertions fail.
- [ ] **Step 3: Implement** the optional row field, ID assignment, and shared matching helper without changing legacy serialized fields.
- [ ] **Step 4: Rerun** the focused tests and confirm they pass.

### Task 2: Publish any ready shipment independently

**Files:**
- Modify: `server/features/requests/shipments.ts`
- Modify: `shared/shipmentPublishing.ts`
- Test: `test/shipmentPublishing.test.ts`

**Interfaces:**
- The send command identifies the selected planned row by `shipmentId`; keep `sendEtaShipmentIndex` as a compatibility fallback for older callers.
- `staffShipmentRows(request)` returns planned rows in plan order, joined to published data by ID.
- Published rows remain compact and contain only shipments whose ETA has been sent.

- [ ] **Step 1: Write failing tests** for sending the second of two planned shipments first, then sending the first; assert the IDs, ETAs, status, and stable published rows.
- [ ] **Step 2: Run** `npx vitest run test/shipmentPublishing.test.ts`; confirm the out-of-order case fails with the current sequential guard.
- [ ] **Step 3: Implement** ID-based draft/published association, independent ETA publication, and status calculation that remains open until all required shipments are sent.
- [ ] **Step 4: Add and run a failing-then-passing assertion** that the other planned shipment remains private in the agency response.
- [ ] **Step 5: Rerun** `npx vitest run test/shipmentPublishing.test.ts` and confirm all publishing cases pass.

### Task 3: Target shipment commands by stable ID

**Files:**
- Modify: `shared/shipmentReceipts.ts`
- Modify: `shared/shipmentIssues.ts`
- Modify: `shared/shipmentCaseTracking.ts`
- Modify: `shared/shipmentPolicy.ts`
- Modify: `shared/shipmentDeletion.ts`
- Modify: `server/features/requests/shipmentReceipts.ts`
- Modify: `server/features/requests/shipmentActions.ts`
- Modify: `server/api/requests/[id].put.ts`
- Modify: `server/api/requests/[id]/evidence/labels.post.ts` and related evidence handlers as required by their current route contract
- Tests: `test/shipmentReceipts.test.ts`, `test/shipmentIssues.test.ts`, `test/shipmentCaseTracking.test.ts`, `test/distributors.test.ts`, `test/shipmentEvidenceRoutes.test.ts`, `test/submissionRoutes.test.ts`

**Interfaces:**
- Shipment-specific commands accept `shipmentId` and resolve their target by ID. Preserve optional index input for old records and clients.
- Receipt selections, issue commands, case commands, policy commands, deletion, and evidence uploads all resolve to the same shipment row before applying existing validation and transaction logic.

- [ ] **Step 1: Add failing tests** showing ID-targeted receipt, issue, case, policy, deletion, and evidence operations affect the intended row when publication order differs from plan order.
- [ ] **Step 2: Run** the listed focused suites and confirm the new assertions fail.
- [ ] **Step 3: Implement** ID resolution in shared command handlers and route adapters while retaining authorization and revision guards.
- [ ] **Step 4: Rerun** the listed focused suites and confirm they pass, including legacy index-based route tests.

### Task 4: Wire shipment IDs through the staff and agency UI

**Files:**
- Modify: `app/components/RequestDetailDrawer.vue`
- Modify: `app/components/ShipmentReceiptPanel.vue`
- Modify: `app/components/ShipmentIssuePanel.vue`
- Modify: `app/components/ShipmentCasePanel.vue`
- Modify: `app/components/ShipmentEvidencePanel.vue`
- Modify: shipment UI components that produce shipment-specific commands
- Test: `test/requestOperationsUi.test.ts`

**Interfaces:**
- UI rows retain their `shipmentId`; panels use it for commands while keeping the current planned display order and labels.
- Existing `index` props may remain for display and legacy compatibility, but must not select a different shipment when an ID is present.

- [ ] **Step 1: Write failing UI contract tests** for a later planned shipment showing its own published ETA/receipt controls after it is sent first.
- [ ] **Step 2: Run** `npx vitest run test/requestOperationsUi.test.ts`; confirm the current index-based row association fails the new cases.
- [ ] **Step 3: Implement** ID-based row joining and command payloads in the drawer and shipment panels.
- [ ] **Step 4: Rerun** the focused UI suite and confirm shipment labels, draft state, and actions map to the right row.

### Task 5: Verify integration and document the contract

**Files:**
- Modify: `docs/feature-map.md` only if shipment identity ownership or test mapping changes.
- Tests: focused shipment suites listed above.

- [ ] **Step 1: Run focused checks:** `npx vitest run test/requestShipments.test.ts test/shipmentPublishing.test.ts test/shipmentReceipts.test.ts test/shipmentIssues.test.ts test/shipmentCaseTracking.test.ts test/distributors.test.ts test/shipmentEvidenceRoutes.test.ts test/submissionRoutes.test.ts test/requestOperationsUi.test.ts`.
- [ ] **Step 2: Run** `npm test` and `npm run build` because the change modifies shared shipment contracts.
- [ ] **Step 3: Review** the diff for private draft leakage, ID mutation, stale-write bypasses, and changed inventory or receipt semantics; update the feature map if ownership changed.
