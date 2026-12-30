# 03: Doctor edits a medicine

**Spec:** [Medicine master](../spec.md)

**Blocked by:** 01

**Status:** ready-for-agent

**What to build:** a Doctor changes any detail of a Medicine in the same popup used to add it, including moving it to another category and setting it Active or Inactive.

- [ ] Edit is offered only with the Edit right, and the server enforces it
- [ ] The popup opens with the Medicine's present details
- [ ] A new category name typed here creates the category, needing only the Edit right
- [ ] Changing to the name, Strength and Form of another Medicine is refused
- [ ] An Inactive Medicine stays in the tree and can be made Active again
- [ ] An edit that does not send a status does not change it
- [ ] The counts and order follow the change, the result is announced, and a stale page reloads the list
