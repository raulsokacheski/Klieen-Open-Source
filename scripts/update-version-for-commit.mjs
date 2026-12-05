import { readFile, writeFile } from 'node:fs/promises'

const packageJsonPath = new URL('../package.json', import.meta.url)
const DEFAULT_SUB_VERSION_SUFFIX_BY_TYPE = {
  beta: 'snapshot',
  'pre-lançamento': 'pre-lancamento',
}
const DEFAULT_SUB_VERSION_SUFFIX = 'snapshot'

function resolveSubVersionSuffix(versionType) {
  return DEFAULT_SUB_VERSION_SUFFIX_BY_TYPE[versionType] ?? DEFAULT_SUB_VERSION_SUFFIX
}

function incrementPatchVersion(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version)

  if (!match) {
    throw new Error(`Unsupported version format: ${version}`)
  }

  const [, major, minor, patch] = match

  return `${major}.${minor}.${Number.parseInt(patch, 10) + 1}`
}

function resetSubVersion(subVersion, versionType) {
  const fallbackSuffix = resolveSubVersionSuffix(versionType)
  const match = /^\((\d+)\.(\d+)\.(\d+)\)(.*)$/.exec(subVersion)

  if (match) {
    const suffix = match[4] || fallbackSuffix
    return `(0.0.0)${suffix}`
  }

  return `(0.0.0)${fallbackSuffix}`
}

const rawPackageJson = await readFile(packageJsonPath, 'utf8')
const packageJson = JSON.parse(rawPackageJson)

const nextVersion = incrementPatchVersion(packageJson.version)
const nextSubVersion = resetSubVersion(
  packageJson.sub_version ?? '',
  packageJson.version_type ?? ''
)

packageJson.version = nextVersion
packageJson.sub_version = nextSubVersion

await writeFile(
  packageJsonPath,
  `${JSON.stringify(packageJson, null, 2)}\n`,
  'utf8'
)

console.log(`Updated version to ${nextVersion} and reset sub_version to ${nextSubVersion}`)