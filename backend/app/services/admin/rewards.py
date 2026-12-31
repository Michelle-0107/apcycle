"""Versioned catalog writes. Always run inside the store transaction."""
from app.schemas.admin import MAX_INT, CatalogReward
from uuid import uuid4

from app.services.admin.errors import ApiError
from app.services.admin.reassignment import resolve
from app.services.admin.storage import UnitOfWork


def next_version(current, expected):
    if current["version"] != expected or expected == MAX_INT:
        raise ApiError(409, "Catalog entry changed or version exhausted.")
    return expected + 1


def save_reward(tx: UnitOfWork, actor: str, reward: CatalogReward):
    if reward.id:
        key, previous = resolve(tx.rewards, reward.id, "reward_code")
        row = {**previous, "version": next_version(previous, reward.version)}
        event = "REWARD_UPDATED"
    else:
        if reward.version != 0:
            raise ApiError(409, "New rewards require version zero.")
        key, previous = str(uuid4()), {}
        row = dict(id=key, reward_code=tx.allocate_reward_code(), version=1,
                   created_by_admin_id=actor, created_at=tx.instant)
        event = "REWARD_CREATED"
    row.update(name=reward.name, category=reward.category,
               points_cost=reward.cost, stock_quantity=reward.stock, valid_days=reward.validityDays,
               is_active=reward.isActive, updated_at=tx.instant)
    tx.rewards.save(key, row)
    tx.record(dict(event_type=event, actor_account_id=actor, actor_role="ADMIN",
                   target_entity_type="REWARD", target_entity_id=key,
                   target_record_code=row["reward_code"], before_data=previous, after_data=row))
