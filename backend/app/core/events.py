import asyncio
from collections.abc import AsyncIterator
import json
import threading
from typing import Literal

RealtimeTopic = Literal["dashboard", "guest", "pending-photo"]


class EventBroker:
    """Thread-safe in-process SSE invalidation broker (safe to publish from sync FastAPI routes)."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._subscribers: dict[tuple[str, str | None], set[tuple[asyncio.AbstractEventLoop, asyncio.Queue[str]]]] = {}

    def publish(self, topic: RealtimeTopic, form_id: str | None = None) -> int:
        key = (topic, form_id if topic == "pending-photo" else None)
        payload = json.dumps({"topic": topic, **({"formId": form_id} if form_id else {})})
        with self._lock:
            targets = list(self._subscribers.get(key, ()))
        delivered = 0
        for loop, queue in targets:
            if loop.is_closed():
                continue
            try:
                loop.call_soon_threadsafe(self._enqueue_drop_oldest, queue, payload)
                delivered += 1
            except RuntimeError:
                continue
        return delivered

    @staticmethod
    def _enqueue_drop_oldest(queue: asyncio.Queue[str], payload: str) -> None:
        if queue.full():
            try:
                queue.get_nowait()
            except asyncio.QueueEmpty:
                pass
        try:
            queue.put_nowait(payload)
        except asyncio.QueueFull:
            pass

    async def subscribe(
        self,
        topic: RealtimeTopic,
        form_id: str | None = None,
        *,
        heartbeat_seconds: float = 20.0,
    ) -> AsyncIterator[str]:
        key = (topic, form_id if topic == "pending-photo" else None)
        loop = asyncio.get_running_loop()
        queue: asyncio.Queue[str] = asyncio.Queue(maxsize=32)
        entry = (loop, queue)
        with self._lock:
            self._subscribers.setdefault(key, set()).add(entry)
        try:
            # Initial comment lets EventSource transition to connected immediately.
            yield ": connected\n\n"
            while True:
                try:
                    data = await asyncio.wait_for(queue.get(), timeout=heartbeat_seconds)
                    yield f"event: invalidate\ndata: {data}\n\n"
                except asyncio.TimeoutError:
                    yield ": ping\n\n"
        finally:
            with self._lock:
                subs = self._subscribers.get(key)
                if subs is not None:
                    subs.discard(entry)
                    if not subs:
                        self._subscribers.pop(key, None)


event_broker = EventBroker()


def publish_invalidation(topic: RealtimeTopic, form_id: str | None = None) -> int:
    return event_broker.publish(topic, form_id=form_id)
