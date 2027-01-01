from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timedelta
import threading
from typing import Any, Literal
from uuid import UUID

from app.core.auth import SessionActor
from app.core.errors import ApiError
from app.core.r2 import lock_evidence_for_attachment, storage_key_to_url, verify_evidence_ownership
from app.db.clock import PENDING_PHOTO_TTL_HOURS, app_now, to_iso, to_myt
from app.db.pool import fetch_by_id_or_code, parse_uuid
from app.schemas.common import PendingPhotoOut

FormKind = Literal["EDIT_ITEM", "PRIORITY_DECLARATION", "NORMAL_TICKET"]
ScopeKey = tuple[UUID, FormKind, UUID]


@dataclass(frozen=True)
class AuthorizedForm:
    form_id: str
    kind: FormKind
    scope_key: ScopeKey
    queue_ticket_id: UUID
    saved_url: str | None = None
    existing_storage_key: str | None = None


@dataclass
class _ScopeVersionState:
    version: int = 0
    updated_at: datetime | None = None


class _PendingPhotoStore:
    """Thread-safe continuity store bridging 1-row-per-Collector DB storage to per-formId versions.

    - Preserves monotonically increasing version numbers after DB row deletion (clear/consume/24h expiry).
    - Tracks exact formId ownership (`pending_photos.id -> ScopeKey`) so one form NEVER leaks onto another.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._versions: dict[ScopeKey, _ScopeVersionState] = {}
        self._row_scopes: dict[UUID, ScopeKey] = {}

    def reset(self) -> None:
        with self._lock:
            self._versions.clear()
            self._row_scopes.clear()

    def get_state(self, scope_key: ScopeKey) -> _ScopeVersionState:
        with self._lock:
            st = self._versions.get(scope_key)
            if st is None:
                return _ScopeVersionState(version=0, updated_at=None)
            return _ScopeVersionState(version=st.version, updated_at=st.updated_at)

    def get_row_scope(self, row_id: UUID) -> ScopeKey | None:
        with self._lock:
            return self._row_scopes.get(row_id)

    def record_active_row(self, row_id: UUID, scope_key: ScopeKey, version: int, updated_at: datetime) -> None:
        with self._lock:
            self._row_scopes[row_id] = scope_key
            st = self._versions.get(scope_key)
            if st is None or version >= st.version:
                self._versions[scope_key] = _ScopeVersionState(version=version, updated_at=updated_at)

    def record_deleted_row(
        self,
        row_id: UUID | None,
        scope_key: ScopeKey | None,
        *,
        next_version: int | None = None,
        updated_at: datetime,
    ) -> None:
        with self._lock:
            resolved_scope = scope_key
            if row_id is not None:
                popped = self._row_scopes.pop(row_id, None)
                if resolved_scope is None:
                    resolved_scope = popped
            if resolved_scope is not None:
                cur_st = self._versions.get(resolved_scope)
                cur_ver = cur_st.version if cur_st is not None else 0
                bumped = next_version if next_version is not None else (cur_ver + 1)
                self._versions[resolved_scope] = _ScopeVersionState(
                    version=max(cur_ver + 1, bumped),
                    updated_at=updated_at,
                )


_store = _PendingPhotoStore()


def reset_photo_store() -> None:
    """Reset in-memory pending-photo version continuity state (used by isolated test fixtures)."""
    _store.reset()


def purge_expired_pending_photos(cur: Any, now_dt: datetime) -> list[dict[str, Any]]:
    """Delete expired (>24h) pending_photos rows and bump continuity versions for affected forms."""
    now_myt = to_myt(now_dt)
    cur.execute(
        """
        DELETE FROM public.pending_photos
        WHERE expires_at <= %s
        RETURNING id, collector_id, queue_ticket_id, version, expires_at
        """,
        (now_myt,),
    )
    expired_rows = cur.fetchall()
    for row in expired_rows:
        row_scope = _store.get_row_scope(row["id"])
        if row_scope is None:
            # Fallback for Normal Ticket rows surviving a process restart
            row_scope = (row["collector_id"], "NORMAL_TICKET", row["queue_ticket_id"])
        _store.record_deleted_row(
            row["id"],
            row_scope,
            next_version=int(row["version"]) + 1,
            updated_at=now_myt,
        )
    return expired_rows


def resolve_authorized_form(cur: Any, actor: SessionActor, form_id: str) -> AuthorizedForm:
    """Resolve and authorize formId (edit item, pending priority declaration, or serving normal ticket)."""
    clean_id = form_id.strip()
    if not clean_id:
        raise ApiError(422, "formId is required.")

    # 1. Editable RECEIVED item owned by this Collector
    item = fetch_by_id_or_code(cur, "ewaste_items", clean_id)
    if item is not None:
        if item["collected_by_collector_id"] == actor.id and item["status"] == "RECEIVED":
            return AuthorizedForm(
                form_id=clean_id,
                kind="EDIT_ITEM",
                scope_key=(actor.id, "EDIT_ITEM", item["id"]),
                queue_ticket_id=item["queue_ticket_id"],
                saved_url=storage_key_to_url(item["intake_photo_key"]),
                existing_storage_key=item["intake_photo_key"],
            )
        raise ApiError(409, "Form no longer available.")

    # 2. Currently SERVING ticket on caller's live OPEN booth
    cur.execute(
        """
        SELECT qt.*
        FROM public.queue_tickets qt
        JOIN public.booth_slots bs ON bs.id = qt.booth_slot_id
        WHERE bs.collector_id = %s
          AND bs.status = 'OPEN'
          AND qt.status = 'SERVING'
        LIMIT 1
        """,
        (actor.id,),
    )
    visit = cur.fetchone()
    if visit is None:
        raise ApiError(409, "Form no longer available.")

    # 2a. Priority visit -> formId must match a PENDING declared_booking_items row for this booking
    if visit["priority_booking_id"] is not None:
        decl = fetch_by_id_or_code(cur, "declared_booking_items", clean_id)
        if (
            decl is not None
            and decl["priority_booking_id"] == visit["priority_booking_id"]
            and decl["status"] == "PENDING"
        ):
            return AuthorizedForm(
                form_id=clean_id,
                kind="PRIORITY_DECLARATION",
                scope_key=(actor.id, "PRIORITY_DECLARATION", decl["id"]),
                queue_ticket_id=visit["id"],
            )
        raise ApiError(409, "Form no longer available.")

    # 2b. Normal Queue / Direct Walk-In visit -> formId must match the SERVING ticket UUID
    uid = parse_uuid(clean_id)
    if uid is not None and uid == visit["id"]:
        return AuthorizedForm(
            form_id=clean_id,
            kind="NORMAL_TICKET",
            scope_key=(actor.id, "NORMAL_TICKET", visit["id"]),
            queue_ticket_id=visit["id"],
        )

    raise ApiError(409, "Form no longer available.")


def _row_belongs_to_form(row: dict[str, Any], form: AuthorizedForm) -> bool:
    """Strictly check whether an active pending_photos DB row belongs to `form` (never leak cross-form)."""
    mapped = _store.get_row_scope(row["id"])
    if mapped is not None:
        return mapped == form.scope_key
    # If not mapped in memory (e.g., fresh process restart), only a Normal Ticket has 1:1 queue_ticket_id
    return (
        form.kind == "NORMAL_TICKET"
        and row["collector_id"] == form.scope_key[0]
        and row["queue_ticket_id"] == form.queue_ticket_id
    )


def _fetch_active_rows_for_scope(
    cur: Any,
    actor_id: UUID,
    queue_ticket_id: UUID,
    *,
    for_update: bool = False,
) -> list[dict[str, Any]]:
    lock_sql = " FOR UPDATE" if for_update else ""
    cur.execute(
        f"""
        SELECT *
        FROM public.pending_photos
        WHERE collector_id = %s OR queue_ticket_id = %s
        ORDER BY created_at ASC
        {lock_sql}
        """,
        (actor_id, queue_ticket_id),
    )
    return cur.fetchall()


def _build_dto(
    form: AuthorizedForm,
    *,
    version: int,
    url: str | None,
    updated_at: datetime | None,
) -> PendingPhotoOut:
    saved_url = form.saved_url if (form.kind == "EDIT_ITEM" and url is None) else None
    return PendingPhotoOut(
        formId=form.form_id,
        version=version,
        url=url,
        updatedAt=to_iso(updated_at),
        savedUrl=saved_url,
    )


def _current_form_photo_state(
    cur: Any,
    actor: SessionActor,
    form: AuthorizedForm,
    *,
    for_update: bool = False,
) -> tuple[int, str | None, datetime | None, dict[str, Any] | None, list[dict[str, Any]]]:
    """Return (version, active_url, updated_at, own_row, other_blocking_rows) for `form`."""
    rows = _fetch_active_rows_for_scope(cur, actor.id, form.queue_ticket_id, for_update=for_update)
    own_row: dict[str, Any] | None = None
    other_rows: list[dict[str, Any]] = []
    for row in rows:
        if _row_belongs_to_form(row, form):
            own_row = row
        else:
            other_rows.append(row)

    mem = _store.get_state(form.scope_key)
    if own_row is not None:
        version = max(int(own_row["version"]), mem.version)
        url = storage_key_to_url(own_row["storage_key"])
        updated_at = to_myt(own_row["created_at"])
        return version, url, updated_at, own_row, other_rows

    return mem.version, None, mem.updated_at, None, other_rows


def get_pending_photo(cur: Any, actor: SessionActor, form_id: str) -> PendingPhotoOut:
    """GET /api/v3/collector/getPendingPhoto?formId=..."""
    now_dt = app_now(cur)
    purge_expired_pending_photos(cur, now_dt)
    form = resolve_authorized_form(cur, actor, form_id)
    version, url, updated_at, _own_row, _others = _current_form_photo_state(cur, actor, form, for_update=False)
    return _build_dto(form, version=version, url=url, updated_at=updated_at)


def clear_pending_photos_for_tickets(
    cur: Any,
    collector_id: UUID,
    ticket_ids: list[UUID],
    now_dt: datetime,
) -> list[dict[str, Any]]:
    """Delete stale pending_photos owned by collector_id on finalized/handed-over tickets."""
    if not ticket_ids:
        return []
    now_myt = to_myt(now_dt)
    cur.execute(
        """
        DELETE FROM public.pending_photos
        WHERE collector_id = %s
          AND queue_ticket_id = ANY(%s)
        RETURNING id, collector_id, queue_ticket_id, version
        """,
        (collector_id, ticket_ids),
    )
    deleted_rows = cur.fetchall()
    for row in deleted_rows:
        row_scope = _store.get_row_scope(row["id"])
        _store.record_deleted_row(
            row["id"],
            row_scope,
            next_version=int(row["version"]) + 1,
            updated_at=now_myt,
        )
    return deleted_rows


def _is_mapped_scope_still_active(cur: Any, scope_key: ScopeKey) -> bool:
    """Return True iff the form identified by `scope_key` is still editable / actively serving."""
    owner_id, kind, entity_id = scope_key
    if kind == "EDIT_ITEM":
        cur.execute(
            """
            SELECT 1
            FROM public.ewaste_items
            WHERE id = %s
              AND collected_by_collector_id = %s
              AND status = 'RECEIVED'
            """,
            (entity_id, owner_id),
        )
        return cur.fetchone() is not None
    if kind == "PRIORITY_DECLARATION":
        cur.execute(
            """
            SELECT 1
            FROM public.declared_booking_items d
            JOIN public.queue_tickets qt ON qt.priority_booking_id = d.priority_booking_id
            WHERE d.id = %s
              AND d.status = 'PENDING'
              AND qt.status = 'SERVING'
            """,
            (entity_id,),
        )
        return cur.fetchone() is not None
    if kind == "NORMAL_TICKET":
        cur.execute(
            """
            SELECT 1
            FROM public.queue_tickets
            WHERE id = %s
              AND status = 'SERVING'
            """,
            (entity_id,),
        )
        return cur.fetchone() is not None
    return False


def _partition_other_pending_rows(
    cur: Any,
    actor_id: UUID,
    other_rows: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Split other pending_photos rows into (genuinely_blocking, stale_or_orphaned).

    Prevents permanent 24-hour self-lockout when a Collector's own pending photo row
    loses in-memory scope after a server restart / cross-host switch, or when its
    original item/declaration/visit is already completed or handed over.
    """
    blocking: list[dict[str, Any]] = []
    stale: list[dict[str, Any]] = []
    for row in other_rows:
        if row["collector_id"] != actor_id:
            blocking.append(row)
            continue
        mapped = _store.get_row_scope(row["id"])
        if mapped is None or not _is_mapped_scope_still_active(cur, mapped):
            stale.append(row)
        else:
            blocking.append(row)
    return blocking, stale


