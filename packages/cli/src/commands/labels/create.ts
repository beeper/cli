import { Args, Flags } from '@oclif/core'
import { BeeperCommand, ensureWritable } from '../../lib/command.js'
import { createClient } from '../../lib/client.js'
import { usageError } from '../../lib/errors.js'
import { printSuccess } from '../../lib/output.js'
import { resolveChatID } from '../../lib/resolve.js'

export default class LabelsCreate extends BeeperCommand {
  static override summary = 'Create a chat label'
  static override description = 'Chats cannot be added to or removed from a label afterwards, because the Desktop API does not expose that yet. Pass every chat with --chat when you create the label, or add them in Beeper Desktop.'
  static override examples = [
    'beeper labels create Work',
    'beeper labels create Work --chat 10313 --chat 8951',
  ]
  static override args = { name: Args.string({ required: true, description: 'Label name' }) }
  static override flags = {
    chat: Flags.string({ multiple: true, description: 'Chat to put in the label (ID, local ID, title, or search text). Repeat for each chat.' }),
  }
  async run(): Promise<void> {
    const { args, flags } = await this.parse(LabelsCreate)
    ensureWritable(flags)
    const name = args.name.trim()
    if (!name) throw usageError('Label name cannot be empty.')
    const client = await createClient(flags)

    const chatIDs: string[] = []
    for (const selector of flags.chat ?? []) {
      const chat = await client.chats.retrieve(await resolveChatID(client, selector), { maxParticipantCount: 0 })
      if (!chatIDs.includes(chat.id)) chatIDs.push(chat.id)
    }

    // The Desktop API has no label write endpoint yet, so this creates the label room the
    // way Beeper Desktop does, through the API's Matrix passthrough. Not retried: a retry
    // after a lost response would create a second label with the same name.
    const { room_id: labelID } = await client.post<{ room_id: string }>('/_matrix/client/v3/createRoom', {
      body: {
        creation_content: { type: 'm.space', 'com.beeper.label': true },
        initial_state: [
          { type: 'm.room.name', state_key: '', content: { name } },
          ...chatIDs.map(id => ({ type: 'm.space.child', state_key: id, content: { via: ['beeper.com'] } })),
        ],
        preset: 'private_chat',
        visibility: 'private',
      },
      maxRetries: 0,
    })
    await printSuccess({ message: `Label created: ${name}`, detail: labelID, data: { id: labelID, name, chatIDs } }, flags.json ? 'json' : 'human')
  }
}
