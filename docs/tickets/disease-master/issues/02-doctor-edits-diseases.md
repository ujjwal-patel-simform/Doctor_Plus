# 02: Doctor edits a Disease and sets it Active or Inactive

**What to build:** a Doctor changes a Disease's name, category or status in the same popup used to add one. See the [spec](../spec.md).

**Blocked by:** 01: Doctor sees the Disease list and adds a Disease.

**Status:** ready-for-human

- [x] Edit opens the popup filled with the Disease's details. It is offered only with the Edit right.
- [x] The same rules for required fields, spaces, length, suggestions and category spelling apply as when adding.
- [x] Status can be changed both ways, with no confirmation. An Inactive Disease stays in the list, marked Inactive.
- [x] A name another Disease has is refused with "Disease already exists." A Disease can change the capitals of its own name.
- [x] A Disease that is no longer there, or is deleted, is not changed, and the list is reloaded.
- [x] The server answers 401 without a session and 403 without the right.
- [x] Who last changed the Disease, and when, is recorded.
- [x] The result is announced, and focus returns to the list when the popup closes.
- [x] Server and client tests cover the above.

## Comments

Built and tested. The phone layout, both themes, and opening and closing the popup by keyboard were checked in headless Chrome, not on a real phone or with a screen reader.

A category that only the edited Disease has can have its capitals changed. One that another Disease has takes that spelling.

Renaming to a Deleted Disease's name still says "Disease already exists."; its own message comes with ticket 04.
