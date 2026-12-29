# 01: Doctor sees the Disease list and adds a Disease

**What to build:** a Doctor opens Disease master from the sidebar, sees the shared list of Diseases, searches it, and adds a Disease in a popup. See the [spec](../spec.md).

**Blocked by:** None (can start immediately). The User popup this one follows must be committed first.

**Status:** ready-for-human

- [x] The sidebar link and the page follow View on the Disease master Module. Without View there is no link, and the address leads to System status.
- [x] The list shows Name, Category and Status, sorted by name, with no paging. It starts empty.
- [x] Search matches name or category. An empty list and a search with no match each say so.
- [x] The Add popup takes a name, a category and a status, which starts as Active. It can be closed without saving. Add is offered only with the Add right.
- [x] Name and category are required, trimmed, with runs of spaces made one, and at most 100 characters.
- [x] Categories already used are suggested, and a new one can be typed. One differing only in capitals is saved with the stored spelling.
- [x] A name another Disease has, ignoring capitals and extra spaces, is refused with "Disease already exists." beside the name field. Two quick requests cannot both add it.
- [x] What was typed stays in the popup when saving fails, and a successful add is announced.
- [x] The server answers 401 without a session and 403 without the right, to listing and to adding.
- [x] Who added the Disease is recorded, and it survives a restart.
- [x] Server and client tests cover the above. The phone layout, both themes and keyboard use are checked by hand.

## Comments

Built and tested. The phone layout, both themes, and adding and closing the popup by keyboard, were checked in headless Chrome, not on a real phone or with a screen reader.
