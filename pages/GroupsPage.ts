import { expect, Locator, Page } from '@playwright/test';
import { BasePage } from './BasePage';

export type MemberRole = 'Employee' | 'Manager' | 'Admin';

// Role labels shown after a member name, per filter option. Team Leads are listed under Employee.
const ROLE_LABELS: Record<MemberRole, string[]> = {
  Employee: ['Employee', 'Team Lead'],
  Manager: ['Manager'],
  Admin: ['Admin'],
};

const memberName = (label: string) => label.replace(/\s*\([^()]*\)$/, '').toLowerCase();
const hasRole = (label: string, role: MemberRole) => ROLE_LABELS[role].some((r) => label.endsWith(`(${r})`));

export class GroupsPage extends BasePage {
  readonly groupsLink: Locator;
  readonly heading: Locator;
  readonly newGroupButton: Locator;
  readonly newGroupDialog: Locator;
  readonly memberSearch: Locator;
  readonly roleFilter: Locator;
  readonly memberCheckboxes: Locator;
  readonly cancelButton: Locator;

  constructor(page: Page) {
    super(page);
    this.groupsLink = page.getByRole('link', { name: 'Groups', exact: true });
    this.heading = page.getByRole('heading', { name: 'Manage Groups', exact: true });
    this.newGroupButton = page.getByRole('button', { name: '+ New Group', exact: true });
    this.newGroupDialog = page.getByRole('dialog', { name: 'New Group' });
    this.memberSearch = this.newGroupDialog.getByRole('textbox', { name: 'Search members' });
    this.roleFilter = this.newGroupDialog.getByRole('combobox', { name: 'Filter by role' });
    this.memberCheckboxes = this.newGroupDialog.getByRole('checkbox');
    this.cancelButton = this.newGroupDialog.getByRole('button', { name: 'Cancel', exact: true });
  }

  async openGroups() {
    await this.groupsLink.click();
    await expect(this.heading).toBeVisible();
  }

  async openNewGroupDialog() {
    await this.newGroupButton.click();
    await expect(this.newGroupDialog).toBeVisible();
    await expect(this.memberCheckboxes.first()).toBeVisible();
  }

  /** Labels ("Name (Role)") of the members currently listed, sorted. */
  private async listedMembers(): Promise<string[]> {
    const snapshot = await this.newGroupDialog.ariaSnapshot();
    return [...snapshot.matchAll(/- '?checkbox "((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]).sort();
  }

  /**
   * A part of a member name that also matches a member of another role and,
   * when the role has several members, leaves some of them out.
   */
  private pickSearchText(all: string[], role: MemberRole): string {
    const inRole = all.filter((label) => hasRole(label, role));
    const others = all.filter((label) => !hasRole(label, role));
    const names = inRole.map(memberName);
    // Longest parts first, so the search text is as specific as possible
    for (let length = Math.max(...names.map((n) => n.length)); length >= 2; length--) {
      for (const name of names) {
        for (let start = 0; start + length <= name.length; start++) {
          const text = name.slice(start, start + length);
          if (text !== text.trim()) continue;
          const matches = (label: string) => memberName(label).includes(text);
          const narrows = inRole.length === 1 || !inRole.every(matches);
          if (narrows && others.some(matches)) return text;
        }
      }
    }
    throw new Error(`Test data: no search text can tell the ${role} filter and the search apart`);
  }

  async verifyRoleFilterWithSearch(role: MemberRole) {
    await this.memberSearch.fill('');
    await this.roleFilter.selectOption({ label: 'All roles' });
    await expect(this.memberCheckboxes.first()).toBeVisible();
    const all = await this.listedMembers();
    const inRole = all.filter((label) => hasRole(label, role));
    expect(inRole.length, `members with role ${role} in the unfiltered list`).toBeGreaterThan(0);
    const text = this.pickSearchText(all, role);

    await this.roleFilter.selectOption({ label: role });
    await expect.poll(() => this.listedMembers(), { message: `members listed for role ${role}` }).toEqual(inRole);

    await this.memberSearch.fill(text);
    const expected = inRole.filter((label) => memberName(label).includes(text));
    await expect
      .poll(() => this.listedMembers(), { message: `members listed for role ${role} and search "${text}"` })
      .toEqual(expected);
    await this.captureScreenshot(`members-${role}-search`);

    // With a single member in the role the search above cannot shorten the list, so also search somebody of another role
    const stranger = all.filter((label) => !hasRole(label, role)).map(memberName).find((name) => !inRole.some((label) => memberName(label).includes(name)));
    if (!stranger) throw new Error(`Test data: no member outside ${role} has a name of their own`);
    await this.memberSearch.fill(stranger);
    await expect
      .poll(() => this.listedMembers(), { message: `nobody listed for role ${role} and search "${stranger}"` })
      .toEqual([]);
  }

  async cancelNewGroup() {
    await this.cancelButton.click();
    await expect(this.newGroupDialog).toBeHidden();
  }
}
