// Exercise the built SPA with isolated Auth and profile responses. Run using npm run test:auth-dist.
import assert from 'node:assert/strict'
import { preview } from 'vite'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')

const server = await preview({ logLevel: 'error', preview: { host: '127.0.0.1', port: 0, open: false } })
const origin = `http://127.0.0.1:${server.httpServer.address().port}`
let browser
try {
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' })
  const context = await browser.newContext({ serviceWorkers: 'block' })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  const user = { id: '00000000-0000-4000-8000-000000000001', email: 'faculty@example.test' }
  const profile = { id: user.id, full_name: 'Test Faculty', roles: ['faculty'], active: true, must_change_password: true }
  const unexpected = []
  await context.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin === origin && url.pathname === '/api/request-password-reset') return route.fulfill({ json: { ok: true } })
    if (url.origin === origin && url.pathname === '/api/complete-password-reset') {
      const body = route.request().postDataJSON()
      if (body.token !== 'good-token-0123456789abcdef') return route.fulfill({ status: 410, json: { code: 'invalid_link', error: 'This link has expired or was already used.' } })
      return route.fulfill({ json: body.action === 'check' ? { ok: true, email: user.email } : { ok: true } })
    }
    if (url.origin === origin) return route.continue()
    if (url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'password') {
      return route.fulfill({ json: { user, access_token: 'fixture-token', refresh_token: 'fixture-refresh', expires_in: 3600, token_type: 'bearer' } })
    }
    if (url.pathname === '/auth/v1/recover' && route.request().method() === 'POST') return route.fulfill({ status: 200, json: {} })
    if (url.pathname === '/rest/v1/profiles' && route.request().method() === 'GET') return route.fulfill({ json: profile })
    unexpected.push(url.pathname)
    return route.abort()
  })
  for (const path of ['/', '/account/password', '/register', '/magic-link', '/#type=recovery']) {
    await page.goto(origin + path)
    await page.getByRole('heading', { name: 'Sign in', exact: true }).waitFor()
    const otherAuth = /sign\s?up|register|create (?:an? )?account|magic link|sign.in link|with (?:Google|Microsoft|Facebook|Apple|GitHub)/i
    for (const role of ['link', 'button']) {
      assert.equal(await page.getByRole(role, { name: otherAuth }).count(), 0, path)
    }
    await page.getByRole('button', { name: 'Show password' }).click()
    await page.getByRole('button', { name: 'Hide password' }).click()
    assert.ok(await page.getByRole('button', { name: /^Sign in/ }).isVisible(), path)
    assert.ok(await page.getByRole('button', { name: 'Forgot password?' }).isVisible(), path)
  }
  await page.locator('input[autocomplete="username"]').fill(user.email)
  await page.getByRole('button', { name: 'Forgot password?' }).click()
  await page.getByRole('heading', { name: 'Reset password', exact: true }).waitFor()
  await page.getByLabel('Email address').fill(user.email)
  await page.getByRole('button', { name: 'Send reset link' }).click()
  await page.getByRole('status').getByText(user.email).waitFor()
  await page.getByRole('button', { name: 'Back to sign in' }).click()
  await page.getByRole('heading', { name: 'Sign in', exact: true }).waitFor()
  await page.goto(origin + '/reset-password?token=bad')
  await page.getByRole('heading', { name: 'Link not valid' }).waitFor()
  await page.goto(origin + '/reset-password?token=good-token-0123456789abcdef')
  await page.getByRole('heading', { name: 'Choose a new password' }).waitFor()
  await page.getByText(user.email).waitFor()
  await page.getByLabel('New password', { exact: true }).fill('river-Lamp-4821')
  await page.getByLabel('Confirm new password').fill('river-Lamp-4821')
  await page.getByRole('button', { name: 'Save new password' }).click()
  await page.getByRole('heading', { name: 'Password updated' }).waitFor()
  await page.goto(origin + '/')
  await page.getByRole('heading', { name: 'Sign in', exact: true }).waitFor()
  await page.locator('input[autocomplete="username"]').fill(user.email)
  await page.locator('input[autocomplete="current-password"]').fill('Fixture-password1')
  await page.getByRole('button', { name: /^Sign in/ }).click()
  await page.getByRole('heading', { name: 'Choose your own password' }).waitFor()
  assert.equal(await page.locator('input[autocomplete="new-password"]').count(), 2)
  assert.deepEqual(unexpected, [])
  console.log('Built app passed signed-out routes, password link screens, password sign-in and forced password change checks.')
} finally {
  await browser?.close()
  await server.close()
}
