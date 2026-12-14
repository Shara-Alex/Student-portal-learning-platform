import shutil
import tempfile
from datetime import date
from io import BytesIO

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from apps.core.models import AcademicYear, User
from apps.students.models import Guardian, SchoolClass, Student

from .models import Department, StaffMember

MEDIA = tempfile.mkdtemp()


def picture(name="face.png"):
    """A tiny real image, made in memory, to upload."""
    data = BytesIO()
    Image.new("RGB", (4, 4), "green").save(data, "PNG")
    return SimpleUploadedFile(name, data.getvalue(), content_type="image/png")


@override_settings(MEDIA_ROOT=MEDIA)
class StaffTests(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA, ignore_errors=True)

    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_user("admin", password="pass1234", role="admin")
        self.banda = User.objects.create_user("banda", password="pass1234", role="teacher", first_name="Grace", last_name="Banda")
        self.ncube = User.objects.create_user("ncube", password="pass1234", role="teacher")
        self.parent = User.objects.create_user("parent", password="pass1234", role="parent")
        self.sciences = Department.objects.create(name="Sciences", head=self.banda)
        self.record = StaffMember.objects.create(
            employee_number="E001", first_name="Grace", last_name="Banda", job_title="Head of Sciences",
            department=self.sciences, user=self.banda, national_id="63-123456A00", personal_phone="0771 000 000",
        )
        self.client.force_authenticate(self.admin)

    # ---- employee records -----------------------------------------------------
    def test_admin_adds_a_record_without_a_login(self):
        r = self.client.post("/api/staff/members/", {
            "employee_number": "E002", "first_name": "Tom", "last_name": "Zulu", "job_title": "Groundsman",
            "employment_type": "contract", "date_joined": "2026-01-05", "contract_end": "2026-12-31", "manager": self.record.id,
        }, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual((r.data["full_name"], r.data["manager_name"], r.data["user"]), ("Tom Zulu", "Grace Banda", None))
        bad = self.client.patch(f"/api/staff/members/{r.data['id']}/", {"contract_end": "2025-01-01"}, format="json")
        self.assertEqual(bad.status_code, 400)  # ends before it starts
        dup = self.client.post("/api/staff/members/", {"employee_number": "E002", "first_name": "A", "last_name": "B"}, format="json")
        self.assertEqual(dup.status_code, 400)  # employee numbers are unique

    def test_search_and_filters(self):
        get = lambda q: [m["employee_number"] for m in self.client.get(f"/api/staff/members/{q}").data["results"]]
        self.assertEqual(get("?search=sciences"), ["E001"])
        self.assertEqual(get(f"?department={self.sciences.id}&status=active"), ["E001"])
        self.assertEqual(get("?status=left"), [])

    def test_colleagues_see_the_directory_only(self):
        self.client.force_authenticate(self.ncube)
        row = self.client.get("/api/staff/members/").data["results"][0]
        self.assertEqual(row["job_title"], "Head of Sciences")
        self.assertNotIn("national_id", row)
        self.assertNotIn("national_id", self.client.get(f"/api/staff/members/{self.record.id}/").data)
        self.assertEqual(self.client.patch(f"/api/staff/members/{self.record.id}/", {"job_title": "x"}).status_code, 403)
        self.assertEqual(self.client.get("/api/staff/members/me/").status_code, 404)  # no record linked to ncube yet

    def test_a_person_reads_their_own_record_in_full(self):
        self.client.force_authenticate(self.banda)
        self.assertEqual(self.client.get("/api/staff/members/me/").data["national_id"], "63-123456A00")
        self.assertEqual(self.client.get(f"/api/staff/members/{self.record.id}/").data["personal_phone"], "0771 000 000")

    def test_families_cannot_see_staff_records(self):
        self.client.force_authenticate(self.parent)
        self.assertEqual(self.client.get("/api/staff/members/").status_code, 403)
        self.assertEqual(self.client.get("/api/staff/departments/").status_code, 403)

    # ---- photos ----------------------------------------------------------------
    def test_staff_photo(self):
        url = f"/api/staff/members/{self.record.id}/"
        self.assertEqual(self.client.get(url + "photo/").status_code, 404)
        r = self.client.patch(url, {"photo": picture()}, format="multipart")
        self.assertEqual((r.status_code, r.data["has_photo"]), (200, True))
        self.assertNotIn("photo", r.data)  # the file itself is fetched from /photo/
        self.client.force_authenticate(self.ncube)
        self.assertEqual(self.client.get(url + "photo/").status_code, 200)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.patch(url, {"photo": None}, format="json").data["has_photo"], False)

    def test_student_photo_and_who_may_see_it(self):
        year = AcademicYear.objects.create(name="2026", start_date=date(2026, 1, 1), end_date=date(2026, 12, 31), is_current=True)
        tino = Student.objects.create(admission_number="S1", first_name="Tino", last_name="Moyo", gender="M")
        tino.enrol(SchoolClass.objects.create(name="Form 1A"), year)
        tino.guardians.add(Guardian.objects.create(first_name="Mary", last_name="Moyo", user=self.parent))
        url = f"/api/students/students/{tino.id}/"
        r = self.client.patch(url, {"photo": picture()}, format="multipart")
        self.assertEqual((r.status_code, r.data["has_photo"]), (200, True))
        self.client.force_authenticate(self.parent)
        self.assertEqual(self.client.get(url + "photo/").status_code, 200)  # their own child
        self.client.force_authenticate(User.objects.create_user("other", password="x", role="parent"))
        self.assertEqual(self.client.get(url + "photo/").status_code, 404)  # somebody else's child

    # ---- departments and HODs ------------------------------------------------------
    def test_departments(self):
        r = self.client.post("/api/staff/departments/", {"name": "Languages", "head": self.ncube.id}, format="json")
        self.assertEqual((r.status_code, r.data["head_name"]), (201, str(self.ncube)))
        self.assertEqual(self.client.post("/api/staff/departments/", {"name": "X", "head": self.parent.id}, format="json").status_code, 400)
        self.client.force_authenticate(self.ncube)
        self.assertEqual(len(self.client.get("/api/staff/departments/").data), 2)
        self.assertEqual(self.client.post("/api/staff/departments/", {"name": "Arts"}, format="json").status_code, 403)


