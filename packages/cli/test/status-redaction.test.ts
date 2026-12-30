import { describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const cliRoot = resolve(import.meta.dir, '..')

function runCli(configDir: string, ...args: string[]) {
  return spawnSync(process.execPath, ['./bin/dev.js', ...args], {
    cwd: cliRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      BEEPER_CLI_CONFIG_DIR: configDir,
      BEEPER_ACCESS_TOKEN: '',
    },
  })
}

describe('target accessToken redaction', () => {
  test('status --json and targets show/status --json omit target.auth.accessToken', () => {
    const configDir = mkdtempSync(join(tmpdir(), 'beeper-status-redaction-'))
    const secret = 'syt_secret_test_token_1234567890'
    try {
      mkdirSync(join(configDir, 'targets'), { recursive: true })
      writeFileSync(
        join(configDir, 'config.json'),
        JSON.stringify({ defaultTarget: 'srv' }, null, 2),
      )
      writeFileSync(
        join(configDir, 'targets', 'srv.json'),
        JSON.stringify({
          id: 'srv',
          type: 'server',
          baseURL: 'http://127.0.0.1:1',
          auth: {
            accessToken: secret,
            source: 'manual',
            tokenType: 'Bearer',
          },
        }, null, 2),
      )

      const statusRes = runCli(configDir, 'status', '--target', 'srv', '--json')
      expect(statusRes.status).toBe(0)
      expect(statusRes.stdout).not.toContain(secret)
      const statusPayload = JSON.parse(statusRes.stdout)
      expect(statusPayload.data.target.auth).toEqual({ source: 'manual', tokenType: 'Bearer' })
      expect(statusPayload.data.target.auth.accessToken).toBeUndefined()

      const showRes = runCli(configDir, 'targets', 'show', 'srv', '--json')
      expect(showRes.status).toBe(0)
      expect(showRes.stdout).not.toContain(secret)
      const showPayload = JSON.parse(showRes.stdout)
      expect(showPayload.data.auth).toEqual({ source: 'manual', tokenType: 'Bearer' })
      expect(showPayload.data.auth.accessToken).toBeUndefined()

      const targetStatusRes = runCli(configDir, 'targets', 'status', 'srv', '--json')
      expect(targetStatusRes.stdout).not.toContain(secret)
      const targetStatusPayload = JSON.parse(targetStatusRes.stdout)
      expect(targetStatusPayload.data.target.auth).toEqual({ source: 'manual', tokenType: 'Bearer' })
      expect(targetStatusPayload.data.target.auth.accessToken).toBeUndefined()
    } finally {
      rmSync(configDir, { recursive: true, force: true })
    }
  })
})
