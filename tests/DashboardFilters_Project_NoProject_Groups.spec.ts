import { test } from '../fixtures/test-fixtures';
import { validUser } from '../test-data/users';


test.describe('Creation of Action Item', {tag:'@smoke'} , ()=>{

test('Creation of Action Item for Individual', async ({ loginPage , dashboardPage, newactionitem}) => {
    
await loginPage.open();

await loginPage.login(validUser.email, validUser.password);


await dashboardPage.ClickOnfiltersbutton();


});

});