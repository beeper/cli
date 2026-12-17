import { Flags } from '@oclif/core'
import { BeeperCommand, ensureWritable } from '../../lib/command.js'
import { createClient } from '../../lib/client.js'
import { ExitCodes, ambiguous, usageError } from '../../lib/errors.js'
import { printSuccess } from '../../lib/output.js'
import { resolveChatID } from '../../lib/resolve.js'

export default class ChatsMerge extends BeeperCommand {
  static override summary = 'Merge 1:1 chats with the same person into one chat'
  static override description = 'Members cannot be added to or removed from a merged chat afterwards. To change one, run `beeper chats unmerge` and merge again with the full list. To rename a merged chat, use `beeper chats rename --chat <merged chat> --title <name>`.'
  static override examples = [
    'beeper chats merge --chat 10313 --chat 8951',
    'beeper chats merge --chat 10313 --chat 8951 --title "Alice"',
  ]
  static override flags = {
    chat: Flags.string({ required: true, multiple: true, description: 'Chat selector (ID, local ID, title, or search text). Repeat for each chat to merge.' }),
    title: Flags.string({ description: 'Title for the merged chat' }),
  }
  async run(): Promise<void> {
    const { flags } = await this.parse(ChatsMerge)
    ensureWritable(flags)
    const client = await createClient(flags)

    const memberChatIDs: string[] = []
    for (const selector of flags.chat) {
      // --chat repeats here, so there is no --pick to offer when a selector is ambiguous.
      const selected = await resolveChatID(client, selector).catch(error => {
        if (error?.exitCode !== ExitCodes.Ambiguous) throw error
        throw ambiguous(String(error.message).replace('Use an exact ID or --pick N', 'Pass one of these IDs instead'))
      })
      const chat = await client.chats.retrieve(selected, { maxParticipantCount: 0 }) as MergeableChat
      if (memberChatIDs.includes(chat.id)) continue
      const label = chat.title ? `"${chat.title}" (${chat.id})` : chat.id
      if (chat.merge) throw usageError(`${label} is already a merged chat. Unmerge it first with: beeper chats unmerge --chat '${chat.id}'`)
      if (chat.mergedIntoChatID) throw usageError(`${label} is already part of merged chat ${chat.mergedIntoChatID}. Unmerge that first with: beeper chats unmerge --chat '${chat.mergedIntoChatID}'`)
      if (chat.type !== 'single') throw usageError(`${label} is not a 1:1 chat. Only 1:1 chats can be merged.`)
      memberChatIDs.push(chat.id)
    }
    if (memberChatIDs.length < 2) throw usageError('Pass at least two different chats to merge.')

    // The Desktop API has no merge endpoint yet, so this creates the merged room the way
    // Beeper Desktop does, through the API's Matrix passthrough. Not retried: a retry
    // after a lost response would create a second merged chat.
    const { room_id: chatID } = await client.post<{ room_id: string }>('/_matrix/client/v3/createRoom', {
      body: {
        creation_content: { type: 'com.beeper.union', 'com.beeper.union': true },
        initial_state: [
          ...(flags.title ? [{ type: 'm.room.name', state_key: '', content: { name: flags.title } }] : []),
          ...memberChatIDs.map(id => ({ type: 'm.space.child', state_key: id, content: { via: ['beeper.com'] } })),
        ],
        preset: 'private_chat',
        visibility: 'private',
      },
      maxRetries: 0,
    })
    await printSuccess({ message: 'Chats merged', detail: chatID, data: { chatID, memberChatIDs } }, flags.json ? 'json' : 'human')
  }
}

type MergeableChat = { id: string; title?: string; type?: string; merge?: unknown; mergedIntoChatID?: string }
