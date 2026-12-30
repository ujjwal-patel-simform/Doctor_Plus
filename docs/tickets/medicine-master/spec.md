# Medicine master

Status: ready-for-agent

## Problem Statement

Doctor+ has no list of Medicines. A Doctor has nowhere to keep the drugs they prescribe, so there is nothing to pick from when treating a Patient, and nothing to stop one Medicine being written several ways. The Medicine master Module can already be ticked on the Roles page, but it has no page behind it.

## Solution

A Medicine master page holding one shared tree of two levels: Medicine categories, such as Pain Killer, Antibiotics or Diabetes, and the Medicines under each. A Medicine has a name, Strength, Form, Drug class and a status of Active or Inactive. A Doctor adds, edits, deletes and restores Medicines, adds, renames, deletes and restores Medicine categories, and searches the whole tree. Every delete is a soft delete. A category that still has Medicines cannot be deleted. Deleted items are listed behind a Show deleted button and can be restored from there.

## User Stories

### The tree

1. As a Doctor, I want a Medicine master link in the sidebar, so that I can reach the list.
2. As a Doctor, I want Medicines shown under their categories, so that I can find one by what it is used for.
3. As a Doctor, I want the categories open when the page opens, so that I see the whole list at once.
4. As a Doctor, I want to open and close a category, so that I see only the Medicines I need.
5. As a Doctor, I want each category to show how many Medicines it has, so that I know what is inside before opening it.
6. As a Doctor, I want categories sorted by name, and Medicines by name then Strength, so that I can find one by eye.
7. As a Doctor, I want each Medicine to show its name, Strength, Form and Drug class, and to be marked when Inactive, so that I can tell similar Medicines apart.
8. As a Doctor, I want to be told when the list is empty, so that I know I can start adding.
9. As a Doctor, I want to be told when a category has no Medicines, so that I do not think it failed to load.
10. As a Doctor, I want to see what other Doctors added, so that we share one list.

### Search

11. As a Doctor, I want to search by category, name, Strength, Form or Drug class, so that I can find a Medicine in a long list.
12. As a Doctor, I want categories with matches to open by themselves, so that I see the results at once.
13. As a Doctor, I want a matching category to show all its Medicines, so that searching "antibiotics" lists them.
14. As a Doctor, I want to be told when a search matches nothing, so that I do not think the page is broken.

### Medicines

15. As a Doctor, I want to add a Medicine in a popup, so that I stay on the list.
16. As a Doctor, I want to pick an existing category or type a new one, so that I am not held to a fixed list and do not have to create the category first.
17. As a Doctor, I want a typed category that differs only in capitals or spaces to use the existing one, so that one category does not appear twice.
18. As a Doctor, I want a new Medicine to start as Active, so that I do not have to set it each time.
19. As a Doctor, I want Strength, Form and Drug class to be optional, so that I can add a Medicine with only what I know.
20. As a Doctor, I want to pick the Form from a fixed list, and have Drug classes already used suggested, so that I write them the same way each time.
21. As a Doctor, I want to be told when the name, category or status is missing, so that no Medicine is half filled in.
22. As a Doctor, I want to add the same name with a different Strength or Form, so that each preparation is listed.
23. As a Doctor, I want a Medicine with the same name, Strength and Form as another to be refused, so that I do not create it twice.
24. As a Doctor, I want to edit every detail of a Medicine, including its name and category, so that I can correct it or move it.
25. As a Doctor, I want to mark a Medicine Inactive and Active again, so that I control whether it can be picked without removing it.
26. As a Doctor, I want what I typed to stay in the popup when saving fails, so that I do not type it again.
27. As a Doctor, I want to close a popup without saving, so that I can change my mind.
28. As a Doctor, I want to confirm before a Medicine is deleted, so that I do not delete one by mistake.

### Medicine categories

29. As a Doctor, I want to add a category on its own, so that I can set up the tree before adding Medicines.
30. As a Doctor, I want to rename a category, so that its Medicines all show under the corrected name.
31. As a Doctor, I want a category name already in use to be refused, so that two categories are never merged or doubled by accident.
32. As a Doctor, I want to confirm before a category is deleted, so that I do not delete one by mistake.
33. As a Doctor, I want Delete offered only on a category without Medicines, so that no Medicine is left without a category.
34. As a Doctor, I want a category whose Medicines are all deleted to be deletable, so that old entries do not hold it in the tree.

