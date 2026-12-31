# TC-REG-001: Admin cannot change status before required Action Items are completed

## Coverage

| Excel step / expected result | Test implementation |
| --- | --- |
| Log in as Admin | The spec logs in using the configured `ADMIN` account; it skips only when that optional account is not configured. |
| Open a project with incomplete required Action Items | `ProjectsPage.openProjectWithIncompleteItems()` reads all project pages, selects a project whose completed-item count is lower than its total, opens it, and verifies the linked-item count and completed-item count. |
| Attempt to change Project Update Health status | The spec verifies the Health selector is visible and its `Completed` option is disabled while linked items remain incomplete. No project update is submitted or persisted. |
| System prevents the status change / dropdown is disabled or validation message is shown until required Action Items are completed | `ProjectsPage.verifyCompletedHealthStatusBlocked()` asserts the `Completed` option is disabled, proving the UI prevents this transition for the observed condition. |

## Not covered

None for the behavior observed in the QA application. The test does not change existing project data.
