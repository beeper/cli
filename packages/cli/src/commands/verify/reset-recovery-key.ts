import { BeeperCommand, ensureWritable } from '../../lib/command.js'
import { createClient } from '../../lib/client.js'
import { printData } from '../../lib/output.js'
import { promptYesNoDefaultYes } from '../../lib/app-api.js'
import { stripTerminalEscapes } from '../../lib/sanitize.js'

export default class AuthVerifyResetRecoveryKey extends BeeperCommand {
  static override summary = 'Create a new encrypted-messages recovery key'

  async run(): Promise<void> {
    const { flags } = await this.parse(AuthVerifyResetRecoveryKey)
    ensureWritable(flags)
    const client = await createClient(flags)
    const reset = await client.app.setup.recoveryKey.reset.create({})

    if ((flags.json || !process.stdin.isTTY) && !flags.yes) {
      throw new Error('Resetting the recovery key requires --yes in non-interactive mode so the new key can be confirmed.')
    }

    if (!flags.yes) {
      process.stderr.write(`New recovery key:\n${stripTerminalEscapes(reset.recoveryKey)}\n`)
      if (!await promptYesNoDefaultYes('I saved this recovery key. Use it for this account?')) throw new Error('Recovery key reset cancelled.')
    }

    const confirmed = await client.app.setup.recoveryKey.reset.confirm({ recoveryKey: reset.recoveryKey })

    await printData({ recoveryKey: reset.recoveryKey, session: confirmed.session }, flags.json ? 'json' : 'human')
  }
}
