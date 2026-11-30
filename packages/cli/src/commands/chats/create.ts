import { Flags } from '@oclif/core'
import type { ChatCreateParams } from '@beeper/desktop-api/resources/chats'
import { BeeperCommand, ensureWritable } from '../../lib/command.js'
import { createClient } from '../../lib/client.js'
import { apiCopy } from '../../lib/copy.js'
import { usageError } from '../../lib/errors.js'
import { printData } from '../../lib/output.js'
import { resolveAccountID } from '../../lib/resolve.js'

export default class ChatsCreate extends BeeperCommand {
  static override summary = 'Create a chat from participant IDs'
  static override description = `${apiCopy.chats.create} Use this when you already know the participant IDs on the account; \`beeper chats start\` looks a person up by name, phone number, or email instead.`
  static override examples = [
    'beeper chats create --account whatsapp-main --participant <userID>',
    'beeper chats create --account whatsapp-main --participant <userID> --participant <userID> --title "Trip"',
  ]
  static override flags = {
    account: Flags.string({ required: true, description: 'Account selector (ID, network, bridge, or user identity)' }),
    participant: Flags.string({ required: true, multiple: true, description: 'Participant user ID on that account. Repeat for a group chat.' }),
    type: Flags.string({ options: ['single', 'group'], description: 'Chat type. Defaults to single for one participant and group for several.' }),
    title: Flags.string({ description: 'Title for a group chat' }),
    message: Flags.string({ description: 'First message, for networks that need one to create the chat. Nothing is sent without this flag.' }),
  }

  async run(): Promise<void> {
    const { flags } = await this.parse(ChatsCreate)
    ensureWritable(flags)
    const participantIDs = Array.from(new Set(flags.participant))
    const type = (flags.type ?? (participantIDs.length === 1 ? 'single' : 'group')) as ChatCreateParams['type']
    if (type === 'single' && participantIDs.length !== 1) throw usageError('A single chat takes exactly one --participant. Use --type group for several.')

    const client = await createClient(flags)
    const accountID = await resolveAccountID(client, flags.account)
    const payload: ChatCreateParams = { accountID, participantIDs, type }
    if (flags.title !== undefined) payload.title = flags.title
    if (flags.message !== undefined) payload.messageText = flags.message
    await printData(await client.chats.create(payload), flags.json ? 'json' : 'human')
  }
}
