from datetime import datetime, timezone
from zoneinfo import ZoneInfo

MANILA = ZoneInfo("Asia/Manila")


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def to_db(value):
    return value.astimezone(timezone.utc).replace(tzinfo=None)


def show(value):
    if value is None:
        return None
    return value.replace(tzinfo=timezone.utc).astimezone(MANILA).isoformat()


def local_date(value):
    return value.replace(tzinfo=timezone.utc).astimezone(MANILA).date()
