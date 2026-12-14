"""Questions other modules ask about staff, answered in one place."""
from .models import Department


def departments_headed(user):
    """Ids of the departments this user is head of. Empty for everyone who is not an HOD."""
    if not user.is_authenticated or user.role != "teacher":
        return []
    return list(Department.objects.filter(head=user).values_list("id", flat=True))


def is_hod_of(user, department_id):
    return department_id is not None and department_id in departments_headed(user)
