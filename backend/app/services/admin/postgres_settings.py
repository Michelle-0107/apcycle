"""E02: serialize the settings document and its authorized recycler directory."""
from psycopg import sql

from app.services.admin.settings import SCALARS, TECH, ECO, settings_conflict


# Only these fields can be written. Venue and CO2 remain database-owned.
FIELDS = (*SCALARS.values(), *TECH, *ECO.values(), "version", "updated_by_admin_id", "updated_at")
UPDATE = sql.SQL("UPDATE public.system_settings SET {} WHERE id=%s AND version=%s RETURNING *").format(
    sql.SQL(", ").join(sql.SQL("{}=%s").format(sql.Identifier(field)) for field in FIELDS)
)


def lock_settings(db):
    # All directory changes take the same singleton lock before reading any recyclers.
    row = db.execute("SELECT * FROM public.system_settings WHERE singleton_guard FOR UPDATE").fetchone()
    if row is None:
        raise RuntimeError("System settings have not been initialized")
    return row


def persist_settings(db, current, changes):
    params = [changes[field] for field in FIELDS]
    row = db.execute(UPDATE, [*params, current["id"], current["version"]]).fetchone()
    if not row or row["version"] != current["version"] + 1:
        raise settings_conflict()
    current.update(row)


class RecyclerDirectory:
    def __init__(self, db):
        self.db = db
        db.execute("SELECT * FROM public.authorized_recyclers ORDER BY recycler_code")
        self.rows = {row["recycler_code"]: row for row in db}

    def matching(self):
        return list(self.rows.items())

    def get(self, code):
        return self.rows.get(code)

    def save(self, code, row):
        if code in self.rows:
            result = self.db.execute("""
                UPDATE public.authorized_recyclers
                SET name=%(name)s, registration_contact_info=%(registration_contact_info)s,
                    is_active=%(is_active)s, deactivated_at=%(deactivated_at)s, updated_at=%(updated_at)s
                WHERE id=%(id)s AND recycler_code=%(recycler_code)s RETURNING *
            """, row)
        else:
            result = self.db.execute("""
                INSERT INTO public.authorized_recyclers
                    (id,recycler_code,name,registration_contact_info,is_active,deactivated_at,created_at,updated_at)
                VALUES (%(id)s,%(recycler_code)s,%(name)s,%(registration_contact_info)s,
                        %(is_active)s,%(deactivated_at)s,%(created_at)s,%(updated_at)s)
                ON CONFLICT (recycler_code) DO NOTHING RETURNING *
            """, row)
        saved = result.fetchone()
        if not saved:
            raise settings_conflict()
        self.rows[code] = saved
