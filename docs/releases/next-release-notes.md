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

## Upgrade notes

The candidate adds one nullable staff preference column. Existing accounts use
the inherited defaults described above; no stored phone values are rewritten.
Review the policy before upgrading if an integration expects full numbers in
record details or CSVs under a non-administrator account.
