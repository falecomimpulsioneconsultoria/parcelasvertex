import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function getGitVersionInfo() {
  const pkg = JSON.parse(
    readFileSync(path.resolve(__dirname, 'package.json'), 'utf-8')
  ) as { version?: string }
  const pkgVersion = pkg.version || '0.0.0'

  const runGit = (cmd: string): string => {
    try {
      return execSync(cmd, { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] })
        .toString()
        .trim()
    } catch {
      return ''
    }
  }

  const gitTag = runGit('git describe --tags --abbrev=0')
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

  const baseVersion = gitTag
    ? gitTag.startsWith('v')
      ? gitTag
      : `v${gitTag}`
    : `v${pkgVersion}`

  const displayVersion = gitHash ? `${baseVersion} (${gitHash})` : baseVersion

  return {
    displayVersion,
    gitHash,
    gitBranch,
    buildDate,
  }
}

const gitInfo = getGitVersionInfo()

// https://vite.dev/config/
export default defineConfig({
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
})
