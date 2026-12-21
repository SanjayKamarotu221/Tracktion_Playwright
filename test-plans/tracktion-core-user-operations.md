# Tracktion Core User Operations Test Plan

## Application Overview

Tracktion (NForce Tracktion) is an internal action-item hub. The public landing page describes Admin workflows for creating, assigning, editing and deleting action items; Employee workflows for viewing assigned work, progressing status, and adding threaded comments; live notifications; and role-based visibility. The explored UI also exposes /login, /signup (requires @nforceone.com email), and /forgot-password routes. Only public pages were accessible without credentials, so authenticated dashboard labels and exact success/error copy remain assumptions to confirm during execution. Use isolated QA Admin and Employee accounts and disposable test data; never use production accounts. The five scenarios below cover the core end-user operations and include expected outcomes and key negative checks.

## Test Scenarios

### 1. Core end-user operations

**Seed:** `tests/seed.spec.ts`

#### 1.1. Sign in and reach the role-appropriate workspace

**File:** `tests/tracktion-core/sign-in.spec.ts`

**Steps:**
  1. Precondition: Start with a fresh browser context and a valid, active QA Employee account. Open https://tracktion-qa.nforceone.ai/ and select Sign In (or Get Started).
    - expect: The browser navigates to /login. The page shows Email and Password fields, a Sign In button, and links to Forgot password? and Sign up, as observed.
  2. Submit the form with both fields empty.
    - expect: The form prevents sign-in and provides visible validation for required fields; no authenticated session is created.
  3. Enter the valid QA Employee credentials and select Sign In.
    - expect: Authentication succeeds and the user reaches the Employee workspace. The session remains authenticated after a page refresh.
  4. In a fresh context, submit a syntactically valid but incorrect email/password combination.
    - expect: Sign-in is rejected with a clear, non-sensitive error; the user remains unauthenticated and is not shown protected work.

#### 1.2. Create and assign an action item as Admin

**File:** `tests/tracktion-core/create-and-assign-action-item.spec.ts`

**Steps:**
  1. Precondition: Sign in with an active QA Admin account and have a separate active QA Employee available. Open the Admin action-item management view.
    - expect: The Admin can access team-wide action-item management controls.
  2. Create a uniquely named action item with a title, high priority, future due date, and the QA Employee as assignee; save it.
    - expect: The action item is created once and appears in the Admin's list with the selected priority, due date, assignee, and initial Pending status.
  3. Attempt to create another item with a required field omitted (for example, no title), then correct the field and save.
    - expect: The invalid submission is blocked with an actionable validation message and creates no partial/duplicate item. The corrected item can be saved.
  4. Sign in as the assigned Employee and locate the newly created item.
    - expect: The assigned item is visible in the Employee's own work view with the correct details; an unrelated employee cannot see it.

#### 1.3. Track assigned work through its allowed statuses

**File:** `tests/tracktion-core/update-assigned-work.spec.ts`

**Steps:**
  1. Precondition: Sign in as a QA Employee who has a fresh action item assigned in Pending status.
    - expect: The Employee can find the item in their own work view and see its current status.
  2. Open the item and change its status from Pending to In Progress.
    - expect: The updated status is displayed and remains In Progress after navigating away and returning or refreshing.
  3. Change the status from In Progress to Completed.
    - expect: The item displays Completed, the transition is recorded in its audit/history view, and the state persists after refresh.
  4. Attempt a status transition that is not offered/allowed for the Employee role, if such a transition is available through the UI.
    - expect: The prohibited transition is unavailable or rejected; the item retains its last valid status.

#### 1.4. Add and review a threaded action-item comment

**File:** `tests/tracktion-core/comment-on-action-item.spec.ts`

**Steps:**
  1. Precondition: Sign in as a QA Employee and open an action item assigned to that Employee.
    - expect: The item detail view provides a comment/thread area associated with that specific action item.
  2. Add a comment containing ordinary text and submit it.
    - expect: The comment appears once in the correct item's thread with the author and appropriate time/context.
  3. Add a second comment, then reload the item and inspect the thread.
    - expect: Comments remain in the thread in a consistent order after reload and are not duplicated or attached to another item.
  4. Sign in as the item's QA Admin/owner and open the same item.
    - expect: The Admin can read the Employee's comment and add a reply; the reply appears in the same conversation thread.

#### 1.5. Receive and follow an assignment notification

**File:** `tests/tracktion-core/notifications.spec.ts`

**Steps:**
  1. Precondition: Sign in as a QA Employee in a fresh session and note the current notification/bell badge state. In a separate Admin session, assign a new action item to this Employee.
    - expect: The Employee receives a notification for the new assignment and the bell badge/list reflects it within the application's expected refresh interval (the landing page describes a 20-second badge refresh).
  2. Open the notification for the new item.
    - expect: The notification identifies the relevant action item and opens the correct item/work detail.
  3. Update the item's status or add a comment as the Employee, then inspect notifications.
    - expect: The Admin receives a notification for the Employee's update, as described on the landing page. Notifications remain associated with the correct item and actor.
  4. Refresh the page and reopen the notification list.
    - expect: Notification state is consistent after refresh; a single underlying event does not produce unintended duplicate entries.
