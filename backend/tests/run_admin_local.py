"""Run backend pytest against a fresh local PostgreSQL installation, never an existing DB."""
from pathlib import Path
import os
import secrets
import socket
import subprocess
import sys
import tempfile
from uuid import uuid4

import psycopg


AUTH = """
CREATE ROLE anon;
CREATE ROLE service_role NOLOGIN;
CREATE ROLE authenticated;
CREATE SCHEMA auth;
CREATE TABLE auth.users (
    id uuid primary key, email text, email_confirmed_at timestamptz,
    instance_id uuid, aud text, role text, encrypted_password text, updated_at timestamptz,
    raw_user_meta_data jsonb, raw_app_meta_data jsonb, created_at timestamptz default now()
);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS
    $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT current_user::text $$;
"""


def main():
    backend = Path(__file__).resolve().parents[1]
    schema = backend.parent / "docs/sql/apcycle_supabase_schema.sql"
    pg = Path(os.getenv("APCYCLE_PG_BIN", "C:/Program Files/PostgreSQL/17/bin"))
    env = {k: v for k, v in os.environ.items() if k.upper() in {
        "SYSTEMROOT", "TEMP", "TMP", "PATH", "WINDIR", "USERPROFILE", "LOCALAPPDATA", "HOME"}}
    with tempfile.TemporaryDirectory(prefix="apcycle-test-") as folder:
        root = Path(folder)
        password = secrets.token_hex(24)
        pw = root / "initpw"
        pw.write_text(password + "\n", encoding="ascii")

        def run(tool, *args):
            subprocess.run([pg / (tool + (".exe" if os.name == "nt" else "")), "-D", root / "data", *args], env=env,
                           check=True, stdout=subprocess.DEVNULL)

        run("initdb", "-U", "fixture", "--auth=scram-sha-256", "--pwfile=" + str(pw),
            "--no-locale", "-E", "UTF8", "--no-sync")
        pw.unlink()
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        run("pg_ctl", "-l", root / "postgres.log", "-o", f"-h 127.0.0.1 -p {port}", "-w", "start")
        try:
            name = "admin_test_" + uuid4().hex
            params = dict(host="127.0.0.1", hostaddr="127.0.0.1", port=port, user="fixture",
                          password=password, sslmode="disable", autocommit=True)
            with psycopg.connect(dbname="postgres", **params) as db:
                if Path(db.execute("SHOW data_directory").fetchone()[0]).resolve() != (root / "data").resolve():
                    raise RuntimeError("Temporary cluster mismatch")
                db.execute("CREATE DATABASE " + name)
            with psycopg.connect(dbname=name, **params) as db:
                db.execute(AUTH)
                db.execute(schema.read_text(encoding="utf-8-sig"))
            # Cross-role tests commit through independent connections. Give them a fresh clone.
            integration_db = "admin_test_" + uuid4().hex
            with psycopg.connect(dbname="postgres", **params) as db:
                db.execute(f"CREATE DATABASE {name}_proposal TEMPLATE {name}")
                db.execute(f"CREATE DATABASE {name}_shared TEMPLATE {name}")
                db.execute(f"CREATE DATABASE {integration_db} TEMPLATE {name}")
            # Explicit overrides prevent backend/.env from enabling external effects.
            env.update(APCYCLE_DISPOSABLE_DB=name, APP_ENV="development",
                       ENABLE_VIRTUAL_CLOCK="true", FRONTEND_URL="http://localhost:5173",
                       SUPABASE_SERVICE_ROLE_KEY="", SUPABASE_ANON_KEY="", ADMIN_PASSKEY="",
                       R2_ENDPOINT="", R2_BUCKET="fixture", R2_ACCESS_KEY_ID="", R2_SECRET_ACCESS_KEY="",
                       R2_PUBLIC_URL="https://assets.apcycle.tech", RESEND_API_KEY="", EMAIL_FROM="",
                       COOKIE_SECURE="false", COOKIE_DOMAIN="",
                       DATABASE_URL=f"postgresql://fixture:{password}@127.0.0.1:{port}/{name}",
                       SESSION_SECRET=secrets.token_hex(32), SUPABASE_URL="https://fixture.invalid",
                       CORS_ORIGINS="http://localhost:5173")
            pytest = [sys.executable, "-B", "-m", "pytest", "-q", "--tb=short",
                      "--disable-warnings", "-p", "no:cacheprovider"]
            admin = sorted(str(p.relative_to(backend)) for p in (backend / "tests").glob("test_admin*.py"))
            integration = str(Path("tests") / "test_admin_campus_integration.py")
            admin.remove(integration)
            result = subprocess.call(pytest + admin, cwd=backend, env=env)
            integration_env = dict(env, APCYCLE_DISPOSABLE_DB=integration_db,
                                   DATABASE_URL=env["DATABASE_URL"].rsplit("/", 1)[0] + "/" + integration_db)
            cross_role = subprocess.call(pytest + [integration], cwd=backend, env=integration_env)
            # Admin tests commit isolated records and advance sequences. Never reuse them for Shared.
            env["DATABASE_URL"] += "_shared"
            env.pop("APCYCLE_DISPOSABLE_DB")
            shared = subprocess.call(pytest + ["tests", "--ignore-glob=*test_admin*.py", "-k",
                "not live_supabase_auth_gotrue_password_roundtrip and not live_r2_roundtrip"],
                cwd=backend, env=env)
            return result or cross_role or shared
        finally:
            run("pg_ctl", "-m", "fast", "-w", "stop")


if __name__ == "__main__":
    raise SystemExit(main())
