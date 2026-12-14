"""Mounted at /api/staff/"""
from rest_framework.routers import DefaultRouter

from .views import DepartmentViewSet, StaffMemberViewSet

router = DefaultRouter()
router.register("departments", DepartmentViewSet, basename="department")
router.register("members", StaffMemberViewSet, basename="staff-member")

urlpatterns = router.urls
