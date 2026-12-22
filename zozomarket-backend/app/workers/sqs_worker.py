"""Amazon SQS Event Worker.

Continuously long-polls each configured workspace's SES SQS queue for Open, Click,
Delivery, and Bounce events and updates individual recipient records in real time,
strictly isolated per workspace.
"""

import argparse
import asyncio
import contextlib
import logging

from sqlalchemy import select

from app.core import database
from app.core.config import settings
from app.core.tenancy import workspace_scope
from app.models.account import Workspace
from app.services import sqs_event_service
from app.services.aws_credentials import (
    credentials_from_workspace,
    set_aws_credentials_cache,
)

logger = logging.getLogger(__name__)


async def _poll_all_workspaces(*, max_messages: int, wait_seconds: int) -> dict:
    total_processed = 0
    total_errors = 0
    events: list[dict] = []

    async with database.SessionLocal() as session:
        rows = (
            await session.scalars(
                select(Workspace).where(
                    Workspace.aws_access_key_id.is_not(None),
                    Workspace.aws_secret_access_key.is_not(None),
                    Workspace.sqs_queue_url.is_not(None),
                )
            )
        ).all()

    for ws in rows:
        creds = credentials_from_workspace(ws)
        if creds is None or not creds.sqs_queue_url:
            continue
        set_aws_credentials_cache(creds, ws.id)
        try:
            async with database.SessionLocal() as ws_session:
                with workspace_scope(ws.id):
                    result = await sqs_event_service.poll_and_process_sqs(
                        ws_session,
                        queue_url=creds.sqs_queue_url,
                        creds=creds,
                        max_messages=max_messages,
                        wait_seconds=wait_seconds,
                    )
                    total_processed += int(result.get("processed", 0))
                    total_errors += int(result.get("errors", 0))
                    if result.get("events"):
                        events.extend(result["events"])
        except Exception:
            total_errors += 1
            logger.exception("SQS worker poll failed for workspace %s", ws.id)

    return {"processed": total_processed, "errors": total_errors, "events": events}


async def _sqs_loop(interval: float, wait_seconds: int, max_messages: int) -> None:
    logger.info("SQS event worker loop started (multi-workspace mode)")
    while True:
        processed = 0
        try:
            result = await _poll_all_workspaces(
                max_messages=max_messages,
                wait_seconds=wait_seconds,
            )
            processed = int(result.get("processed", 0))
            if processed > 0:
                logger.info(
                    "SQS worker processed %d event(s): %s",
                    processed,
                    result.get("events"),
                )
        except Exception:
            logger.exception("SQS worker poll iteration failed")

        if processed > 0:
            # Drain backlogs immediately without waiting for the idle interval.
            await asyncio.sleep(0)
        else:
            await asyncio.sleep(interval)


class SqsWorker:
    def __init__(self) -> None:
        self._task: asyncio.Task | None = None

    def start(self) -> None:
        if self._task is None and settings.SQS_WORKER_ENABLED:
            self._task = asyncio.create_task(
                _sqs_loop(
                    interval=settings.SQS_POLL_INTERVAL_SECONDS,
                    wait_seconds=settings.SQS_WAIT_TIME_SECONDS,
                    max_messages=settings.SQS_MAX_MESSAGES,
                )
            )
            logger.info("SQS Worker background task started")

    async def stop(self) -> None:
        if self._task is not None:
            self._task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._task
            self._task = None
            logger.info("SQS Worker stopped")


async def run_once() -> dict:
    return await _poll_all_workspaces(
        max_messages=settings.SQS_MAX_MESSAGES,
        wait_seconds=2,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="SQS SES Event Worker")
    parser.add_argument("--once", action="store_true", help="Poll once and exit")
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")

    if args.once:
        print("Polling SQS once...")
        res = asyncio.run(run_once())
        print(f"Result: {res}")
    else:
        print("Starting SQS worker daemon...")
        asyncio.run(
            _sqs_loop(
                interval=settings.SQS_POLL_INTERVAL_SECONDS,
                wait_seconds=settings.SQS_WAIT_TIME_SECONDS,
                max_messages=settings.SQS_MAX_MESSAGES,
            )
        )


if __name__ == "__main__":
    main()
