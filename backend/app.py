import math
import os
import re
import secrets
import subprocess
from datetime import datetime, timedelta, timezone
from functools import wraps
from pathlib import Path
from tempfile import TemporaryDirectory

import jwt
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from dotenv import load_dotenv
from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
from itsdangerous import BadSignature, URLSafeSerializer
from sqlalchemy.exc import SQLAlchemyError
from werkzeug.security import check_password_hash, generate_password_hash, safe_join

if __package__:
    from .district_insights import routes as district_routes
    from .chatbot import CHAT_LANGUAGES, ask_crop_chatbot
    from .database import Database, INSTANCE_DIR, SENSOR_FIELDS
    from .farm_workspace import FarmWorkspace
    from .fertilizer_data import fertilizer_dictionary
    from .google_identity import GoogleUnavailable, public_client_id, verify_google_identity
    from .mandi_prices import MandiPricesUnavailable, lookup_mandi_prices
    from .ml_service import ml_service
else:
    from district_insights import routes as district_routes
    from chatbot import CHAT_LANGUAGES, ask_crop_chatbot
    from database import Database, INSTANCE_DIR, SENSOR_FIELDS
    from farm_workspace import FarmWorkspace
    from fertilizer_data import fertilizer_dictionary
    from google_identity import GoogleUnavailable, public_client_id, verify_google_identity
    from mandi_prices import MandiPricesUnavailable, lookup_mandi_prices
    from ml_service import ml_service


# ============================================================
# INITIALIZE FLASK APP
# ============================================================

FRONTEND_DIST = os.path.abspath(
    os.path.join(
        os.path.dirname(__file__),
        '..',
        'frontend',
        'dist'
    )
)

app = Flask(__name__, static_folder=None)
app.register_blueprint(district_routes)

CORS(app, resources={r"^/(?!api/owner/).*": {"origins": "*"}})


# ============================================================
# FERTILIZER RECOMMENDATION
# ============================================================

def get_fertilizer_recommendation(crop_name, N, P, K):

    crop_data = fertilizer_dictionary.get(
        crop_name.lower(),
        {}
    )

    recommendation = []

    if N < 50:
        recommendation.append(
            crop_data.get(
                "low_nitrogen",
                "Add Nitrogen fertilizer"
            )
        )

    if P < 50:
        recommendation.append(
            crop_data.get(
                "low_phosphorus",
                "Add Phosphorus fertilizer"
            )
        )

    if K < 50:
        recommendation.append(
            crop_data.get(
                "low_potassium",
                "Add Potassium fertilizer"
            )
        )

    if not recommendation:
        recommendation.append(
            "Soil nutrients are balanced"
        )

    return recommendation


# ============================================================
# PERSISTENT STORAGE AND SESSION SIGNING
# ============================================================

def _local_signing_key():
    """Keep local sessions valid across restarts without committing a secret."""
    INSTANCE_DIR.mkdir(mode=0o700, parents=True, exist_ok=True)
    key_path = INSTANCE_DIR / "session.key"
    if not key_path.exists():
        # Publish only a complete key, even if several workers start together.
        with TemporaryDirectory(dir=INSTANCE_DIR) as folder:
            candidate = Path(folder) / "session.key"
            candidate.write_text(secrets.token_hex(32), encoding="ascii")
            candidate.chmod(0o600)
            try:
                if os.name == "nt":
                    os.rename(candidate, key_path)  # Windows refuses to replace an existing key.
                else:
                    os.link(candidate, key_path)
            except FileExistsError:
                pass
    key = key_path.read_text(encoding="ascii").strip()
    if not key:
        raise RuntimeError("Empty local session signing key")
    return key


load_dotenv()
database_url = os.getenv("DATABASE_URL", "").strip()
if os.getenv("RENDER") == "true":
    if not database_url.startswith(("postgres://", "postgresql://", "postgresql+psycopg://")):
        raise RuntimeError("Configure a persistent PostgreSQL DATABASE_URL before starting on Render.")
    if not os.getenv("SECRET_KEY", "").strip():
        raise RuntimeError("Set a stable SECRET_KEY before starting on Render.")
