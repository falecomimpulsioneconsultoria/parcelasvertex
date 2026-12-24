import { execSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function getGitVersionInfo(isBuild: boolean) {
  const pkgPath = path.resolve(__dirname, 'package.json')
  let pkgRaw = readFileSync(pkgPath, 'utf-8')
  const pkg = JSON.parse(pkgRaw) as { version?: string }
  let pkgVersion = pkg.version || '1.3.0'

  if (isBuild) {
    const parts = pkgVersion.split('.').map((n) => Number.parseInt(n, 10))
    if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
      parts[2] += 1
      pkgVersion = parts.join('.')
      pkgRaw = pkgRaw.replace(
        /("version"\s*:\s*")[^"]+(")/,
        `$1${pkgVersion}$2`
      )
      writeFileSync(pkgPath, pkgRaw, 'utf-8')
    }
  }

  const runGit = (cmd: string): string => {
    try {
      return execSync(cmd, { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] })
        .toString()
        .trim()
    } catch {
      return ''
    }
  }

  const gitHash =
    runGit('git rev-parse --short HEAD') ||
    (process.env.VERCEL_GIT_COMMIT_SHA ? process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7) : '')
  const gitBranch =
    runGit('git rev-parse --abbrev-ref HEAD') ||
    process.env.VERCEL_GIT_COMMIT_REF ||
    ''
  const buildDate = new Date().toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

  const baseVersion = `v${pkgVersion}`
  const displayVersion = gitHash ? `${baseVersion} (${gitHash})` : baseVersion

  return {
    displayVersion,
    gitHash,
    gitBranch,
    buildDate,
  }
}

// https://vite.dev/config/
export default defineConfig(({ command }) => {
  const gitInfo = getGitVersionInfo(command === 'build')

  return {
    plugins: [react(), tailwindcss()],
    define: {
      __APP_VERSION__: JSON.stringify(gitInfo.displayVersion),
      __GIT_HASH__: JSON.stringify(gitInfo.gitHash),
      __GIT_BRANCH__: JSON.stringify(gitInfo.gitBranch),
      __APP_BUILD_DATE__: JSON.stringify(gitInfo.buildDate),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
  }
})
