import { Flags } from '@oclif/core'
import { BeeperCommand, ensureWritable } from '../../lib/command.js'
import { createClient } from '../../lib/client.js'
import { usageError } from '../../lib/errors.js'
import { printData, printSuccess } from '../../lib/output.js'
import { resolveChatID } from '../../lib/resolve.js'

// Room account data Beeper Desktop's "Edit for Me" writes: a chat name only you see.
const PRIVATE_NAME_TYPE = 'de.gematik.msc4431.room.name.private'

export default class ChatsRename extends BeeperCommand {
  static override summary = 'Rename a chat'
  static override description = 'With --for-me the name is private to you, like "Edit for Me" in Beeper Desktop, and the chat keeps its name for everyone else. Merged chats and their members do not use a private name; rename a merged chat without --for-me.'
  static override examples = [
    'beeper chats rename --chat 10313 --title "Family"',
    'beeper chats rename --chat 10313 --for-me --title "Alice (work)"',
    'beeper chats rename --chat 10313 --for-me --clear',
  ]
  static override flags = {
    chat: Flags.string({ required: true, description: 'Chat selector (ID, local ID, title, or search text)' }),
    pick: Flags.integer({ description: 'Pick the Nth result when the selector is ambiguous (1-indexed)' }),
    title: Flags.string({ description: 'New chat title' }),
    'for-me': Flags.boolean({ default: false, description: 'Set a name only you see instead of renaming the chat for everyone' }),
    clear: Flags.boolean({ default: false, description: 'With --for-me, remove your private name for the chat' }),
  }
  async run(): Promise<void> {
    const { flags } = await this.parse(ChatsRename)
    ensureWritable(flags)
    if (!flags['for-me']) {
      if (flags.clear) throw usageError('--clear only works with --for-me')
      if (flags.title === undefined) throw usageError('Missing required flag title')
      const client = await createClient(flags)
      const chatID = await resolveChatID(client, flags.chat, { pick: flags.pick })
      await printData(await client.chats.update(chatID, { title: flags.title }), flags.json ? 'json' : 'human')
      return
    }

    const title = flags.title?.trim()
    if (flags.clear && flags.title !== undefined) throw usageError('Pass --title or --clear, not both')
    if (!flags.clear && !title) throw usageError('Provide --title or --clear')
    const client = await createClient(flags)
    const chatID = await resolveChatID(client, flags.chat, { pick: flags.pick })

    // merge and mergedIntoChatID are not in the SDK's Chat type yet.
    const chat = await client.chats.retrieve(chatID, { maxParticipantCount: 0 }) as { id: string; merge?: unknown; mergedIntoChatID?: string }
    if (chat.merge) throw usageError(`${chat.id} is a merged chat, which does not use a private name. Rename it with: beeper chats rename --chat '${chat.id}' --title <name>`)
    if (chat.mergedIntoChatID) throw usageError(`${chat.id} is part of merged chat ${chat.mergedIntoChatID}, which does not use a private name. Rename the merged chat with: beeper chats rename --chat '${chat.mergedIntoChatID}' --title <name>`)

    // The Desktop API has no private-name field yet, so this writes the account data the
    // way Beeper Desktop does, through the API's Matrix passthrough. An empty object clears it.
    const userID = await matrixUserID(client)
    await client.put(`/_matrix/client/v3/user/${encodeURIComponent(userID)}/rooms/${encodeURIComponent(chat.id)}/account_data/${PRIVATE_NAME_TYPE}`, { body: title ? { name: title } : {} })
    await printSuccess(
      { message: title ? `Renamed for you: ${title}` : 'Private name cleared', data: { chatID: chat.id, forMe: true, title: title ?? null } },
      flags.json ? 'json' : 'human',
    )
  }
}

async function matrixUserID(client: Awaited<ReturnType<typeof createClient>>): Promise<string> {
  const accounts = await client.accounts.list() as unknown
  const items = Array.isArray(accounts) ? accounts : (accounts as { items?: unknown[] }).items ?? []
  const matrix = (items as Array<{ accountID?: string; user?: { id?: string } }>).find(account => account.accountID === 'matrix')
  const userID = matrix?.user?.id
  if (!userID?.startsWith('@')) throw new Error('Could not find your Beeper user ID: no matrix account in `beeper accounts list`.')
  return userID
}
