# Releasing Yatta JS

Dominic publishes to npm himself. This is the checklist, in order. Nothing
here runs automatically.

## 1.1.0 retag (one-time)

The existing `v1.1.0` tag points at `cfb4c04` (the version bump on the old
`wip/db-migrate` line). `main` has moved well past it, so the tag must be
moved to the final merged `main` **before** publishing — after npm publish,
the tag is the record of exactly what shipped.

Run this only after every 1.1.0 prep branch is merged into `main` and `main`
is pushed and green:

```sh
git checkout main
git pull --ff-only origin main

# verify what is about to be tagged
git log -1 --oneline
grep '"version"' package.json        # must read "1.1.0"
bun run check                        # typecheck + tests

# delete the stale v1.1.0 tag, local and remote
git tag -d v1.1.0
git push origin :refs/tags/v1.1.0

# tag the final main and push the tag
git tag -a v1.1.0 -m "yatta.js 1.1.0"
git push origin v1.1.0

# confirm the remote tag now points at main
git ls-remote origin refs/tags/v1.1.0 'refs/tags/v1.1.0^{}'
git rev-parse HEAD
```

The `v1.1.0^{}` line from `ls-remote` must equal `git rev-parse HEAD`.

## Publish

```sh
npm pack --dry-run    # audit: file count/size, no tests/fixtures/secrets
npm publish           # prepublishOnly runs typecheck (CI runs full tests)
npm view yatta.js version dist-tags
```

Notes:

- `beat-js` is an optional peer and is **not on npm yet** — that is expected;
  `docs/beat.md` tells users to install it from the BEAT repo. Do not let an
  optional-peer warning block the publish.
- `typescript` is an optional peer (`^7`); consumers are not forced to
  install it.

## After publishing

1. In `CHANGELOG.md`, replace `## [1.1.0] - Unreleased` with the publish
   date and remove the "not yet published" note.
2. In `README.md`, update the `v1.0.6 on npm` line to the new version and
   refresh the download count.
3. Commit both as `docs: 1.1.0 published` and push. Do not move the tag for
   this commit — the tag stays on the exact tree that was published.
