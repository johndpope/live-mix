---
'@kieranklaassen/live-mix': minor
---

The plug-in host remembers the files it could load no plug-in from, and later scans do not open them again. So a plug-in that was updated since, or whose licence is there now, is only looked at again when a scan is given its entry of `failed` or `crashed`, as in `scan({ retry: [entry] })`, or with `rescan: true`. `client.known()` answers with all of it without a scan. **Breaking:** a plug-in that ended a scan is in `crashed` alone, where it was in `failed` as well. Read both lists to tell of every file that gave no plug-in.

- A file a scan loaded no plug-in from is kept with the host's list, like a plug-in that crashed: later scans and later runs do not open it again. A plug-in that asks for its licence in a dialog every time it is looked at is met once.
- `scan({ retry: [entries] })` takes the named entries of `failed` or `crashed` off those lists first, so the scan looks at them again, and otherwise only at what is new. `rescan: true` still starts over.
- `client.known()` answers with the list and with `failed`, `crashed` and `names` as the host keeps them, without a scan; the `plugins` request carries them. `failed` and `crashed` no longer overlap: a plug-in that ended a scan is in `crashed` only.
- `FakePluginHost` says what it has left out from the start (`crashed`, and a new `failed` option), takes a retried entry off, and exports `FAKE_BROKEN_FILE`.
