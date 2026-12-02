# Independent shipment ETA design

## Intent

Allow CDPH/WIC staff to send the ETA for any planned shipment as soon as that shipment's details are ready. Sending one shipment must not depend on when an earlier shipment was entered or whether its ETA is ready.

## Goals and constraints

- Keep each planned shipment's identity attached to its sent ETA, receipt, issue, policy, and case history.
- Preserve the order of planned shipments in the UI and keep existing shipment JSON readable.
- Keep unsent shipment details private as drafts; do not publish blank placeholders or another shipment's unsent details.
- Preserve authorization, request revision checks, and existing inventory and transaction boundaries.

## Approaches

- Keep sequential sending: smallest change, but it retains the behavior the user says is wrong.
- Publish blank placeholders for earlier shipments: keeps array indexes, but exposes empty shipment rows and makes receipt/reporting code treat placeholders as real records.
- Add stable shipment IDs and associate drafts and published shipment records by ID: supports independent ETA timing without placeholders. This is the selected approach, despite the broader updates needed to receipt, issue, policy, case, and deletion actions that currently target array indexes.

## Design

Give each planned shipment an immutable ID that is retained when its ETA is sent. Keep draft display order separate from the order in which ETAs are sent. Match published rows back to their planned rows by ID, and have shipment-specific commands resolve their target by ID rather than relying on an array position that can change as other rows are published. Preserve compatibility for existing records that do not yet have IDs; populate IDs safely on writes and retain the existing behavior for their already-published shipment history.

Sending an ETA validates only the selected shipment and publishes that shipment. Other draft rows remain unsent and private. Overall request status continues to reflect whether all required shipments have been sent.

## Non-goals

- Changing what data is required to send an ETA.
- Changing distributor, agency-transfer, authorization, or inventory rules.
- Reordering planned shipments or changing their displayed labels.

## Verification

Add focused coverage for sending the second planned shipment before the first, then sending the first; verify each ETA, receipt, and issue remains attached to its original planned shipment. Cover legacy rows without IDs and ensure unsent draft details remain unpublished. Run the shipment publishing, receipt, case, issue, and request UI checks identified by the feature map.
