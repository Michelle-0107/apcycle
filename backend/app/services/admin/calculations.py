"""Exact arithmetic for pre-verified report rows, independent of SQL and HTTP."""
from decimal import Decimal, ROUND_HALF_UP


def hundredths(value: str | Decimal | int) -> int:
    if type(value) not in (str, Decimal, int):
        raise TypeError("Use decimal strings, Decimal or integers")
    number = Decimal(value)
    if not number.is_finite() or number < 0:
        raise ValueError("Expected finite nonnegative amount")
    return int((number * 100).to_integral_value(rounding=ROUND_HALF_UP))


def points(weight: str, rate: int) -> int:
    if type(rate) is not int or rate < 1:
        raise ValueError("Invalid rate")
    return max(1, (hundredths(weight) * rate + 50) // 100)


def co2_hundredths(weight_units: int) -> int:
    return (weight_units * 139 + 50) // 100


def impact(rows, confirmed_batches):
    total = count = hazardous = 0
    materials = [0] * 5
    for status, batch, weight, hazard, parts in rows:
        if status == "RECYCLED":
            if batch not in confirmed_batches:
                continue
            units = list(map(hundredths, parts))
            if len(units) != 5 or sum(units) != hundredths(weight):
                raise ValueError("Invalid material totals")
            materials = [a + b for a, b in zip(materials, units)]
        elif status != "REUSED":
            continue
        total += hundredths(weight)
        count += 1
        hazardous += int(hazard)
    return count, total, co2_hundredths(total), hazardous, materials
