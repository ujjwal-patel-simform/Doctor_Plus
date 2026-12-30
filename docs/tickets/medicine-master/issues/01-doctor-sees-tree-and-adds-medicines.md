# 01: Doctor sees the medicine tree and adds a medicine

**Spec:** [Medicine master](../spec.md)

**Blocked by:** None (can start immediately)

**Status:** ready-for-human

**What to build:** a Doctor opens Medicine master from the sidebar, sees Medicines listed under their Medicine categories, and adds a Medicine in a popup, picking a category or typing a new one.

- [x] The sidebar link and page follow the View right; a User without it gets no link and is taken to System status from the address
- [x] By default only Doctor has Medicine master rights; Add is offered only to a User with the Add right
- [x] Categories show closed, sorted by name, with their Medicine count, and can be opened and closed, also by keyboard and screen reader
- [x] Medicines show name, Strength, Form, Drug class and status, sorted by name then Strength in number order (50 mg before 500 mg)
- [x] An empty list says so
- [x] The add popup requires name, category and status (Active to start); Strength, Form and Drug class are optional
- [x] The category field suggests existing categories; a new name creates the category in the same save, and no category is created when the save is refused
- [x] A category, Form or Drug class differing only in capitals or spaces takes the stored spelling; Form and Drug class suggest values already used
- [x] A Medicine with the same name, Strength and Form is refused as "Medicine already exists.", across all categories; a different Strength or Form is accepted
- [x] A refused or failed save keeps what was typed; closing the popup saves nothing; a successful add is announced
- [x] The server answers 401 without a session and 403 without the right, and the data survives a restart
- [x] The page and popup work on a phone without sideways scrolling, in both themes

## Comments

Built and tested. The phone layout and both themes, and opening a category and closing the popup by keyboard, were checked in headless Chrome, not on a real phone or with a screen reader.
