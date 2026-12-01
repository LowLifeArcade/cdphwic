# Anticipated Shipment Count Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Show the Requests list count-only total using anticipated shipment rows while keeping draft shipment details private from Local Agency users.

**Architecture:** `withoutShipmentDrafts` will calculate and expose a count of meaningful planned rows before dropping the drafts. `shipmentListSummary` will use this as a lower bound for the total and awaiting count, leaving received counts and ETA calculations based on actual published shipment rows.

**Tech Stack:** TypeScript, Vue/Nuxt, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-anticipated-shipment-count-design.md`

## Global Constraints

- Preserve request identity, authorization, and shipment privacy.
- Exclude empty placeholders from the anticipated count.
- Do not change shipment persistence or order planning behavior.

## Review Focus

- Empty placeholder rows must not inflate the count: test count-only sanitization with a placeholder.
- Planned rows, including split-source shipments, must affect the anticipated total: test multiple meaningful drafts.
- Published shipment receipts remain the numerator: test received count stays unchanged while anticipated count raises total.
- Existing requests without an anticipated count retain current totals: retain existing summary tests.
- Local Agency responses must not expose shipment draft data or distributor details: extend privacy test.

---

### Task 1: Publish anticipated count and reflect it in list summary

**Files:**
- Modify: `shared/domain.ts`
- Modify: `shared/shipmentPublishing.ts`
- Modify: `shared/shipmentCaseTracking.ts`
- Test: `test/shipmentPublishing.test.ts`
- Test: `test/shipmentCaseTracking.test.ts`

**Interfaces:**
- `RequestRecord.anticipatedShipmentCount?: number` is a count-only public summary field.
- `withoutShipmentDrafts` sets it to the number of `hasShipmentDetails` rows in `shipmentDrafts`.
- `shipmentListSummary` uses the maximum of actual row count and anticipated count for `total`; `awaiting` is at least `total - received - replaced`.

- [x] Add tests proving a Local Agency sanitized request includes only the count, counts meaningful rows, excludes empty placeholders, and does not expose `shipmentDrafts` or supplier details.
- [x] Run `npx vitest run test/shipmentPublishing.test.ts` and confirm the new tests fail because the count is absent.
- [x] Add the optional count field to the request type, compute it before stripping drafts, and use it as a lower bound in list summary totals/awaiting.
- [x] Run `npx vitest run test/shipmentPublishing.test.ts test/shipmentCaseTracking.test.ts test/requestListSections.test.ts` and confirm all pass.
- [x] Run `npm test` and `npm run build` for integration verification.
