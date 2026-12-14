from rest_framework import serializers

from apps.core.models import User
from apps.core.permissions import ALL_STAFF
from apps.core.serializers import MAX_LOGO_SIZE

from .models import Department, StaffMember

# What every member of staff may see about a colleague: the staff directory.
DIRECTORY = [
    "id", "employee_number", "first_name", "last_name", "full_name", "job_title",
    "department", "department_name", "manager", "manager_name",
    "work_phone", "work_email", "has_photo", "status", "user", "username", "role",
]
# What only an admin, or the person themselves, may see.
PRIVATE = [
    "employment_type", "date_joined", "contract_end", "qualifications",
    "gender", "date_of_birth", "national_id", "nationality", "home_address",
    "personal_phone", "personal_email",
    "emergency_contact_name", "emergency_contact_phone", "emergency_contact_relationship", "notes",
]


class DepartmentSerializer(serializers.ModelSerializer):
    head = serializers.PrimaryKeyRelatedField(queryset=User.objects.filter(role="teacher"), allow_null=True, required=False)
    head_name = serializers.SerializerMethodField()
    members = serializers.IntegerField(source="members.count", read_only=True)

    class Meta:
        model = Department
        fields = ["id", "name", "head", "head_name", "members"]

    def get_head_name(self, obj):
        return str(obj.head) if obj.head else ""


class StaffDirectorySerializer(serializers.ModelSerializer):
    """The short version: who works here and how to reach them at work."""

    full_name = serializers.CharField(read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True, default="")
    manager_name = serializers.CharField(source="manager.full_name", read_only=True, default="")
    username = serializers.CharField(source="user.username", read_only=True, default="")
    role = serializers.CharField(source="user.role", read_only=True, default="")
    has_photo = serializers.SerializerMethodField()

    class Meta:
        model = StaffMember
        fields = DIRECTORY

    def get_has_photo(self, obj):
        return bool(obj.photo)


class StaffMemberSerializer(StaffDirectorySerializer):
    """The full employee record. For admins, and for a person reading their own."""

    # Only staff logins can be linked, and each login to one record at most (the model enforces that part).
    user = serializers.PrimaryKeyRelatedField(queryset=User.objects.filter(role__in=ALL_STAFF), allow_null=True, required=False)
    # The photo goes IN here and comes OUT through /api/staff/members/<id>/photo/.
    photo = serializers.ImageField(write_only=True, required=False, allow_null=True)

    class Meta:
        model = StaffMember
        fields = DIRECTORY + PRIVATE + ["photo"]

    def validate_photo(self, value):
        if value is not None and value.size > MAX_LOGO_SIZE:
            raise serializers.ValidationError("The photo is larger than 2 MB.")
        return value

    def validate(self, data):
        joined = data.get("date_joined", getattr(self.instance, "date_joined", None))
        end = data.get("contract_end", getattr(self.instance, "contract_end", None))
        if joined and end and end < joined:
            raise serializers.ValidationError({"contract_end": "The contract cannot end before it starts."})
        if self.instance and data.get("manager") == self.instance:
            raise serializers.ValidationError({"manager": "Nobody reports to themselves."})
        return data

    def update(self, instance, validated_data):
        if "photo" in validated_data and validated_data["photo"] is None:  # null = remove the photo
            instance.photo.delete(save=False)
            validated_data.pop("photo")
        return super().update(instance, validated_data)
