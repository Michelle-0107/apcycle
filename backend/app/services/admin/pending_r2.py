"""Opt-in cleanup for immutable Collector pending objects only."""
import re
from uuid import UUID

from app.services.admin.postgres_outbox import InvalidJob


class PendingCleanup:
    def __init__(self, client, bucket):
        if not callable(client) or not bucket:
            raise ValueError("R2 cleanup requires client and bucket")
        self.client = client
        self.bucket = bucket

    @staticmethod
    def accepts(key, ticket, collector=None):
        if not isinstance(key, str):
            return False
        try:
            parts = key.split("/")
            if len(parts) == 3:
                # Collector uploads use evidence/<collector UUID>/<random filename>.
                folder, uploader, file = parts
                return (folder == "evidence" and str(UUID(uploader)) == uploader
                        and (collector is None or uploader == str(collector))
                        and bool(re.fullmatch(r"[a-f0-9]{32}[.](?:png|jpe?g|webp)", file)))
            folder, owner, uploader, file = parts
            return (folder == "pending" and owner == str(UUID(str(ticket)))
                    and str(UUID(uploader)) == uploader
                    and (collector is None or uploader == str(collector))
                    and bool(re.fullmatch(r"[a-f0-9]{32}[.](?:png|jpg|webp)", file)))
        except ValueError:
            return False

    def __call__(self, job_key, storage_key, ticket):
        # Job identity, references and LEFT status are checked in _cleanup.
        if not self.accepts(storage_key, ticket):
            raise InvalidJob()
        result = self.client().delete_object(Bucket=self.bucket, Key=storage_key)
        if result["ResponseMetadata"]["HTTPStatusCode"] not in (200, 204):
            raise RuntimeError("R2 cleanup not acknowledged")
