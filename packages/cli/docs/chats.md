# chats

Read when: listing, searching, inspecting, or changing chat state — archive,
pin, mute, mark-read, priority (Inbox vs Low Priority), rename, draft, focus,
disappear timer, reminders, merging chats.

## Commands

```sh
beeper chats list [--account SEL]... [--archived] [--pinned] [--muted] [--unread] [--low-priority] [--limit N] [--ids]
beeper chats search <query> [--account SEL]... [--limit N] [--ids]
beeper chats show     --chat SEL [--max-participants N] [--pick N]
beeper chats start    <user> [--account SEL] [--title TEXT]
beeper chats archive | unarchive          --chat SEL [--pick N]
beeper chats pin     | unpin              --chat SEL [--pick N]
beeper chats mute    | unmute             --chat SEL [--pick N]
beeper chats mark-read | mark-unread      --chat SEL [--message MSG_ID] [--pick N]
beeper chats priority --chat SEL --level inbox|low [--pick N]
beeper chats notify-anyway --chat SEL [--pick N]
beeper chats rename       --chat SEL --title NEW [--pick N]
beeper chats merge        --chat SEL --chat SEL... [--title TEXT]
beeper chats unmerge      --chat SEL [--pick N]
beeper chats description  --chat SEL [--description TEXT | --clear] [--pick N]
beeper chats avatar       --chat SEL [--file PATH | --clear] [--pick N]
beeper chats draft        --chat SEL [--text TEXT [--file PATH [--filename N] [--mime TYPE]] | --clear] [--pick N]
beeper chats disappear    --chat SEL --seconds N [--pick N]
beeper chats remind       --chat SEL --when ISO [--dismiss-on-message] [--pick N]
beeper chats unremind     --chat SEL [--pick N]
beeper chats focus        --chat SEL [--message MSG_ID] [--draft TEXT] [--attachment PATH] [--pick N]
```

## Notes

- All `--chat` flags accept a Beeper chat ID, a local chat ID, the exact title, or search text.
- Ambiguous matches return numbered choices; pass `--pick N` to select one.
- `chats list` filters compose: e.g. `--unread --no-muted --pinned` returns only pinned, unread, non-muted chats.
- `chats mute` is currently boolean — the Desktop API does not yet expose a mute duration.
- `chats focus` opens Beeper Desktop on the selected chat (and optionally scrolls to a message or prefills the composer).
- `chats disappear --seconds 0` turns disappearing messages off.
- `chats merge` combines 1:1 chats with the same person into one merged chat, as Beeper Desktop does. Every member must be a 1:1 chat that is not already merged. The merged chat can take a few seconds to appear; `chats show` then lists its members under `merge.chatIDs`, and each member points back through `mergedIntoChatID`.
- Chats with the same person usually share a title, so a title is often ambiguous for `chats merge`, which has no `--pick`. Pass the IDs the error lists, or the local IDs from `chats list`.
- Rename a merged chat like any other chat: `beeper chats rename --chat <merged chat> --title <name>`.
- `chats unmerge` takes the merged chat, not one of its members, and makes the members separate chats again.
- A merged chat's members cannot be changed in place, because the Desktop API does not yet expose the route for that. Unmerge and merge again with the full list.
- Labels are not yet supported by the Desktop API; there is no `chats label` command in this CLI.

## Examples

```sh
beeper chats list --pinned --limit 50
beeper chats list --unread --no-muted --json
beeper chats search Family
beeper chats start +15551234567
beeper chats archive --chat "Family"
beeper chats mute --chat "Marketing"
beeper chats priority --chat "Family" --level inbox
beeper chats rename --chat "Family" --title "Family ❤"
beeper chats merge --chat 10313 --chat 8951 --title "Alice"
beeper chats unmerge --chat 10420
beeper chats draft --chat "Family" --text "on my way"
beeper chats draft --chat "Family" --clear
beeper chats disappear --chat "Friends" --seconds 86400
beeper chats remind --chat "Family" --when 2026-06-01T09:00:00Z
beeper chats focus --chat "Family"
```
