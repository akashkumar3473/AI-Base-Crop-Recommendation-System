"""Durable accounts and the existing shared ESP32 sensor feed."""

from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4

from sqlalchemy import (
    BigInteger, Boolean, Column, DateTime, Float, Integer, MetaData, String, Table,
    URL, create_engine, false, func, inspect, make_url, or_, select,
)
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert


INSTANCE_DIR = Path(__file__).resolve().parent / "instance"
SENSOR_FIELDS = ("nitrogen", "phosphorus", "potassium", "ph", "moisture", "ec", "temperature")
metadata = MetaData()

users = Table(
    "bhoomi_users", metadata,
    Column("id", String(32), primary_key=True),
    Column("email", String(320), unique=True, nullable=False),
    Column("password_hash", String, nullable=False),
    Column("name", String(200), nullable=False),
    Column("city", String(200), nullable=False),
    Column("phone", String(50), nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False),
    Column("blocked", Boolean, nullable=False, server_default=false()),
    Column("account_version", Integer, nullable=False, server_default="0"),
)

readings = Table(
    "bhoomi_sensor_readings", metadata,
    Column("id", BigInteger().with_variant(Integer, "sqlite"), primary_key=True),
    Column("recorded_at", DateTime(timezone=True), nullable=False),
    *(Column(field, Float) for field in SENSOR_FIELDS),
)


def _make_engine(database_url):
    if not database_url:
        INSTANCE_DIR.mkdir(mode=0o700, parents=True, exist_ok=True)
        url = URL.create("sqlite", database=str(INSTANCE_DIR / "bhoomisense.sqlite3"))
    else:
        url = make_url(database_url)
    if url.drivername in ("postgres", "postgresql", "postgresql+psycopg"):
        url = url.set(drivername="postgresql+psycopg")
        return create_engine(
            url, hide_parameters=True, pool_pre_ping=True,
            connect_args={"connect_timeout": 10, "prepare_threshold": None},
        )
    if url.drivername == "sqlite":
        return create_engine(url, hide_parameters=True, connect_args={"timeout": 5})
    raise ValueError("DATABASE_URL must use PostgreSQL or SQLite.")


