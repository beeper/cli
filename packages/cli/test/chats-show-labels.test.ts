import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'bun:test'

const cliRoot = fileURLToPath(new URL('..', import.meta.url))
const chat = { id: '!labelled:beeper.com', accountID: 'acct', title: 'Project', type: 'group', unreadCount: 0 }

async function show(labels?: Array<{ id: string; name: string }>): Promise<string> {
  const server = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: () => Response.json({ ...chat, labels }) })
  try {
    const child = Bun.spawn([process.execPath, './bin/dev.js', 'chats', 'show', '--chat', chat.id, '--base-url', server.url.origin], {
      cwd: cliRoot,
      env: { ...process.env, BEEPER_ACCESS_TOKEN: 'test-token', BEEPER_CLI_CONFIG_DIR: '/tmp/beeper-cli-bun-test', BEEPER_NO_LOGO: '1' },
      stdout: 'pipe',
      stderr: 'pipe',
    })
    expect(await child.exited).toBe(0)
    return await new Response(child.stdout).text()
  } finally {
    server.stop(true)
  }
}

describe('chats show', () => {
  it('prints the labels on a chat', async () => {
    expect(await show([{ id: '!work:beeper.com', name: 'Work' }, { id: '!clients:beeper.com', name: 'Clients' }])).toMatch(/labels\s+Work, Clients/)
  }, 20_000)

  it('prints no labels line for a chat without labels', async () => {
    expect(await show()).not.toMatch(/labels\s/)
  }, 20_000)
})
