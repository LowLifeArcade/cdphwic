# Medical documentation extension feature flag

The extension workflow is disabled by default. Set `NUXT_PUBLIC_MEDICAL_DOCUMENTATION_EXTENSIONS=true` in the Nuxt runtime configuration to enable it.

With the flag enabled, CDPH/WIC or Admin can offer or withdraw an extension from a source request's Next Steps area. The source agency receives an in-app notice. The agency reviews the prefilled request, updates its Benefits Start Date and requested benefit months, adds a note, and submits it for ordinary staff review.

The extension links to the source request and reuses its medical attachment. The server checks the active offer, agency scope, source revision, remaining duration, and participant age when the extension is submitted. Documentation duration stays capped at six months. The fifth-birthday month is allowed only when Benefits Start Date is on or before the exact birthday date; starts after the birthday date and benefit months after that month are blocked. Staff can withdraw an offer when the documentation expires for the applicable six- or twelve-month renewal schedule or another reason. No email is sent.
