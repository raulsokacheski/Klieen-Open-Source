import { readFile, writeFile } from 'node:fs/promises'

const packageJsonPath = new URL('../package.json', import.meta.url)

const rawPackageJson = await readFile(packageJsonPath, 'utf8')
const packageJson = JSON.parse(rawPackageJson)
const nextBuildDate = new Date().toISOString()

if (packageJson.version_build_date === nextBuildDate) {
  process.exit(0)
}

packageJson.version_build_date = nextBuildDate

await writeFile(
  packageJsonPath,
  `${JSON.stringify(packageJson, null, 2)}\n`,
  'utf8'
)

console.log(`Updated version_build_date to ${nextBuildDate}`)
