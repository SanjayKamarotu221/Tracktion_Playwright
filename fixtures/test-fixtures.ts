import { test as base } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';
import { DashboardPage } from '../pages/DashboardPage';
import { NewActionItemPop } from '../pages/NewActionItemPopup';
import { withActionScreenshots } from '../utils/actionScreenshots';
import { ProjectsPage } from '../pages/ProjectsPage';
import { LeadershipPage } from '../pages/LeadershipPage';

type Pages = {
  loginPage: LoginPage;
  dashboardPage: DashboardPage;
  newactionitem: NewActionItemPop;
  projectsPage: ProjectsPage;
  leadershipPage: LeadershipPage;
};

export const test = base.extend<Pages>({
  
  page: async ({ page }, use) => {
    await use(process.env.ACTION_SCREENSHOTS === 'off' ? page : withActionScreenshots(page));
  },

  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },

  dashboardPage: async ({ page }, use) => {
    await use(new DashboardPage(page));
  },

  newactionitem: async ({ page }, use) => {
    await use(new NewActionItemPop(page));
  },

  projectsPage: async ({ page }, use) => {
  await use(new ProjectsPage(page));
},

  leadershipPage: async ({ page }, use) => {
    await use(new LeadershipPage(page));
  },
});

export { expect } from '@playwright/test';