#!/usr/bin/env bun
import payloadArchive from '../dist/binary-payload.tar.gz' with { type: 'file' }
import { createHash } from 'node:crypto'
import { existsSync, realpathSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'

void (async () => {
  const archive = await readFile(payloadArchive)
  const payloadHash = createHash('sha256').update(archive).digest('hex').slice(0, 16)
  const cacheRoot = process.env.BEEPER_CLI_BINARY_CACHE_DIR || join(homedir(), '.cache', 'beeper-cli', 'binary')
  const payloadRoot = join(cacheRoot, payloadHash)
  const entrypoint = join(payloadRoot, 'bin', 'cli.js')
  const bunfigPath = join(payloadRoot, 'bunfig.toml')
  const tsconfigPath = join(payloadRoot, 'tsconfig.json')
  const isPayloadReady = () => existsSync(entrypoint) && existsSync(bunfigPath) && existsSync(tsconfigPath)

  if (!isPayloadReady()) {
    await ensurePayloadExtracted({ archive, cacheRoot, payloadHash, payloadRoot, isPayloadReady })
  }

  const resolvedPayloadRoot = realpathSync(payloadRoot)
  const resolvedEntrypoint = join(resolvedPayloadRoot, 'bin', 'cli.js')
  const resolvedBunfigPath = join(resolvedPayloadRoot, 'bunfig.toml')

  const internalHelper = resolveInternalHelper(resolvedPayloadRoot, process.argv.slice(2), process.env)
  const spawnArgs = internalHelper
    ? [process.execPath, '--no-env-file', `--config=${resolvedBunfigPath}`, internalHelper.script, ...internalHelper.args]
    : [process.execPath, '--no-env-file', `--config=${resolvedBunfigPath}`, resolvedEntrypoint, ...process.argv.slice(2)]

  const env = {
    ...process.env,
    BUN_BE_BUN: '1',
  }
  delete env.BEEPER_CLI_INTERNAL_HELPERS
  if (internalHelper) {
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

function resolveInternalHelper(resolvedPayloadRoot, argv, env) {
  if (env.BEEPER_CLI_INTERNAL_HELPERS !== '1') return undefined
  const candidate = canonicalizeScriptPath(argv[0])
  if (!candidate) return undefined
  const helperArgs = argv.slice(1)

  const getVersionScripts = new Set([
    canonicalizeScriptPath(join(resolvedPayloadRoot, 'node_modules', '@oclif', 'plugin-warn-if-update-available', 'lib', 'get-version')),
    canonicalizeScriptPath(join(resolvedPayloadRoot, 'node_modules', '@oclif', 'plugin-warn-if-update-available', 'lib', 'get-version.js')),
  ])
  if (getVersionScripts.has(candidate)) {
    if (helperArgs.length < 4 || helperArgs.length > 5) return undefined
    const [name, versionFile, version, registry, authorization] = helperArgs
    if (name !== '@beeper/cli') return undefined
    if (registry !== 'https://registry.npmjs.org') return undefined
    if (!versionFile || basename(versionFile) !== 'version') return undefined
    const args = [name, resolve(versionFile), version, registry]
    if (helperArgs.length === 5) args.push(authorization)
    return { script: candidate, args }
  }

  const rmScript = canonicalizeScriptPath(join(resolvedPayloadRoot, 'node_modules', '@oclif', 'plugin-plugins', 'lib', 'rm.js'))
  if (candidate === rmScript) {
    if (isReadOnlyEnv(env)) return undefined
    if (helperArgs.length !== 1) return undefined
    const [targetDir] = helperArgs
    if (!targetDir || basename(targetDir) !== 'node_modules.old') return undefined
    return { script: candidate, args: [resolve(targetDir)] }
  }

  return undefined
}

function isReadOnlyEnv(env) {
  return ['1', 'true', 'yes', 'on'].includes(String(env.BEEPER_READONLY ?? '').toLowerCase())
}

function canonicalizeScriptPath(raw) {
  if (!raw) return undefined
  const absolute = resolve(raw)
  try {
    return join(realpathSync(dirname(absolute)), basename(absolute))
  } catch {
    return absolute
  }
}

async function ensurePayloadExtracted({ archive, cacheRoot, payloadHash, payloadRoot, isPayloadReady }) {
  await mkdir(cacheRoot, { recursive: true, mode: 0o700 })
  const lockDir = join(cacheRoot, `.lock-${payloadHash}`)
  const releaseLock = await acquirePayloadLock(lockDir, isPayloadReady)
  if (!releaseLock) return

  let stageDir
  try {
    await cleanupAbandonedStages(cacheRoot, payloadHash)
    if (isPayloadReady()) return
    stageDir = await mkdtemp(join(cacheRoot, `.tmp-${payloadHash}-`))
    await extractArchive(archive, stageDir)
    await rm(payloadRoot, { recursive: true, force: true })
    await rename(stageDir, payloadRoot)
    stageDir = undefined
  } finally {
    if (stageDir) await rm(stageDir, { recursive: true, force: true }).catch(() => undefined)
    await releaseLock()
  }
}

async function acquirePayloadLock(lockDir, isPayloadReady) {
  const pidPath = join(lockDir, 'pid')
  const deadline = Date.now() + 180_000

  while (true) {
    try {
      await mkdir(lockDir, { mode: 0o700 })
      await writeFile(pidPath, `${process.pid}\n`, { mode: 0o600 }).catch(() => undefined)
      return async () => {
        await rm(lockDir, { recursive: true, force: true }).catch(() => undefined)
      }
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error
      if (isPayloadReady()) return undefined
      if (await isStaleLock(lockDir, pidPath)) {
        await rm(lockDir, { recursive: true, force: true }).catch(() => undefined)
        continue
      }
      if (Date.now() >= deadline) throw new Error(`Timed out waiting for payload lock ${lockDir}`)
      await Bun.sleep(50)
    }
  }
}

async function isStaleLock(lockDir, pidPath) {
  try {
    const rawPid = (await readFile(pidPath, 'utf8')).trim()
    const pid = Number.parseInt(rawPid, 10)
    if (Number.isInteger(pid) && pid > 0) {
      try {
        process.kill(pid, 0)
        return false
      } catch (error) {
        return error?.code === 'ESRCH'
      }
    }
  } catch {
  }
  try {
    const info = await stat(lockDir)
    return Date.now() - info.mtimeMs > 120_000
  } catch {
    return false
  }
}

async function cleanupAbandonedStages(cacheRoot, payloadHash) {
  const prefix = `.tmp-${payloadHash}-`
  const entries = await readdir(cacheRoot).catch(() => [])
  await Promise.all(
    entries
      .filter(entry => entry.startsWith(prefix))
      .map(entry => rm(join(cacheRoot, entry), { recursive: true, force: true }).catch(() => undefined)),
  )
}

async function extractArchive(archive, destination) {
  const child = Bun.spawn(['tar', '-xzf', '-', '-C', destination], {
    stdin: archive,
    stdout: 'inherit',
    stderr: 'inherit',
  })
  const code = await child.exited
  if (code !== 0) throw new Error(`tar -xzf - -C ${destination} exited with ${code}`)
}
