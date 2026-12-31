"""Opt-in Admin dashboard SSE bridge. One session-level LISTEN connection per app."""
from contextlib import asynccontextmanager
import logging

import anyio
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
import psycopg

from app.services.admin.errors import ApiError, ErrorBody
from app.services.admin.commands import require_admin

LOG = logging.getLogger(__name__)
CHANNEL = "apcycle_dashboard"
INVALIDATE = "event: invalidate\ndata: {}\n\n"


class DashboardFeed:
    """Share wakeups, never payloads. A slow consumer only needs the latest snapshot."""
    def __init__(self, connect):
        self.connect = connect
        self.changed = anyio.Event()
        self.epoch = None

    def wake(self):
        previous, self.changed = self.changed, anyio.Event()
        previous.set()

    def open(self):
        conn = self.connect()
        try:
            conn.autocommit = True
            conn.execute("LISTEN apcycle_dashboard")
            return conn
        except Exception:
            conn.close()
            raise

    @staticmethod
    def poll(conn):
        notices = list(conn.notifies(timeout=0.5, stop_after=1))
        return any(n.channel == CHANNEL and n.payload == "invalidate" for n in notices)

    async def run(self, *, task_status=anyio.TASK_STATUS_IGNORED):
        starting = True
        while True:
            conn = None
            try:
                conn = await anyio.to_thread.run_sync(self.open)
                self.epoch = object()
                if starting:
                    task_status.started()
                    starting = False
                while True:
                    if await anyio.to_thread.run_sync(self.poll, conn):
                        self.wake()
            except psycopg.Error:
                LOG.warning("Dashboard listener unavailable. Retrying.")
                if starting:
                    task_status.started()
                    starting = False
            finally:
                self.epoch = None
                self.wake()
                if conn is not None:
                    with anyio.CancelScope(shield=True):
                        await anyio.to_thread.run_sync(conn.close)
            await anyio.sleep(1)


def dashboard_events(store, listen_connect, *, heartbeat=15):
    """Mount only in the standalone Admin app. Shared deployments own the topic dispatcher."""
    from app.core.auth import session_actor
    if heartbeat <= 0:
        raise ValueError("Positive heartbeat interval required")

    @asynccontextmanager
    async def lifespan(app):
        feed = DashboardFeed(listen_connect)
        app.state.dashboard_feed = feed
        async with anyio.create_task_group() as group:
            await group.start(feed.run)
            try:
                yield
            finally:
                group.cancel_scope.cancel()

    router = APIRouter(lifespan=lifespan)

    def authorize(request):
        actor = session_actor(request)
        return store.read(lambda tx: require_admin(tx, actor), None)

    @router.get("/api/v3/events", response_class=StreamingResponse,
                responses={200: {"content":{"text/event-stream":{}}},
                           **{s:{"model":ErrorBody} for s in (403,422,502)}})
    async def events(request: Request):
        origins = request.headers.getlist("origin")
        if origins and (len(origins)!=1 or origins[0] not in request.app.state.origins):
            raise HTTPException(403, "Untrusted origin")
        if request.query_params.multi_items() != [("topic","dashboard")]:
            raise ApiError(422, "Expected dashboard topic.")
        feed = request.app.state.dashboard_feed
        epoch = feed.epoch
        pending = feed.changed
        actor = await anyio.to_thread.run_sync(authorize, request)
        if epoch is None or epoch is not feed.epoch:
            raise ApiError(502, "Dashboard events unavailable.")

        async def stream():
            nonlocal pending
            # EventSource.onopen already reloads the authorized projection.
            yield ": ready\n\n"
            while epoch is feed.epoch:
                with anyio.move_on_after(heartbeat):
                    await pending.wait()
                if epoch is not feed.epoch:
                    return
                dirty = pending.is_set()
                pending = feed.changed
                try:
                    current = await anyio.to_thread.run_sync(authorize, request)
                except (HTTPException, ApiError, psycopg.Error):
                    return
                if current != actor or epoch is not feed.epoch:
                    return
                yield INVALIDATE if dirty else ": heartbeat\n\n"

        return StreamingResponse(stream(), media_type="text/event-stream", headers={
            "Cache-Control":"private, no-store, no-transform", "X-Accel-Buffering":"no"})

    return router
