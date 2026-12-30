# 06: Doctor deletes and restores categories

**Spec:** [Medicine master](../spec.md)

**Blocked by:** 02, 05

**Status:** ready-for-agent

**What to build:** a Doctor deletes a category that no longer has Medicines and can bring it back, including by restoring one of its Deleted Medicines.

- [ ] Delete and Restore are offered only with the Delete right, after confirming, and the server enforces it
- [ ] A category with any Medicine that is not deleted, Inactive included, cannot be deleted: pressing Delete says to move or delete them first, without a confirmation
- [ ] The server refuses it too, in the same save as the check, and a stale page reloads the list
- [ ] A category whose Medicines are all deleted can be deleted
- [ ] A Deleted Medicine category leaves the tree and the category suggestions, and cannot be renamed
- [ ] Show deleted has a section for categories, each with Restore
- [ ] Restoring a category does not restore its Deleted Medicines
- [ ] Restoring a Medicine whose category is deleted says the category will be restored too, and restores both in one save
- [ ] A Deleted Medicine category's name cannot be saved as a new category, or put on a Medicine
