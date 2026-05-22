# Summary

<!-- What changed and why. Link the issue / audit item. -->

## Type of change

- [ ] Feature
- [ ] Fix
- [ ] Refactor
- [ ] Docs
- [ ] Tests
- [ ] CI / infra

## How to verify

<!-- Manual steps + relevant test names. Screenshots for any UI change. -->

## Checklist

- [ ] `MOCK_WHISPER=true pytest` is green (backend)
- [ ] `npm run ci` is green (frontend)
- [ ] No new `any` types in TypeScript without a justification comment
- [ ] No secrets in code or commit
- [ ] Tenant isolation preserved on any new query (`user.tenant_id` filter)
- [ ] AuditLog write added for any new state mutation
- [ ] README / ARCHITECTURE / env docs updated if behaviour or contract changed
