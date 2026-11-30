# labels

Read when: creating or deleting the labels that group chats in Beeper.

## Commands

```sh
beeper labels create <name> [--chat SEL]...
beeper labels delete <label>
```

## Notes

- `labels create` makes a label the way Beeper Desktop does. It can take a few seconds to show up.
- Put the name before any `--chat`.
- `--chat` accepts a Beeper chat ID, a local chat ID, the exact title, or search text, and puts that chat in the new label.
- Chats cannot be added to or removed from an existing label, and a label cannot be renamed or recoloured, because the Desktop API does not expose that yet. Do those in Beeper Desktop.
- `labels delete` takes a label ID or its exact name. It deletes the label only; the chats in it are not changed. If two labels share a name, pass the ID; the error lists the IDs, and `labels create` prints the new label's ID.

## Examples

```sh
beeper labels create Work
beeper labels create Work --chat 10313 --chat 8951
beeper labels delete Work
```