def upload_pending_photo(
    cur: Any,
    actor: SessionActor,
    *,
    form_id: str,
    photo_url: str,
    expected_version: int,
) -> tuple[PendingPhotoOut, Callable[[], None]]:
    """POST /api/v3/collector/uploadPendingPhoto — Returns (PendingPhotoOut, post_commit_callback)."""
    now_dt = app_now(cur)
    purge_expired_pending_photos(cur, now_dt)
    form = resolve_authorized_form(cur, actor, form_id)

    storage_key, mime_type, size_bytes = verify_evidence_ownership(
        photo_url,
        actor.id,
        allowed_existing_key=form.existing_storage_key,
    )
    lock_evidence_for_attachment(cur, storage_key)

    version, _url, _updated_at, own_row, other_rows = _current_form_photo_state(
        cur, actor, form, for_update=True
    )
    if version != expected_version:
        raise ApiError(409, "Refresh the form photo.", code="PHOTO_VERSION_CONFLICT")

    blocking_rows, stale_rows = _partition_other_pending_rows(cur, actor.id, other_rows)

    # DB enforces 1 active pending photo per Collector & per Ticket — reject genuinely active other forms cleanly
    if blocking_rows:
        raise ApiError(
            409,
            "Another form currently has an active pending photo. Clear or submit it first.",
        )

    stale_deleted: list[tuple[UUID, ScopeKey | None, int]] = []
    if stale_rows:
        stale_ids = [r["id"] for r in stale_rows]
        for r in stale_rows:
            stale_deleted.append((r["id"], _store.get_row_scope(r["id"]), int(r["version"]) + 1))
        cur.execute("DELETE FROM public.pending_photos WHERE id = ANY(%s)", (stale_ids,))

    next_version = version + 1
    expires_at = now_dt + timedelta(hours=PENDING_PHOTO_TTL_HOURS)

    if own_row is not None:
        cur.execute(
            """
            UPDATE public.pending_photos
            SET storage_key = %s,
                mime_type = %s,
                file_size_bytes = %s,
                version = %s,
                created_at = %s,
                expires_at = %s
            WHERE id = %s
            RETURNING id, version
            """,
            (storage_key, mime_type, size_bytes, next_version, now_dt, expires_at, own_row["id"]),
        )
        saved = cur.fetchone()
    else:
        cur.execute(
            """
            INSERT INTO public.pending_photos (
              collector_id,
              queue_ticket_id,
              storage_key,
              mime_type,
              file_size_bytes,
              version,
              created_at,
              expires_at
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING id, version
            """,
            (actor.id, form.queue_ticket_id, storage_key, mime_type, size_bytes, next_version, now_dt, expires_at),
        )
        saved = cur.fetchone()

    saved_id: UUID = saved["id"]
    saved_version = int(saved["version"])
    canonical_url = storage_key_to_url(storage_key)

    def _commit_memory() -> None:
        for del_id, del_scope, del_next_ver in stale_deleted:
            _store.record_deleted_row(del_id, del_scope, next_version=del_next_ver, updated_at=now_dt)
        _store.record_active_row(saved_id, form.scope_key, saved_version, now_dt)

    return _build_dto(form, version=saved_version, url=canonical_url, updated_at=now_dt), _commit_memory


