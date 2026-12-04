import { Args, Flags } from '@oclif/core'
import { BeeperCommand } from '../../lib/command.js'
import { createClient } from '../../lib/client.js'
import { collectPage, matchesMerged, printIDs, printList } from '../../lib/output.js'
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
    const items = await collectPage(client.chats.search({ query: args.query, accountIDs }), flags.limit, chat => matchesMerged(chat as unknown as Record<string, unknown>, flags.merged))
    if (flags.ids) printIDs(items)
    else await printList(items, flags.json ? 'json' : 'human', { title: 'No chats matched', subtitle: flags.merged === undefined ? `Nothing found for "${args.query}".` : `Nothing found for "${args.query}" with that merged filter.` })
  }
}
