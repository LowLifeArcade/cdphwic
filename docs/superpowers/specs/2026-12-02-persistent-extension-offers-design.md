# Medical Documentation Extension Offers

## Intent

Make medical documentation extension offers easy for Local Agencies to find, while giving CDPH/WIC and Admin a clear way to set the offer window and review late submissions.

## Goals

- Put offers in a dedicated **Extension Offers** tab in the Requests view, with a count and direct review links.
- Keep an **Extension offered** request-row marker and filter for Local Agencies, CDPH/WIC, and Admin.
- At offer time, require CDPH/WIC or Admin to set an inclusive eligibility start and end date.
- Block Local Agency submissions before the start date. Keep an eligible offer visible before its start so the agency can find it.
- Allow a submission for five calendar days after the end date as a late request; clearly flag it for CDPH/WIC/Admin to decide through the existing approve/deny review. Preserve the offer window and late state on the submitted extension for accurate review. After the grace period, block submission until staff updates the window.
- Require Local Agencies to choose Health Insurance on the extension form and, for Medi-Cal, choose Medi-Cal Status. Start these fields blank even when the source request has values, so the agency confirms them for the extension.
- Keep extension duration, age-out, source attachment, agency scoping, request revisions, authorization, and feature-flag rules intact. A date window never overrides medical eligibility.

## Boundaries

- Only Local Agencies see the Extension Offers tab and submit an extension.
- CDPH/WIC and Admin see the row marker/filter, set or update the inclusive date window, and decide late requests through the normal review controls.
- Notifications remain an additional reminder.
- Do not deploy or change production data.

## Approaches considered

- Dedicated tab within Requests: gives offers a clear home without adding a separate navigation page. **Chosen.**
- Persistent card above the request list: keeps offers on the same page but pushes the main workload down.
- Separate Offers page: adds another destination to check.

## Implementation calls

- Show eligible upcoming, current, grace-period, and expired offers in the tab. Upcoming requests cannot submit until the start date. Requests submitted within five calendar days after the end date are visibly marked for staff review. After the grace period, staff can update the eligibility window to reopen the offer.
- Treat both eligibility dates as inclusive calendar dates in the app’s local date convention.
- Require fresh Health Insurance selection; require Medi-Cal Status only when the selected Health Insurance is Medi-Cal.
- Use a shared date-window policy in the client and server. Enforce early blocks and late markers on the server; record the offered window and whether submission was late on the extension request so later changes to the source offer cannot rewrite review context.
