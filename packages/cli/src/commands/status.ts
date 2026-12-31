import { BeeperCommand } from '../lib/command.js'
import { evaluateReadiness } from '../lib/app-state.js'
import { publicTarget, resolveTarget } from '../lib/targets.js'
import { printData } from '../lib/output.js'
export default class Status extends BeeperCommand {
  static override summary = 'Show selected target and setup readiness'
  static override description = 'Read-only readiness snapshot for the selected target. For active reachability checks and diagnostics, run `beeper doctor`.'
  async run(): Promise<void> {
    const { flags } = await this.parse(Status)
    const target = await resolveTarget({ target: flags.target, baseURL: flags['base-url'] })
    await printData({ target: publicTarget(target), readiness: await evaluateReadiness({ target }) }, flags.json ? 'json' : 'human')
  }
}
