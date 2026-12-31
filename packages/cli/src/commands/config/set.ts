import { Args } from '@oclif/core'
import { BeeperCommand, ensureWritable } from '../../lib/command.js'
import { usageError } from '../../lib/errors.js'
import { listTargets, syncTargetTelemetryConfig, updateConfig } from '../../lib/targets.js'
import { printSuccess } from '../../lib/output.js'

function parseBooleanConfigValue(key: string, value: string): boolean | undefined {
  if (value === '') return undefined
  const normalized = value.trim().toLowerCase()
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false
  throw usageError(`Invalid value "${value}" for ${key}. Use "on", "off", "true", or "false" (or "" to clear).`)
}

export default class ConfigSet extends BeeperCommand {
  static override summary = 'Set a CLI configuration value'
  static override args = {
    key: Args.string({ description: 'Config key to set', options: ['defaultTarget', 'defaultAccount', 'telemetry'], required: true }),
    value: Args.string({ description: 'Config value (pass "" to clear)', required: true }),
  }

  async run(): Promise<void> {
    const { args, flags } = await this.parse(ConfigSet)
    ensureWritable(flags)
    const nextValue = args.key === 'telemetry'
      ? parseBooleanConfigValue(args.key, args.value)
      : (args.value === '' ? undefined : args.value)
    const updated = await updateConfig(config => ({ ...config, [args.key]: nextValue }))
    if (args.key === 'telemetry') {
      const targets = await listTargets()
      await Promise.all(targets.map(target => syncTargetTelemetryConfig(target, updated)))
    }
    await printSuccess({
      message: nextValue === undefined ? `Cleared ${args.key}` : `Set ${args.key}`,
      detail: nextValue === undefined ? undefined : String(nextValue),
      data: { [args.key]: nextValue },
    }, flags.json ? 'json' : 'human')
  }
}
