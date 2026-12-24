# TC-SMO-028: Admin views only projects they are involved in

"Involved" means the Admin is the project's owner or one of its members, as shown on the project page.
`ADMIN_NAME` in `.env` is the name the app shows for the Admin account.

1. Log in as Admin, open Projects and wait until the list has loaded (it shows "0 projects" while loading).
   Open every project shown: the Admin must be owner or member.
2. Log in as Super Admin and list the projects the Admin does not see. There must be at least one.
   Open each of them: the Admin must be neither owner nor member.

## Not covered
- A project that involves the Admin only through a linked action item: test 1 would report it for review.
- Projects that neither the Admin nor the Super Admin can see.
- Two people with the same name: the app shows only names, so they cannot be told apart.