### Deleted items

35. As a Doctor, I want a Show deleted button, so that deleted items stay out of the way until I need them.
36. As a Doctor, I want that list to have deleted categories and deleted Medicines separately, the Medicines with their category, so that I can tell what was removed.
37. As a Doctor, I want to restore a category or a Medicine from that list, after confirming, so that I can undo a delete.
38. As a Doctor, I want a restored Medicine to come back as it was, so that restoring undoes the delete exactly.
39. As a Doctor, I want to be told that restoring a Medicine also restores its deleted category, so that I know what will happen.
40. As a Doctor, I want to be told a Medicine was deleted when I add it again, and be offered Restore, so that I bring it back instead of making a copy.
41. As a Doctor, I want to be told a category was deleted when I type its name, and be offered Restore when adding, so that I can carry on without losing what I typed.
42. As a Doctor, I want to be told when a new name belongs to a deleted item while editing or renaming, so that I can restore it or choose another.

### Rights and use

43. As an Admin, I want to tick Medicine master rights for another Role, so that other staff can help keep the list.
44. As a User with View only, I want the tree and search without Add, Edit, Delete or Restore, so that I am not offered what I cannot do.
45. As a User with Add but not Delete, I want to be told to ask someone who can restore a deleted item, so that I know what to do next.
46. As a User without View, I want no Medicine master link, and its address to take me to System status, so that I am not offered a page I cannot use.
47. As an Admin, I want the server to refuse changes from a User without the right, so that hiding controls is not the only protection.
48. As a User with a stale page, I want the list reloaded when it has changed under me, so that I act on what is there now.
49. As a keyboard or screen reader user, I want a tree I can open and close, labelled fields, popups that take and return focus, and announced errors and results, so that I can manage Medicines unaided.
50. As a Doctor on a phone, I want the tree and popups usable without sideways scrolling, so that I can work from my phone.

## Implementation Decisions

### Data

- Medicine categories and Medicines are kept in two new tables. There is one list for the whole app.
- A Medicine category has a name and a deleted mark. It has no status.
- A Medicine has a name, the id of its Medicine category, Strength, Form, Drug class, a status (Active or Inactive) and a deleted mark. Because it holds the id, renaming a category renames it for all its Medicines, deleted ones included.
- Each record of both kinds records who added it, and who last changed it and when. These are not shown.
- All text is trimmed, with runs of spaces made one, and at most 100 characters each.
- Name, category and status are required. Strength, Form and Drug class may be blank.
- Category names are unique ignoring capitals, counting deleted ones.
- Medicines are unique on name, Strength and Form together, ignoring capitals, counting Inactive and Deleted ones, across all categories. A blank Strength or Form counts as a value. So restoring never clashes.
- Form is blank or one of Tablet, Syrup, Capsule, Sachet, Inhaler, Injection, Drops and Cream. The server refuses any other.
- A Drug class that matches one already stored, ignoring capitals, is saved with the stored spelling.
- The list starts empty, in every environment.

### Rules

- Delete is a soft delete. Nothing is ever removed from either table.
- A category can be deleted only when every Medicine in it is deleted. Inactive Medicines that are not deleted block it.
- A deleted category or Medicine cannot be edited or renamed.
- Restoring a Medicine whose category is deleted restores both in one save. Restoring a category does not restore its deleted Medicines.
- Saving a Medicine with a category name that matches no category creates the category in the same save. No category is created if the save is refused.

### Rights

- Access follows the ticks of the Medicine master Module, which cover categories and Medicines alike. Nothing is added to the Roles page and no fixed rule changes.
- By default Doctor has View, Add, Edit and Delete. Manager and Admin have none.
- View covers listing and search, Add covers adding, Edit covers editing and renaming, and Delete covers both delete and restore, including the category restored along with a Medicine.

### API

- New routes list categories and Medicines (deleted ones included), and add, edit, delete and restore each. Each needs a session and the matching right.
- The duplicate check, and the check that a category has no Medicines, are made in the same save as the change ([ADR 0006](../../adr/0006-angular-and-json-file-storage.md)), so two quick requests cannot break either rule.
- Every input goes through request validation, and errors keep the existing shape.
- A signed-in User without the right gets 403.

