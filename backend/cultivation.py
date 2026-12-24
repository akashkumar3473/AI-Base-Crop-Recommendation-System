"""Private crop calendars. Dates are civil days in India, never UTC timestamps."""
from datetime import date, datetime, timedelta
from uuid import uuid4

from flask import jsonify
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

if __package__:
    from .database import cycles, farms, farm_tasks, growth
    from .farm_workspace import _changes, _text, INDIA, ID_PATTERN
else:
    from database import cycles, farms, farm_tasks, growth
    from farm_workspace import _changes, _text, INDIA, ID_PATTERN


# FAO Irrigation Water Management, Training Manual 3, tables 6 and 7.
# First and last example durations, with initial, development and mid-season
# lengths at each endpoint. Rice has a total range only in this source.
GUIDES = {
    "Maize": [(125, 20, 35, 40), (180, 30, 50, 60)],
    "Rice": [(90,), (150,)],
    "Wheat": [(120, 15, 25, 50), (150, 15, 30, 65)],
    "Barley": [(120, 15, 25, 50), (150, 15, 30, 65)],
    "Cotton": [(180, 30, 50, 55), (195, 30, 50, 65)],
    "Lentil": [(150, 20, 30, 60), (170, 25, 35, 70)],
    "Groundnut": [(130, 25, 35, 45), (140, 30, 40, 45)],
    "Millet": [(105, 15, 25, 40), (140, 20, 30, 55)],
    "Sorghum": [(120, 20, 30, 40), (130, 20, 35, 45)],
    "Soybean": [(135, 20, 30, 60), (150, 20, 30, 70)],
    "Sunflower": [(125, 20, 35, 45), (130, 25, 35, 45)],
    "Potato": [(105, 25, 30, 30), (145, 30, 35, 50)],
}
ALIASES = {"paddy": "Rice", "corn": "Maize", "soyabean": "Soybean", "bajra": "Millet",
           "jowar": "Sorghum", "peanut": "Groundnut", "masoor": "Lentil"}
STAGES = ("initial", "development", "mid", "late")
OBSERVED = ("sown", "emerged", "vegetative", "flowering", "fruiting", "maturing", "ready", "other")


def today():
    return datetime.now(INDIA).date()


def parse_day(value):
    try:
        day = date.fromisoformat(value)
        if day.isoformat() == value and 1900 <= day.year <= 9900:
            return day
    except (TypeError, ValueError):
        pass
    raise ValueError("Choose a valid date.")


def milestones(crop, days):
    name = ALIASES.get(crop.lower(), crop.capitalize())
    guide = GUIDES.get(name)
    if not guide or not guide[0][0] <= days <= guide[1][0]:
        return []
    # Tropical rice approximation, counted from sowing (PhilRice training
    # manual, growth stages). These are reminders, not measurements.
    if name == "Rice":
        return [("vegetative", 0), ("reproductive", days - 65), ("ripening", days - 30)]
    low, high = guide
    fraction = (days - low[0]) / (high[0] - low[0])
    offsets = [0]
    for a, b in zip(low[1:], high[1:]):
        offsets.append(offsets[-1] + round(a + fraction * (b - a)))
    return list(zip(STAGES, offsets))


