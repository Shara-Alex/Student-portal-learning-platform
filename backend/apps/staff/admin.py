from django.contrib import admin

from .models import Department, StaffMember


@admin.register(Department)
class DepartmentAdmin(admin.ModelAdmin):
    list_display = ["name", "head"]


@admin.register(StaffMember)
class StaffMemberAdmin(admin.ModelAdmin):
    list_display = ["employee_number", "last_name", "first_name", "job_title", "department", "status"]
    list_filter = ["status", "department", "employment_type"]
    search_fields = ["first_name", "last_name", "employee_number"]
