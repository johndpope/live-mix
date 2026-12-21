---
'@kieranklaassen/live-mix': minor
---

Releases go to the public npm registry: `npm install @kieranklaassen/live-mix@latest`,
with no token and no line in `.npmrc`. Before, the package was set up for GitHub Packages,
where one test version lies, with the number 0.2.0, that gets no successor.
**Breaking:** an `.npmrc` that sends the scope `@kieranklaassen` to `npm.pkg.github.com` has
to lose that line. The notices of other people's code are in `THIRD-PARTY-NOTICES.md`,
which comes with the package. The devices' C++ source comes with it too, but no longer its
tests (`cpp/test`).
