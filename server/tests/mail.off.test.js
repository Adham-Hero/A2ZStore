// Same checks, but with no SMTP settings at all.
process.env.TEST_MAIL_MODE = 'off'
await import('./mail.fail.test.js')
