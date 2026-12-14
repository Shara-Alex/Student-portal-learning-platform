"""
How the API works out who is calling, plus one rule that applies to every address at once.

The rule: parents and students may LOOK but not CHANGE. Their accounts are for viewing
marks, attendance, fees, the calendar and the timetable. The only thing they may change
is their own password.

Why here and not in each view: every request passes through authentication before it
reaches any view, so the rule cannot be forgotten when a new address is added later.
"""
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import SAFE_METHODS
from rest_framework_simplejwt.authentication import JWTAuthentication

from .permissions import FAMILY

# The only addresses a parent or student may send changes to.
FAMILY_MAY_CHANGE = ("/api/auth/change-password/",)


class SchoolJWTAuthentication(JWTAuthentication):
    def authenticate(self, request):
        result = super().authenticate(request)  # (user, token), or None when no token was sent
        if result is not None:
            user = result[0]
            changing = request.method not in SAFE_METHODS  # SAFE_METHODS = GET, HEAD, OPTIONS
            if user.role in FAMILY and changing and request.path not in FAMILY_MAY_CHANGE:
                raise PermissionDenied("Parent and student accounts can view information but cannot change it.")
        return result
