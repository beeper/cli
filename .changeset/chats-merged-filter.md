---
'@beeper/cli': minor
---

Add `--merged` and `--no-merged` to `chats list` and `chats search`. `--merged` keeps only merged chats. `--no-merged` keeps chats that are neither a merged chat nor part of one. The filter runs in the CLI on the `merge` and `mergedIntoChatID` fields the Desktop API returns.