def clear_pending_photo(
    cur: Any,
    actor: SessionActor,
    *,
    form_id: str,
    expected_version: int,
) -> tuple[PendingPhotoOut, Callable[[], None]]:
    """POST /api/v3/collector/clearPendingPhoto — Delete active row and preserve version continuity."""
    now_dt = app_now(cur)
    purge_expired_pending_photos(cur, now_dt)
    form = resolve_authorized_form(cur, actor, form_id)

    version, _url, _updated_at, own_row, _others = _current_form_photo_state(
        cur, actor, form, for_update=True
    )
    if version != expected_version:
        raise ApiError(409, "Refresh the form photo.", code="PHOTO_VERSION_CONFLICT")

    deleted_id: UUID | None = None
    if own_row is not None:
        deleted_id = own_row["id"]
        cur.execute("DELETE FROM public.pending_photos WHERE id = %s", (deleted_id,))

    next_version = version + 1

    def _commit_memory() -> None:
        _store.record_deleted_row(
            deleted_id,
            form.scope_key,
            next_version=next_version,
            updated_at=now_dt,
        )

    return _build_dto(form, version=next_version, url=None, updated_at=now_dt), _commit_memory


def consume_pending_photo(
    cur: Any,
    actor: SessionActor,
    *,
    form_id: str,
    expected_version: int,
    submitted_photo_url: str | None = None,
) -> tuple[str, Callable[[], None]]:
    """Verify expectedVersion (and matching submitted URL if active) then consume/delete pending photo.

    Used by Phase 4 `accept`, `reject`, `missing`, and `edit`.
    Returns (form_id, post_commit_callback).
    """
    now_dt = app_now(cur)
    purge_expired_pending_photos(cur, now_dt)
    form = resolve_authorized_form(cur, actor, form_id)

    version, active_url, _updated_at, own_row, _others = _current_form_photo_state(
        cur, actor, form, for_update=True
    )
    if version != expected_version:
        raise ApiError(409, "Refresh the form photo.", code="PHOTO_VERSION_CONFLICT")
    if submitted_photo_url is not None and active_url is not None and active_url != submitted_photo_url:
        raise ApiError(409, "Refresh the form photo.", code="PHOTO_VERSION_CONFLICT")

    deleted_id: UUID | None = None
    if own_row is not None:
        deleted_id = own_row["id"]
        cur.execute("DELETE FROM public.pending_photos WHERE id = %s", (deleted_id,))

    next_version = version + 1

    def _commit_memory() -> None:
        _store.record_deleted_row(
            deleted_id,
            form.scope_key,
            next_version=next_version,
            updated_at=now_dt,
        )

    return form.form_id, _commit_memory
