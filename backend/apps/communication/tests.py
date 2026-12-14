from django.test import TestCase
from rest_framework.test import APIClient

from apps.core.models import User


class MessagesApiTests(TestCase):
    """Messages are for staff. Parents and students have view-only accounts and no inbox."""

    def setUp(self):
        self.client = APIClient()
        self.teacher = User.objects.create_user("teacher", password="x", role="teacher", first_name="Grace", last_name="Banda")
        self.bursar = User.objects.create_user("bursar", password="x", role="bursar", first_name="Tatenda", last_name="Chari")
        self.admin = User.objects.create_user("admin", password="x", role="admin")
        self.parent = User.objects.create_user("parent", password="x", role="parent", first_name="Mary", last_name="Moyo")

    def send(self, sender, recipient, subject="Hello", **extra):
        self.client.force_authenticate(sender)
        body = {"recipient": recipient.id, "subject": subject, "body": "Text", **extra}
        return self.client.post("/api/communication/messages/", body, format="json")

    def test_send_read_and_reply(self):
        first = self.send(self.bursar, self.teacher, "Fees list")
        self.assertEqual(first.status_code, 201, first.data)
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.get("/api/communication/messages/unread/").data, {"count": 1})
        inbox = self.client.get("/api/communication/messages/").data["results"]
        self.assertEqual([(m["subject"], m["sender_name"], m["is_read"]) for m in inbox], [("Fees list", "Tatenda Chari", False)])
        self.client.get(f"/api/communication/messages/{first.data['id']}/")  # opening it marks it read
        self.assertEqual(self.client.get("/api/communication/messages/unread/").data, {"count": 0})
        reply = self.send(self.teacher, self.bursar, "Re: Fees list", reply_to=first.data["id"])
        self.assertEqual(reply.status_code, 201)
        sent = self.client.get("/api/communication/messages/?box=sent").data["results"]
        self.assertEqual([m["subject"] for m in sent], ["Re: Fees list"])

    def test_messages_are_private_and_permanent(self):
        message = self.send(self.bursar, self.teacher).data["id"]
        self.client.force_authenticate(self.admin)  # not the sender or the recipient
        self.assertEqual(self.client.get(f"/api/communication/messages/{message}/").status_code, 404)
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.delete(f"/api/communication/messages/{message}/").status_code, 405)

    def test_families_have_no_messages(self):
        self.client.force_authenticate(self.parent)
        for address in ("", "unread/", "recipients/"):
            self.assertEqual(self.client.get(f"/api/communication/messages/{address}").status_code, 403, address)
        self.assertEqual(self.send(self.parent, self.teacher).status_code, 403)
