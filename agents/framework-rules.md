Goal: a test fails only when the application is wrong, never because the script guessed or the data grew.

STRUCTURE
- Page Object Model: locators and actions live in pages/ classes, never in spec files.
- Specs import test/expect from the fixtures file (never directly from @playwright/test).
- Use existing page methods first; add new locators/methods to the page class only if missing.
- Credentials come from test-data/users.ts (.env). Never hardcode them.

UNCLEAR TEST CASE: ASK, DO NOT GUESS
- If a step, expected result, role or business rule is unclear, or the page contradicts the Excel text, write no code for that test case. Start the plan with "QUESTION:" and list exactly what must be answered.
- Something that is clear but cannot be automated goes under "Not covered" with the reason. Never replace it with a weaker check.

COVERAGE
- The plan maps every Excel step and every expected result to the method that checks it, or to "Not covered".
- Every action is followed by a check of its RESULT (the record is listed, the value is saved after a reload). A click, or a dialog that closes, proves nothing.
- The test title says what is really checked.

LISTS AND COUNTS
- Use the shared methods of BasePage in every page class: readAllPages() to read a whole list, findRecord() to search one record. Never write own paging or search-and-refresh code.
- Every list can have several pages, today or later. To find ONE record, search by its unique name or ID. To check ALL records, set the largest page size if there is one and read every page with "Next page" until it is disabled.
- A total label ("29 projects") counts all pages; never compare it with the rows or cards of one page.
- Never hardcode a count, a position (first row, nth) or an order, unless the test case is about it. Compare with values read from the application in the same run.
- Wait until the list has loaded before reading it; "0 ..." can mean still loading.

TEST DATA
- Create the records the test needs, named "AUTO <test case ID> <Date.now()>". Do not depend on existing projects, groups, items or people by name; if one is unavoidable, check first that it exists and fail with a message that names it.
- A record name is only "AUTO <test case ID> <Date.now()>", plus "edited" after an edit. No words that are also buttons (create, save, delete, add, close): the list shows the title as a button, and other tests then find two.
- Data tables per role: every project, group or person must be offered to THAT account. A value that works for Admin may not exist for Lead or Employee.
- Clean up in test.afterEach (it also runs after a failure or timeout and never hides the real error), working from any state: delete ONLY records this test created, found by their exact unique name, when the application offers delete. This cleanup is always allowed. Never delete or edit anything else. If delete is not possible, say so in the plan.

ACCOUNTS
- Tests that change a user (status, role, password, profile) use the TARGET account (targetUser), never USER, ADMIN, MANAGER, LEAD or EMPLOYEE: other tests log in with those at the same time. Restore TARGET in test.afterEach.
- If TARGET does not have the role the test case needs, ask. Do not take another account.
- Tests that change TARGET must not run at the same time as each other; run them with --workers=1.
- Never assume two roles see the same page, fields or options.
- A test for one role uses the account of that role: USER is the Super Admin. A test that passes here and fails on GitHub on a missing menu, link or person usually means that the GitHub secret holds another account than .env. Compare those first, do not change the script.
- A new .env key must also be passed in .github/workflows, otherwise its tests are skipped or fail on GitHub.

STABILITY
- No waitForTimeout. Use web-first assertions. Always use exact: true with a text name of a button, link, menuitem, tab, option, checkbox or radio: without it 'Create' also matches a list item titled "... create Monthly". For a name that changes use a regex with ^ and $.
- Look for a button of a dialog inside that dialog (dialog.getByRole(...)), not on the whole page: the list behind it is still there.
- "strict mode violation" means the locator is too loose: make it exact or look inside the dialog / row. Never .first() or .nth() to silence it.
- Text put together from several elements can contain separators (a middle dot, a bar) that the snapshot does not show. Check each value in its own element, or allow the separator between them. Never drop a value from the check.
- Locators: role and accessible name first, stable id second. No XPath, no CSS classes. Names come from a snapshot, never from memory.
- A saved record can appear late: reload and search again with toPass. Never repeat the create / save step.
- Tests must be independent (fullyParallel is on): no shared state, no required order.
- Never hide a failure with force: true, an empty catch, "if visible" around a check, a skip or a longer timeout.

DONE MEANS
- One pass is not enough. Run: npx playwright test <spec> --project=chromium --repeat-each=3 --workers=2 (tests that change TARGET: --workers=1). All must pass, with no skips.
- After a change in a shared page method, also run the other specs that use it. Records left by one test must not break another: run the new spec again after the others.
- Several failures: collect them all, fix them all, run them, then the whole chromium suite. Push once, and only when the user asked for a push.
- Report PASSED, FAILED or PARTLY DONE. It is PARTLY DONE when anything is skipped or "Not covered"; list what is missing.
- If the application contradicts the expected result, report a possible bug. Never change the assertion to get a pass.