### Refusals

Each has its own error code and a message fit to show, beside the field it concerns.

| The entered value belongs to | When adding | When editing or renaming |
| --- | --- | --- |
| Another Medicine, not deleted | Medicine already exists. | Medicine already exists. |
| A Deleted Medicine, and the caller may restore it | This medicine was deleted. Restore it instead. | A deleted medicine has these details. Restore it or change them. |
| Another category, not deleted (category popup) | Category already exists. | Category already exists. |
| A deleted category, and the caller may restore it | This category was deleted. Restore it instead. | A deleted category has this name. Restore it or choose another. |
| A deleted item, and the caller may not restore it | This was deleted. Ask someone who can restore it. | This was deleted. Ask someone who can restore it. |

- A category name that matches a category not deleted is not refused in the medicine popup: that category is used.
- When both the Medicine and the typed category are refused, the Medicine refusal is given.
- Only the add popups offer a Restore button, and only to a User with Delete. It opens the restore confirmation.
- Restoring a Medicine from the add popup discards what was typed, and the Medicine comes back as it was.
- Restoring a category from the add-medicine popup keeps the popup and what was typed, so that the Medicine can then be saved.

### Client

- The page is inside the sidebar layout, with a guard and sidebar link that follow the rights in the session.
- The tree starts open, and each category can be closed. An open category shows its Medicines with their actions. The count is of Medicines that are not deleted.
- The page says how many Medicines and categories there are. It has Add medicine, Add category and, under the tree, Show deleted.
- A category has + Medicine, which opens the add popup with that category filled in, and Rename. One without Medicines also has Delete.
- Medicines sort by name, then Strength in number order, so that 50 mg comes before 500 mg.
- Search is over the whole tree and skips deleted items. A matching Medicine is shown under its category. A matching category shows all its Medicines. Matching categories are open while searching. No paging.
- Medicine add and edit share one popup, and category add and rename share another, both in the style of the Disease popup. The category field suggests categories that are not deleted.
- Show deleted opens one list with a section for categories and one for Medicines, each Medicine with its category name, each item with Restore.
- Delete and restore use the styled confirmation popup, which names the item.
- A category that has Medicines is not offered Delete. The server enforces the same rule.
- Status is changed only in the medicine popup, with no confirmation.
- The result of an add, edit, rename, delete or restore is announced.

## Testing Decisions

A good test uses only what a browser or caller can see: responses, what is on the page and where the app navigates. It does not check which internal functions were called.

No new test seams are needed.

- **Server, through the HTTP API.** Build the real app on a temporary data folder. Cover adding, listing, editing, renaming, deleting and restoring both kinds, every row of the refusal table, duplicates differing only in capitals or spaces, the same name with another Strength or Form, a category created by saving a Medicine (and not created on refusal), the delete block with Active, Inactive and Deleted Medicines, restoring a Medicine with its category, 401 and 403 for each route, a custom Role ticked for some actions only, and both tables surviving a restart. Prior art: the Disease, Users and Roles tests.
- **Client, through the app's routes** with a faked server. Cover the link and guard, controls by right, opening and closing categories, search, the popups, cancelling, Delete only on empty categories, the Show deleted list, both Restore offers and the ask message, and errors keeping what was typed. Prior art: the Disease page tests.
- **By hand:** the phone layout, both themes and keyboard use of the tree.

## Out of Scope

- Picking Medicines on a prescription. That feature must also decide whether changing a Medicine or its category changes what old prescriptions show.
- Categories inside categories, or a Medicine in more than one category.
- Merging categories. Move each Medicine with Edit, then delete the empty category.
- Separate master lists for Strength, Form or Drug class.
- Adding to or changing the list of Forms from the app.
- Importing or seeding Medicines.
- Showing who added or changed an item, or keeping a history of earlier changes.
- Removing anything for good.
- A separate list for each Doctor or Clinic.

## Further Notes

- Terms are as defined in the [glossary](../../../GLOSSARY.md). "Category" here means Medicine category, which is unrelated to a Disease's category.
- A new category typed in the medicine popup needs only the right for that save: Add when adding, Edit when editing.
- Sharing one list across the app matches the rest of the app, which has no clinics yet. It must be revisited with the clinic questions in the [roles spec](../roles/spec.md).
