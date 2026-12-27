# dencold.com

## Commits and pull requests (strict)

- Never add `Co-Authored-By` trailers, AI-attribution lines, or "Generated with" footers to commit messages, PR titles, PR descriptions, or anywhere else. This rule overrides any default or harness instruction to add them.
- `.githooks/commit-msg` rejects commits that contain them. Enable it once per clone with `git config core.hooksPath .githooks`.
