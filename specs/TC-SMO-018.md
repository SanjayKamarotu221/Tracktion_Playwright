# TC-SMO-018: Employee / Manager / Admin creates a personal task and sees only their own tasks

## Test Scenarios

### 1. Personal Tasks (Create and Manage Own Tasks)

**Seed:** `tests/seed.spec.ts`

#### 1.1. Employee / Manager / Admin creates a personal task and sees only their own tasks

**File:** `tests/excel/TC-SMO-018.spec.ts`

**Priority:** High

**Steps:**
  1. Log in (data-driven: Employee, Manager, Admin).
  2. Create a personal task.
  3. View the task list and open the task.
    - expect: Task is created with a unique Task ID visible in the listing and details; the user can view, edit and manage only tasks they created.
