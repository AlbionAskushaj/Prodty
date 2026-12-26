// Builds the app, serves it, runs browser checks side by side, and stops its own server.
// usage: node tools/checks/run.cjs <screenshot folder> [names...] [--lanes 3] [--port 4173] [--no-build]
//   names: any board section (open, write, arrange, paste, ink, timer, map, taper, tree, heavy, safe),
//          the camp's own checks (neighbours, night, opening, notes), any older check (walkthrough, features, capture, motion), or "all". With none: all.
// Each board section, and each camp check, runs at both sizes as two jobs. heavy and motion measure time, so they run alone, last.
// A job that fails beside others is run again by itself: only the second result decides, and both are reported.
// A timing job that fails is measured twice more and passes only if both of those pass; that is reported too.
const { spawn, spawnSync } = require('node:child_process')
const fs = require('node:fs')
const net = require('node:net')
const path = require('node:path')

const APP = path.join(__dirname, '../../app')
const BOARD = ['open', 'write', 'arrange', 'paste', 'ink', 'timer', 'map', 'taper', 'tree', 'heavy', 'safe']
const CAMP = ['neighbours', 'night', 'opening', 'notes']
const OLDER = ['walkthrough', 'features', 'capture', 'motion']
const ALONE = new Set(['heavy', 'motion'])

const args = process.argv.slice(2)
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`)
  return at < 0 ? fallback : Number(args.splice(at, 2)[1])
}
const lanes = option('lanes', 3)
const port = option('port', 4173)
const skipBuild = args.includes('--no-build') && !!args.splice(args.indexOf('--no-build'), 1)
const out = args[0] && path.resolve(args[0])
const asked = args.slice(1)
const names = !asked.length || asked.includes('all') ? [...BOARD, ...CAMP, ...OLDER] : asked
const unknown = names.filter((n) => !BOARD.includes(n) && !CAMP.includes(n) && !OLDER.includes(n))
if (!out || unknown.length || !(lanes > 0) || !(port > 0)) {
  console.error(unknown.length ? `unknown check: ${unknown.join(', ')}` : 'usage: node run.cjs <screenshot folder> [names...] [--lanes 3] [--port 4173] [--no-build]')
  process.exit(2)
}
fs.mkdirSync(out, { recursive: true })
const url = `http://localhost:${port}/`

const jobs = names.flatMap((name) =>
  BOARD.includes(name)
    ? ['wide', 'phone'].map((size) => ({ id: `${name}-${size}`, name, argv: ['board.cjs', out, name, size] }))
    : CAMP.includes(name)
    ? ['wide', 'phone'].map((size) => ({ id: `${name}-${size}`, name, argv: [`${name}.cjs`, out, size] }))
    : [{ id: name, name, argv: [`${name}.cjs`, path.join(out, name)] }],
)

/** The older checks print "errors: none" and always exit 0, so their own lines have to be read. */
function passed(job, code, text) {
  if (code !== 0) return false
  if (!OLDER.includes(job.name)) return text.includes('all expectations passed')
  return !/errors: \[|sideways scroll: true|differ: .*false/.test(text)
}

function runJob(job, suffix = '') {
  return new Promise((done) => {
    const started = Date.now()
    if (OLDER.includes(job.name)) fs.mkdirSync(job.argv[1], { recursive: true })
    const child = spawn(process.execPath, job.argv, { cwd: __dirname, env: { ...process.env, PRODTY_URL: url } })
    let text = ''
    child.stdout.on('data', (d) => (text += d))
    child.stderr.on('data', (d) => (text += d))
    child.on('close', (code) => {
      fs.writeFileSync(path.join(out, `${job.id}${suffix}.txt`), text)
      const ok = passed(job, code, text)
      const seconds = Math.round((Date.now() - started) / 1000)
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${job.id}${suffix === '-alone' ? ' (by itself)' : suffix ? ` (measure ${suffix.slice(1)})` : ''}  ${seconds}s`)
      done({ ok, text })
    })
  })
}

const portBusy = () => new Promise((done) => {
  const s = net.connect(port, 'localhost', () => { s.destroy(); done(true) })
  s.on('error', () => done(false))
})

;(async () => {
  const began = Date.now()
  if (await portBusy()) {
    console.error(`port ${port} is already in use. Stop that server or pass --port.`)
    process.exit(2)
  }
  if (!skipBuild) {
    const build = spawnSync('npm', ['run', 'build'], { cwd: APP, encoding: 'utf8' })
    if (build.status !== 0) {
      console.error(build.stdout + build.stderr)
      process.exit(1)
    }
  }
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--strictPort'], { cwd: APP, stdio: 'ignore' })
  const stop = () => server.kill()
  process.on('exit', stop)
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(130))
  for (let i = 0; !(await portBusy()); i++) {
    if (i > 50) {
      console.error('the server did not start')
      process.exit(1)
    }
    await new Promise((r) => setTimeout(r, 100))
  }

  const failed = []
  const queue = jobs.filter((j) => !ALONE.has(j.name))
  await Promise.all(Array.from({ length: lanes }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) if (!(await runJob(job)).ok) failed.push(job)
  }))
  const broken = []
  const shaky = []
  const unsteady = []
  for (const job of failed) {
    const again = await runJob(job, '-alone')
    if (again.ok) shaky.push(job.id)
    else broken.push({ id: job.id, text: again.text })
  }
  for (const job of jobs.filter((j) => ALONE.has(j.name))) {
    const first = await runJob(job)
    if (first.ok) continue
    const again = [await runJob(job, '-2'), await runJob(job, '-3')]
    if (again.every((r) => r.ok)) unsteady.push(job.id)
    else broken.push({ id: job.id, text: again.find((r) => !r.ok).text })
  }

  console.log(`\n${jobs.length} jobs in ${Math.round((Date.now() - began) / 1000)}s. Screenshots and full output: ${out}`)
  if (shaky.length) console.log(`Failed beside others, passed by themselves: ${shaky.join(', ')}`)
  if (unsteady.length) console.log(`Too slow once, then in time twice: ${unsteady.join(', ')}`)
  for (const { id, text } of broken) {
    console.log(`\nFAILED ${id}`)
    const lines = text.split('\n').filter((l) => /^FAIL|rror/.test(l))
    console.log((lines.length ? lines : text.trim().split('\n').slice(-5)).join('\n'))
  }
  console.log(broken.length ? `${broken.length} job(s) failed` : 'everything passed')
  process.exit(broken.length ? 1 : 0)
})()
