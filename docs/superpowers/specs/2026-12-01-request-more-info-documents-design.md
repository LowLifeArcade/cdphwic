# Request More Info documents

## Intent

Let Local Agencies attach documents to Request More Info replies and make them easy for Local Agency, Admin, and CDPH/WIC users to retrieve from the request screen.

## Design

- Attach each upload to the reply it accompanies. Store file bytes in the existing private R2 bucket and only sanitized attachment metadata in the request conversation.
- Show a document control beside the Rx control at the top of the request screen, with access to the More Info uploads.
- Provide a single PDF that includes the request's prescription and its More Info uploads. Include the current Authorization form only after every order and agency transfer is verified received. Render JPG and PNG as PDF pages; retain WEBP files as embedded attachments in the PDF because the PDF library cannot render WEBP directly.
- Preserve request access checks for upload and download. Keep existing upload constraints: PDF, JPG, PNG, or WEBP, up to 10 MB per file.
- Normalize legacy conversation response sender roles when absent, so Admin/CDPH/WIC messages appear in the Local Agency thread and notifications.

## Approaches considered

- Attach files to each reply and merge the request documents on demand (selected): preserves message context and provides one complete file without storing redundant generated PDFs.
- Keep one shared request-level attachment list: easier to upload, but loses which reply a file belongs to.
- Store generated merged PDFs: faster repeat downloads, but requires invalidation when files or authorizations change.

## Scope

No changes to existing prescription upload behavior, authorization content, or request access policy. Add focused tests for conversation roles, upload/download authorization, and PDF merging.
