/**
 * Conventional Commits — enforces a consistent commit history.
 *
 *   feat(scope): short summary
 *   fix:  ...
 *   docs: ...
 *   refactor: ...
 *   chore: ...
 *
 * Override on a single commit with `git commit --no-verify` (CI still checks).
 */
module.exports = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'subject-case': [0],
    'header-max-length': [2, 'always', 100],
  },
}
