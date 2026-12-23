"""Archive reader; SQLAlchemy optional for separate PostgreSQL archive."""
from .config import DATABASE_URL

engine = None
if DATABASE_URL:
    from sqlalchemy import create_engine

    engine = create_engine(DATABASE_URL, pool_pre_ping=True)


def is_db_available():
    if engine is None:
        return False
    from sqlalchemy import text

    try:
        with engine.connect() as c:
            c.execute(text("SELECT 1"))
        return True
    except Exception:
        return False
