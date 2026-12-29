# 03: Doctor deletes and restores a Disease

**What to build:** a Doctor deletes a Disease after confirming in a popup, sees it under Deleted Diseases, and restores it after confirming again. See the [spec](../spec.md).

**Blocked by:** 01: Doctor sees the Disease list and adds a Disease.

**Status:** ready-for-human

- [x] Delete and Restore are offered only with the Delete right.
- [x] Each opens a styled confirmation popup naming the Disease. Cancelling changes nothing. The Users and Roles pages keep their present confirmation.
- [x] A deleted Disease leaves the main list and appears in a separate Deleted Diseases section. Its record is kept.
- [x] Restoring brings it back with the category and status it had.
- [x] A name that a Deleted Disease has cannot be added again.
- [x] A stale page does not fail: the list is reloaded and shows what is there now.
- [x] The server answers 401 without a session and 403 without the right.
- [x] Who last changed the Disease, and when, is recorded.
- [x] The result is announced, and focus lands somewhere sensible after each popup.
- [x] Server and client tests cover the above. The phone layout, both themes and keyboard use are checked by hand.

## Comments

Built and tested. The phone layout, both themes, and confirming and cancelling by keyboard were checked in headless Chrome, not on a real phone or with a screen reader.

Deleting a Disease that is already deleted, or restoring one that is already restored, is refused, and the list is reloaded.

Adding a Deleted Disease's name still says "Disease already exists."; its own message and the Restore offer come with ticket 04.
