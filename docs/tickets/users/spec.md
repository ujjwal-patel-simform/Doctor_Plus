# User module

Status: ready-for-agent

## Problem Statement

The only Users of Doctor+ are the three sample ones created outside production. An Admin cannot create a login for a new Admin, Doctor, Manager or other member of staff, change their details or Role, stop them signing in, or remove them.

## Solution

A Users page that only Admin can open. Admin adds Users, edits them, disables and enables them, and deletes and restores them. A Doctor also has professional details, including a logo that will later print on the prescription header. A new User signs in with the Starting password.

## User Stories

1. As an Admin, I want a Users link in the sidebar, so that I can reach the Users page.
2. As an Admin, I want a list of Users with their name, username, email, phone, Role and status, so that I can see who has a login.
3. As an Admin, I want to add a User with any Role that is not deleted, so that a new member of staff can sign in.
4. As an Admin, I want to be told which required field is missing or wrong, so that I can correct it.
5. As an Admin, I want to be told when a username or email is already used, so that each login stays distinct.
6. As a new User, I want to sign in with the Starting password, so that I can start work at once.
7. As an Admin, I want to edit a User's details, including their username and email, so that they stay correct.
8. As an Admin, I want to change another User's Role, so that their rights follow their job.
9. As an Admin, I want to record a Doctor's registration no., speciality, qualification, fee and logo, so that they are ready for prescriptions.
10. As an Admin, I want a Doctor's details kept if their Role changes, so that I do not retype them if it changes back.
11. As an Admin, I want to disable a User, so that they can do nothing until I enable them again.
12. As a disabled User with the correct password, I want to be told my login is disabled, so that I know to ask the Admin.
13. As an Admin, I want to delete a User and keep their record, so that past records can still show them.
14. As an Admin, I want to restore a deleted User, so that a returning member of staff keeps their record.
15. As an Admin, I want adding a deleted User again to offer Restore, so that one person does not get two records.
16. As an Admin, I want to be unable to change my own Role or disable or delete myself, so that there is always a working Admin.
17. As a User who is not Admin, I want no Users link, and its address to take me to System status, so that I am not offered a page I cannot use.
18. As an Admin, I want the server to refuse User changes from anyone else, so that hiding the page is not the only protection.
19. As a keyboard or screen reader user, I want labelled fields, visible focus and announced errors, so that I can manage Users unaided.
20. As an Admin on a phone, I want the list and form usable without sideways scrolling.

## Implementation Decisions

### Fields

| Applies to | Required | Optional |
| --- | --- | --- |
| Every User | name, username, email, Role, status (active or disabled) | phone |
| Doctor, in addition | registration no. | speciality, qualification, fee, logo |

- Text is trimmed and has a maximum length. Required text is not empty.
- A username contains no spaces. Username and email are each unique ignoring capitals, counting deleted Users. Both can be edited.
- Email must look like an email address. Phone is free text and need not be unique.
- Fee is a number, zero or more.
- A new User is active unless Admin chooses disabled.

### Roles

- Each User holds exactly one Role, as in the [roles spec](../roles/spec.md). It must not be deleted.
- Doctor details belong to the built-in Doctor Role, recognised by its identity and not its name. When a User has another Role the details are kept, hidden and not required.
- A Role change applies on the User's next action.
- A Role cannot be deleted while a User who is not deleted holds it. Disabled Users count. Deleted Users do not.

### Disable, delete and restore

- Disabling or deleting a User ends their sessions, so they are signed out on their next action. Enabling them again does not bring those sessions back.
- A disabled User who signs in with the correct password gets 403 with code `login_disabled` and "This login is disabled. Ask the admin." With a wrong password they get the usual answer.
- A deleted User gets the usual `invalid_credentials` answer.
- Delete is a soft delete. Restore keeps the User's details, password and status. If their Role has been deleted, restoring needs a new Role.
- Deleted Users are listed separately, with Restore.
- Adding or editing a User with a deleted User's username or email is refused. When adding, the form offers to restore that User.
- Admin cannot change their own Role, or disable or delete themselves. They can edit their other details, and do all of these to other Admins.

### Password

- A new User gets their own salted hash of the Starting password, as in the [login spec](../login/spec.md).

### API and storage

- New routes list Users (including deleted ones), add, edit, delete and restore one, and upload, read and remove a Doctor's logo. All need the right on `users`, which is Admin's alone.
- A password hash is never returned.
- Checks on uniqueness and on the Role are done in the same transaction as the save ([ADR 0006](../../adr/0006-angular-and-json-file-storage.md)).
- Each refusal has its own error code and a message fit to show.
- A logo is JPG, JPEG or PNG, at most 2 MB. The server checks the file's content, not only its name. It is stored as a file in the data folder, not inside the users table, and is served only to a signed-in User with the right.

### Existing data

- Outside production, `admin`, `manager` and `meera` get sample names and `example.com` emails if stored without them, and `meera` a sample registration no.
- A User stored without a status is active.

## Testing Decisions

Test only what a browser or caller can see. No new test seams are needed.

- **Server, through the HTTP API** on a temporary data folder: each field rule, uniqueness, signing in as a new User, Role changes, disable and delete ending sessions, sign-in messages, restore, the Role deletion rule, own-account refusals, logo type and size limits, 401 and 403, and no password hash in any response.
- **Client, through the app's routes** with a faked server: link and guard, list, form errors, Doctor fields appearing with the Role, logo upload errors, disable, delete and restore.
- **By hand:** the phone layout, both themes and a real logo upload.

## Out of Scope

- Clinics, Memberships and switching clinic.
- Changing or resetting passwords.
- Prescription design, the header preview and printing the logo.
- Searching or filtering the list.
- Anyone but Admin managing Users.

## Further Notes

- **No real patient data may be stored until each User has their own password.**
- The first Admin on a production install is still not covered.
- The clinic questions in the roles spec's Further Notes are still open.
