"""Signed-in farmer endpoints. The current account always comes from the login token."""

import re
from datetime import date, datetime, timedelta, timezone
from functools import wraps

from flask import Blueprint, current_app, jsonify, request
from sqlalchemy.exc import SQLAlchemyError

PROFILE_FIELDS = {"name": 200, "city": 200, "phone": 50}
FARM_TEXT = {"name": 100, "location": 200, "soil_type": 80, "current_crop": 80, "previous_crop": 80}
FARM_VALUES = {"area_hectares": 1_000_000, "nitrogen": 1000, "phosphorus": 1000, "potassium": 1000, "ph": 14}
FARM_FIELDS = set(FARM_TEXT) | set(FARM_VALUES) | {"irrigation", "soil_test_date", "archived"}
INDIA = timezone(timedelta(hours=5, minutes=30))
ID_PATTERN = re.compile("[a-f0-9]{32}")
PAGE_SIZE = 10


def _text(value, limit, required=True):
    if not isinstance(value, str):
        raise ValueError("Expected a text value.")
    value = value.strip()
    if (required and not value) or len(value) > limit or any(ord(ch) < 32 for ch in value):
        raise ValueError("Check required fields and the length of each entry.")
    return value


def _changes(allowed):
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not data or set(data).difference(allowed):
        raise ValueError("Provide only the editable fields.")
    return data


def _farm_changes(create):
    data = _changes(FARM_FIELDS)
    if create and ("archived" in data or not {"name", "location", "area_hectares"} <= data.keys()):
        raise ValueError("A new farm needs a name, location and area.")
    for field in FARM_TEXT.keys() & data.keys():
        data[field] = _text(data[field], FARM_TEXT[field], field in ("name", "location"))
    for field in FARM_VALUES.keys() & data.keys():
        value = data[field]
        if value is None and field != "area_hectares":
            continue
        if type(value) not in (float, int) or not 0 <= value <= FARM_VALUES[field]:
            raise ValueError("Check the farm area and soil readings.")
        if field == "area_hectares" and value == 0:
            raise ValueError("Farm area must be greater than zero.")
    if "archived" in data and not isinstance(data["archived"], bool):
        raise ValueError("Choose whether the farm should be archived.")
    if data.get("irrigation", "uncertain") not in ("available", "unavailable", "uncertain"):
        raise ValueError("Choose a valid irrigation option.")
    test_date = data.get("soil_test_date")
    if test_date is not None:
        try:
            parsed = date.fromisoformat(test_date)
            if test_date != parsed.isoformat() or parsed > datetime.now(INDIA).date():
                raise ValueError
        except (TypeError, ValueError):
            raise ValueError("Choose a valid soil test date up to today.") from None
    return data


def _unauthorized():
    return jsonify(error="Sign in again to access your farm workspace."), 401


def _farm_missing():
    return jsonify(error="Farm unavailable. Choose another farm or clear the selection."), 404


class FarmWorkspace:
    def __init__(self, app, db, bearer_claims):
        self.db = db
        self.bearer_claims = bearer_claims
        routes = Blueprint("workspace", __name__, url_prefix="/api")

        def private(handler):
            @wraps(handler)
            def authorized(*args, **kwargs):
                user = self.identity()
                if user is None:
                    return _unauthorized()
                return handler(user, *args, **kwargs)
            return authorized

        @routes.route("/profile", methods=["GET", "PATCH"])
        @private
        def profile(user):
            edits = {}
            if request.method == "PATCH":
                try:
                    edits = {key: _text(value, PROFILE_FIELDS[key])
                             for key, value in _changes(PROFILE_FIELDS).items()}
                except ValueError as error:
                    return jsonify(error=str(error)), 400
            details = db.contact_details(*user, edits)
            if details is None:
                return _unauthorized()
            return jsonify(user=details)

        @routes.route("/farms", methods=["GET", "POST"])
        @private
        def farms(user):
            if request.method != "POST":
                return jsonify(farms=db.list_farms(user[0]))
            try:
                changes = _farm_changes(create=True)
            except ValueError as error:
                return jsonify(error=str(error)), 400
            farm = db.create_farm(user[0], changes)
            return jsonify(farm=farm), 201

        @routes.patch("/farms/<farm_id>")
        @private
        def edit_farm(user, farm_id):
            if not ID_PATTERN.fullmatch(farm_id):
                return _farm_missing()
            try:
                changes = _farm_changes(create=False)
            except ValueError as error:
                return jsonify(error=str(error)), 400
            farm = db.update_farm(user[0], farm_id, changes)
            return jsonify(farm=farm) if farm else _farm_missing()

        @routes.get("/recommendations")
        @private
        def recommendations(user):
            page = request.args.get("page", "1")
            if not re.fullmatch("[1-9][0-9]{0,6}", page):
                return jsonify(error="Invalid page number."), 400
            farm_id = request.args.get("farm_id")
            if farm_id is not None and not ID_PATTERN.fullmatch(farm_id):
                return _farm_missing()
            return jsonify(db.recommendations(user[0], farm_id, int(page), PAGE_SIZE))

        if __package__:
            from .cultivation import register_cultivation
        else:
            from cultivation import register_cultivation
        register_cultivation(routes, private, db)
        app.register_blueprint(routes)

    def identity(self):
        claims = self.bearer_claims()
        if not claims:
            return None
        uid, version = claims["sub"], claims.get("ver", 0)
        if not isinstance(uid, str) or not ID_PATTERN.fullmatch(uid) or type(version) is not int:
            return None
        if not self.db.profile(uid, version):
            return None
        return uid, version

    def prediction_owner(self, farm_id):
        # Keep the existing public prediction API available, without recording anonymous calls.
        if "Authorization" not in request.headers and farm_id is None:
            return None, None
        user = self.identity()
        if user is None:
            return None, _unauthorized()
        if farm_id is not None and (not isinstance(farm_id, str) or not ID_PATTERN.fullmatch(farm_id)):
            return None, _farm_missing()
        return user, None

    def record(self, user, farm_id, inputs, result):
        try:
            saved = self.db.save_recommendation(*user, farm_id, inputs, result)
        except SQLAlchemyError as error:
            # Return the actual model output even if the history store is down.
            current_app.logger.warning("History was not saved (%s)", type(error).__name__)
            return False, None
        if not saved:
            return False, _farm_missing()
        return True, None
