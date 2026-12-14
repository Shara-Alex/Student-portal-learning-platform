"""
staff: the school's record of the people who work there.

- Department    "Sciences", "Languages", "Administration". A teaching department has a
                head (the HOD), who checks the marks of the subjects in it.
- StaffMember   one employee: job, department, contract, contact and private details, photo.

A StaffMember is NOT a login. The login is core.User, and the two are linked when the
person has one. That way a groundsman or a cook, who never signs in, still has a record,
and a teacher who leaves keeps their record after their login is switched off.
"""
from django.conf import settings
from django.db import models

from apps.core.models import TimeStamped


class Department(TimeStamped):
    name = models.CharField(max_length=100, unique=True)
    # The head of department. Being named here is what makes a teacher an HOD: there is no separate role.
    head = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name="departments_headed", limit_choices_to={"role": "teacher"},
    )

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class StaffMember(TimeStamped):
    class EmploymentType(models.TextChoices):
        PERMANENT = "permanent", "Permanent"
        CONTRACT = "contract", "Fixed-term contract"
        PART_TIME = "part_time", "Part time"
        TEMPORARY = "temporary", "Temporary / relief"

    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        ON_LEAVE = "on_leave", "On leave"
        LEFT = "left", "Left"

    class Gender(models.TextChoices):
        MALE = "M", "Male"
        FEMALE = "F", "Female"

    # ---- work: anyone on staff may see this part ---------------------------------
    employee_number = models.CharField(max_length=30, unique=True)
    first_name = models.CharField(max_length=100)
    last_name = models.CharField(max_length=100)
    job_title = models.CharField(max_length=100, blank=True)  # "Senior teacher", "Bursar", "Groundsman"
    department = models.ForeignKey(Department, on_delete=models.SET_NULL, null=True, blank=True, related_name="members")
    # Who they report to. "self" means another StaffMember.
    manager = models.ForeignKey("self", on_delete=models.SET_NULL, null=True, blank=True, related_name="reports")
    work_phone = models.CharField(max_length=50, blank=True)
    work_email = models.EmailField(blank=True)
    photo = models.ImageField(upload_to="staff/photos/", blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ACTIVE)
    # Their login, if they have one. SET_NULL: removing a login never removes the employee record.
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="staff_member"
    )

    # ---- employment: admins and the person themselves ------------------------------
    employment_type = models.CharField(max_length=20, choices=EmploymentType.choices, default=EmploymentType.PERMANENT)
    date_joined = models.DateField(null=True, blank=True)
    contract_end = models.DateField(null=True, blank=True, help_text="Empty for a permanent post.")
    qualifications = models.TextField(blank=True, help_text="One per line: BEd Mathematics, University of Zimbabwe, 2015")

    # ---- private: admins and the person themselves ----------------------------------
    gender = models.CharField(max_length=1, choices=Gender.choices, blank=True)
    date_of_birth = models.DateField(null=True, blank=True)
    national_id = models.CharField(max_length=50, blank=True)
    nationality = models.CharField(max_length=60, blank=True)
    home_address = models.TextField(blank=True)
    personal_phone = models.CharField(max_length=50, blank=True)
    personal_email = models.EmailField(blank=True)
    emergency_contact_name = models.CharField(max_length=150, blank=True)
    emergency_contact_phone = models.CharField(max_length=50, blank=True)
    emergency_contact_relationship = models.CharField(max_length=50, blank=True)
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["last_name", "first_name"]

    def __str__(self):
        return self.full_name

    @property
    def full_name(self):
        return f"{self.first_name} {self.last_name}".strip()
