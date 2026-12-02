# Changelog

## 1.0.0.0 (2026-12-02)

First public release.

- Yes/No column `cw_sendfromsharedmailbox` (Send from) on Email.
- Environment variable `cw_EmailSenderSwitch_DefaultQueue` for the fallback queue.
- Web resource `cw_/EmailSenderSwitch/emailSenderSwitch.js` with `ChadW.EmailSender.onLoad` and `ChadW.EmailSender.onToggleChange`.
- Uses the case's mail-enabled queue first, then the default queue, then the user with a notice.
- Debug logging that each user can turn on in their own browser.
