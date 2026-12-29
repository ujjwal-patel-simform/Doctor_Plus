# 03: Doctor deletes and restores a Disease

**What to build:** a Doctor deletes a Disease after confirming in a popup, sees it under Deleted Diseases, and restores it after confirming again. See the [spec](../spec.md).

**Blocked by:** 01: Doctor sees the Disease list and adds a Disease.

**Status:** ready-for-agent

- [ ] Delete and Restore are offered only with the Delete right.
- [ ] Each opens a styled confirmation popup naming the Disease. Cancelling changes nothing. The Users and Roles pages keep their present confirmation.
- [ ] A deleted Disease leaves the main list and appears in a separate Deleted Diseases section. Its record is kept.
- [ ] Restoring brings it back with the category and status it had.
- [ ] A name that a Deleted Disease has cannot be added again.
- [ ] A stale page does not fail: the list is reloaded and shows what is there now.
- [ ] The server answers 401 without a session and 403 without the right.
- [ ] Who last changed the Disease, and when, is recorded.
- [ ] The result is announced, and focus lands somewhere sensible after each popup.
- [ ] Server and client tests cover the above. The phone layout, both themes and keyboard use are checked by hand.