db = Database(database_url)
app.config["SECRET_KEY"] = os.getenv("SECRET_KEY") or _local_signing_key()
app.config["VIEWER_PUBLIC_KEY"] = os.getenv("BHOOMI_VIEWER_PUBLIC_KEY", "").strip()
app.config["ADMIN_USER_ID"] = os.getenv("BHOOMI_ADMIN_USER_ID", "").strip()
app.config["GOOGLE_CLIENT_ID"] = public_client_id(os.getenv("GOOGLE_CLIENT_ID", ""))
prediction_serializer = URLSafeSerializer(app.config["SECRET_KEY"], salt="crop-prediction-chat")


@app.after_request
def private_responses(response):
    if request.blueprint == "workspace" or request.path == "/predict" or request.path.startswith(
        ("/api/auth/", "/api/admin/", "/api/owner/")
    ):
        response.headers["Cache-Control"] = "private, no-store"
        response.vary.add("Authorization")
    return response


@app.errorhandler(SQLAlchemyError)
def database_unavailable(error):
    app.logger.error("Database request failed (%s)", type(error).__name__)
    return jsonify(error="Database temporarily unavailable. Please try again."), 503


# ============================================================
# ESP32 SENSOR DATA
# ============================================================

@app.route('/data', methods=['POST'])
def receive_data():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify(message="Sensor data must be a JSON object"), 400

    updates = {}
    for key in data.keys() & set(SENSOR_FIELDS):
        value = data[key]
        if value is None or value == "N/A":
            updates[key] = None
            continue

        try:
            if isinstance(value, bool):
                raise ValueError
            value = float(value)
            if not math.isfinite(value):
                raise ValueError
        except (ValueError, TypeError, OverflowError):
            return jsonify(message=f"{key} must be a finite number or N/A"), 400
        updates[key] = value

    if not updates:
        return jsonify(message="No supported sensor readings were provided"), 400

    db.record_sensors(updates)

    return jsonify(message="Data received successfully!"), 200


def _is_admin(user_id):
    return bool(user_id) and user_id == app.config["ADMIN_USER_ID"]


def _issue_auth_token(user):
    profile = {key: user[key] for key in ("name", "city", "email")}
    token = jwt.encode(
        {"sub": user["id"], "ver": user.get("account_version", 0),
         "exp": datetime.now(timezone.utc) + timedelta(days=1)},
        app.config["SECRET_KEY"],
        algorithm="HS256",
    )
    return profile, token


def _registration_profile(data):
    profile = {}
    for key, limit in (("name", 200), ("city", 200), ("phone", 50)):
        value = data.get(key)
        if not isinstance(value, str) or not value.strip():
            raise ValueError("All fields are required")
        value = value.strip()
        if len(value) > limit or "\x00" in value:
            raise ValueError(f"Invalid {key}. Use up to {limit} characters.")
        profile[key] = value
    return profile


@app.route('/api/auth/register', methods=['POST'])
def register():
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or any(
        not isinstance(data.get(key), str) or not data[key].strip() for key in ("email", "password")
    ):
        return jsonify(error="All fields are required"), 400

    email = data["email"].strip().lower()
    password = data["password"]
    if len(password) < 6:
        return jsonify(error="Password must be at least 6 characters long"), 400

    if len(email) > 320 or "\x00" in email:
        return jsonify(error="Invalid email. Use up to 320 characters."), 400
    try:
        profile_fields = _registration_profile(data)
    except ValueError as error:
        return jsonify(error=str(error)), 400
    user = db.create_user(email=email, password_hash=generate_password_hash(password), **profile_fields)
    if user is None:
        return jsonify(error="User already exists"), 400

    profile, token = _issue_auth_token(user)
    return jsonify(message="User registered successfully", token=token, user=profile), 201


@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or any(
        not isinstance(data.get(key), str) or not data[key].strip()
        for key in ("email", "password")
    ):
        return jsonify(error="Email and password are required"), 400

    email = data["email"].strip().lower()
    user = db.login_record(email) if len(email) <= 320 and "\x00" not in email else None
    if not user or not check_password_hash(user["password_hash"], data["password"]):
        return jsonify(error="Invalid credentials"), 401
    if user["blocked"]:
        return jsonify(code="blocked", error="This account is blocked. Contact the site owner."), 403

    return _login_response(user, unlock_admin=True)


def _login_response(user, *, unlock_admin=False):
    profile, token = _issue_auth_token(user)
    admin = {}
    if _is_admin(user["id"]):
        profile["is_admin"] = True
        if unlock_admin:
            admin = _admin_session(user["id"], user["account_version"])
    return jsonify(message="Login successful", token=token, user=profile, **admin)


