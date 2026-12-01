# Requests participant search

## Intent

Let staff find requests by participant name on the Requests page. Matching is case-insensitive and updates as the user types.

## Goals and non-goals

- Search participant names in the currently selected Active, Completed, or All tab.
- Compose the search with the existing delivery and tag filters, preserving the current sort.
- Keep status tab counts based on all requests, independent of the search.
- Do not change request loading, authorization, or the shared topbar search.

## Approaches

- **Recommended: filter in `RequestList`.** Add a name query alongside its existing controls and apply it to the requests for the selected status tab before delivery/tag filtering and sorting. This keeps the search scoped to the request list and lets all current filters compose.
- **Filter in the page.** Filter the request array in `requests/index.vue` and pass the narrowed list to `RequestList`. This mixes list search with page-level agency/rep filtering and complicates the tab counts.
- **Use the shared topbar.** This would make search global across pages and requires defining broader behavior; it does not fit a request scoped specifically to the Requests page.

## Constraints and builder choices

Reuse `shared/requestListFilters.ts` for the browser-free filtering rule and its focused tests. Add a labeled search input to the controls in `app/components/RequestList.vue`. The builder may choose concise placeholder text and keep the existing layout responsive.
