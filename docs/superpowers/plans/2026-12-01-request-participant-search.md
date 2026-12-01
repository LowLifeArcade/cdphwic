# Requests Participant Search Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let staff find requests by participant name in the selected request status tab.

**Architecture:** Extend the shared request-list filter helper with a participant-name query and pass the submitted query from a labeled search form in `RequestList.vue`. Keep tab counts and current sorting unchanged.

**Tech Stack:** Nuxt 4, Vue 3, TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-request-participant-search-design.md`

## Global Constraints

- Search only the currently selected Active, Completed, or All tab.
- Matching is case-insensitive, submitted with Enter or the Search button, and composes with delivery and tag filters.
- Keep status tab counts independent of the search.
- Do not change request loading, authorization, or shared topbar search.

## Review Focus

- Empty query retains all requests; whitespace-only query behaves as empty.
- Search is case-insensitive and matches participant name only.
- Existing delivery/tag filtering and sort behavior remain intact when a query is supplied.
- The UI search query is applied after status section selection, so tab counts do not change.

---

### Task 1: Add participant name matching to request list filters

**Files:**
- Modify: `shared/requestListFilters.ts`
- Test: `test/requestListSections.test.ts`

**Interfaces:**
- Extend `filterAndSortRequests(requests, delivery, tag, sort, participantQuery?)`; default `participantQuery` to an empty string so existing callers remain valid.

- [ ] **Step 1: Write failing tests** for case-insensitive participant matching, whitespace/empty query, and composition with existing filters.
- [ ] **Step 2: Run** `npx vitest run test/requestListSections.test.ts` and confirm the query behavior fails.
- [ ] **Step 3: Implement** trimmed, case-insensitive substring matching on `participantName` before the existing filters and sort.
- [ ] **Step 4: Run** `npx vitest run test/requestListSections.test.ts` and confirm it passes.

### Task 2: Add the Requests list search control

**Files:**
- Modify: `app/components/RequestList.vue`
- Test: `test/requestOperationsUi.test.ts`

**Interfaces:**
- Add `participantSearchDraft` and `participantQuery` refs plus `submitParticipantSearch()`; pass the submitted query as the fifth argument to `filterAndSortRequests` after selecting the active status section.

- [ ] **Step 1: Add a focused UI contract assertion** that the request list exposes a participant-name search input.
- [ ] **Step 2: Run** `npx vitest run test/requestOperationsUi.test.ts` and confirm the assertion fails.
- [ ] **Step 3: Add** a labeled search form with a “Search” submit button and placeholder “Search participant name” to the existing request list controls; Enter submits the form.
- [ ] **Step 4: Run** `npx vitest run test/requestOperationsUi.test.ts test/requestListSections.test.ts` and confirm both suites pass.

