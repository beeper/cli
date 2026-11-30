---
'@beeper/cli': minor
---

Add `chats merge` and `chats unmerge`. `chats merge --chat A --chat B [--title T]` combines 1:1 chats with the same person into one merged chat, and `chats unmerge --chat M` splits it again. `chats show` now prints a chat's merge members, or the merged chat it belongs to.

Both commands go through the Desktop API's Matrix passthrough, the same calls Beeper Desktop makes. Members of an existing merge cannot be changed in place yet; unmerge and merge again with the full list.
