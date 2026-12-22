# HisaabFlow testing guide

Use [Login](https://hisab.creamcloud.org/login), [Register](https://hisab.creamcloud.org/register), [Platform administration](https://hisab.creamcloud.org/admin) and [Android download](https://hisab.creamcloud.org/download).

## What has been verified

Platform and client authentication use different accounts, passwords and sessions. You can use the same email for both. [Platform sign in](https://hisab.creamcloud.org/admin/login) is browser-only. The Android app uses client login. The existing starter workspace is preserved under its client account. New platform accounts do not create workspaces.

### Sign-in isolation

- [ ] Sign in at /admin/login. Open /login in another tab and use your client credentials. Check both dashboards and reload them.
- [ ] Sign out of one account and confirm the other still works. Repeat in reverse. A client signed in alone should be sent to /admin/login when opening /admin.
- [ ] Change the platform password from the portal header. Verify other platform sessions expire and the client password still works. Use Settings for client password changes. Update saved passwords after each change.
- [ ] Check that the Android app opens only client pages. Use a regular browser for platform administration. Registration at /register creates client accounts only.
- [ ] Run the remaining business tests with disposable data. They include financial changes.

## 1. Set up independent sessions

- [ ] Browser A uses the platform account. Sign in at /admin/login and open /admin and confirm the organization list and global metrics. Never share that login with clients or staff.
- [ ] Browser B registers a unique client email at /register. Use a separate profile or device for each simultaneous login. Two private tabs can share the same session.
- [ ] Create QA Trading with a retail workspace called Shop. Confirm the client is Primary Owner. Open /admin as the client and confirm no platform data appears.
- [ ] Add a second workspace called Branch in the same organization. Switch between Shop and Branch, refresh, and confirm the selected workspace and balances. Test a Home or Personal workspace separately.
- [ ] Register an unrelated client in a third profile. Confirm that Shop, its team, reports and files are absent. Never use real client records for testing.
- [ ] In Shop open People and the team directory. Add one separate test identity per role below, using unique phone numbers or emails and temporary passwords. Assign a custodian wallet and link the contributor to a worker party. Record each identity and role without storing passwords in the test report.
- [ ] Test correct and incorrect credentials, sign-out, back navigation, reload and fresh login. A signed-out session should show no private data.

## 2. Platform owner actions

The administrator can manage organizations and releases. To use workspace tools, sign in separately as a client.

| Action in /admin | Expected check |
|---|---|
| Review overview | Compare tenant, suspended tenant, workspace, active user and AI usage counts with the organizations created. Check plan breakdown and storage mode. |
| Change a test tenant plan | Record its previous plan. Switch Free, Pro and Enterprise, refresh and verify persistence. Restore the original. A plan label alone does not prove paid billing. |
| Set monthly AI allowance | Set a test quota, check usage and reset on a disposable tenant. Try Smart Fill with no allowance and check local parsing. Test external AI only with a configured provider and invented data. |
| Suspend a test tenant | Use the client session to reload workspace data. Access should be denied. Other organizations remain available. Reactivate and verify recovery. Never suspend your own organization for this check. |
| Manage industry templates | Create a uniquely coded test template, edit its details, toggle availability and check the client template picker. Apply it to a blank workspace and inspect seeded categories. Disable the test template when done. |
| Manage Android releases | Inspect version, notes and download link. Upload only an approved signed build with a higher version code. Uploading replaces the public APK. Keep the previous signed file privately. |

## 3. Workspace permissions

Repeat each test as the named user. Check both allowed and denied actions. For a denied action, confirm that balances and history remain unchanged. A missing button by itself is insufficient to establish access control.

| Role | Positive test | Boundary to check |
|---|---|---|
| Primary Owner | Manage workspace, team, wallet owners, categories, parties and approvals. View profit and audit history. Void a posted test entry. | No platform administration through ordinary client registration. |
| Co-owner | Manage team below primary owner, wallets, parties, categories, approvals, reversals and audit history. | Cannot manage the primary owner. Check profit access both off and on. |
| Partner | Enter transactions, manage wallets, parties and categories, submit logs and review approvals. | No team administration or void. Check optional profit visibility. |
| Manager | Manage day-to-day entries, wallets, parties, categories and approvals. | No ownership changes, voids or platform controls. Check sensitive profit fields. |
| Salesman | Record a sale, manage a customer, enter ledger items and submit work. | No wallet setup, category administration, approval or void. |
| Custodian | Check assigned wallet and record an allowed movement involving assigned funds. | Other wallets must remain unavailable. No team management or approvals. |
| Contributor | Use the worker view, submit personal work and check linked party activity. Confirm submitted financial entries remain pending until reviewed. | No self-approval or access to other workers' private entries. |

- [ ] From People, change a test member role and re-login. Verify updated access, profit visibility and removal of old privileges. Disable the member and confirm access is lost. Restore only if needed.
- [ ] Reset a disposable member password. Confirm the old password and old session stop working and the new password works. Workspace users must not reset a platform administrator password.
- [ ] In Settings check profile name, phone, English and Urdu layout, password change and audit search. Confirm actor, time, workspace and action for each audited change.

## 4. Reconcile cash and ledger entries

Use a fresh workspace with no other transactions. Amounts below are PKR. Record each title with a QA prefix. Check the dashboard and Ledger after every step.

| Step | Cash | Bank | Combined |
|---|---:|---:|---:|
| Set opening balances | 10,000 | 5,000 | 15,000 |
| Add income of 3,000 to Cash | 13,000 | 5,000 | 18,000 |
| Pay 800 for supplies from Cash | 12,200 | 5,000 | 17,200 |
| Transfer 2,000 from Cash to Bank | 10,200 | 7,000 | 17,200 |
| Submit a pending expense of 500 from Cash | 10,200 | 7,000 | 17,200 |
| Approve the expense once | 9,700 | 7,000 | 16,700 |
| Void that approved expense with a reason | 10,200 | 7,000 | 17,200 |

- [ ] Check income and expense categories, notes, dates, receipts and decimal rounding. Reject zero or invalid amounts. Confirm a repeated approval or reversal cannot post twice. Inspect original and reversal history.
- [ ] Filter Ledger by date, status, type and text. Compare CSV rows with the filtered list. Verify totals, category analytics and net cash flow. Internal transfers should not inflate income. Opening balances are separate from period income.
- [ ] Transfer 1,000 from Shop Bank to a zero-balance Branch wallet. Expect Shop Bank 6,000 and Branch 1,000. Check both linked entries, total funds across both workspaces and access to the destination. Test this separately from profit reporting.
- [ ] Create a supplier and customer in People. Add an opening balance and linked entries. Open the party statement (Khatta), verify running balance, date filter, print/PDF and WhatsApp preview. Cancel before sending.

## 5. Inventory, workers and recurring operations

- [ ] Units. Create stock of 10 with threshold 3. Add 2, issue 9 and verify quantity 3 and the low-stock indication. Attempt to issue more than available. Check search, unique codes and QR label opening in the correct workspace.
- [ ] Create a refurbished or manufactured unit. Record distinct costs of 6,000 and 1,000. Sell once for 9,000. Verify sale status, wallet effect and margin of 2,000 before additional overhead. Check profit visibility by role and prevent a duplicate sale. Repeat appropriate tracking for raw materials and pass-through goods.
- [ ] People and agreements. Create a worker party and link the contributor. Set a per-piece agreement for 500. Submit 4 pieces. Reject a separate test log with a reason and approve the four pieces. Verify approved gross 2,000 and any linked unit cost once.
- [ ] Give 300 in advance (kharcha) to the same worker in the settlement period. Preview settlement with no other deductions. Expect 1,700 payable. Confirm payment, wallet movement, worker statement and slip. Reopen preview and verify the same logs cannot be paid again.
- [ ] Test fixed and percentage agreements separately. Record the agreed basis and compare the displayed calculation before approval.
- [ ] Plan. Create a monthly rent schedule, edit it, snooze it and then confirm a payment. Check next due date and a single ledger posting. Repeat with daily, weekly, yearly and custom intervals. Check month-end dates and disable an unused schedule.
- [ ] Assets. Add an asset with deposit, rent, assigned party and maintenance date. Record a paid maintenance event. Check asset history, next reminder and the linked transaction. Verify unpaid reminders do not debit a wallet.
- [ ] Check dashboard nudges and morning digest against due schedules, balances and outstanding items. Automated delivery requires a configured scheduler and destination. Do not send test data to real recipients.

## 6. Mobile and recovery

- [ ] Smart Fill. Try “Weekly milk 2.8k” and “Rafiq ko 2000 kharcha diya”. Review amount, type, party and wallet before saving. Cancel a draft and verify no posting. Test receipt upload with synthetic data, then reload and reopen the attachment.
- [ ] Offline queue. Load the workspace online first. Disconnect, queue one supported Quick Add entry, restore connectivity and wait for sync. Reload twice and check exactly one posting in the intended workspace. Check that unsupported actions do not falsely report success.
- [ ] Download from /download on Android 8.0 or later. Verify version 1.0.2 or newer. Install on a test device, open online, sign in as a test client and check navigation, Android Back, keyboard, Urdu, receipt picker, resume after backgrounding, sign-out and relaunch. Check camera or voice input only where offered. This release loads the hosted site and needs connectivity for initial access.
- [ ] After a future update, install over the previous version using the same signing key and higher version code. Check login, saved transactions, media and the public download again.

## 7. Close the test

Restore temporary quotas, plans, roles and suspension settings. Disable unused test identities and templates. Keep test transactions isolated. Avoid deleting financial history to make reports look clean. Record failures without passwords, session cookies or private receipts.

| Test | Workspace and role | Expected | Actual | Pass or fail | Evidence or issue |
|---|---|---|---|---|---|
| Example | QA Shop, Manager | Approve one pending entry | | | |

Stop onboarding if a user can see another client’s records, financial totals fail to reconcile, duplicate entries appear, or a suspended account retains workspace access.

## 8. Direct Android updates

- [ ] On 1.0.0 or 1.0.1, open https://hisab.creamcloud.org/download in the phone browser. Download and open the new APK. Choose Update. Never uninstall or clear storage. Sync pending entries first.
- [ ] From 1.0.2 onward, open Settings, Profile, HisaabFlow Android and select Check for updates. With no newer release the current version should appear. Disconnect and check again for a recoverable error.
- [ ] On a later release, check the automatic prompt at launch or after returning to the app after six hours. Select Later and confirm the current version still works. Check manually and select Update.
- [ ] After download and verification, Android may require permission for this source. Open settings, allow HisaabFlow, return and choose Update in the system installer. Cancelling must leave the current version installed.
- [ ] Reopen the app and check version, language, workspace and saved records. An expired session may require a new sign-in. Verify there is no repeated prompt for the installed version.
