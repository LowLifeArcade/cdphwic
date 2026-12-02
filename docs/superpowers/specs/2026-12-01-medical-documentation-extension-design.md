# Medical documentation extensions

## Intent

Let CDPH/WIC and Admin offer a Local Agency a way to submit an extension using a still-valid medical document already attached to a request. The agency reviews a prefilled form, updates the Benefits Start Date, months requested, and a note, then submits it without uploading or re-entering the medical documentation.

## Goals

- Gate the complete extension workflow behind `NUXT_PUBLIC_MEDICAL_DOCUMENTATION_EXTENSIONS`, default off.
- Let only CDPH/WIC and Admin enable or withdraw an extension offer in the source request's Next Steps section.
- Notify the agency through the existing in-app notification inbox when an offer is enabled.
- Prefill an extension with the participant, provider, formula, shipping, and medical-document details from the source request. The agency can update the Benefits Start Date, requested months, and note before submission.
- Reuse and link the source medical document; do not accept an arbitrary attachment key from the browser.
- Enforce the feature flag, offer state, agency access, documentation duration, participant age, and remaining months on the server.
- Preserve existing request IDs, revisions, JSON persistence, and staff authorization workflow.

## Non-goals

- Change the ordinary New or Extension request workflow while the flag is off.
- Auto-approve the extension or issue product when the agency submits it.
- Add email notifications.
- Change the general maximum of three requested months in the existing Local Agency form.

## Approaches

- **Recommended: link extension requests to the source request.** Store the source request ID on each extension and the active offer on the source request in the existing request JSON. Reuse the source attachment through a server-validated source link. This fits current persistence and authorization patterns without a D1 schema migration. The request records remain the audit trail.
- **Create a separate medical-document record.** Move document duration, expiry, offer state, and usage to a new D1 entity referenced by requests. This provides a clearer document lifecycle if documents later need independent editing or many request workflows, but requires a migration, new persistence paths, and attachment ownership changes now.

The linked-request approach is selected for this version because each source document already belongs to a request, and the existing application stores request records as JSON in D1.

## Workflow

1. With the feature enabled, CDPH/WIC or Admin sees an extension control in Next Steps for a source request with a medical attachment and remaining eligible duration. Saving the offer records who enabled it and when.
2. The agency receives an in-app notice linked to that request. The notice remains available through the existing unread/read inbox behavior while the offer is active.
3. The agency selects **Request Extension**. The app opens a prefilled extension review form. Participant and medical details are carried forward and read-only. The agency can change Benefits Start Date, requested benefit months, and an extension note.
4. Submitting creates a new request linked to the source document, with `requestKind: 'extension'`. Normal staff review and authorization continue on that new request.
5. Staff can withdraw an offer. The server rejects requests when the offer is withdrawn, the source is no longer valid, or no duration remains.

## Duration and eligibility rules

- The source document's `durationMonths` is the total number of benefit months it supports and remains capped at six months. Twelve-month documentation renewal intervals do not permit a twelve-month duration on the form.
- **Consumption rule:** count distinct calendar months with a positive quantity in saved `benefitIssuances` across the source request and linked extensions. Also reserve months requested on a non-denied extension while it remains under review, so a second pending request cannot reuse those months. Remaining months equal `durationMonths` minus the union of used and reserved months, floored at zero. The application does not record full WIC benefit usage separately, so saved authorization months are the verifiable source for original usage.
- Requested months must be unique, fall within the remaining duration, and not exceed the existing three-month submission limit.
- Age-out rule: hard stop if the participant’s fifth birthday date is before the Benefits Start Date, including when it already occurred earlier in that same month. The fifth-birthday month is eligible when Benefits Start Date is on or before the birthday date; block benefit months after the birthday month.
- A staff member can withdraw an offer when the applicable six- or twelve-month renewal schedule, or another reason, makes the document unusable. The app does not infer which renewal interval applies; the active staff offer is the validity gate in addition to duration and age-out checks. The server rechecks the offer and eligibility when the agency submits.

## Data and security constraints

- Add optional source-link and offer metadata to `RequestRecord`; do not change the D1 JSON storage format beyond optional JSON properties.
- Keep the six-month duration cap and age-out month rule in one shared policy helper so policy changes can be made in one place. Runtime policy editing is out of scope.
- A new extension request must link to a valid source request in the same agency and document chain. The server copies the source attachment reference and inserts its attachment metadata for the new request; the browser cannot choose the storage key.
- Only reviewer identities (`internal` and `admin`) can change offer state. Only an agency user authorized for the source agency can submit an offered extension.
- When the flag is off, hide staff and agency controls, omit extension reminders, and reject extension-specific API actions. Existing requests and attachments remain intact.
- In-app notices use the existing request notice and per-user read-state flow. No email or external notification is sent.
- Extension submissions use the existing request persistence guard and preserve immutable request identity and revision behavior.

## Resolved implementation decisions

- The design counts distinct months with positive saved authorization quantities against the source duration. Months on a non-denied extension are reserved while pending so another request cannot claim them. The application does not track complete actual benefit usage, so saved authorization quantities remain the verifiable source usage.
- The design treats the staff offer state as the authority for applying the six- or twelve-month documentation renewal schedule because the current request record does not say which interval applies.
- The note is required, limited to 2,000 characters, and saved on the extension request as additional information. The review form shows the source attachment inline.
