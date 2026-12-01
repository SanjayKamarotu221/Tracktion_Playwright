import { test } from '../fixtures/test-fixtures';
import { validUser } from '../test-data/users';

test.describe('Tracktion - Login',{tag:'@smoke'}, () => {
  
  test('Login page elements visible', async ({ loginPage }) => {
    await loginPage.open();
    await loginPage.verifyLoginPageLoaded();
  });

  test('Login and Logout for tracktion', async ({ loginPage, dashboardPage }) => {
    await loginPage.open();
    await loginPage.login(validUser.email, validUser.password);
    await dashboardPage.logout();
      });
});
