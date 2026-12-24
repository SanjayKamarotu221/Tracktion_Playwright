# TC-SMO-039: Dropdowns default to 'Select'; Assignee is blank by default and mandatory

## Test Scenarios

### 1. Form Defaults ('Select' / blank Assignee)

**Seed:** `tests/seed.spec.ts`

#### 1.1. Dropdowns default to 'Select'; Assignee is blank by default and mandatory

**File:** `tests/excel/TC-SMO-039.spec.ts`

**Priority:** High

**Steps:**
  1. Log in (data-driven: Super Admin, Admin, Manager, Lead, Employee).
  2. Open the New Action Item form and other forms with dropdowns; check defaults.
  3. Submit the action item form without an Assignee.
    - expect: Dropdowns show 'Select', not the first option; Assignee is blank; submitting without Assignee shows a validation message and blocks submission.
