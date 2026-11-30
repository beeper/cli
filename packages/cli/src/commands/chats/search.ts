import { Args, Flags } from '@oclif/core'
import { BeeperCommand } from '../../lib/command.js'
import { createClient } from '../../lib/client.js'
import { matchesMerged, printIDs, printList } from '../../lib/output.js'
import { resolveAccountIDs } from '../../lib/resolve.js'

export default class ChatsSearch extends BeeperCommand {
  static override summary = 'Search chats'
  static override args = { query: Args.string({ required: true, description: 'Search query (title, participant, or network)' }) }
  static override flags = {
    account: Flags.string({ multiple: true, description: 'Limit to Account ID, network, bridge, or account user' }),
    ids: Flags.boolean({ default: false, description: 'Print preferred chat selectors, using numeric local chat IDs when available' }),
    limit: Flags.integer({ default: 20, description: 'Maximum chats to print' }),
    merged: Flags.boolean({ allowNo: true, description: 'Only merged chats (--no-merged for chats that are neither merged nor part of a merged chat)' }),
  }
  async run(): Promise<void> {
    const { args, flags } = await this.parse(ChatsSearch)
    const client = await createClient(flags)
    const accountIDs = await resolveAccountIDs(client, flags.account, { allowMultiplePerInput: true })
    const items: Array<Record<string, unknown>> = []
    if (flags.limit > 0) {
      for await (const item of client.chats.search({ query: args.query, accountIDs })) {
        const row = item as unknown as Record<string, unknown>
        if (matchesMerged(row, flags.merged)) items.push(row)
        if (items.length >= flags.limit) break
      }
    }
    if (flags.ids) printIDs(items)
    else await printList(items, flags.json ? 'json' : 'human', { title: 'No chats matched', subtitle: `Nothing found for "${args.query}".` })
  }
}
