# Disease master

Status: ready-for-agent

## Problem Statement

Doctor+ has no list of Diseases. A Doctor has nowhere to keep the conditions they treat, so there is nothing to pick from when treating a Patient, and nothing to stop one condition being written several ways. The Disease master Module can already be ticked on the Roles page, but it has no page behind it.

## Solution

A Disease master page holding one shared list of Diseases, each with a name, a category and a status of Active or Inactive. A Doctor adds and edits Diseases in a popup, and deletes and restores them after confirming in a popup. Deleted and Inactive Diseases are kept, so past records can still show them. A name can be used only once: adding a name that already exists is refused, and adding the name of a Deleted Disease offers to restore it.

## User Stories

1. As a Doctor, I want a Disease master link in the sidebar, so that I can reach the list.
2. As a Doctor, I want to see each Disease's name, category and status, so that I know what is in the list.
3. As a Doctor, I want the list sorted by name, so that I can find a Disease by eye.
4. As a Doctor, I want to search by name or category, so that I can find a Disease in a long list.
5. As a Doctor, I want to be told when a search matches nothing, so that I do not think the page is broken.
6. As a Doctor, I want to be told when the list is empty, so that I know I can start adding.
7. As a Doctor, I want to add a Disease in a popup, so that I stay on the list.
8. As a Doctor, I want a new Disease to start as Active, so that I do not have to set it each time.
9. As a Doctor, I want categories already used to be suggested as I type, so that I group Diseases the same way each time.
10. As a Doctor, I want to type a new category, so that I am not held to a fixed list.
11. As a Doctor, I want a category that differs only in capitals to take the existing spelling, so that one category does not appear twice.
12. As a Doctor, I want to be told when the name or category is empty, so that no Disease is half filled in.
13. As a Doctor, I want what I typed to stay in the popup when saving fails, so that I do not type it again.
14. As a Doctor, I want to edit a Disease's name, category and status in a popup, so that I can correct it.
15. As a Doctor, I want to mark a Disease Inactive, so that it stays in the list but can no longer be picked.
16. As a Doctor, I want to make an Inactive Disease Active again, so that it can be picked once more.
17. As a Doctor, I want to close the popup without saving, so that I can change my mind.
18. As a Doctor, I want to be told "Disease already exists" when I add a name that an Active or Inactive Disease has, so that I do not create it twice.
19. As a Doctor, I want capitals and extra spaces ignored when names are compared, so that "asthma " does not become a second "Asthma".
20. As a Doctor, I want to be told a Disease was deleted when I add its name, and to be offered Restore, so that I bring it back instead of making a copy.
21. As a Doctor, I want renaming to an existing name to be refused, so that editing cannot create a duplicate.
22. As a Doctor, I want to be told when a new name belongs to a Deleted Disease, so that I can restore it or choose another.
23. As a Doctor, I want to confirm in a popup before a Disease is deleted, so that I do not delete one by mistake.
24. As a Doctor, I want Deleted Diseases listed separately, so that I can see what was removed.
25. As a Doctor, I want to confirm in a popup before a Disease is restored, so that I do not restore one by mistake.
26. As a Doctor, I want a restored Disease to have the category and status it had before, so that restoring undoes the delete exactly.
27. As a Doctor, I want to see the Diseases other Doctors added, so that we share one list.
28. As an Admin, I want to tick Disease master rights for another Role, so that other staff can help keep the list.
29. As a User with View only, I want the list without Add, Edit, Delete or Restore, so that I am not offered what I cannot do.
30. As a User with Add but not Delete, I want to be told to ask someone who can restore a Deleted Disease, so that I know what to do next.
31. As a User without View, I want no Disease master link, and its address to take me to System status, so that I am not offered a page I cannot use.
32. As an Admin, I want the server to refuse changes from a User without the right, so that hiding controls is not the only protection.
33. As a User with a stale page, I want the list reloaded when a Disease has changed under me, so that I act on what is there now.
34. As a keyboard or screen reader user, I want labelled fields, popups that take and return focus, and announced errors and results, so that I can manage Diseases unaided.
35. As a Doctor on a phone, I want the list and popups usable without sideways scrolling, so that I can work from my phone.

