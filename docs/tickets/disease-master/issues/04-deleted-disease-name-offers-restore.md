# 04: A Deleted Disease's name offers Restore

**What to build:** a Doctor who enters the name of a Deleted Disease is told it was deleted and, when adding, can restore it straight from the popup. See the [spec](../spec.md).

**Blocked by:** 02: Doctor edits a Disease and sets it Active or Inactive; 03: Doctor deletes and restores a Disease.

**Status:** ready-for-agent

- [ ] Adding, with the Delete right: "This disease was deleted. Restore it instead." with a Restore button.
- [ ] Restore opens the restore confirmation. What was typed is discarded, and the Disease comes back with its previous category and status.
- [ ] Editing, with the Delete right: "A deleted disease has this name. Restore it or choose another." with no Restore button.
- [ ] Adding or editing, without the Delete right: "This disease was deleted. Ask someone who can restore it." with no Restore button.
- [ ] Each refusal has its own error code, shows beside the name field and is announced.
- [ ] Server and client tests cover the above, including capitals and extra spaces.
