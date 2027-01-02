---
'@beeper/cli': minor
---

Add `labels create` and `labels delete`. `labels create <name> [--chat SEL]...` makes a chat label, optionally with chats in it, and `labels delete <label>` removes one by ID or exact name.

Both go through the Desktop API's Matrix passthrough, the same calls Beeper Desktop makes. Changing the chats in an existing label is not possible yet.
