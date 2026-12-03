# Shipment Issue Notifications

## Intent

Notify the other party when a shipment issue changes, so Local Agencies and CDPH/WIC do not need to discover reports by reopening requests.

## Goals

- Notify CDPH/WIC when a Local Agency reports or updates a shipment issue.
- Notify the Local Agency when CDPH/WIC reports or updates an issue, responds, resolves it, or reopens it. Responses and resolution actions by a Local Agency notify CDPH/WIC.
- Keep each event available in the existing notification inbox and history, with the existing per-user read tracking.
- Link each notice to the affected request and shipment.

## Non-goals

- Email, SMS, push notifications, or changing the shipment issue workflow.
- Backfilling alerts for issue actions that happened before deployment.
- Changing replacement shipment availability or shipment feature flags.

## Approaches

1. Append issue events to the request's existing shipment JSON and derive notices from those events. This follows the current request-notice model and needs no migration. **Selected:** it preserves each action and gives every alert a stable read identity.
2. Add a dedicated notification table with transactional writes. This separates notices from request state but adds a schema migration and a new write path.

## Design

Each shipment issue stores an append-only event for report, update, response, resolution, or reopening. The event records a stable ID, action, actor side, and timestamp. Notice generation returns events only to the opposite party, scoped to the request's agency/reviewer access. Existing `surplus_notice_reads` continues to track read state per user; opening or marking a notice read archives it through the current inbox flow.

The notification inbox identifies these as shipment issue updates and links to the request's Shipments section. Issue deletion does not create a notice. Previously saved issues remain visible as they are today; only actions recorded after deployment create new alerts.

## Constraints and implementation calls

- Store events in the existing D1 request JSON and preserve guarded request writes.
- Keep request access and role checks as the source of authorization.
- Use the existing in-app inbox; no new notification channel or database migration.
