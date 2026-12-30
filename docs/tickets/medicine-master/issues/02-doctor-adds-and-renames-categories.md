# 02: Doctor adds and renames categories

**Spec:** [Medicine master](../spec.md)

**Blocked by:** 01

**Status:** ready-for-agent

**What to build:** a Doctor adds a Medicine category on its own, and renames one so that all its Medicines show under the new name.

- [ ] Add category is offered with the Add right, and Rename with the Edit right; the server enforces both
- [ ] Both use one popup that requires a name
- [ ] An empty category shows in the tree and says it has no Medicines when opened
- [ ] A name that another category has, ignoring capitals and spaces, is refused as "Category already exists." with no merging
- [ ] Changing only the capitals of a category's own name is allowed
- [ ] A renamed category takes its new place in the order, and its Medicines stay under it
- [ ] The result is announced, and a stale page reloads the list
