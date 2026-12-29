# 02: Doctor sees Managers and adds them

**What to build:** A Doctor gets the Users link and page, sees only Managers, and can add one. Everything else on a User is closed to the Doctor. See "What a Doctor may do" and "API" in the [spec](../spec.md).

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] A Doctor has the sidebar link and can open the Users page. A Manager or a custom Role cannot.
- [x] A Doctor's list holds only Users with the built-in Manager Role, under whatever name. An Admin's list holds everyone, as before.
- [x] A Doctor can add a Manager, who can sign in with the Starting password.
- [x] The Role list shows Admin, Doctor and custom Roles as unavailable to a Doctor, and the server refuses them.
- [x] While the Manager Role is deleted, a Doctor cannot add, and is told to ask the Admin.
- [x] A deleted User's username or email is refused with a message to ask the Admin, with no Restore offer and nothing else about that User.
- [x] Every route that reads or changes one User, logo routes included, answers not found for a User the Doctor cannot see, and forbidden for changing a Manager.
- [x] A Doctor sees no Edit, Disable, Delete or Restore controls.
- [x] Nothing changes for an Admin, and the Roles page and its routes stay closed to a Doctor.
- [x] The rule is fixed for the built-in Doctor Role, whatever it is called, and appears nowhere on the Roles page.