@app.get("/api/auth/google/config")
def google_config():
    return jsonify(client_id=app.config["GOOGLE_CLIENT_ID"])


@app.post("/api/auth/google")
def google_login():
    client_id = app.config["GOOGLE_CLIENT_ID"]
    if not client_id:
        return jsonify(code="google_unavailable", error="Google sign-in is not configured."), 503

    data = request.get_json(silent=True)
    if not isinstance(data, dict) or data.get("action") not in (None, "link", "register"):
        return jsonify(code="invalid_google", error="Try signing in with Google again."), 400
    try:
        identity = verify_google_identity(data.get("credential"), client_id)
    except GoogleUnavailable:
        return jsonify(code="google_unavailable", error="Google sign-in is temporarily unavailable."), 503
    if not identity:
        return jsonify(code="invalid_google", error="Choose a verified Google account and try again."), 401

    subject, email = identity["subject"], identity["email"]
    action = data.get("action")
    user = db.google_login_record(subject, email)
    if user and user["blocked"]:
        return jsonify(code="blocked", error="This account is blocked. Contact the site owner."), 403
    if user and user["google_subject"] == subject:
        # A Google session still requires a separate password check for the owner dashboard.
        return _login_response(user)

    if user is None:
        if action is None:
            return jsonify(next="register", email=email, name=identity["name"])
        if action == "register":
            try:
                profile = _registration_profile(data)
            except ValueError as error:
                return jsonify(code="invalid_profile", error=str(error)), 400
            # Google-only accounts have no usable local password.
            created = db.create_user(
                email=email, google_subject=subject,
                password_hash=generate_password_hash(secrets.token_urlsafe(48)), **profile,
            )
            if created:
                return _login_response(created), 201
    elif user["google_subject"] is None:
        # A verified email alone is never proof of ownership of an existing local account.
        if action is None:
            return jsonify(next="link", email=email)
        if action == "link":
            password = data.get("password")
            if not isinstance(password, str) or not password or not check_password_hash(user["password_hash"], password):
                return jsonify(code="invalid_password", error="Check your BhoomiSense password."), 401
            if db.link_google_account(user["id"], user["account_version"], subject):
                return _login_response(user)

    return jsonify(code="google_conflict", error="Sign in again using your original sign-in method."), 409


@app.route('/api/auth/verify', methods=['POST'])
def verify_token():
    data = request.get_json(silent=True)
    token = data.get("token") if isinstance(data, dict) else None
    if not isinstance(token, str) or not token.strip():
        return jsonify(error="Token is required"), 400

    try:
        payload = jwt.decode(
            token,
            app.config["SECRET_KEY"],
            algorithms=["HS256"],
            options={"require": ["exp", "sub"]},
        )
    except jwt.ExpiredSignatureError:
        return jsonify(error="Token has expired"), 401
    except jwt.InvalidTokenError:
        return jsonify(error="Invalid token"), 401

    # Tokens issued before account management was introduced belong to version zero.
    profile = db.profile(payload["sub"], payload.get("ver", 0))
    if profile is None:
        return jsonify(error="Invalid token"), 401
    if _is_admin(payload["sub"]):
        profile["is_admin"] = True
    return jsonify(valid=True, user=profile), 200


ADMIN_AUDIENCE = "bhoomisense-admin"


def _admin_session(user_id, version):
    # Only called after a successful password check. The normal JWT cannot read the directory.
    expires = int((datetime.now(timezone.utc) + timedelta(minutes=15)).timestamp())
    token = jwt.encode(
        {"sub": user_id, "ver": version, "exp": expires, "aud": ADMIN_AUDIENCE},
        app.config["SECRET_KEY"], algorithm="HS256",
    )
    return {"admin_token": token, "admin_expires_at": expires}


