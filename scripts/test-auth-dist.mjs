// Run after Vite has written dist. SDK method definitions are shipped by Supabase,
// so look for calls on the Auth client rather than the presence of an SDK method name.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'

const assets = readdirSync('dist/assets').filter(name => name.endsWith('.js'))
const entry = readFileSync('dist/index.html', 'utf8')
const allowed = ['SignIn', 'ForgotPassword', 'ResetPassword', 'ChangePassword']
for (const screen of allowed) {
  assert.ok(assets.some(name => name.startsWith(screen + '-')), `Missing built ${screen} screen`)
}
assert.match(entry, /<script[^>]+src=["'][^"']*assets\//, 'Missing built app entry')
for (const name of assets) {
  assert.doesNotMatch(name, /^(?:Register|Registration|SignUp|MagicLink|SocialLogin)-/i)
  const code = readFileSync('dist/assets/' + name, 'utf8')
  const forbidden = code.match(/\.auth\s*\.\s*(signUp|signInWithOtp|signInWithOAuth|signInWithSSO)\s*\(/)
  assert.ok(!forbidden, `Unapproved auth call ${forbidden?.[1]} in ${name}`)
}
console.log('Built auth screens checked: Sign in, Forgot password, Reset password and Change password.')
