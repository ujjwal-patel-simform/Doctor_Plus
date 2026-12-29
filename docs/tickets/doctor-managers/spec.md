# Doctors manage their Managers

Status: ready-for-agent

## Problem Statement

Only an Admin can create or change a login. A Doctor who takes on a new Manager, or needs to stop one signing in, has to ask the Admin. Nobody can see who added a User or who last changed them.

## Solution

A Doctor gets the Users page, holding Managers only. A Doctor adds Managers, and edits, disables, enables, deletes and restores the ones they added. An Admin keeps full control of every User. The list shows who added each User, and when and by whom they were last changed.

This replaces the rule in the [roles spec](../roles/spec.md) and the [users spec](../users/spec.md) that Users belong to Admin alone. Roles and clinic setup still do.

## User Stories

1. As a Doctor, I want a Users link in the sidebar, so that I can reach my Managers.
2. As a Doctor, I want to see all Managers, including deleted ones, so that I know who already has a login.
3. As a Doctor, I want to see no Admins, Doctors or staff of other Roles, so that the list holds only what concerns me.
4. As a Doctor, I want to add a Manager with a name, username, email, phone and status, so that my front desk can start work without waiting for the Admin.
5. As a Doctor, I want the other Roles shown but unavailable in the Role list, so that I can see that I may only add a Manager.
6. As a Doctor, I want to edit the details of a Manager I added, so that they stay correct.
7. As a Doctor, I want to disable and enable a Manager I added, so that I can stop and restore their sign-in.
8. As a Doctor, I want to delete and restore a Manager I added, so that I can keep my staff list current.
9. As a Doctor, I want to restore a Manager I added even if an Admin deleted them, so that I need not ask for it to be undone.
10. As a Doctor, I want Managers added by others to be read-only, so that I cannot change another person's staff by mistake.
11. As a Doctor, I want to be told to ask the Admin when a deleted User I cannot restore has the username or email I entered, so that I know what to do next.
12. As a Doctor, I want to be told to ask the Admin when the Manager Role has been deleted, so that I know why I cannot add or restore a Manager.
13. As an Admin, I want to see and change every User, including the Managers that Doctors add, so that I stay in control.
14. As an Admin, I want to see who added each User, so that I know whose staff they are.
15. As an Admin, I want to see when each User was last changed and by whom, so that I can tell who disabled or edited a login.
16. As a Doctor, I want the same two columns on my list, so that I can tell which Managers are mine and what happened to them.
17. As a User who is neither Admin nor Doctor, I want no Users link, so that I am not offered a page I cannot use.
18. As an Admin, I want the server to enforce what a Doctor may see and change, so that hiding controls is not the only protection.
19. As a keyboard or screen reader user, I want unavailable choices and read-only rows to be clear, so that I can use the page unaided.
20. As a Doctor on a phone, I want the list usable without sideways scrolling, including the new columns.

## Implementation Decisions

### What a Doctor may do

This is a fixed rule for the built-in Doctor Role, recognised by its identity and not its name. Nothing is added to the Roles page, and no tick changes it. A custom Role cannot be given it.

"Manager" means the built-in Manager Role, under whatever name. A custom Role with the same ticks is not a Manager.

| On | Admin | Doctor who added them | Other Doctor |
| --- | --- | --- | --- |
| A Manager: view | yes | yes | yes |
| A Manager: edit, disable, enable, delete, restore | yes | yes | no |
| Any other User: view or change | yes | no | no |
| Add a Manager | yes | yes | yes |
| Add a User with another Role | yes | no | no |

- A Doctor cannot change a Manager's Role.
- A Doctor's access follows the User's current Role. If an Admin gives a Manager another Role, Doctors lose sight of them. Access returns if they become a Manager again.
- If the adding Doctor is disabled, deleted or given another Role, only Admins can change their Managers. There is no reassignment.
- Any Admin can change any User. The existing rules about an Admin's own account stay.

### API

- The Users routes are the same for both. The server works out from the session what the caller may see and change. It does not rely on anything the client sends to do so.
- Listing returns every User to an Admin, and only Managers, deleted ones included, to a Doctor.
- Every route that reads or changes one User applies the table above, including the logo routes. A User the Doctor cannot see is answered as not found. A Manager they can see but did not add is refused as forbidden.
- A Doctor adding any Role but Manager is refused.
- The check that the caller still has the right, and added this User, is made in the same transaction as the save ([ADR 0006](../../adr/0006-angular-and-json-file-storage.md)).
- The Users module rights in the session let a Doctor past the existing route and page checks. Those checks alone are not enough, because they do not tell one User from another: each route also needs the scope above.
- The client needs the Manager Role's name, and whether it is deleted, without being given the Roles page or its routes.

### Added by and Last updated

- Each User records who added them, and when and by whom they were last changed. People are recorded by id and shown by their current name, including a disabled or deleted one.
- "Added by" is set once. No later change moves it.
- "Last updated" shows the date and the name, such as "29 Dec 2026, Dr Meera Shah". Adding a User sets it. An edit, logo upload or removal, enable, disable, delete or restore moves it, whoever does it.
- A save made by the app itself, such as completing the sample Users at start, does not move it.
- Both show "—" when not recorded. Users who already exist have no "Added by", and no "Last updated" until their first change. Their stored record timestamps are not used for this.
- A Manager with no "Added by" is changed by Admins only.
- Both columns show on every row, to Admins and Doctors.

### Refusals

- A Doctor entering a deleted User's username or email is offered Restore only if they may restore that User. Otherwise the message is to ask the Admin, and says nothing else about that User.
- While the built-in Manager Role is deleted, a Doctor cannot add or restore a Manager and is told to ask the Admin. They are not offered another Role.
- Each refusal has its own error code and a message fit to show.

### Client

- A Doctor uses the same Users page, with the sidebar link and guard following the rights in the session.
- The Role list shows Admin, Doctor and custom Roles as unavailable to a Doctor, leaving Manager.
- A Manager added by someone else has no Edit, Disable, Delete or Restore button for a Doctor.
- Deleted Managers are listed separately, as deleted Users are now.

### Password

A new Manager gets the Starting password, as every new User does. A different password flow is planned later.

## Testing Decisions

Test only what a browser or caller can see. No new test seams are needed.

- **Server, through the HTTP API** on a temporary data folder, with two Doctors and an Admin: what each list returns, every cell of the table above, adding another Role, a Manager changing Role and back, the adding Doctor being disabled or losing the Role, restoring after an Admin's delete, both deleted-value messages, the deleted Manager Role, and "Added by" and "Last updated" after each kind of change and for Users stored without them.
- **Client, through the app's routes** with a faked server: link and guard for Doctor, Manager and Admin, the Role list, buttons by who added the row, the Restore offer and ask-the-Admin message, and the two columns.
- **By hand:** the phone layout and both themes.

## Out of Scope

- Changing or resetting passwords.
- Making this right tickable, or giving it to other Roles.
- Doctors adding or changing Users of any other Role.
- Reassigning a Manager to another Doctor.
- A history of earlier changes: only the latest is kept.
- Clinics and Memberships.

## Further Notes

- **Until each User has their own password, a Doctor can sign in as a Manager they added**, and so use rights Doctors lack, such as editing Receipts. No real patient data may be stored until then, as in the [users spec](../users/spec.md).
- The clinic questions in the roles spec's Further Notes are still open.
