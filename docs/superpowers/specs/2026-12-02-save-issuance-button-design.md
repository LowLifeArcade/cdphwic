# Save Issuance Button

## Intent

Give staff a clearly labeled way to persist formula authorizations and their supply plan from the Issuance section, without requiring Next Steps.

## Scope and constraints

Add a `Save Issuance` button beside the Issuance heading. It calls the existing `saveStaffFields(false)` path, which validates and saves formula authorizations, approved totals, product ID, and staff notes while omitting the Next Steps requirement. Keep the existing general `SAVE` action and its required Next Steps behavior unchanged. No API or persistence contract changes.

## Approaches

- Add a separate save path: duplicates validation and persistence behavior.
- Reuse the existing optional-Next-Steps save path: smallest change and keeps issuance persistence in one place. **Chosen.**

## Verification

Add a focused UI contract check for the labeled button and its handler, then run `npx vitest run test/requestOperationsUi.test.ts`.
