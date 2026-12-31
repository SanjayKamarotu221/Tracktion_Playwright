# TC-SMO-016: Attach supporting links to action items

## Test plan

1. Log in as Admin and create a uniquely named test action item assigned to the configured Employee account.
2. Open the item's Links panel, add a supporting link with a valid URL, and verify that the link label is a clickable link with the expected target.
3. Reload, reopen the Links panel, and verify the link remains saved.
4. Delete only the action item created by this test.

## Coverage mapping

| Excel step / expected result | Test implementation |
| --- | --- |
| Log in as Admin or Manager | The spec signs in with the configured Admin account. |
| Open an action item and add a supporting link with a valid URL | The spec creates a unique item, opens its Links panel, selects the Other link type, and adds a valid HTTPS URL. |
| Link is saved and displayed as a clickable link in Action Item details | The spec checks the link role, its label, and its `href`, then reloads and verifies the saved link again. |

## Not covered

None.
