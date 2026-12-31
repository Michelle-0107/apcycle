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
            # Keep the proposed defaults and sequence probes isolated from the team suite.
            with psycopg.connect(dbname="postgres", **params) as db:
                db.execute(f"CREATE DATABASE {name}_proposal TEMPLATE {name}")
            env.update(APCYCLE_DISPOSABLE_DB=name, APP_ENV="development",
                       DATABASE_URL=f"postgresql://fixture:{password}@127.0.0.1:{port}/{name}",
                       SESSION_SECRET=secrets.token_hex(32), SUPABASE_URL="https://fixture.invalid",
                       CORS_ORIGINS="http://localhost:5173")
            return subprocess.call([sys.executable, "-B", "-m", "pytest", "-q", "--tb=short",
                                    "-p", "no:cacheprovider", "tests"], cwd=backend, env=env)
        finally:
            run("pg_ctl", "-m", "fast", "-w", "stop")


if __name__ == "__main__":
    raise SystemExit(main())
