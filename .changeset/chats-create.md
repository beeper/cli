---
'@beeper/cli': minor
---

Add `chats create`, which creates a direct or group chat from participant IDs through `POST /v1/chats`. Use it when you already have the IDs and `chats start` cannot resolve the person. No first message is sent unless you pass `--message`.
