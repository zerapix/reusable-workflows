const fs = require('fs')

const CHECK_SCRIPTS = ['lint', 'format:check', 'build', 'build-storybook']
const TEST_SCRIPTS = ['typecheck', 'test']

function majorOf(range) {
  const match = range.match(/\d+/)
  return match ? match[0] : null
}

function typesPackageFor(name) {
  return name.startsWith('@')
    ? `@types/${name.slice(1).replace('/', '__')}`
    : `@types/${name}`
}

// Peers that list the same ranges, like react and react-dom, are named once,
// by the shortest name in the group, so a job reads "react ^18.2, @mui/material ^6.4".
function labelFor(peers, i) {
  const groups = new Map()
  for (const [name, ranges] of peers) {
    const key = ranges.join('||')
    const shortest = groups.get(key)
    if (!shortest || name.length < shortest.name.length) {
      groups.set(key, { name, range: ranges[Math.min(i, ranges.length - 1)] })
    }
  }
  return [...groups.values()].map(({ name, range }) => `${name} ${range}`).join(', ')
}

// A peer range like "^18.2 || ^19" lists the versions the library supports,
// oldest first. Test job 1 uses the first range of every such peer, job 2 the
// second, and so on. So "react: ^18.2 || ^19" and "@mui/material: ^6.4 || ^7"
// give one job on React 18 + MUI 6 and one on React 19 + MUI 7.
function peerSets(pkg) {
  const dev = pkg.devDependencies || {}
  const peers = Object.entries(pkg.peerDependencies || {})
    .map(([name, range]) => [name, range.split('||').map((r) => r.trim())])
    .filter(([name, ranges]) => ranges.length > 1 && name in dev)
  const count = Math.max(0, ...peers.map(([, ranges]) => ranges.length))
  if (count === 0) {
    return [{ name: 'tests' }]
  }

  return Array.from({ length: count }, (_, i) => {
    const picked = peers.map(([name, ranges]) => [name, ranges[Math.min(i, ranges.length - 1)]])
    const packages = picked.flatMap(([name, range]) => {
      const types = typesPackageFor(name)
      const major = majorOf(range)
      return types in dev && major ? [`${name}@${range}`, `${types}@^${major}`] : [`${name}@${range}`]
    })
    return { name: `tests (${labelFor(peers, i)})`, packages: packages.join('\n') }
  })
}

function commandsFor(pkg, names, extra = '') {
  const scripts = pkg.scripts || {}
  const lines = names.filter((name) => name in scripts).map((name) => `yarn ${name}`)
  return [...lines, ...extra.split('\n').map((line) => line.trim()).filter(Boolean)].join('\n')
}

function writeOutput(key, value) {
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${JSON.stringify(value)}\n`)
}

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'))
const checks = commandsFor(pkg, CHECK_SCRIPTS, process.env.EXTRA_COMMANDS || '')
const tests = commandsFor(pkg, TEST_SCRIPTS)

writeOutput('checks', checks)
writeOutput('tests', tests)
writeOutput('peer-sets', peerSets(pkg))
