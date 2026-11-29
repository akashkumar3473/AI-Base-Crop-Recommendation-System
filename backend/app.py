import math
import os
import secrets
import subprocess
from collections import deque
from datetime import datetime, timedelta, timezone
from threading import Lock

import jwt
from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
from itsdangerous import BadSignature, URLSafeSerializer
from werkzeug.security import check_password_hash, generate_password_hash, safe_join

if __package__:
    from .chatbot import CHAT_LANGUAGES, ask_crop_chatbot
    from .fertilizer_data import fertilizer_dictionary
    from .mandi_prices import MandiPricesUnavailable, lookup_mandi_prices
    from .ml_service import ml_service
else:
    from chatbot import CHAT_LANGUAGES, ask_crop_chatbot
    from fertilizer_data import fertilizer_dictionary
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

CORS(app)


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
# JWT SECRET KEY
# ============================================================

app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY') or secrets.token_hex(32)
prediction_serializer = URLSafeSerializer(app.config['SECRET_KEY'], salt="crop-prediction-chat")


# ============================================================
# USER DATA STORE
# ============================================================

users_db = {}
users_lock = Lock()


# ============================================================
# GLOBAL DATA STORES
# ============================================================

latest_sensor_data = {
    'nitrogen': 'N/A',
    'phosphorus': 'N/A',
    'potassium': 'N/A',
    'ph': 'N/A',
    'moisture': 'N/A',
    'ec': 'N/A',
    'temperature': 'N/A'
}


sensor_history = deque(maxlen=50)
sensor_lock = Lock()


# ============================================================
# ESP32 SENSOR DATA
# ============================================================

@app.route('/data', methods=['POST'])
def receive_data():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify(message="Sensor data must be a JSON object"), 400

    updates = {}
    for key in latest_sensor_data.keys() & data.keys():
        value = data[key]
        if value is None or value == "N/A":
            updates[key] = "N/A"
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

    with sensor_lock:
        now = datetime.now().astimezone()
        latest_sensor_data.update(updates)
        sensor_history.append({
            **latest_sensor_data,
            "time": now.strftime("%H:%M:%S"),
            "timestamp": now.astimezone(timezone.utc).isoformat(),
        })

    return jsonify(message="Data received successfully!"), 200


def _issue_auth_token(email, user):
    profile = {"name": user["name"], "city": user["city"], "email": email}
    token = jwt.encode(
        {**profile, "exp": datetime.now(timezone.utc) + timedelta(days=1)},
        app.config["SECRET_KEY"],
        algorithm="HS256",
    )
    return profile, token


@app.route('/api/auth/register', methods=['POST'])
def register():
    data = request.get_json(silent=True)
    fields = ("email", "password", "name", "city", "phone")
    if not isinstance(data, dict) or any(
        not isinstance(data.get(key), str) or not data[key].strip() for key in fields
    ):
        return jsonify(error="All fields are required"), 400

    email = data["email"].strip().lower()
    password = data["password"]
    if len(password) < 6:
        return jsonify(error="Password must be at least 6 characters long"), 400

    with users_lock:
        if email in users_db:
            return jsonify(error="User already exists"), 400

    user = {
        "password": generate_password_hash(password),
        "name": data["name"].strip(),
        "city": data["city"].strip(),
        "phone": data["phone"].strip(),
    }
    with users_lock:
        if email in users_db:
            return jsonify(error="User already exists"), 400
        users_db[email] = user

    profile, token = _issue_auth_token(email, user)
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
    with users_lock:
        user = users_db.get(email)
    if not user or not check_password_hash(user["password"], data["password"]):
        return jsonify(error="Invalid credentials"), 401

    profile, token = _issue_auth_token(email, user)
    return jsonify(message="Login successful", token=token, user=profile), 200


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
            options={"require": ["exp", "email", "name", "city"]},
        )
    except jwt.ExpiredSignatureError:
        return jsonify(error="Token has expired"), 401
    except jwt.InvalidTokenError:
        return jsonify(error="Invalid token"), 401

    return jsonify(
        valid=True,
        user={"name": payload["name"], "city": payload["city"], "email": payload["email"]},
    ), 200


# ============================================================
# ML CROP PREDICTION
# ============================================================

@app.route('/predict', methods=['POST'])
def predict_crops():
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not data:
        return jsonify(error="Provide prediction inputs as a JSON object"), 400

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
    return jsonify(
        **prediction_context,
        predictions=predictions,
        context_token=prediction_serializer.dumps(prediction_context),
    ), 200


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

    with sensor_lock:
        sensor_data = latest_sensor_data.copy()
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
    with sensor_lock:
        latest = latest_sensor_data.copy()
        history = list(sensor_history)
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
