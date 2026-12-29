# Role module

Status: ready-for-agent

## Problem Statement

Every signed-in User of Doctor+ is treated the same, because the app has no Roles. The Admin needs to decide what each Role may view, add, edit and delete in each Module, and to add new Roles, while the rules that protect the app and its prescriptions cannot be ticked away.

## Solution

A Roles page that only Admin can open, with one tab for each Role. Each tab has a table of Modules with View, Add, Edit and Delete tick boxes, saved as they are ticked. Admin can add, rename, delete and restore Roles. The Admin tab has no tick boxes, only a sentence describing Admin's fixed rights. Every User holds exactly one Role, and the server works out their rights from it on every request.

## User Stories

1. As an Admin, I want a Roles link in the sidebar, so that I can reach the Roles page.
2. As an Admin, I want one tab for each Role, so that I can see one Role's rights at a time.
3. As an Admin, I want a table of Modules with View, Add, Edit and Delete boxes on a Role's tab, so that I can see exactly what that Role may do.
4. As an Admin, I want to tick or untick a box and have it saved at once, so that I do not lose changes by forgetting a Save button.
5. As an Admin, I want ticking Add, Edit or Delete to tick View too, so that a Role never changes something it cannot see.
6. As an Admin, I want unticking View to clear the rest of that row, for the same reason.
7. As an Admin, I want a tick box to go back to how it was if saving fails, so that the table never shows rights that are not in force.
8. As an Admin, I want to see on the Admin tab that my rights are users, Roles, clinic setup, and view-only dashboard and all records, so that I know what Admin can do.
9. As an Admin, I want nobody, including me, to be able to change Admin's rights, so that the app cannot be left without someone to manage it.
10. As an Admin, I want to add a Role with a name, so that I can give a new kind of staff their own rights.
11. As an Admin, I want a new Role to start with nothing ticked, so that it gets only what I choose.
12. As an Admin, I want a new Role's tab to open as soon as I add it, so that I can tick its rights straight away.
13. As an Admin, I want to be told when a Role name is empty or already used, so that I can tell Roles apart.
14. As an Admin, I want to rename any Role except Admin, so that names match what my staff call themselves.
15. As an Admin, I want to delete any Role except Admin, so that the list holds only Roles in use.
16. As an Admin, I want to be asked to confirm before a Role is deleted, so that I do not delete one by mistake.
17. As an Admin, I want deleting to be refused while a User holds the Role, so that nobody is left signed in with no rights.
18. As an Admin, I want a deleted Role to be kept, so that past records can still show it.
19. As an Admin, I want to restore a deleted Role with its ticks as they were, so that deleting it is not permanent.
20. As a Doctor, I want to start with the rights I need to treat Patients, so that I can work without the Admin setting anything up.
21. As a Manager, I want to start with the rights I need at the front desk, including adding Patients, so that I can work from the first day.
22. As a Manager, I want View on the Dashboard to mean the patient figures only (total Patients, how many came today and how many are pending today), so that I can follow the queue.
23. As a Doctor, I want View on the Dashboard to mean all of it, including the figures about medicines, so that I see my full picture.
24. As a Doctor, I want to stay the only Role that can write prescriptions, whatever is ticked, so that nobody else can prescribe.
25. As a Doctor, I want that right to survive the Doctor Role being renamed, so that a rename does not stop me working.
26. As an Admin, I want the prescription Add, Edit and Delete boxes shown but unavailable on other Roles' tabs, so that I am not misled into thinking a tick works.
27. As a User, I want a change to my Role's rights to apply on my next action, so that I do not have to sign in again.
28. As a User who is not Admin, I want no Roles link, and its address to take me to System status, so that I am not offered a page I cannot use.
29. As an Admin, I want the server to refuse Role changes from anyone else, so that hiding the page is not the only protection.
30. As a keyboard or screen reader user, I want labelled tabs and tick boxes, visible focus and announced errors, so that I can manage Roles unaided.
31. As an Admin on a phone, I want the table readable without sideways scrolling, so that I can change rights from my phone.
32. As a developer, I want `admin`, `manager` and `meera` to hold the Admin, Manager and Doctor Roles, so that I can try each one.
33. As a developer, I want Users already in my data folder to get those Roles on the next start, so that I do not have to delete my data.
34. As a developer, I want one place that answers whether a User may view, add, edit or delete in a Module, so that each later feature only has to ask it.

## Implementation Decisions

### Roles

- Three built-in Roles are created at start if missing, in every environment, including production: Admin, Doctor and Manager.
- A built-in Role is recognised by a fixed identity that does not change when it is renamed. Fixed rules never depend on a Role's name.
- Admin cannot be renamed or deleted, and its rights cannot be changed. Every other Role, including Doctor and Manager, can be.
- A built-in Role that was renamed or deleted is not recreated or reset at the next start.
- Delete is a soft delete: the Role is marked deleted and keeps its name and ticks. It is refused while any User holds it. It can be restored.
- Names are trimmed, not empty, and unique ignoring capitals, counting deleted Roles too, so restoring never clashes.
- Deleted Roles have no tab. They are listed separately on the Roles page, with Restore.
- Roles are kept in a new table.

