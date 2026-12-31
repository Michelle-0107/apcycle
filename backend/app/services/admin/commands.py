"""Admin use cases. One instance per host with injected storage and integrations."""
from dataclasses import dataclass
from typing import Protocol
from app.schemas.admin import (Profile, DeleteReward, Assign, Resend, Ban, Unsuspend,
                               ResetStake, Deactivate)
from app.services.admin.errors import ApiError
from app.services.admin.storage import UnitOfWork, Clock, ImageStore
from app.services.admin.passkeys import Verifier
from app.services.admin.recycling import confirm_batch
from app.services.admin.invitations import invite, resend
from app.services.admin.lifecycle import change_status
from app.services.admin.moderation import moderate
from app.services.admin.settings import save_settings
from app.services.admin.schedule import advance_week, decide
from app.services.admin.reassignment import reassign, resolve
from app.services.admin.dashboard import admin_dashboard
from app.services.admin.report_exports import create_export, list_exports
from app.services.admin.notifications import mark_read
from app.services.admin.rewards import next_version, save_reward


def command_key(repo, value, field):
    if repo.get(value) is None and repo.exists(**{field: value}):
        return resolve(repo, value, field)[0]
    return value


def require_admin(tx: UnitOfWork, actor: str):
    admin = tx.accounts.get(actor)
    if not admin or admin["role"] != "ADMIN" or admin["status"] != "ACTIVE":
        raise ApiError(403, "Active admin required")
    return str(admin.get("id", actor))


def delete_reward(tx: UnitOfWork, actor: str, body: DeleteReward):
    require_admin(tx, actor)
    body = body.model_copy(update={"id": command_key(tx.rewards, body.id, "reward_code")})
    reward = tx.rewards.get(body.id)
    if not reward:
        raise ApiError(400, "Unknown reward")
    updated = {**reward, "is_active": False, "version": next_version(reward, body.expectedVersion),
               "updated_at": tx.instant}
    tx.rewards.save(body.id, updated)
    tx.record(dict(event_type="REWARD_DEACTIVATED", actor_account_id=actor,
                   actor_role="ADMIN", target_entity_type="REWARD",
                   target_entity_id=body.id,
                   target_record_code=reward["reward_code"], before_data=reward, after_data=updated))


def update_profile(tx: UnitOfWork, actor: str, body: Profile):
    require_admin(tx, actor)
    body = body.model_copy(update={"id": command_key(tx.accounts, body.id, "account_code")})
    target = tx.accounts.get(body.id)
    if not target:
        raise ApiError(400, "Unknown account")
    if target["status"] not in {"ACTIVE", "SUSPENDED"}:
        raise ApiError(409, "Account ineligible")
    old = target["full_name"]
    if old == body.name:
        return
    if old != body.expectedName:
        raise ApiError(409, "Name changed")
    tx.accounts.save(body.id, {**target, "full_name": body.name, "updated_at": tx.instant})
    tx.record(dict(event_type="ADMIN_PROFILE_UPDATED", actor_account_id=actor,
                   actor_role="ADMIN", target_entity_type="ACCOUNT",
                   target_entity_id=body.id,
                   target_record_code=target["account_code"], before_data={"full_name": old},
                   after_data={"full_name": body.name}))


class AdminStore(Protocol):
    """Transaction boundaries shared by CommandStore and the offline MemoryStore."""
    def run(self, operation, clock, *, prepare=None): ...
    def read(self, operation, clock): ...
    def run_invite(self, operation, clock, actor): ...
    def run_account(self, operation, clock, actor): ...
    def run_export(self, operation, clock): ...


@dataclass(frozen=True)
class AdminService:
    store: AdminStore
    clock: Clock | None
    images: ImageStore | None = None
    verify_passkey: Verifier | None = None
    require_submission_seal: bool = False

    def profile(self, body, actor):
        self.store.run(lambda tx: update_profile(tx, actor, body), self.clock)

    def save_catalog_reward(self, body, actor):
        def command(tx):
            require_admin(tx, actor)
            save_reward(tx, actor, body.reward)
        self.store.run(command, self.clock)

    def deactivate_reward(self, body, actor):
        self.store.run(lambda tx: delete_reward(tx, actor, body), self.clock)

    def read_notifications(self, actor, target):
        self.store.run(lambda tx: mark_read(tx, actor, target), self.clock)

    def create_report(self, body, actor):
        def command(tx):
            require_admin(tx, actor)
            return create_export(tx, actor, body)
        return self.store.run_export(command, self.clock)

    def report_history(self, actor):
        def query(tx):
            require_admin(tx, actor)
            return list_exports(tx)
        return self.store.read(query, self.clock)

    def settings(self, body, actor):
        def command(tx):
            require_admin(tx, actor)
            save_settings(tx, actor, body.settings)
        self.store.run(command, self.clock)

    def admin_reassign(self, body, actor):
        def command(tx):
            require_admin(tx, actor)
            reassign(tx.reassignment_scope(body), actor, body)
        self.store.run(command, self.clock)

    def admin_confirm(self, body, actor):
        def command(tx):
            require_admin(tx, actor)
            confirm_batch(tx.confirmation_scope(body.id), actor, body, self.images,
                          require_submission_seal=self.require_submission_seal)
        self.store.run(command, self.clock)

    def schedule(self, body, actor):
        def tick(tx):
            require_admin(tx, actor)
            tx = tx.schedule_scope(body)
            slot = tx.roster.get(command_key(tx.roster, body.id, "slot_code"))
            if not slot:
                raise ApiError(400, "Unknown booth slot.")
            advance_week(tx, slot["weekly_roster_id"])

        def command(tx):
            require_admin(tx, actor)
            tx = tx.schedule_scope(body)
            ids = {"id": command_key(tx.roster, body.id, "slot_code")}
            if isinstance(body, Assign):
                ids["collectorId"] = command_key(tx.accounts, body.collectorId, "account_code")
            decide(tx, actor, body.model_copy(update=ids))

        # Time-driven decisions survive a stale or rejected manual action.
        self.store.run(command, self.clock, prepare=tick)

    def account_action(self, body, actor):
        def command(tx):
            actor_id = require_admin(tx, actor)
            tx = tx.account_scope(body)
            target = body.model_copy(update={"id": command_key(tx.accounts, body.id, "account_code")})
            if isinstance(body, Resend):
                return resend(tx, actor_id, target)
            if isinstance(body, (Ban, Unsuspend, ResetStake)):
                return moderate(tx, actor_id, target, self.verify_passkey)
            change_status(tx, actor_id, target, self.verify_passkey)
        return self.store.run_account(command, self.clock, actor if isinstance(body, (Ban, Deactivate)) else None)

    def invite_staff(self, body, actor):
        def command(tx):
            actor_id = require_admin(tx, actor)
            return invite(tx.invitation_scope(), actor_id, body, self.verify_passkey)
        return self.store.run_invite(command, self.clock, actor if body.role == 'ADMIN' else None)

    def dashboard(self, actor):
        def query(tx):
            actor_id = require_admin(tx, actor)
            return tx.dashboard_scope(actor_id), actor_id
        snapshot, actor_id = self.store.read(query, self.clock)
        return admin_dashboard(snapshot, actor_id, self.images)
