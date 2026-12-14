import { spawn } from 'node:child_process'

export type RunResult = {
  code: number | null
  signal: NodeJS.Signals | null
  stdout: string
  stderr: string
}

export async function runCli(args: string[], options: { inherit?: boolean } = {}): Promise<RunResult> {
  const isCompiled = Boolean((globalThis as { __BEEPER_CLI_COMPILED__?: boolean }).__BEEPER_CLI_COMPILED__)
  const spawnArgs = isCompiled ? args : [process.argv[1]!, ...args]
  const env = { ...process.env }
  delete env.BEEPER_CLI_INTERNAL_HELPERS
  const child = spawn(process.execPath, spawnArgs, {
    env,
    stdio: [options.inherit ? 'inherit' : 'ignore', options.inherit ? 'inherit' : 'pipe', options.inherit ? 'inherit' : 'pipe'],
  })

  const waitForExit = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve, reject) => {
    child.once('error', reject)
    child.once('exit', (code, signal) => resolve({ code, signal }))
  })

  if (options.inherit) {
    const { code, signal } = await waitForExit
    return { code, signal, stdout: '', stderr: '' }
  }

  const [stdout, stderr, exit] = await Promise.all([
    streamToString(child.stdout),
    streamToString(child.stderr),
    waitForExit,
  ])
  return { code: exit.code, signal: exit.signal, stdout, stderr }
}

async function streamToString(stream: NodeJS.ReadableStream | null): Promise<string> {
  if (!stream) return ''
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)))
  return Buffer.concat(chunks).toString('utf8')
}
