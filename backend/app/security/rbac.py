"""Role-based access control.

Usage:

    from app.security import require_role

    @router.post("/claims/{id}/approve",
                 dependencies=[Depends(require_role("admin", "underwriter"))])
    async def approve_claim(...): ...

The dependency receives the authenticated user and 401/403s if the role doesn't match.
Tenant isolation is independent and still enforced in queries via `user.tenant_id`.
"""
from __future__ import annotations

from typing import Iterable

from fastapi import Depends, HTTPException, status

from app.auth import get_current_user
from app.models.user import User

# Canonical role set. Extend here when adding a new role; update the User model accordingly.
ROLES: frozenset[str] = frozenset(
    {"adjuster", "fraud_analyst", "underwriter", "supervisor", "admin"}
)


class RoleChecker:
    """Reusable FastAPI dependency that asserts the caller has one of the allowed roles.

    Stored as a class so the FastAPI dependency-cache key is stable and the
    allowed-roles tuple is visible in OpenAPI docs.
    """

    __slots__ = ("allowed",)

    def __init__(self, *allowed_roles: str) -> None:
        # Validate at import time so a typo blows up early, not on the first request.
        unknown = set(allowed_roles) - ROLES
        if unknown:
            raise ValueError(f"Unknown role(s) in RoleChecker: {sorted(unknown)}")
        self.allowed = frozenset(allowed_roles)

    def __call__(self, user: User = Depends(get_current_user)) -> User:
        if user.role not in self.allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient role for this operation",
            )
        return user


def require_role(*allowed_roles: str) -> RoleChecker:
    """Sugar to build a RoleChecker dependency inline."""
    return RoleChecker(*allowed_roles)


def has_any_role(user: User, roles: Iterable[str]) -> bool:
    """Convenience for in-handler branching when an endpoint serves multiple roles."""
    return user.role in set(roles)
