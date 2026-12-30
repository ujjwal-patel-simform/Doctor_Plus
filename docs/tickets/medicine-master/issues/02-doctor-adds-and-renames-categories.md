# 02: Doctor adds and renames categories

**Spec:** [Medicine master](../spec.md)

**Blocked by:** 01

**Status:** ready-for-human

**What to build:** a Doctor adds a Medicine category on its own, and renames one so that all its Medicines show under the new name.

- [x] Add category is offered with the Add right, and Rename with the Edit right; the server enforces both
- [x] Both use one popup that requires a name
- [x] An empty category shows in the tree and says it has no Medicines when opened
- [x] A name that another category has, ignoring capitals and spaces, is refused as "Category already exists." with no merging
- [x] Changing only the capitals of a category's own name is allowed
- [x] A renamed category takes its new place in the order, and its Medicines stay under it
- [x] The result is announced, and a stale page reloads the list

## Comments

Built and tested. The phone layout, the dark popup and focus returning on Escape were checked in headless Chrome, not on a real phone or with a screen reader.
