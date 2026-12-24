"""Durable accounts, personal farm records and the shared ESP32 sensor feed."""

from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4

from sqlalchemy import (
    BigInteger, Boolean, CheckConstraint, Column, DateTime, Float, ForeignKey,
    ForeignKeyConstraint, Index, Integer, JSON, MetaData, String, Table,
    URL, create_engine, event, false, func, inspect, make_url, or_, select,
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

google_identities = Table(
    "bhoomi_google_identities", metadata,
    Column("subject", String(255), primary_key=True),
    Column("user_id", String(32), ForeignKey(users.c.id, ondelete="CASCADE"), nullable=False, unique=True),
)

readings = Table(
    "bhoomi_sensor_readings", metadata,
    Column("id", BigInteger().with_variant(Integer, "sqlite"), primary_key=True),
    Column("recorded_at", DateTime(timezone=True), nullable=False),
    *(Column(field, Float) for field in SENSOR_FIELDS),
)

farms = Table(
    "bhoomi_farms", metadata,
    Column("owner_id", String(32), ForeignKey(users.c.id, ondelete="CASCADE"), primary_key=True),
    Column("id", String(32), primary_key=True),
    Column("name", String(100), nullable=False),
    Column("location", String(200), nullable=False),
    Column("area_hectares", Float, nullable=False),
    Column("irrigation", String(12), nullable=False, server_default="uncertain"),
    *(Column(field, String(80), nullable=False, server_default="")
      for field in ("soil_type", "current_crop", "previous_crop")),
    *(Column(field, Float) for field in ("nitrogen", "phosphorus", "potassium", "ph")),
    Column("soil_test_date", String(10)),
    Column("archived", Boolean, nullable=False, server_default=false()),
    CheckConstraint("area_hectares > 0 AND area_hectares <= 1000000"),
    CheckConstraint("irrigation IN ('available', 'unavailable', 'uncertain')"),
    CheckConstraint("ph BETWEEN 0 AND 14"),
    *(CheckConstraint(f"{field} BETWEEN 0 AND 1000") for field in ("nitrogen", "phosphorus", "potassium")),
)
farm_fields = tuple(col for col in farms.c if col.name != "owner_id")

cycles = Table(
    "bhoomi_crop_cycles", metadata,
    Column("owner_id", String(32), primary_key=True),
    Column("id", String(32), primary_key=True),
    Column("farm_id", String(32), nullable=False),
    Column("crop", String(80), nullable=False),
    Column("variety", String(80), nullable=False),
    Column("area_hectares", Float, nullable=False),
    Column("irrigation", String(12), nullable=False),
    Column("sown", String(10), nullable=False),
    Column("days", Integer, nullable=False),
    Column("finished", String(10)),
    ForeignKeyConstraint(["owner_id", "farm_id"], [farms.c.owner_id, farms.c.id], ondelete="CASCADE"),
    CheckConstraint("days BETWEEN 7 AND 3650 AND area_hectares > 0"),
)
Index("uq_open_crop", cycles.c.owner_id, cycles.c.farm_id, cycles.c.crop, cycles.c.sown,
      unique=True, sqlite_where=cycles.c.finished.is_(None), postgresql_where=cycles.c.finished.is_(None))


def cycle_entries(name, *fields):
    return Table(
        name, metadata,
        Column("owner_id", String(32), primary_key=True),
        Column("cycle_id", String(32), primary_key=True),
        Column("id", String(32), primary_key=True),
        Column("day", String(10), nullable=False),
        *fields,
        ForeignKeyConstraint(["owner_id", "cycle_id"], [cycles.c.owner_id, cycles.c.id], ondelete="CASCADE"),
    )


farm_tasks = cycle_entries(
    "bhoomi_farm_tasks", Column("kind", String(32), nullable=False),
    Column("title", String(160), nullable=False), Column("done", String(10)),
)
growth = cycle_entries(
    "bhoomi_growth", Column("stage", String(32), nullable=False), Column("note", String(500), nullable=False),
)

recommendations = Table(
    "bhoomi_recommendations", metadata,
    Column("id", String(32), primary_key=True),
    Column("owner_id", String(32), ForeignKey(users.c.id, ondelete="CASCADE"), nullable=False),
    Column("farm_id", String(32)),
    Column("farm_name", String(100)),
    Column("created_at", DateTime(timezone=True), nullable=False),
    Column("inputs", JSON, nullable=False),
    Column("result", JSON, nullable=False),
    # Enforce ownership even if a caller someday bypasses the application check.
    ForeignKeyConstraint(["owner_id", "farm_id"], [farms.c.owner_id, farms.c.id], ondelete="CASCADE"),
    Index("ix_recommendations_owner_date", "owner_id", "created_at", "id"),
    Index("ix_recommendations_farm_date", "owner_id", "farm_id", "created_at", "id"),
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
        engine = create_engine(url, hide_parameters=True, connect_args={"timeout": 5})

        @event.listens_for(engine, "connect")
        def enable_foreign_keys(connection, _):
            connection.execute("PRAGMA foreign_keys = ON")

        return engine
    raise ValueError("DATABASE_URL must use PostgreSQL or SQLite.")


class Database:
    def __init__(self, database_url=None):
        self.engine = _make_engine(database_url)
        self.postgres = self.engine.dialect.name == "postgresql"
        # Serialize concurrent workers checking/creating an empty schema.
        with self._locked_transaction() as connection:
            # Hosted databases apply the workspace and Google migrations separately as owner.
            metadata.create_all(connection, tables=[users, readings] if self.postgres else None)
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

    def create_user(self, *, email, password_hash, name, city, phone, google_subject=None):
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
            if google_subject is not None and not self._insert_google_link(connection, user_id, google_subject):
                # A concurrent registration won. Never leave a passwordless orphan.
                connection.rollback()
                return None
        return {"id": user_id, "email": email, "name": name, "city": city}

    def _insert_google_link(self, connection, user_id, subject):
        insert = pg_insert if self.postgres else sqlite_insert
        statement = insert(google_identities).values(
            user_id=user_id, subject=subject,
        ).on_conflict_do_nothing().returning(google_identities.c.user_id)
        return connection.scalar(statement) is not None

    def link_google_account(self, user_id, version, subject):
        # Recheck moderation after the password check and hold the row until commit.
        with self.engine.begin() as connection:
            if not self.postgres:
                connection.exec_driver_sql("BEGIN IMMEDIATE")
            active = connection.scalar(select(users.c.id).where(
                users.c.id == user_id, users.c.account_version == version, users.c.blocked.is_(False),
            ).with_for_update(read=True))
            return bool(active) and self._insert_google_link(connection, user_id, subject)

    def google_login_record(self, subject, email):
        # The stable Google subject wins even if the email address has changed.
        # An email-only match is a candidate for password confirmation, never a session.
        statement = select(
            users.c.id, users.c.email, users.c.name, users.c.city, users.c.blocked,
            users.c.account_version, google_identities.c.subject.label("google_subject"),
        ).select_from(users.outerjoin(google_identities))
        with self.engine.connect() as connection:
            linked = connection.execute(statement.where(
                google_identities.c.subject == subject,
            )).mappings().one_or_none()
            if linked is not None:
                return linked
            return connection.execute(statement.add_columns(users.c.password_hash).where(
                users.c.email == email,
            )).mappings().one_or_none()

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

    def contact_details(self, user_id, version, changes):
        fields = (users.c.email, users.c.name, users.c.city, users.c.phone)
        statement = select(*fields)
        if changes:
            statement = users.update().values(**changes).returning(*fields)
        with self.engine.begin() as connection:
            row = connection.execute(statement.where(
                users.c.id == user_id, users.c.blocked.is_(False), users.c.account_version == version,
            )).mappings().one_or_none()
            return dict(row) if row else None

    def list_farms(self, user_id):
        statement = select(*farm_fields).where(farms.c.owner_id == user_id).order_by(
            farms.c.archived, farms.c.name, farms.c.id,
        )
        with self.engine.connect() as connection:
            return [dict(row) for row in connection.execute(statement).mappings()]

    def create_farm(self, user_id, changes):
        statement = farms.insert().values(owner_id=user_id, id=uuid4().hex, **changes)
        with self.engine.begin() as connection:
            return dict(connection.execute(statement.returning(*farm_fields)).mappings().one())

    def update_farm(self, user_id, farm_id, changes):
        statement = farms.update().where(
            farms.c.owner_id == user_id, farms.c.id == farm_id,
        ).values(**changes).returning(*farm_fields)
        with self.engine.begin() as connection:
            row = connection.execute(statement).mappings().one_or_none()
            return dict(row) if row else None

    def save_recommendation(self, user_id, version, farm_id, inputs, result):
        # Inference may take time. Check the current session and farm again at write time.
        with self.engine.begin() as connection:
            if not self.postgres:
                connection.exec_driver_sql("BEGIN IMMEDIATE")
            owner = connection.scalar(select(users.c.id).where(
                users.c.id == user_id, users.c.blocked.is_(False), users.c.account_version == version,
            ).with_for_update(read=True))
            if not owner:
                return False
            name = None
            if farm_id is not None:
                name = connection.scalar(select(farms.c.name).where(
                    farms.c.owner_id == user_id, farms.c.id == farm_id, farms.c.archived.is_(False),
                ).with_for_update(read=True))
                if name is None:
                    return False
            connection.execute(recommendations.insert().values(
                id=uuid4().hex, owner_id=user_id, farm_id=farm_id, farm_name=name,
                created_at=datetime.now(timezone.utc), inputs=inputs, result=result,
            ))
            return True

    def recommendations(self, user_id, farm_id, page, page_size):
        table = recommendations
        filters = [table.c.owner_id == user_id]
        if farm_id is not None:
            filters.append(table.c.farm_id == farm_id)
        statement = select(
            table.c.id, table.c.farm_id, table.c.farm_name, table.c.created_at, table.c.inputs, table.c.result,
        ).where(*filters).order_by(table.c.created_at.desc(), table.c.id.desc())
        with self.engine.connect() as connection:
            total = connection.scalar(select(func.count()).select_from(table).where(*filters))
            records = connection.execute(statement.limit(page_size).offset((page - 1) * page_size)).mappings()
            items = []
            for record in records:
                stamp = record["created_at"]
                if stamp.tzinfo is None:  # SQLite stores UTC as a naive datetime.
                    stamp = stamp.replace(tzinfo=timezone.utc)
                items.append({**record, "created_at": stamp.astimezone(timezone.utc).isoformat()})
        return {"items": items, "total": total, "page_size": page_size, "page": page}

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
