import { test } from '../fixtures/test-fixtures';
import { validUser } from '../test-data/users';


test.describe('Creation of Action Item', {tag:'@smoke'} , ()=>{

test('Creation of Action Item for Individual', async ({ loginPage , dashboardPage, newactionitem}) => {
    
await loginPage.open();

await loginPage.login(validUser.email, validUser.password);

await dashboardPage.verifyandclickingNewActionItem();

await newactionitem.VerifynewactionPopup();

await newactionitem.EnterTitle();

await newactionitem.selectProject();

await newactionitem.selectNoEndDate();

await newactionitem.SelectAssigne();

await newactionitem.Selectpriority();

await newactionitem.Clickoncreatebutton();

await dashboardPage.verifyPendingStatusForCreatedActionIteam();

});

});