# TC-SMO-021: Type-ahead search in Assign To and Project fields

## Test plan

1. Log in as Admin and open the New Action Item form.
2. Type a dynamically selected partial name in the individual Assign To field and verify the list is narrowed to matching users.
3. Switch Assign To to Group, type a dynamically selected partial name, and verify only matching groups remain.
4. Type a dynamically selected partial name in Project and verify only matching projects remain.
5. Cancel the form; the test does not create or modify an action item.

## Coverage mapping

| Excel step / expected result | Test implementation |
| --- | --- |
| Open the action item create/edit form | The spec opens the New Action Item create form and verifies it is visible. |
| Type a partial name in Assign To | The page object searches both Individual and Group assignment modes using partial terms taken from the visible options. |
| Type a partial name in Project | The page object types a partial project name selected from the visible project options. |
| Each field filters to matching users/groups or projects without manual scrolling | The page object verifies the filtered result count is lower than the unfiltered list and every displayed suggestion matches the typed term. |
