# TC-SMO-015: Generate a status report with filters

## Test plan

1. Log in as Manager and open the Team Status Report.
2. Apply the Project filter as the Category filter, then filter by Assignee, Status, Due date, and Priority.
3. Verify the filtered report is populated, all status counts sum to its total, and the Completed percentage equals the completed count divided by the filtered total.

The current QA report has a matching result for Project `TestOps_Project`, Assignee `Hothri`, Pending, High, and due date 28-12-2026. The page updates results live; there is no separate Generate button.

## Coverage mapping

| Excel step / expected result | Test implementation |
| --- | --- |
| Log in as Manager | The spec signs in with the configured `MANAGER` account and opens the report page. |
| Filter by person, status, priority, category, and due date | The page object selects Assignee, Status, Priority, Project (the user-confirmed Category mapping), and the one-day due-date range. It checks that the options exist and that Project, Assignee, and due date narrow the populated result set. |
| Generate the report | The report updates live after filter selections; the spec verifies the result total, status-count sum, and Completed percentage against the filtered data. |
| Report generates showing summary counts and completion percentage for the filtered data | The spec asserts the report is non-empty, the displayed count equals the report total, all status counts sum to that total, and the completion percentage matches Completed / total. |

## Not covered

None for the confirmed live-filter behavior in the current Manager report.
