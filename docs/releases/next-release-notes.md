# Release notes: next release (draft)

The version number is decided at release. These changes are not in v0.10.1;
see the [v0.10.1 notes](v0.10.1-release-notes.md) for the published features.

## Customer phone visibility

Under **Admin → Users → Edit User → Customer phone numbers**, a company
administrator can choose **Allow full numbers** or **Mask numbers** for another
staff account. Administrators can reveal numbers by default; other staff need an
explicit grant. List previews stay masked for everyone; permitted staff can reveal
individual numbers where offered. The setting applies to customer record views
and standard company and lead CSVs without widening record or export access.

The change takes effect on the staff member's next request. It cannot remove
numbers already viewed or downloaded. Customer-portal behavior, attachments, and
free-text notes are unchanged.

## Collect a second phone number

Go to **Admin → Custom Fields → Applicant → Add Field**, choose **Phone number**,
and use a label such as **Second phone**. Leave **Required** unchecked if the
number is optional. Staff can enter a value when creating an inquiry or, with
applicant edit access, on the existing Applicant 360° page. The field preserves
leading zeros and country codes and uses the same phone visibility rules.

## Booking and installment dates

New drafts start on today's date in India. Staff can still change the booking
date. The confirmation screen and installment schedule display DD-MM-YYYY.
These changes leave existing booking dates and interest calculations intact.

## Native installation and recovery

The installer verifies the Prisma and tsx launchers in the staged API.
[Staff recovery](../docs/installation.md#8-recovering-a-lost-admin-password-or-2fa)
now handles passwords starting with a hyphen. Use the staff member's current
login email. A normal password reset leaves two-factor authentication in place.

## Upgrade notes

The candidate adds one nullable staff preference column. Existing accounts use
the inherited defaults described above; no stored phone values are rewritten.
Review the policy before upgrading if an integration expects full numbers in
record details or CSVs under a non-administrator account.

**First native upgrade from v0.10.1 or earlier.** The previous upgrade script
may finish without applying the new nginx logging configuration. After the
upgrade succeeds, follow the [nginx instructions](../docs/installation.md#nginx-access-log-privacy)
to run the helper and verify the result. Custom sites need manual review.
The stock format omits query strings and Referer from new site access logs.
It does not change earlier logs, error logs or upstream proxy logs.

Keep the previous application release and a verified pre-upgrade backup.
Restoring a database and uploads alone does not switch the running application
back. Rehearse recovery on an isolated copy and compare login, booking totals,
receipt allocations, remaining balances and uploads before resuming writes.

## Known limits carried forward

The [v0.10.0 notes](v0.10.0-release-notes.md) described several plans for
v0.10.1. Those dates were forecasts. The following limits still apply.

- The standard Accounts role lacks the customer lookup used by Receipt Entry
  and access to the broker screen. Post-sales reports can be limited to the
  caller's own bookings. Review these workflows using the intended staff roles.
- The booking wizard lists active GST rates without filtering by the booking
  date. Check the applicable rate before confirming a booking.
- Transfers take effect immediately. A transferred booking needs a payment
  plan created separately on the installment schedule. Transfers, refunds and
  interest waivers are API-only. Review them against the ledger before acting.
- The booking date display change does not move the delay-interest rule's
  effective day to IST. That calculation still uses the UTC day.
