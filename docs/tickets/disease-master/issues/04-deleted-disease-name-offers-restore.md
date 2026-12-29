# 04: A Deleted Disease's name offers Restore

**What to build:** a Doctor who enters the name of a Deleted Disease is told it was deleted and, when adding, can restore it straight from the popup. See the [spec](../spec.md).

**Blocked by:** 02: Doctor edits a Disease and sets it Active or Inactive; 03: Doctor deletes and restores a Disease.

**Status:** ready-for-human

- [x] Adding, with the Delete right: "This disease was deleted. Restore it instead." with a Restore button.
- [x] Restore opens the restore confirmation. What was typed is discarded, and the Disease comes back with its previous category and status.
- [x] Editing, with the Delete right: "A deleted disease has this name. Restore it or choose another." with no Restore button.
- [x] Adding or editing, without the Delete right: "This disease was deleted. Ask someone who can restore it." with no Restore button.
- [x] Each refusal has its own error code, shows beside the name field and is announced.
- [x] Server and client tests cover the above, including capitals and extra spaces.

## Comments

Built and covered by server and client tests. The Restore button in the add popup has not been checked by eye: not on a phone, in either theme, or with a screen reader.

The add refusal that offers Restore carries the Deleted Disease (`error.disease`), so Restore works even when the page's list was read before the Disease was deleted. Cancelling that restore puts the focus on Add disease.
