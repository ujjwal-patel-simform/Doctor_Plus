# 07: Entering a deleted name offers restore

**Spec:** [Medicine master](../spec.md)

**Blocked by:** 03, 06

**Status:** ready-for-agent

**What to build:** when a Doctor enters the details of a deleted item, they are told it was deleted and, when adding, can restore it there instead of making a copy. The refusal table in the spec gives each message.

- [ ] Adding a Medicine with a Deleted Medicine's name, Strength and Form offers Restore; after confirming, it comes back as it was and what was typed is discarded
- [ ] Adding a category with a Deleted Medicine category's name, from Add category or the add-medicine popup, offers Restore
- [ ] Restoring a category from the add-medicine popup keeps the popup and what was typed, and the Medicine can then be saved
- [ ] When both the Medicine and the category would be refused, the Medicine message is shown
- [ ] Editing or renaming to a deleted item's details is refused with its own message and no Restore button
- [ ] A User without the Delete right is told to ask someone who can restore it
- [ ] Changing the refused field removes the offer
