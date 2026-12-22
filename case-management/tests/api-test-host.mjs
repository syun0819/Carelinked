import { spawn } from 'node:child_process'
import { setTimeout } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

export const assembly = fileURLToPath(new URL('../bin/Debug/net10.0/Carelinked.Cases.dll', import.meta.url))

export async function startApi(configuration) {
  const child = spawn('dotnet', [assembly], {
    env: {
      ...process.env,
      CaseManagement__Mode: undefined,
      CaseManagement__ListenUrl: 'http://127.0.0.1:0',
      AccountSecurity__CheckBreachedPasswords: 'false',
      Logging__LogLevel__Microsoft_EntityFrameworkCore: 'Warning',
      ...configuration,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  })
  const exit = new Promise(resolve => child.once('close', resolve))
  let output = ''
  const capture = chunk => { output += chunk.toString() }
  child.stdout.on('data', capture)
  child.stderr.on('data', capture)
  child.once('error', error => { output += error.message })

  async function stop() {
    child.kill()
    await exit
  }

  for (let attempt = 0; attempt < 200 && child.exitCode === null; attempt++) {
    const address = output.match(/Now listening on: (http:\/\/127\.0\.0\.1:\d+)/)
    if (address) return { origin: address[1], stop }
    if (child.pid === undefined) break
    await setTimeout(100)
  }
  await stop()
  throw new Error(`Could not start the case API. Build the project first.\n${output}`)
}
