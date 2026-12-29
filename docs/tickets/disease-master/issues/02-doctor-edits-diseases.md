# 02: Doctor edits a Disease and sets it Active or Inactive

**What to build:** a Doctor changes a Disease's name, category or status in the same popup used to add one. See the [spec](../spec.md).

**Blocked by:** 01: Doctor sees the Disease list and adds a Disease.

**Status:** ready-for-agent

- [ ] Edit opens the popup filled with the Disease's details. It is offered only with the Edit right.
- [ ] The same rules for required fields, spaces, length, suggestions and category spelling apply as when adding.
- [ ] Status can be changed both ways, with no confirmation. An Inactive Disease stays in the list, marked Inactive.
- [ ] A name another Disease has is refused with "Disease already exists." A Disease can change the capitals of its own name.
- [ ] A Disease that is no longer there, or is deleted, is not changed, and the list is reloaded.
- [ ] The server answers 401 without a session and 403 without the right.
- [ ] Who last changed the Disease, and when, is recorded.
- [ ] The result is announced, and focus returns to the list when the popup closes.
- [ ] Server and client tests cover the above.
