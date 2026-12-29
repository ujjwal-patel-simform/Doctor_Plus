# 04: Finish the login page design

**What to build:** The login page looks like the removed POC (`git show 41deebd:docs/poc.html`): picture and headline on the left, logo and form on the right. It works on a phone, with a keyboard, a screen reader and a password manager. See the [spec](../spec.md).

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] The POC illustration, headline ("From patient entry to printed prescription") and supporting line are on the left.
- [ ] On a phone the picture is shorter and sits above a full-width form, the supporting line is hidden, and nothing scrolls sideways.
- [ ] A Show / Hide button reveals and hides the password.
- [ ] Fields are labelled, focus is visible, error messages are announced, and Enter submits.
- [ ] A password manager recognises both fields.
- [ ] The existing logo and theme tokens are reused, and the page follows the saved or system theme.
- [ ] Checked by hand in a real browser: the picture, the phone layout, both themes, and signing in through the development proxy.
