import { Args } from '@oclif/core'
import { BeeperCommand, ensureWritable } from '../../lib/command.js'
import { createClient } from '../../lib/client.js'
import { ambiguous, notFound } from '../../lib/errors.js'
import { printSuccess } from '../../lib/output.js'

type Label = { id: string; name: string }

export default class LabelsDelete extends BeeperCommand {
  static override summary = 'Delete a chat label'
  static override description = 'Deletes the label only. The chats in it are not changed.'
  static override examples = ['beeper labels delete Work', 'beeper labels delete \'!labelroom:beeper.com\'']
  static override args = { label: Args.string({ required: true, description: 'Label ID or exact name' }) }
  async run(): Promise<void> {
    const { args, flags } = await this.parse(LabelsDelete)
    ensureWritable(flags)
    const client = await createClient(flags)

    // Always resolve against the label list, so an ID that is not a label (a chat's room
    // ID, say) is refused instead of left.
    const labels = await client.get<Label[]>('/v1/labels')
    const wanted = args.label.trim().toLowerCase()
    const byID = labels.filter(label => label.id === args.label)
    const matches = byID.length ? byID : labels.filter(label => label.name.trim().toLowerCase() === wanted)
    if (matches.length === 0) throw notFound(`No label matches "${args.label}"`)
    if (matches.length > 1) throw ambiguous(`Ambiguous label "${args.label}". Use an exact ID:\n${matches.map(label => `  ${label.id} ${label.name}`).join('\n')}`)
    const label = matches[0]!

    // A label is a Matrix space; leaving it through the API's Matrix passthrough is how
    // Beeper Desktop deletes it. Not retried: a retry after a lost response would report
    // a failure for a delete that already happened.
    await client.post(`/_matrix/client/v3/rooms/${encodeURIComponent(label.id)}/leave`, { body: {}, maxRetries: 0 })
    await printSuccess({ message: `Label deleted: ${label.name}`, data: { id: label.id, name: label.name } }, flags.json ? 'json' : 'human')
  }
}
