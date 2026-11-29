from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from functools import lru_cache
import math
import re
import time
import unicodedata

import requests


_SOURCE_URL = "https://data.gov.in/catalog/current-daily-price-various-commodities-various-markets-mandi"
_FEED_URL = "https://api.dharun.dev/v1/mandi"
_FEED_DOCS = "https://api.dharun.dev/docs/mandi"
_INDIA_TIME = timezone(timedelta(hours=5, minutes=30))
_LOOKBACK_DAYS = 7
_LIMIT = 1000
_workers = ThreadPoolExecutor(max_workers=_LOOKBACK_DAYS)

_COMMODITIES = {
    "arecanut": "Arecanut(Betelnut/Supari)",
    "banana": "Banana",
    "barley": "Barley (Jau)",
    "bittergourd": "Bitter gourd",
    "blackgram": "Black Gram (Urd Beans)(Whole)",
    "blackpepper": "Black pepper",
    "bottlegourd": "Bottle gourd",
    "brinjal": "Brinjal",
    "cabbage": "Cabbage",
    "cardamom": "Cardamoms",
    "carrot": "Carrot",
    "cashewnuts": "Cashewnuts",
    "cauliflower": "Cauliflower",
    "coriander": "Coriander(Leaves)",
    "cotton": "Cotton",
    "garlic": "Garlic",
    "horsegram": "Kulthi(Horse Gram)",
    "jackfruit": "Jack Fruit",
    "jowar": "Jowar(Sorghum)",
    "jute": "Jute",
    "ladyfinger": "Bhindi(Ladies Finger)",
    "maize": "Maize",
    "mango": "Mango",
    "moong": "Green Gram (Moong)(Whole)",
    "onion": "Onion",
    "orange": "Orange",
    "papaya": "Papaya",
    "pineapple": "Pineapple",
    "potato": "Potato",
    "radish": "Raddish",
    "ragi": "Ragi (Finger Millet)",
    "rapeseed": "Toria",
    "rice": "Rice",
    "sesamum": "Sesamum(Sesame,Gingelly,Til)",
    "soyabean": "Soyabean",
    "sunflower": "Sunflower",
    "sweetpotato": "Sweet Potato",
    "tapioca": "Tapioca",
    "tomato": "Tomato",
    "turmeric": "Turmeric",
    "wheat": "Wheat",
}
_STATE_ALIASES = {
    "nationalcapitalterritoryofdelhi": "Delhi",
    "delhinct": "Delhi",
    "orissa": "Odisha",
    "pondicherry": "Puducherry",
    "uttaranchal": "Uttrakhand",
    "uttarakhand": "Uttrakhand",
}


class MandiPricesUnavailable(RuntimeError):
    pass


def _fold(value):
    return "".join(
        letter for letter in unicodedata.normalize("NFKD", value.casefold())
        if not unicodedata.combining(letter)
    )


def _key(value):
    return re.sub(r"[^a-z0-9]+", "", _fold(value))


def _district_key(value, state):
    name = re.sub(r"^district\s+|\s+district$", "", _fold(value.strip()))
    key = _key(name)
    return "saran" if _key(state) == "bihar" and key in {"chapra", "chhapra", "saran"} else key


def _state_name(value):
    return _STATE_ALIASES.get(_key(value), value)


def _positive_price(value):
    if isinstance(value, bool):
        return None
    try:
        price = float(value)
    except (TypeError, ValueError, OverflowError):
        return None
    return price if math.isfinite(price) and price > 0 else None


@lru_cache(maxsize=512)
def _reports_for_day(state, commodity, day, cache_window):
    # The half-hour cache window keeps updates visible and reuses each date across districts.
    response = requests.get(
        _FEED_URL,
        params={"state": state, "commodity": commodity, "date": day, "limit": _LIMIT},
        timeout=(3, 6),
    )
    response.raise_for_status()
    payload = response.json()
    if not isinstance(payload, dict) or not isinstance(payload.get("data"), list):
        raise MandiPricesUnavailable("Unexpected price report format")
    meta = payload.get("meta")
    total = meta.get("total") if isinstance(meta, dict) else None
    return payload["data"], isinstance(total, int) and total > len(payload["data"])


def _price_record(row, state, commodity, day):
    if not isinstance(row, dict) or row.get("date") != day:
        return None
    if _key(_state_name(str(row.get("state") or ""))) != _key(_state_name(state)):
        return None
    if _key(str(row.get("commodity") or "")) != _key(commodity):
        return None
    market = str(row.get("market") or "").strip()
    district = str(row.get("district") or "").strip()
    modal = _positive_price(row.get("modal_price"))
    if not market or not district or modal is None:
        return None

    record = {
        "market": market,
        "district": district,
        "variety": str(row.get("variety") or "").strip() or "Unspecified",
        "date": day,
        "modal_price": modal,
        "unit": "₹/quintal",
    }
    grade = str(row.get("grade") or "").strip()
    if grade:
        record["grade"] = grade
    for key in ("min_price", "max_price"):
        price = _positive_price(row.get(key))
        if price is not None:
            record[key] = price
    return record


def lookup_mandi_prices(state, district, crop):
    commodity = _COMMODITIES.get(_key(crop))
    result = {
        "state": state,
        "district": district,
        "crop": crop,
        "scope": "none",
        "lookback_days": _LOOKBACK_DAYS,
        "source": "AGMARKNET",
        "source_url": _SOURCE_URL,
        "source_via": "India API",
        "source_via_url": _FEED_DOCS,
        "records": [],
    }
    if commodity is None:
        return {**result, "reason": "unsupported_crop"}

    display_state = _state_name(state)
    today = datetime.now(_INDIA_TIME).date()
    window = int(time.time() // 1800)
    days = [(today - timedelta(days=offset)).isoformat() for offset in range(_LOOKBACK_DAYS)]
    tasks = [(day, _workers.submit(_reports_for_day, display_state, commodity, day, window)) for day in days]
    reports = []
    completed = 0
    partial = False
    for day, task in tasks:
        try:
            rows, truncated = task.result()
        except (requests.RequestException, ValueError, MandiPricesUnavailable):
            partial = True
            continue
        completed += 1
        partial |= truncated
        reports.extend(record for row in rows if (record := _price_record(row, display_state, commodity, day)))
    if not completed:
        raise MandiPricesUnavailable("Could not reach the mandi service")

    wanted_district = _district_key(district, display_state)
    district_reports = [row for row in reports if _district_key(row["district"], display_state) == wanted_district]
    matched_reports = district_reports or reports
    latest_by_listing = {}
    for row in matched_reports:
        listing = (
            _district_key(row["district"], display_state),
            *(_key(row.get(field, "")) for field in ("market", "variety", "grade")),
        )
        latest_by_listing.setdefault(listing, row)

    return {
        **result,
        "commodity": commodity,
        "scope": "district" if district_reports else ("state" if reports else "none"),
        "records": list(latest_by_listing.values())[:12],
        "partial": partial,
        **({"reason": "no_recent_reports"} if not matched_reports else {}),
    }