def _bearer_claims(*, audience=None):
    scheme, _, token = request.headers.get("Authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token or len(token) > 2048:
        return None
    try:
        claims = jwt.decode(
            token, app.config["SECRET_KEY"], algorithms=["HS256"], audience=audience,
            options={"require": ["exp", "sub"], "strict_aud": True},
        )
    except jwt.InvalidTokenError:
        return None
    return claims


workspace = FarmWorkspace(app, db, _bearer_claims)


@app.post("/api/admin/unlock")
def unlock_admin():
    claims = _bearer_claims()
    if not claims:
        return jsonify(error="Sign in again"), 401
    user_id, version = claims["sub"], claims.get("ver", 0)
    if not _is_admin(user_id) or db.profile(user_id, version) is None:
        return jsonify(error="Access denied"), 403
    data = request.get_json(silent=True)
    password = data.get("password") if isinstance(data, dict) else None
    if not isinstance(password, str) or not password:
        return jsonify(error="Password required"), 400
    stored = db.password_for(user_id)
    if not stored or not check_password_hash(stored, password):
        return jsonify(error="Invalid credentials"), 401
    return jsonify(_admin_session(user_id, version))


def require_admin(handler):
    @wraps(handler)
    def authorized(*args, **kwargs):
        claims = _bearer_claims(audience=ADMIN_AUDIENCE)
        if not claims:
            return jsonify(error="Unlock the dashboard"), 401
        owner_id = claims["sub"]
        if not _is_admin(owner_id) or db.profile(owner_id, claims.get("ver", 0)) is None:
            return jsonify(error="Access denied"), 403
        return handler(owner_id, *args, **kwargs)
    return authorized


@app.post("/api/admin/users")
@require_admin
def admin_users(owner_id):
    # Keep names, emails and phone numbers out of URL and access logs.
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify(error="Expected a JSON object"), 400
    page = data.get("page", 1)
    search = data.get("search", "")
    phones = data.get("phones", False)
    if (type(page) is not int or not 1 <= page <= 10_000_000
            or not isinstance(search, str) or len(search) > 320 or "\x00" in search
            or type(phones) is not bool):
        return jsonify(error="Invalid directory filters"), 400
    result = db.registrations(page - 1, phones, search=search.strip(), dashboard=True)
    for row in result["users"]:
        row["is_owner"] = row["id"] == owner_id
    return jsonify(result)


@app.post("/api/admin/users/manage")
@require_admin
def manage_user(owner_id):
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify(error="Expected a JSON object"), 400
    target, action, version = data.get("user_id"), data.get("action"), data.get("version")
    if (not isinstance(target, str) or not re.fullmatch(r"[0-9a-f]{32}", target)
            or action not in ("block", "unblock", "delete")
            or type(version) is not int or not 0 <= version < 2**31 - 1):
        return jsonify(error="Invalid account action"), 400
    if target == owner_id:
        return jsonify(error="The owner account is protected"), 403
    if action == "delete":
        password = data.get("password")
        if not isinstance(password, str) or not password:
            return jsonify(error="Owner password required"), 400
        stored = db.password_for(owner_id)
        if not stored or not check_password_hash(stored, password):
            return jsonify(code="wrong_password", error="Incorrect owner password"), 403
    outcome = db.manage_user(owner_id, target, action, version)
    if outcome == "missing":
        return jsonify(error="Account no longer exists"), 404
    if outcome == "conflict":
        return jsonify(error="Account changed. Refresh and check its status."), 409
    return jsonify(ok=True)


@app.get("/api/owner/registrations")
def owner_registrations():
    """Accept a short-lived signature from the paired desktop, never a site's login token."""
    public_key = app.config["VIEWER_PUBLIC_KEY"]
    if not public_key:
        return jsonify(error="Not found"), 404
    scheme, _, token = request.headers.get("Authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token or len(token) > 2048:
        return jsonify(error="Viewer authorization required"), 401
    try:
        key = Ed25519PublicKey.from_public_bytes(bytes.fromhex(public_key))
        claims = jwt.decode(
            token, key, algorithms=["EdDSA"], issuer="bhoomisense-viewer",
            audience="bhoomisense-registrations", leeway=5,
            options={"require": ["exp", "iat", "page", "phones"], "strict_aud": True},
        )
        page = claims["page"]
        phones = claims["phones"]
        if (
            type(page) is not int or not 0 <= page < 2**31 or type(phones) is not bool
            or type(claims["exp"]) is not int or type(claims["iat"]) is not int
            or not 0 < claims["exp"] - claims["iat"] <= 60
            or request.args.get("page") != str(page)
            or request.args.get("phones") != str(int(phones))
        ):
            raise ValueError
    except (jwt.PyJWTError, ValueError, TypeError, OverflowError):
        return jsonify(error="Invalid viewer authorization"), 401

    return jsonify(db.registrations(page, phones))


# ============================================================
# ML CROP PREDICTION
# ============================================================

@app.route('/predict', methods=['POST'])
def predict_crops():
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not data:
        return jsonify(error="Provide prediction inputs as a JSON object"), 400
    farm_id = data.get("farm_id")
    owner, denial = workspace.prediction_owner(farm_id)
    if denial:
        return denial

    try:
        validated = ml_service.validate_input_data(data)
    except ValueError as error:
        return jsonify(error=str(error)), 400

    if not ml_service.models_loaded:
        return jsonify(error="Crop prediction models are temporarily unavailable"), 503

    try:
        predictions = ml_service.predict_top_5_crops_and_yields(validated, validated=True)
    except Exception:
        app.logger.exception("Crop prediction failed")
        return jsonify(error="Could not generate crop predictions"), 500

    if not predictions:
        return jsonify(error="No crop predictions were returned"), 500

    recommended_crop = predictions[0]["Crop"]
    top_predictions = [
        {"crop": item["Crop"], "probability": f"{item['Probability'] * 100:.2f}%"}
        for item in predictions
    ]
    season = next(
        name for name, value in ml_service.get_crop_type_mapping().items()
        if value == validated["Crop_Type"]
    )
    prediction_context = {
        "recommended_crop": recommended_crop,
        "confidence": top_predictions[0]["probability"],
        "top_predictions": top_predictions,
        "fertilizer_recommendation": get_fertilizer_recommendation(
            recommended_crop, validated["N"], validated["P"], validated["K"]
        ),
        "input_data": {
            "nitrogen": validated["N"],
            "phosphorus": validated["P"],
            "potassium": validated["K"],
            "temperature": validated["temperature"],
            "ph": validated["pH"],
            "rainfall": validated["rainfall"],
            "crop_type": "zaid" if season == "summer" else season,
        },
    }
    result = {**prediction_context, "predictions": predictions}
    if owner:
        inputs = {**validated, "Crop_Type": prediction_context["input_data"]["crop_type"]}
        saved, denial = workspace.record(owner, farm_id, inputs, result)
        if denial:
            return denial
        result["history_saved"] = saved
    return jsonify(**result, context_token=prediction_serializer.dumps(prediction_context)), 200


# ============================================================
# ML STATUS
# ============================================================

@app.route('/api/ml-status', methods=['GET'])
def get_ml_status():

    """Check if ML models are loaded and ready"""

    model_info = (
        ml_service.get_model_info()
    )

    return jsonify(
        model_info
    ), 200


# ============================================================
# AI CHATBOT
# ============================================================

def _validated_chat_history(history):
    if history is None:
        return []
    if not isinstance(history, list) or len(history) > 6:
        return None

    messages = []
    for item in history:
        if not isinstance(item, dict):
            return None
        role, content = item.get("role"), item.get("content")
        if role not in ("user", "assistant") or not isinstance(content, str) or not content.strip():
            return None
        content = content.strip()
        if len(content) > (2000 if role == "user" else 4000):
            return None
        messages.append({"role": role, "content": content})
    return messages


@app.route('/api/chat', methods=['POST'])
def chat():
    data = request.get_json(silent=True)
    message = data.get("message") if isinstance(data, dict) else None
    if not isinstance(message, str) or not message.strip():
        return jsonify(success=False, error="Message is required"), 400
    message = message.strip()
    if len(message) > 2000:
        return jsonify(success=False, error="Questions can be at most 2,000 characters"), 400

    language = data.get("language", "en-IN")
    if not isinstance(language, str) or language not in CHAT_LANGUAGES:
        return jsonify(success=False, error="Choose a supported reply language"), 400

    history = _validated_chat_history(data.get("history"))
    if history is None:
        return jsonify(success=False, error="Chat history must contain up to six valid messages"), 400

    prediction = {}
    supplied_prediction = data.get("prediction")
    if supplied_prediction is not None:
        token = supplied_prediction.get("context_token") if isinstance(supplied_prediction, dict) else None
        prediction = None
        if isinstance(token, str):
            try:
                prediction = prediction_serializer.loads(token)
            except BadSignature:
                pass
        if not isinstance(prediction, dict):
            return jsonify(
                success=False,
                code="invalid_prediction_context",
                error="Run a new crop prediction before discussing it",
            ), 400

    sensor_data, _ = db.sensor_data(limit=1)
    try:
        response, source = ask_crop_chatbot(
            message, sensor_data=sensor_data, prediction_data=prediction, history=history,
            language=language,
        )
    except Exception:
        app.logger.exception("Crop chatbot failed")
        return jsonify(success=False, error="Could not generate a reply"), 502

    return jsonify(
        success=True,
        message=message,
        sensor_data=sensor_data,
        prediction=prediction,
        response=response,
        source=source,
        reply_locale=language,
    ), 200


# ============================================================
# DASHBOARD DATA
# ============================================================

@app.route('/api/mandi-prices', methods=['GET'])
def mandi_prices():
    fields = {name: request.args.get(name, "").strip() for name in ("state", "district", "crop")}
    if any(not value or len(value) > 100 for value in fields.values()):
        return jsonify(error="Choose a state, district and crop to check mandi prices."), 400
    try:
        return jsonify(lookup_mandi_prices(**fields))
    except MandiPricesUnavailable:
        app.logger.warning("Mandi prices feed unavailable")
        return jsonify(error="Could not load mandi prices. Try again in a moment."), 503


@app.route('/api/dashboard-data', methods=['GET'])
def get_dashboard_data():
    latest, history = db.sensor_data()
    return jsonify(latest=latest, history=history), 200


# ============================================================
# SERVE REACT APPLICATION
# ============================================================


@app.route('/')
def serve_react_app():
    if os.path.isfile(os.path.join(FRONTEND_DIST, 'index.html')):
        return send_from_directory(FRONTEND_DIST, 'index.html')
    return jsonify(message="Bhoomi Sense API is running. Frontend build files were not found.")


@app.route('/<path:path>')
def catch_all(path):
    if path == "api" or path.startswith("api/"):
        return jsonify(error="Not found"), 404

    file_path = safe_join(FRONTEND_DIST, path)
    if file_path is None:
        return jsonify(error="Not found"), 404
    if os.path.isfile(file_path):
        return send_from_directory(FRONTEND_DIST, path)
    if "." not in os.path.basename(path) and os.path.isfile(os.path.join(FRONTEND_DIST, 'index.html')):
        return send_from_directory(FRONTEND_DIST, 'index.html')

    return jsonify(error="Not found"), 404


# ============================================================
# MAIN EXECUTION
# ============================================================

if __name__ == '__main__':

    print(
        "Flask server starting..."
    )

    frontend_dir = os.path.abspath(
        os.path.join(
            os.path.dirname(__file__),
            '..',
            'frontend'
        )
    )

    dist_index = os.path.join(
        FRONTEND_DIST,
        'index.html'
    )

    def ensure_frontend_built():

        try:

            npm_exe = (
                'npm.cmd'
                if os.name == 'nt'
                else 'npm'
            )

            lockfile_path = os.path.join(
                frontend_dir,
                'package-lock.json'
            )

            if os.path.exists(
                lockfile_path
            ):

                print(
                    " - Installing frontend dependencies..."
                )

                subprocess.run(
                    [
                        npm_exe,
                        'ci',
                        '--no-audit',
                        '--no-fund'
                    ],
                    check=True,
                    shell=False,
                    cwd=frontend_dir
                )

            else:

                print(
                    " - Installing frontend dependencies..."
                )

                subprocess.run(
                    [
                        npm_exe,
                        'install',
                        '--no-audit',
                        '--no-fund'
                    ],
                    check=True,
                    shell=False,
                    cwd=frontend_dir
                )

            print(
                " - Building frontend..."
            )

            subprocess.run(
                [
                    npm_exe,
                    'run',
                    'build'
                ],
                check=True,
                shell=False,
                cwd=frontend_dir
            )

            if os.path.exists(
                dist_index
            ):

                print(
                    " - Frontend build completed successfully."
                )

        except Exception as build_err:

            print(
                f" - Frontend build failed: {build_err}"
            )


    if os.environ.get(
        'SKIP_BUILD'
    ) == '1':

        print(
            " - SKIP_BUILD=1 set. "
            "Skipping frontend build."
        )

    else:

        if not os.path.exists(
            dist_index
        ):

            print(
                " - Frontend build not found. "
                "Building frontend..."
            )

            ensure_frontend_built()


    print(
        " - ESP32 should POST data to: "
        "http://<your_ip_address>:5000/data"
    )

    print(
        " - React app will fetch from: "
        "http://<your_ip_address>:5000/api/dashboard-data"
    )


    app.run(
        host="0.0.0.0",
        port=5000,
        debug=os.environ.get("FLASK_DEBUG") == "1"
    )
