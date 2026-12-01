# Anticipated Shipment Count in Request List

## Intent
Show Local Agency users the number of shipments anticipated by the saved supply plan in the Requests list. The `N of X fully received` status should count planned shipments while keeping draft shipment details, including distributor identity, private until they are published.

## Scope
- Compute a count from meaningful planned shipment rows, excluding empty placeholders.
- Include the count-only value in non-reviewer request responses without exposing shipment drafts.
- Use the larger of published shipment rows and the anticipated count as the list summary total; preserve received and completed shipment calculations.
- Cover placeholder filtering, planned shipments, and published shipment behavior in focused tests.

## Approaches
- **Count-only total (selected):** expose only the anticipated row count; preserves shipment privacy and answers how many shipments are expected.
- Expose planned shipment rows: gives more detail, but conflicts with keeping distributor and shipment details private before ETA confirmation.
- Derive from formula or order quantities: does not reliably represent separate shipments, especially split orders and transfers.

## Constraints
Preserve existing request identity, authorization, and shipment privacy. Do not change shipment persistence or order planning behavior.
