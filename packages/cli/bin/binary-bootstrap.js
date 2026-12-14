#!/usr/bin/env bun
import payloadArchive from '../dist/binary-payload.tar.gz' with { type: 'file' }
import { createHash } from 'node:crypto'
import { existsSync, realpathSync } from 'node:fs'
import { mkdir, readFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'

void (async () => {
  const archive = await readFile(payloadArchive)
  const payloadHash = createHash('sha256').update(archive).digest('hex').slice(0, 16)
  const cacheRoot = process.env.BEEPER_CLI_BINARY_CACHE_DIR || join(homedir(), '.cache', 'beeper-cli', 'binary')
  const payloadRoot = join(cacheRoot, payloadHash)
  const entrypoint = join(payloadRoot, 'bin', 'cli.js')
  const bunfigPath = join(payloadRoot, 'bunfig.toml')
  const tsconfigPath = join(payloadRoot, 'tsconfig.json')

  if (!existsSync(entrypoint) || !existsSync(bunfigPath) || !existsSync(tsconfigPath)) {
    const tempArchive = join(tmpdir(), `beeper-cli-${payloadHash}.tar.gz`)
    await mkdir(dirname(tempArchive), { recursive: true })
    await mkdir(payloadRoot, { recursive: true })
    await Bun.write(tempArchive, archive)
    await run('tar', ['-xzf', tempArchive, '-C', payloadRoot])
  }

  const resolvedPayloadRoot = realpathSync(payloadRoot)
  const resolvedEntrypoint = join(resolvedPayloadRoot, 'bin', 'cli.js')
  const resolvedBunfigPath = join(resolvedPayloadRoot, 'bunfig.toml')

  const internalScripts = new Set([
    join(resolvedPayloadRoot, 'node_modules', '@oclif', 'plugin-warn-if-update-available', 'lib', 'get-version'),
    join(resolvedPayloadRoot, 'node_modules', '@oclif', 'plugin-warn-if-update-available', 'lib', 'get-version.js'),
    join(resolvedPayloadRoot, 'node_modules', '@oclif', 'plugin-plugins', 'lib', 'rm.js'),
  ])
  const candidate = canonicalizeScriptPath(process.argv[2])
  const isInternalHelper = Boolean(candidate && internalScripts.has(candidate))

  const spawnArgs = isInternalHelper
    ? [process.execPath, '--no-env-file', `--config=${resolvedBunfigPath}`, candidate, ...process.argv.slice(3)]
    : [process.execPath, '--no-env-file', `--config=${resolvedBunfigPath}`, resolvedEntrypoint, ...process.argv.slice(2)]

  const env = {
    ...process.env,
    BUN_BE_BUN: '1',
  }
  if (isInternalHelper) {
    delete env.BEEPER_CLI_BINARY_BOOTSTRAP
    delete env.BEEPER_CLI_USER_CWD
  } else {
    env.BEEPER_CLI_BINARY_BOOTSTRAP = '1'
    env.BEEPER_CLI_USER_CWD = process.cwd()
  }

  const child = Bun.spawn(spawnArgs, {
    cwd: resolvedPayloadRoot,
    env,
    stdin: 'inherit',
    stdout: 'inherit',
    stderr: 'inherit',
  })

  const code = await child.exited
  if (child.signalCode) process.kill(process.pid, child.signalCode)
  process.exit(code ?? 1)
})()

function canonicalizeScriptPath(raw) {
  if (!raw) return undefined
  const absolute = resolve(raw)
  try {
    return join(realpathSync(dirname(absolute)), basename(absolute))
  } catch {
    return absolute
  }
}

async function run(command, args) {
  const child = Bun.spawn([command, ...args], {
    stdin: 'inherit',
    stdout: 'inherit',
    stderr: 'inherit',
  })
  const code = await child.exited
  if (code !== 0) throw new Error(`${command} ${args.join(' ')} exited with ${code}`)
}