## Implementation Decisions

### Diseases

- Diseases are kept in a new table. There is one list for the whole app.
- A Disease has a name, a category, a status (Active or Inactive) and a deleted mark.
- Name and category are required, trimmed, with runs of spaces made one, and at most 100 characters each.
- Names are unique ignoring capitals, counting Inactive and Deleted Diseases, so restoring never clashes. The category plays no part.
- A category that matches one already stored, ignoring capitals, is saved with the stored spelling. Categories are only values on Diseases: they have no table or page of their own.
- Delete is a soft delete. The Disease keeps its name, category and status, and can be restored. Nothing is ever removed from the table.
- Deleted and Inactive are separate. A Disease can be both, and restoring keeps its status.
- A Deleted Disease cannot be edited.
- Each Disease records who added it, and who last changed it and when. These are not shown.
- The list starts empty, in every environment.

### Rights

- Access follows the ticks of the Disease master Module. Nothing is added to the Roles page and no fixed rule changes.
- By default Doctor has View, Add, Edit and Delete. Manager and Admin have none.
- View covers listing, Add covers adding, Edit covers editing including status, and Delete covers both delete and restore.

### API

- New routes list Diseases (Deleted ones included), add one, edit one, delete one and restore one. Each needs a session and the matching right.
- The duplicate check is made in the same save as the change ([ADR 0006](../../adr/0006-angular-and-json-file-storage.md)), so two quick requests cannot both add a name.
- Every input goes through request validation, and errors keep the existing shape.
- A signed-in User without the right gets 403.

### Refusals

Each has its own error code and a message fit to show, beside the name field.

| The name belongs to | When adding | When editing |
| --- | --- | --- |
| Another Active or Inactive Disease | Disease already exists. | Disease already exists. |
| A Deleted Disease, and the caller may restore it | This disease was deleted. Restore it instead. | A deleted disease has this name. Restore it or choose another. |
| A Deleted Disease, and the caller may not restore it | This disease was deleted. Ask someone who can restore it. | This disease was deleted. Ask someone who can restore it. |

- Only the add popup offers a Restore button, and only to a User with Delete. It opens the restore confirmation. What was typed is discarded, and the Disease comes back as it was.

### Client

- The page is inside the sidebar layout, with a guard and sidebar link that follow the rights in the session.
- The list shows Name, Category, Status and Actions, with search over name and category, and no paging. Deleted Diseases are in a separate section below, as deleted Users are.
- Add and edit use one popup, in the style of the User popup.
- Delete and restore use a styled confirmation popup that names the Disease. The Users and Roles pages keep their present confirmation.
- Status is changed only in the popup, with no confirmation.
- The result of an add, edit, delete or restore is announced.

## Testing Decisions

A good test uses only what a browser or caller can see: responses, what is on the page and where the app navigates. It does not check which internal functions were called.

No new test seams are needed.

- **Server, through the HTTP API.** Build the real app on a temporary data folder. Cover adding, listing, editing, deleting and restoring, every row of the refusal table, names differing only in capitals or spaces, category spelling, restore keeping category and status, 401 and 403 for each route, a custom Role ticked for some actions only, and Diseases surviving a restart. Prior art: the Users and Roles tests.
- **Client, through the app's routes** with a faked server. Cover the link and guard, controls by right, search, both popups, cancelling, the Restore offer and the ask message, and errors keeping what was typed. Prior art: the Users and Roles page tests.
- **By hand:** the phone layout and both themes.

## Out of Scope

- Picking Diseases on a prescription. That feature must also decide whether renaming a Disease changes what old prescriptions show.
- A Category master.
- Importing or seeding Diseases.
- Showing who added or changed a Disease, or keeping a history of earlier changes.
- Removing a Disease for good.
- Changing the confirmation popups on the Users and Roles pages.
- A separate list for each Doctor or Clinic.

## Further Notes

- The popup this page follows is part of work not yet committed on the current branch. Commit it before building this.
- Sharing one list across the app matches the rest of the app, which has no clinics yet. It must be revisited with the clinic questions in the [roles spec](../roles/spec.md).
