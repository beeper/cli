import { Flags } from '@oclif/core'
import { BeeperCommand, ensureWritable } from '../../lib/command.js'
import { createClient } from '../../lib/client.js'
import { usageError } from '../../lib/errors.js'
import { printSuccess } from '../../lib/output.js'
import { resolveChatID } from '../../lib/resolve.js'

export default class ChatsUnmerge extends BeeperCommand {
  static override summary = 'Split a merged chat back into its separate chats'
  static override examples = ['beeper chats unmerge --chat 10313']
  static override flags = {
    chat: Flags.string({ required: true, description: 'Merged chat selector (ID, local ID, title, or search text)' }),
    pick: Flags.integer({ description: 'Pick the Nth result when the selector is ambiguous (1-indexed)' }),
  }
  async run(): Promise<void> {
    const { flags } = await this.parse(ChatsUnmerge)
    ensureWritable(flags)
    const client = await createClient(flags)
    const selected = await resolveChatID(client, flags.chat, { pick: flags.pick })
    const chat = await client.chats.retrieve(selected, { maxParticipantCount: 0 }) as { id: string; merge?: { chatIDs?: string[] }; mergedIntoChatID?: string }
    if (chat.mergedIntoChatID) throw usageError(`${chat.id} is part of merged chat ${chat.mergedIntoChatID}. Unmerge that instead: beeper chats unmerge --chat '${chat.mergedIntoChatID}'`)
    if (!chat.merge) throw usageError(`${chat.id} is not a merged chat.`)

    // A merged chat is a Matrix room; leaving it through the API's Matrix passthrough
    // is how Beeper Desktop unmerges. Not retried: a retry after a lost response would
    // report a failure for an unmerge that already happened.
    await client.post(`/_matrix/client/v3/rooms/${encodeURIComponent(chat.id)}/leave`, { body: {}, maxRetries: 0 })
    await printSuccess({ message: 'Chat unmerged', data: { chatID: chat.id, memberChatIDs: chat.merge.chatIDs ?? [] } }, flags.json ? 'json' : 'human')
  }
}
