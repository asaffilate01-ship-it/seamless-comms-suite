// Keep the runner outside the web application and forward exact exit codes.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const [action, ...args] = process.argv.slice(2)
const script = new Map([['test', 'test_runner.py'], ['run', 'runner.py'], ['verify', 'verify.py']]).get(action)
if (!script) {
  console.error('Expected run, test or verify')
  process.exit(2)
}
const paths = process.platform === 'win32' ? [['py', '-3'], ['python']] : [['python3']]
for (const [executable, ...flags] of paths) {
  const entry = fileURLToPath(new URL(script, import.meta.url))
  const result = spawnSync(executable, [...flags, '-B', entry, ...args], { stdio: 'inherit', shell: false })
  if (result.error?.code === 'ENOENT') continue
  process.exit(result.status ?? 2)
}
console.error('Python 3.11+ is required on PATH.')
process.exit(2)