### Users

- Each User holds exactly one Role. No User is both Admin and Doctor.
- Outside production, `admin`, `manager` and `meera` are given their Roles when created. Any of those three already stored without a Role is given it at start.
- A User with no Role has no rights.

### Modules and rights

- The Modules that can be ticked are Dashboard, Today's queue, Patients, Prescriptions, Receipts, Patient reports, All records, Medicine master, Disease master and Report master. The list is fixed in code.
- Users, Roles and clinic setup are not Modules that can be ticked. They belong to Admin alone.
- Every listed Module has all four boxes, even where a later page may have nothing to add, edit or delete.
- Admin's fixed rights are full rights to users, Roles and clinic setup, and View on the Dashboard and All records. Nothing else.
- On a Role that is not Doctor, Add, Edit and Delete on Prescriptions are never granted: the server refuses to tick them and never counts them.
- On clinical records, Delete means cancel. The record stays ([ADR 0005](../../adr/0005-clinical-records-are-never-deleted.md)).
- Add, Edit or Delete always include View.
- On the Dashboard, Doctor and Admin see everything. Every other Role with View sees only the patient figures.

Starting ticks:

| Module | Doctor | Manager |
| --- | --- | --- |
| Dashboard | View | View |
| Today's queue | View, Add, Edit, Delete | View, Add, Edit, Delete |
| Patients | View, Add, Edit, Delete | View, Add, Edit |
| Prescriptions | View, Add, Edit, Delete | View |
| Receipts | View | View, Edit |
| Patient reports | View, Add, Edit, Delete | View, Add, Edit |
| All records | View | none |
| Medicine master | View, Add, Edit, Delete | none |
| Disease master | View, Add, Edit, Delete | none |
| Report master | View, Add, Edit, Delete | none |

### API

- One function on the server answers whether a User may do an action in a Module, applying the fixed rules over the ticks. Routes added later use it.
- Reading and creating a session also return the User's Role (identity and name) and their effective rights.
- New routes list Roles (including deleted ones) with their ticks, add a Role, rename it, set its rights for one Module, delete it and restore it. All need Admin.
- Setting rights replaces the four actions of one Role and one Module, so that two quick ticks cannot leave a mixed result.
- A signed-in User without the right gets 403. Refusals for a name already used, a Role still held, a change to Admin and a prescription write on a non-Doctor Role each have their own error code and a message fit to show.
- Every input goes through request validation, and errors keep the existing shape.

### Client

- The Roles page is inside the sidebar layout, with its own guard. The sidebar link and the guard follow the rights in the session.
- Errors from adding and renaming show beside the name field.
- The POC's role screen is the visual reference.

## Testing Decisions

A good test uses only what a browser or caller can see: responses, what is on the page and where the app navigates. It does not check which internal functions were called.

No new test seams are needed.

- **Server, through the HTTP API.** Build the real app on a temporary data folder. Cover each Role's starting rights in the session response, Admin's fixed rights, adding, renaming, ticking, deleting and restoring, every refusal above, 401 and 403, a rights change showing in an already signed-in User's session, prescription writing staying with a renamed Doctor, Roles surviving a restart, built-in Roles in production, and Roles given to already stored sample Users. No route lets a User's Role be changed yet, so tests that need a User on an added or deleted Role set up the data folder directly. Prior art: the existing session tests.
- **Client, through the app's routes.** Run the real router and pages with a faked server. Cover the link and guard for Admin and others, tabs, ticking and the View rule, a failed save putting the box back, the Admin tab, the unavailable prescription boxes, and adding, renaming, deleting and restoring. Prior art: the existing login and System status tests.
- **By hand.** The phone layout and both themes.

## Out of Scope

- Creating, editing or disabling Users, and changing a User's Role.
- The pages of the ticked Modules, the Dashboard's content, and clinic setup.
- Clinics, Memberships and switching clinic.
- Keeping a history of who changed rights.

## Further Notes

- **Older documents disagree with this spec.** [ADR 0001](../../adr/0001-many-clinics-in-one-app.md), [ADR 0002](../../adr/0002-one-login-across-clinics.md) and the glossary say each Clinic is separate and a Role belongs to a Membership. This feature leaves clinics out, so Roles are shared by the whole app. Since then the product owner has described a clinic as only a record of where a Patient was seen, with one common Admin. That must be settled, and the documents updated, before clinics are built or real Patient data is stored.
- Soft delete applies to Roles. [ADR 0005](../../adr/0005-clinical-records-are-never-deleted.md) still governs clinical records.