class AccessTests(TestCase):
    """Who gets what. These sign in for real, because the view-only rule lives in the sign-in check."""

    def setUp(self):
        self.client = APIClient()
        self.banda = User.objects.create_user("banda", password="pass1234", role="teacher")
        self.ncube = User.objects.create_user("ncube", password="pass1234", role="teacher")
        self.parent = User.objects.create_user("parent", password="pass1234", role="parent")
        self.form1 = SchoolClass.objects.create(name="Form 1A", class_teacher=self.banda)
        self.sciences = Department.objects.create(name="Sciences", head=self.banda)
        self.record = StaffMember.objects.create(employee_number="E001", first_name="G", last_name="Banda", user=self.banda)

    def login(self, username):
        r = self.client.post("/api/auth/login/", {"username": username, "password": "pass1234"})
        self.client.credentials(HTTP_AUTHORIZATION="Bearer " + r.data["access"])

    def test_me_says_what_this_person_is(self):
        self.login("banda")
        me = self.client.get("/api/auth/me/").data
        self.assertEqual((me["class_teacher_of"], me["hod_of"], me["staff_member"]), ([self.form1.id], [self.sciences.id], self.record.id))
        self.client.credentials()
        self.login("ncube")
        me = self.client.get("/api/auth/me/").data
        self.assertEqual((me["class_teacher_of"], me["hod_of"], me["staff_member"]), ([], [], None))

    def test_families_can_look_but_not_change(self):
        self.login("parent")
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 200)
        self.assertEqual(self.client.get("/api/events/events/").status_code, 200)
        self.assertEqual(self.client.get("/api/academics/timetable/").status_code, 200)
        # every kind of change is refused, wherever it is aimed
        self.assertEqual(self.client.patch("/api/auth/me/", {"first_name": "X"}).status_code, 403)
        self.assertEqual(self.client.post("/api/communication/messages/", {}).status_code, 403)
        self.assertEqual(self.client.post("/api/events/events/", {}).status_code, 403)
        # ... except their own password
        r = self.client.post("/api/auth/change-password/", {"current_password": "pass1234", "new_password": "brandnew123"})
        self.assertEqual(r.status_code, 200)

    def test_only_the_class_teacher_marks_the_register(self):
        year = AcademicYear.objects.create(name="2026", start_date=date(2026, 1, 1), end_date=date(2026, 12, 31), is_current=True)
        tino = Student.objects.create(admission_number="S1", first_name="Tino", last_name="Moyo", gender="M")
        tino.enrol(self.form1, year)
        body = {"entries": [{"student": tino.id, "status": "P"}]}
        url = f"/api/attendance/register/?school_class={self.form1.id}&date=2026-03-02"
        self.login("ncube")  # a teacher, but not this class's teacher
        self.assertEqual(self.client.post(url, body, format="json").status_code, 403)
        self.assertEqual(self.client.get(url).data["can_mark"], False)
        self.client.credentials()
        self.login("banda")
        self.assertEqual(self.client.post(url, body, format="json").status_code, 200)
