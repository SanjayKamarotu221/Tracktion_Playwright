# TC-SMO-017: Sub-tasks / Checklist

## Test plan

1. Log in as Super Admin and create a uniquely named action item assigned to that account.
2. Add five unique checklist items and verify they are saved after reloading.
3. Check three items and verify the dialog and parent row show the live completion count, then uncheck one and verify the count decreases.
4. Reassign and delete only the action item created by this test.

## Coverage mapping

| Excel step / expected result | Test implementation |
| --- | --- |
| Open an action item | The spec creates and opens a unique action item so the checklist assertions do not depend on existing data. |
| Add multiple checklist items | Five unique entries are added and checked again after a reload. |
| Check/uncheck some items | The spec checks three items, unchecks one, and asserts dialog and parent-row progress after each change. |
| Checklist items are added; parent item shows live progress count | Saved entries and the parent-row progress label are asserted. |

## Observation

A checklist checkbox changes only after the server has saved it (about 0.25 seconds). The test clicks it and waits for the new state; Playwright's `check()` fails here because it needs the box to change at once.
