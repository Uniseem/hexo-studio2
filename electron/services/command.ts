import { spawn } from 'node:child_process'

export interface CommandResult {
  command: string
  cwd?: string
  stdout: string
  stderr: string
  code: number
}

export interface CommandOptions {
  cwd?: string
  timeoutMs?: number
  env?: NodeJS.ProcessEnv
}

function resolveCommand(command: string): string {
  if (process.platform !== 'win32') return command
  if (command === 'npm' || command === 'npx') return `${command}.cmd`
  return command
}

export function runCommand(command: string, args: string[], options: CommandOptions = {}): Promise<CommandResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(resolveCommand(command), args, {
      cwd: options.cwd,
      env: { ...process.env, ...options.env },
      windowsHide: true
    })

    let stdout = ''
    let stderr = ''
    let finished = false

    const timer = options.timeoutMs
      ? setTimeout(() => {
          if (finished) return
          finished = true
          child.kill()
          reject(new Error(`${command} ${args.join(' ')} timed out after ${options.timeoutMs}ms`))
        }, options.timeoutMs)
      : null

    child.stdout.on('data', chunk => {
      stdout += chunk.toString()
    })

    child.stderr.on('data', chunk => {
      stderr += chunk.toString()
    })

    child.on('error', error => {
      if (finished) return
      finished = true
      if (timer) clearTimeout(timer)
      reject(error)
    })

    child.on('close', code => {
      if (finished) return
      finished = true
      if (timer) clearTimeout(timer)
      const result: CommandResult = {
        command: `${command} ${args.join(' ')}`,
        cwd: options.cwd,
        stdout: stdout.trim(),
        stderr: stderr.trim(),
        code: code ?? 0
      }

      if (result.code === 0) {
        resolve(result)
      } else {
        const error = new Error(result.stderr || result.stdout || `${result.command} failed with code ${result.code}`)
        Object.assign(error, { result })
        reject(error)
      }
    })
  })
}

export function getCommandResult(error: unknown): CommandResult | undefined {
  if (error && typeof error === 'object' && 'result' in error) {
    return (error as { result?: CommandResult }).result
  }
  return undefined
}