def calendar(crop, sown, days, irrigation, now):
    # Never turn work before the plan was created into overdue reminders.
    tasks = [(-7, "prepare"), (-3, "soil"), (0, "sow"), (days - min(7, days // 3), "prepareHarvest"),
             (days, "harvest")]
    for stage, offset in milestones(crop, days)[1:]:
        tasks.append((offset, stage))
    interval = 7 if days <= 365 else 30
    for offset in range(0, days, interval):
        tasks.append((offset, "rain" if irrigation == "unavailable" else "water"))
        if offset:
            tasks.append((offset, "scout"))
    if sown < now:
        tasks.append(((now - sown).days, "baseline"))
    for offset, kind in sorted(tasks):
        due = sown + timedelta(days=offset)
        if due >= now:
            yield dict(id=uuid4().hex, kind=kind, title="", day=due.isoformat())


def read_cycles(conn, owner, key=None):
    query = select(cycles).where(cycles.c.owner_id == owner)
    if key:
        query = query.where(cycles.c.id == key)
    records = {}
    for row in conn.execute(query.order_by(cycles.c.sown.desc(), cycles.c.id)).mappings():
        item = dict(row)
        item.pop("owner_id")
        start = parse_day(item["sown"])
        item["target"] = (start + timedelta(days=item["days"])).isoformat()
        item["stages"] = [{"name": stage, "day": (start + timedelta(days=offset)).isoformat()}
                          for stage, offset in milestones(item["crop"], item["days"])]
        records[item["id"]] = dict(item, tasks=[], observations=[])
    if records:
        for table, field in [(farm_tasks, "tasks"), (growth, "observations")]:
            entries = select(table).where(table.c.owner_id == owner)
            if key:
                entries = entries.where(table.c.cycle_id == key)
            for row in conn.execute(entries.order_by(table.c.day, table.c.id)).mappings():
                entry = dict(row)
                entry.pop("owner_id")
                cycle_id = entry.pop("cycle_id")
                if cycle_id in records:
                    records[cycle_id][field].append(entry)
    return list(records.values())


def new_cycle(conn, owner, now):
    data = _changes({"farm_id", "crop", "variety", "sown", "days", "area_hectares"})
    farm_id = data.get("farm_id")
    if not isinstance(farm_id, str) or not ID_PATTERN.fullmatch(farm_id):
        raise ValueError("Choose an active farm.")
    farm = conn.execute(select(farms).where(
        farms.c.owner_id == owner, farms.c.id == farm_id, farms.c.archived.is_(False)
    )).mappings().first()
    if not farm:
        return None
    crop = _text(_text(data.get("crop"), 80).capitalize(), 80)
    variety = _text(data.get("variety", ""), 80, required=False)
    area = data.get("area_hectares", farm["area_hectares"])
    if type(area) not in (int, float) or not 0 < area <= farm["area_hectares"]:
        raise ValueError("Enter an area within the selected farm.")
    days = data.get("days")
    sown = parse_day(data.get("sown"))
    if type(days) is not int or not 7 <= days <= 3650:
        raise ValueError("Choose a crop duration between 7 and 3650 days.")
    if sown + timedelta(days=days) < now:
        raise ValueError("The expected harvest is already past. Check sowing date and duration.")
    key = uuid4().hex
    conn.execute(cycles.insert().values(
        id=key, owner_id=owner, farm_id=farm_id, crop=crop, variety=variety,
        area_hectares=area, irrigation=farm["irrigation"], sown=sown.isoformat(), days=days,
    ))
    tasks = calendar(crop, sown, days, farm["irrigation"], now)
    conn.execute(farm_tasks.insert(), [dict(task, cycle_id=key, owner_id=owner) for task in tasks])
    return key


def register_cultivation(routes, private, db):
    @routes.get("/cycles")
    @private
    def list_cycles(user):
        with db.engine.connect() as conn:
            items = read_cycles(conn, user[0])
        return jsonify(cycles=items, today=today().isoformat(), aliases=ALIASES,
                       guides={name: [low[0], high[0]] for name, (low, high) in GUIDES.items()})

    @routes.post("/cycles")
    @private
    def start(user):
        try:
            with db.engine.begin() as conn:
                key = new_cycle(conn, user[0], today())
                if not key:
                    return jsonify(error="Active farm not found."), 404
                item = read_cycles(conn, user[0], key)[0]
            return jsonify(cycle=item), 201
        except ValueError as error:
            return jsonify(error=str(error)), 400
        except IntegrityError:
            return jsonify(error="Check for an existing cycle on this farm for the same crop and date."), 409

    @routes.post("/cycles/<key>/tasks", defaults={"action": "add_task"})
    @routes.patch("/cycles/<key>/tasks/<task>", defaults={"action": "toggle"})
    @routes.post("/cycles/<key>/observations", defaults={"action": "observe"})
    @routes.post("/cycles/<key>/finish", defaults={"action": "finish"})
    @private
    def update(user, key, action, task=None):
        owner, now = user[0], today()
        if not ID_PATTERN.fullmatch(key) or (task and not ID_PATTERN.fullmatch(task)):
            return jsonify(error="Record not found."), 404
        try:
            with db.engine.begin() as conn:
                if not db.postgres:
                    conn.exec_driver_sql("BEGIN IMMEDIATE")
                match = (cycles.c.owner_id == owner) & (cycles.c.id == key)
                cycle = conn.execute(select(cycles).where(match).with_for_update()).mappings().first()
                if not cycle:
                    return jsonify(error="Cycle not found."), 404
                if cycle["finished"]:
                    return jsonify(error="This cycle has ended."), 409
                if conn.scalar(select(farms.c.archived).where(
                        farms.c.owner_id == owner, farms.c.id == cycle["farm_id"])):
                    return jsonify(error="Restore the farm first."), 409
                entry = dict(owner_id=owner, cycle_id=key, id=uuid4().hex)
                if action == "toggle":
                    done = _changes({"done"})["done"]
                    if type(done) is not bool:
                        raise ValueError("Choose a task status.")
                    changed = conn.execute(farm_tasks.update().where(
                        farm_tasks.c.owner_id == owner, farm_tasks.c.cycle_id == key, farm_tasks.c.id == task
                    ).values(done=now.isoformat() if done else None).returning(farm_tasks.c.id)).scalar()
                    if not changed:
                        return jsonify(error="Task not found."), 404
                elif action == "add_task":
                    data = _changes({"day", "title"})
                    day = parse_day(data.get("day"))
                    if day < now:
                        raise ValueError("Choose today or a later task date.")
                    conn.execute(farm_tasks.insert().values(**entry, title=_text(data.get("title"), 160),
                                                          kind="custom", day=day.isoformat()))
                elif action == "observe":
                    data = _changes({"day", "stage", "note"})
                    day = parse_day(data.get("day"))
                    if not parse_day(cycle["sown"]) <= day <= now or data.get("stage") not in OBSERVED:
                        raise ValueError("Check the observation date and stage.")
                    conn.execute(growth.insert().values(**entry, stage=data["stage"], day=day.isoformat(),
                                                       note=_text(data.get("note", ""), 500, required=False)))
                else:
                    if _changes({"confirm"}).get("confirm") is not True:
                        raise ValueError("Confirm the end of this cycle.")
                    conn.execute(cycles.update().where(match).values(finished=now.isoformat()))
                item = read_cycles(conn, owner, key)[0]
            return jsonify(cycle=item)
        except ValueError as error:
            return jsonify(error=str(error)), 400
