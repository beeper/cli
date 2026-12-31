import { BeeperCommand, ensureWritable } from '../../lib/command.js'
import { listTargets, resetConfig, syncTargetTelemetryConfig } from '../../lib/targets.js'
import { printSuccess } from '../../lib/output.js'

export default class ConfigReset extends BeeperCommand {
  static override summary = 'Reset CLI configuration'

  async run(): Promise<void> {
    const { flags } = await this.parse(ConfigReset)
    ensureWritable(flags)
    await resetConfig()
    const targets = await listTargets()
    await Promise.all(targets.map(target => syncTargetTelemetryConfig(target, {})))
    await printSuccess({ message: 'Config reset' }, flags.json ? 'json' : 'human')
  }
}
