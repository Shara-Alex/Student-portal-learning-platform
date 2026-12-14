import os

from django.db.models import Q
from django.http import FileResponse
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound
from rest_framework.response import Response

from apps.core.permissions import ALL_STAFF, IsAnyStaff, ReadWrite

from .models import Department, StaffMember
from .serializers import DepartmentSerializer, StaffDirectorySerializer, StaffMemberSerializer


class StaffReadAdminWrite(ReadWrite):
    """Everyone on staff can read; only admins can change. Families get nothing."""

    read = ALL_STAFF


class DepartmentViewSet(viewsets.ModelViewSet):
    """/api/staff/departments/  Setting `head` is what makes a teacher the HOD of that department."""

    queryset = Department.objects.select_related("head").prefetch_related("members")
    serializer_class = DepartmentSerializer
    permission_classes = [StaffReadAdminWrite]
    pagination_class = None


class StaffMemberViewSet(viewsets.ModelViewSet):
    """
    /api/staff/members/?search=&department=&status=
    /api/staff/members/me/            the logged-in person's own full record
    /api/staff/members/<id>/photo/    the photo (any member of staff)
    To upload a photo, send the record as multipart form data with a `photo` file.

    Admins see and change everything. Other staff get the directory only (name, job, work contact),
    except for their own record, which they may read in full.
    """

    permission_classes = [StaffReadAdminWrite]

    def get_queryset(self):
        qs = StaffMember.objects.select_related("department", "manager", "user")
        if self.action != "list":
            return qs
        params = self.request.query_params
        if params.get("department"):
            qs = qs.filter(department_id=params["department"])
        if params.get("status"):
            qs = qs.filter(status=params["status"])
        search = params.get("search", "").strip()
        if search:
            qs = qs.filter(
                Q(first_name__icontains=search) | Q(last_name__icontains=search)
                | Q(employee_number__icontains=search) | Q(job_title__icontains=search)
            )
        return qs

    def full_access(self, member=None):
        user = self.request.user
        return user.role == "admin" or (member is not None and member.user_id == user.id)

    def get_serializer_class(self):
        if self.action == "list":
            return StaffMemberSerializer if self.full_access() else StaffDirectorySerializer
        return StaffMemberSerializer

    def retrieve(self, request, *args, **kwargs):
        member = self.get_object()
        serializer = StaffMemberSerializer if self.full_access(member) else StaffDirectorySerializer
        return Response(serializer(member, context=self.get_serializer_context()).data)

    @action(detail=False, permission_classes=[IsAnyStaff])
    def me(self, request):
        member = StaffMember.objects.select_related("department", "manager", "user").filter(user=request.user).first()
        if member is None:
            raise NotFound("No employee record is linked to your login yet.")
        return Response(StaffMemberSerializer(member).data)

    @action(detail=True, permission_classes=[IsAnyStaff])
    def photo(self, request, pk=None):
        member = self.get_object()
        if not member.photo:
            raise NotFound("No photo has been uploaded.")
        return FileResponse(member.photo.open("rb"), filename=os.path.basename(member.photo.name))