class Database:
    def __init__(self, database_url=None):
        self.engine = _make_engine(database_url)
        self.postgres = self.engine.dialect.name == "postgresql"
        # Serialize concurrent workers checking/creating an empty schema.
        with self._locked_transaction() as connection:
            metadata.create_all(connection)
            # create_all leaves existing tables untouched. Keep existing logins at version 0.
            columns = {c["name"] for c in inspect(connection).get_columns(users.name)}
            if "blocked" not in columns:
                connection.exec_driver_sql(
                    "ALTER TABLE bhoomi_users ADD COLUMN blocked BOOLEAN NOT NULL DEFAULT FALSE"
                )
            if "account_version" not in columns:
                connection.exec_driver_sql(
                    "ALTER TABLE bhoomi_users ADD COLUMN account_version INTEGER NOT NULL DEFAULT 0"
                )

    @contextmanager
    def _locked_transaction(self):
        # A row lock on the last reading would miss simultaneous first inserts.
        # Lock the feed before reading it, across processes, until commit/rollback.
        with self.engine.begin() as connection:
            if self.postgres:
                connection.exec_driver_sql("SELECT pg_advisory_xact_lock(64023817)")
            else:
                connection.exec_driver_sql("BEGIN IMMEDIATE")
            yield connection

    def create_user(self, *, email, password_hash, name, city, phone):
        user_id = uuid4().hex
        insert = pg_insert if self.postgres else sqlite_insert
        statement = insert(users).values(
            id=user_id, email=email, password_hash=password_hash, name=name,
            city=city, phone=phone, created_at=datetime.now(timezone.utc),
        ).on_conflict_do_nothing(index_elements=[users.c.email]).returning(users.c.id)
        with self.engine.begin() as connection:
            # The PostgreSQL driver may report an unknown rowcount for INSERT.
            if connection.execute(statement).scalar_one_or_none() is None:
                return None
        return {"id": user_id, "email": email, "name": name, "city": city}

    def login_record(self, email):
        statement = select(
            users.c.id, users.c.email, users.c.name, users.c.city, users.c.password_hash,
            users.c.blocked, users.c.account_version,
        ).where(users.c.email == email)
        with self.engine.connect() as connection:
            return connection.execute(statement).mappings().one_or_none()

    def password_for(self, user_id):
        with self.engine.connect() as connection:
            return connection.scalar(select(users.c.password_hash).where(
                users.c.id == user_id, users.c.blocked.is_(False),
            ))

    def profile(self, user_id, version):
        statement = select(users.c.email, users.c.name, users.c.city).where(
            users.c.id == user_id, users.c.blocked.is_(False), users.c.account_version == version,
        )
        with self.engine.connect() as connection:
            row = connection.execute(statement).mappings().one_or_none()
            return dict(row) if row else None

    def manage_user(self, owner_id, target_id, action, version):
        """Apply one change only if the account still matches the owner's view."""
        if action == "delete":
            command = users.delete()
        elif action in ("block", "unblock"):
            block = action == "block"
            command = users.update().where(users.c.blocked.is_(not block)).values(
                blocked=block, account_version=users.c.account_version + 1,
            )
        else:
            raise ValueError("Unknown account action")
        command = command.where(
            users.c.id == target_id, users.c.id != owner_id, users.c.account_version == version,
        ).returning(users.c.id)
        with self.engine.begin() as connection:
            if connection.scalar(command) is not None:
                return "ok"
            found = connection.scalar(select(users.c.id).where(users.c.id == target_id))
            return "conflict" if found else "missing"

    def registrations(self, page, include_phones, *, search="", dashboard=False):
        """Both read-only views use an explicit field list. Pages start at zero here."""
        size = 20 if dashboard else 50
        columns = [users.c.id, users.c.name, users.c.email, users.c.city, users.c.created_at]
        if include_phones:
            columns.append(users.c.phone)
        summary = [func.count().label("total")]
        if dashboard:
            columns.extend([users.c.blocked, users.c.account_version.label("version")])
            since = datetime.now(timezone.utc) - timedelta(days=7)
            summary.extend([
                func.count().filter(users.c.created_at >= since).label("recent"),
                func.count(func.distinct(func.lower(users.c.city))).label("cities"),
            ])
        statement = select(*columns)
        if search:
            condition = or_(*(col.icontains(search, autoescape=True) for col in (
                users.c.name, users.c.email, users.c.city, users.c.phone,
            )))
            statement = statement.where(condition)
            summary.append(func.count().filter(condition).label("matched"))
        statement = statement.order_by(users.c.created_at.desc(), users.c.id.desc())
        with self.engine.connect() as connection:
            stats = dict(connection.execute(select(*summary).select_from(users)).mappings().one())
            rows = connection.execute(statement.limit(size).offset(page * size)).mappings().all()
        if dashboard:
            stats.setdefault("matched", stats["total"])
            stats["page_size"] = size
        records = []
        for row in rows:
            created = row["created_at"]
            if created.tzinfo is None:
                created = created.replace(tzinfo=timezone.utc)
            records.append({
                **row, "phone": row.get("phone"),
                "created_at": created.astimezone(timezone.utc).isoformat(),
            })
        return {**stats, "users": records}

    def record_sensors(self, updates):
        with self._locked_transaction() as connection:
            previous = connection.execute(
                select(readings).order_by(readings.c.id.desc()).limit(1)
            ).mappings().first()
            values = {key: previous[key] for key in SENSOR_FIELDS} if previous else {}
            values.update(updates)
            connection.execute(readings.insert().values(recorded_at=datetime.now(timezone.utc), **values))

    def sensor_data(self, limit=50):
        with self.engine.connect() as connection:
            rows = connection.execute(
                select(readings).order_by(readings.c.id.desc()).limit(limit)
            ).mappings().all()
        latest = dict.fromkeys(SENSOR_FIELDS, "N/A")
        history = []
        for row in reversed(rows):
            timestamp = row["recorded_at"]
            if timestamp.tzinfo is None:  # SQLite stores the UTC value without an offset.
                timestamp = timestamp.replace(tzinfo=timezone.utc)
            latest = {key: "N/A" if row[key] is None else row[key] for key in SENSOR_FIELDS}
            history.append({
                **latest,
                "time": timestamp.astimezone().strftime("%H:%M:%S"),
                "timestamp": timestamp.astimezone(timezone.utc).isoformat(),
            })
        return latest, history
