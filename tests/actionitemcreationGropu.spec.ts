import { test } from '../fixtures/test-fixtures';
import { validUser } from '../test-data/users';

test.describe('Creation of Action Item', {tag:'@smoke'} , ()=>{

test('Creation of Action Item', async ({ loginPage , dashboardPage, newactionitem}) => {
    
await loginPage.open();

await loginPage.login(validUser.email, validUser.password);

await dashboardPage.verifyandclickingNewActionItem();

await newactionitem.VerifynewactionPopup();

await newactionitem.EnterTitle();

await newactionitem.selectProject();

await newactionitem.selectNoEndDate();

await newactionitem.SelectGRP();

await newactionitem.SelectGRPAssigne();

await newactionitem.Selectpriority();

await newactionitem.Clickoncreatebutton();

});


});