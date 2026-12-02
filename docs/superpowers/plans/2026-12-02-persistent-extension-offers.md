# Persistent Medical Documentation Extension Offers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make active medical documentation extension offers easy for Local Agencies to find and make offered requests easy for CDPH/WIC, Admin, and agencies to identify in the Requests list.

**Architecture:** Add one shared eligibility helper in `shared/documentationExtensions.ts`, reuse it from notification generation and the Requests list, and extend the shared request-list tag filter. `RequestList.vue` owns the flag-gated Local Agency offer section and row marker/filter UI.

**Tech Stack:** Nuxt/Vue 3, TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-02-persistent-extension-offers-design.md`

## Global Constraints

- Gate new offer visibility behind `medicalDocumentationExtensions`.
- Only Local Agencies see the actionable offers section; all request-list roles may see the offer marker and filter.
- Active offers use the shared eligibility rules; hide actionable offers when withdrawn, no eligible months remain, or the participant has aged out.
- Preserve agency scoping, request payloads, authorization, revisions, and extension submission behavior.
- Keep notifications as an additional reminder; do not change notification behavior.
- No production deploy or production data changes.

## Review Focus

- Feature flag disabled: no added offers section, offer marker, or offer filter (cover with focused UI test).
- Active offers after extension submissions: list only if shared policy still reports eligible months (policy test).
- Withdrawn, exhausted, or aged-out offers: omit from Local Agency section; marker/filter reflect only the active offer setting (helper and filter tests).
- Staff roles versus Local Agency: only agencies get action links; staff can still find attached offers (UI source assertions).
- Current list search/status filters: offer discovery remains independent of the existing list filters, and the new tag filter composes with them (filter test).
- Identity switch during request refetch: a response from the prior role must not render offer names or links (request identity test).

---

### Task 1: Centralize offer availability

**Files:**
- Modify: `shared/documentationExtensions.ts`
- Modify: `server/utils/requestNotices.ts`
- Test: `test/documentationExtensionPolicy.test.ts`

**Interface:**
- Produce `documentationExtensionOfferAvailable(source: RequestRecord, linkedExtensions: RequestRecord[], fallbackDate: string): boolean` in the shared module.
- It returns true only when the offer is enabled, the source has eligible documentation metadata, eligible duration and DOB, remaining documentation months, and a valid suggested start date that is not after the participant’s fifth birthday.
- Reuse this helper when generating agency extension notices.

- [x] Add policy cases for active, withdrawn, exhausted, missing-document, and aged-out offers.
- [x] Run `npx vitest run test/documentationExtensionPolicy.test.ts` and confirm the new expectations fail before implementation.
- [x] Implement the helper using the existing `documentationExtensionSuggestedStartDate` and `evaluateDocumentationExtension` functions.
- [x] Replace the duplicated eligibility condition in `server/utils/requestNotices.ts` with the shared helper.
- [x] Run `npx vitest run test/documentationExtensionPolicy.test.ts test/requestFollowup.test.ts`.

### Task 2: Filter and identify offered requests

**Files:**
- Modify: `shared/requestListFilters.ts`
- Modify: `app/components/RequestList.vue`
- Test: `test/requestListSections.test.ts`
- Test: `test/requestOperationsUi.test.ts`

**Interface:**
- Extend `RequestTagFilter` with `extension-offer`.
- `filterAndSortRequests` matches `extension-offer` when `request.documentationExtensionOffer?.enabled === true`.
- Under the extension feature flag, show an “Extension offered” marker on those rows and an “Extension offered” choice in the tag filter for every role.

- [x] Add behavioral filter tests for enabled versus disabled offers and filter composition.
- [x] Run `npx vitest run test/requestListSections.test.ts` and confirm the new expectations fail before implementation.
- [x] Implement the new shared tag filter and flag-gated row marker/filter option.
- [x] Add focused UI assertions for the marker and flag gate.
- [x] Run `npx vitest run test/requestListSections.test.ts test/requestOperationsUi.test.ts`.

### Task 3: Add persistent Local Agency offers section

**Files:**
- Modify: `app/components/RequestList.vue`
- Test: `test/documentationExtensionUi.test.ts`

**Interface:**
- Derive eligible offers from `props.requests`, grouping source requests with linked extension requests and filtering through `documentationExtensionOfferAvailable` using `localDate()`.
- Render a feature-flagged “Extension offers” section for `identity === 'agency'`, independent of the selected request tab and table filters.
- Each offer identifies the participant and product and links directly to `/requests/extensions/:id` with “Review extension”.

- [x] Add UI coverage for agency-only visibility, direct route linking, and the feature flag.
- [x] Implement the computed eligible offers and section in `RequestList.vue`; keep request search and existing list selection behavior unchanged.
- [x] Run `npx vitest run test/documentationExtensionUi.test.ts test/documentationExtensionFeatureFlag.test.ts test/documentationExtensionPolicy.test.ts test/requestListSections.test.ts test/requestOperationsUi.test.ts`.

### Task 4: Hide stale requests while view identity changes

**Files:**
- Modify: `shared/requestScope.ts`
- Modify: `app/pages/requests/index.vue`
- Test: `test/requestScope.test.ts`
- Test: `test/requestOperationsUi.test.ts`

**Interface:**
- Add `requestUserMatchesIdentity(user: SessionUser | undefined, identity: 'admin' | 'agency' | 'internal'): boolean`.
- The Requests page hides its filters and list and shows a loading status until the response's user matches the selected identity.

- [x] Add behavioral identity-match tests and a page guard assertion.
- [x] Run the focused tests and confirm they fail before implementation.
- [x] Gate the filter controls and request list on the current response identity.
- [x] Run `npx vitest run test/requestScope.test.ts test/requestOperationsUi.test.ts`.
