# Save Issuance Button Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a clearly labeled Issuance save action that works without Next Steps.

**Architecture:** Reuse `saveStaffFields(false)` in `RequestDetailDrawer.vue`; do not add a new persistence path. Pin the UI contract in `requestOperationsUi.test.ts`.

**Tech Stack:** Vue/Nuxt, TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-02-save-issuance-button-design.md`

## Global Constraints

- Keep the existing general `SAVE` behavior and Next Steps requirement unchanged.
- Use the existing formula authorization validation and request save path.
- No API or persistence contract changes.

## Review Focus

- Empty Next Steps: Save Issuance must call the optional-Next-Steps path.
- Save pending: the new action must disable while saving.
- General request save: its required Next Steps validation must remain unchanged.

---

### Task 1: Add and verify the dedicated action

**Files:**
- Modify: `app/components/RequestDetailDrawer.vue`
- Test: `test/requestOperationsUi.test.ts`

- [x] Add a failing UI contract test asserting a `Save Issuance` button calls `saveStaffFields(false)`.
- [x] Run `npx vitest run test/requestOperationsUi.test.ts` and confirm that assertion fails.
- [x] Add the button beside the Issuance heading, disabled while `saving`, with `@click="saveStaffFields(false)"`.
- [x] Re-run the focused test and confirm it passes.

Task verification: `npx vitest run test/requestOperationsUi.test.ts` → 29/29; `npm test` → 795/795; `npm run build` → complete.
