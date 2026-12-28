# 🌱 BhoomiSense — AI-Powered Smart Farming Platform

### 🌾 Intelligent Crop Recommendation • AI Farming Assistant • Fertilizer Guidance • Sensor Intelligence

**BhoomiSense** is an AI-powered smart farming platform that combines **Machine Learning, Generative AI, agricultural knowledge, and real-time sensor data** to help farmers make better crop and farming decisions.

The platform analyzes soil nutrients, environmental conditions, crop seasons, and sensor information to provide personalized agricultural recommendations through both an ML prediction system and an intelligent AI chatbot.

🚀 **Live Demo:** https://ai-base-crop-recommendation-system-swart.vercel.app/

### Farm notifications and irrigation checks (Phase 2B)

Open the dashboard bell, select a saved farm, search for a town or district and confirm the matching state. Repeat for other farms. Selecting a location enables a three-day [Open-Meteo](https://open-meteo.com/) outlook. Town searches and forecast coordinates go to Open-Meteo. Location preferences and read receipts stay in this browser under the farm ID. Turn off weather alerts to clear a selection. No new database tables, API keys or background delivery services are required.

The open app checks every 30 minutes and on manual refresh. Calendar reminders include incomplete tasks due today or earlier in India. Marking a reminder read leaves the task open. Complete it in Crop calendar. Archived farms and ended cycles are excluded from reminders.

Weather notices use app screening thresholds of 25 mm daily rain, 30 km/h maximum wind, 38°C high, 2°C low or a thunderstorm code. These are planning prompts. Check [IMD forecasts](https://mausam.imd.gov.in/responsive/agromet_adv_ser_district_level_wx_forecast.php) for official information.

For an active crop, enter current root moisture in the advisory. It uses the estimated calendar stage, farm soil and irrigation details, and full-day totals for today and tomorrow. At 10 mm combined forecast rain the app asks for a rainfall check. These totals can include earlier hours. The thresholds are product defaults, not validated local prescriptions. [FAO guidance on effective rainfall](https://www.fao.org/4/x5560e/x5560e04.htm) explains why actual rainfall and root-zone conditions matter. Moisture checks are temporary. Missing forecast days prevent a positive irrigation suggestion.

---

## 🏗️ System Architecture

<img width="1536" height="1024" alt="ChatGPT Image Sep 21, 2026, 10_59_33 PM" src="https://github.com/user-attachments/assets/49792fbf-7794-4365-8524-b23867725d9c" />


## ✨ Key Features

### 🌱 1. ML-Based Crop Recommendation

BhoomiSense predicts suitable crops using important soil and environmental parameters:

* Nitrogen (N)
* Phosphorus (P)
* Potassium (K)
* Temperature
* Humidity
* Soil pH
* Rainfall

The system provides crop recommendations based on the trained Machine Learning model.

### Soil Health Card scanner

Open **Crop Recommendation** and scan a photo or PDF of your Soil Health Card. Recognition runs in the browser. Compare the detected nitrogen, phosphorus, potassium and pH with the card, confirm their units, then apply the values you want to use. The crop form uses elemental nutrient concentrations in mg/kg, which is the sensor display convention.

For a result reported in kg/ha, use the laboratory's conversion factor or the sampling depth and dry soil bulk density used for that report. The review also supports phosphorus reported as P₂O₅ and potassium reported as K₂O. The preview shows values in the units the crop form uses. [Soil Health Card program](https://soilhealth.dac.gov.in/) · [Soil nutrient conversion reference](https://ask.ifas.ufl.edu/publication/HS1229)

### District sowing planner

Run a crop recommendation and select **Plan sowing**. Choose an Indian district or nearby town, enter the planned sowing date and irrigation availability, and check weather risks for each recommended crop. The planner assesses the selected date and the next two days and shows gaps in forecast coverage.

The planner uses the Open-Meteo point forecast for the selected location. The official IMD district data feed requires approved access. The planner flags daily rain of at least 64.5 mm using IMD's heavy-rain threshold. It also checks thunderstorms, freezing air, and a three-day period with zero forecast rain. [Open-Meteo](https://open-meteo.com/) · [IMD district forecast](https://mausam.imd.gov.in/responsive/agromet_adv_ser_district_level_wx_forecast.php) · [IMD forecast criteria](https://mausam.imd.gov.in/imd_latest/contents/pdf/forecasting_sop.pdf)

### Nearby mandi prices

Run a crop recommendation and select **Mandi prices**. Choose a recommended crop and an Indian district or nearby town. BhoomiSense checks the last seven calendar days in India and displays up to 12 recent listings by market, variety and grade. Each row includes the trade date and wholesale modal price in rupees per quintal. The modal price is the price at which most trade was reported for that listing.

The planner's selected district can be reused for prices. When the selected district has no matching reports, the app labels results from elsewhere in the same state. Reporting varies by market and crop. The reports come from AGMARKNET through India API under the Government Open Data License – India. [AGMARKNET dataset](https://data.gov.in/catalog/current-daily-price-various-commodities-various-markets-mandi) · [India API](https://api.dharun.dev/docs/mandi)

### Crop profitability

Choose **Compare profitability** after a crop recommendation. Compare up to three crops for the same field by entering expected yield in quintals per acre, cultivation expenses, irrigation costs, harvesting and selling costs, and a selling price per quintal. You can copy a recent mandi price into the estimate and edit it for your expected harvest price.

The calculator shows estimated profit per acre and for the whole field, return on investment, and the selling price needed to break even. Adjust the yield and price drops to see how lower sales could affect profit while costs stay fixed. Profitability estimates use the yields you enter.

### Crop health check

Open **Crop health** and choose the crop. Select **Close-up of one leaf** to screen a sharp photo of an affected leaf. Choose **Whole plant or wider view** for a full plant, stem, ear, fruit, or field photo and use the observation checklist. The photo stays on your device. The browser downloads and verifies the model files when needed.

Photo screening covers selected leaf conditions on rice, maize, tomato, potato, and bell pepper. Each crop shows its coverage before analysis. The maize pest checklist uses the signs you report. The visible damage rating is your estimate for the photographed leaf. The results link to practical scouting guidance and help you decide which photos to show your local Krishi Vigyan Kendra. [ICAR crop advisories](https://icar.gov.in/en/icar-kharif-agro-advisories-farmers-2025-0) · [University of Minnesota Extension disease guidance](https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/disease-management/early-blight-in-tomato-and-potato)

BhoomiSense downloads pinned models by Santhosh A (rice), Gopina (maize), Ashwanth Kumaravel (tomato), and imaflower (potato and bell pepper). Hasan et al. published the rice images under CC BY 4.0. The other models use PlantVillage images from Mohanty, Hughes, and Salathé, available under CC BY-SA 3.0. The models provide preliminary screening and their accuracy on BhoomiSense users’ fields has yet to be established. [Rice model](https://github.com/san342147/khetlens/blob/5b8a64be7fbcfcef5a85159bfa90bf63cefbb2af/models/card.md) · [Rice dataset](https://doi.org/10.17632/hx6f852hw4.2) · [Maize model](https://huggingface.co/Gopina/maize-disease-classifier) · [Tomato model](https://github.com/rabbive/plant-disease-detection/tree/e6ba5877d9e20aaf893c64b2610d21f940317d8c) · [Potato and bell pepper model](https://huggingface.co/imaflower/plantvillage-mobilenetv3) · [PlantVillage dataset](https://huggingface.co/datasets/mohanty/PlantVillage)

---

### 🤖 2. AI Farming Chatbot

BhoomiSense includes a farming assistant that answers common questions and explains the crop recommendation from your current session. It can use Hugging Face for open-ended questions when a model is configured.

Choose a language in the assistant, tap the microphone, and review or edit the transcript before sending it. Voice questions are read aloud by default when your device has a matching voice. You can turn automatic playback off or use **Listen** beside a reply. The assistant supports English, Hindi, Bengali, Marathi, Punjabi, Gujarati, Tamil, Telugu, Odia, Kannada and Malayalam.

Microphone recognition and read-aloud use your browser and device's speech services, so language availability varies. The browser may send audio to its recognition service. BhoomiSense sends the transcript to its chat API. You can still type and read replies when speech is unavailable. [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API)

The chatbot can understand agricultural questions and provide contextual guidance related to:

* 🌱 Crop selection
* 🌾 Crop cultivation
* 🧪 Soil conditions
* 💊 Fertilizers
* 🌦️ Weather and environmental conditions
* 📊 ML prediction results
* 📡 Sensor readings
* 🗓️ Agricultural seasons
* 🌱 Kharif crops
* 🌾 Rabi crops
* 🌻 Zaid crops

Seasonal suggestions include examples from Indian crop calendars. Check the sowing window for your district and variety before planting. [ICAR crop calendar](https://www.icar.gov.in/sites/default/files/Circulars/India_BRICS_Agriculture_Report.pdf) · [Bihar Agriculture Department](https://betastate.bihar.gov.in/krishi/introduction)

---

### 🧠 3. ML Prediction Awareness

The AI chatbot is designed to work with the crop prediction workflow.

It can use the available prediction context, including:

* Predicted crop
* Top-5 crop predictions
* Soil NPK values
* pH
* Temperature
* Humidity
* Rainfall

This creates a more interactive experience than a traditional crop-prediction application.

---

### 📊 4. Top-5 Crop Predictions

Instead of returning only one prediction, BhoomiSense can provide the **Top-5 predicted crops**, allowing users to compare multiple possible crops.

Example:

```text
1. Rice
2. Maize
3. Cotton
4. Banana
5. Chickpea
```

---

### 📡 5. Live Sensor Data Awareness

BhoomiSense can work with live/connected sensor information to support smart farming applications.

Potential environmental parameters include:

* 🌡️ Temperature
* 💧 Humidity
* 🌱 Soil moisture
* 🧪 Soil parameters
* 🌦️ Environmental conditions

Sensor information can be incorporated into the AI-assisted farming workflow.

---

### 🗓️ 6. Crop Season Intelligence

The platform includes agricultural season information for:

| Season     | Examples                        |
| ---------- | ------------------------------- |
| 🌧️ Kharif | Rice, Maize, Cotton, Soybean    |
| ❄️ Rabi    | Wheat, Chickpea, Mustard, Peas  |
| ☀️ Zaid    | Watermelon, Muskmelon, Cucumber |

This allows the system to provide more context-aware crop recommendations.

---

### 💊 7. Fertilizer Recommendations

BhoomiSense provides fertilizer-related guidance based on crop and soil conditions.

The system can consider:

* Nitrogen
* Phosphorus
* Potassium
* Soil pH
* Selected/predicted crop
* Agricultural context

> ⚠️ Fertilizer recommendations should be treated as informational guidance and validated with local agricultural experts or soil-test results before application.

---

## 🏗️ System Architecture

```text
                    🌱 BhoomiSense
                         │
                         ▼
              ┌─────────────────────┐
              │    User Interface   │
              │   React / Web App   │
              └──────────┬──────────┘
                         │
            ┌────────────┴────────────┐
            │                         │
            ▼                         ▼
   🌱 Crop Prediction          🤖 AI Chatbot
            │                         │
            ▼                         ▼
    Machine Learning          Hugging Face AI
       Prediction                  Model
            │                         │
            └────────────┬────────────┘
                         │
                         ▼
                🧠 Farming Context
                         │
          ┌──────────────┼──────────────┐
          ▼              ▼              ▼
      Soil Data      Sensor Data    Crop Seasons
          │              │              │
          └──────────────┼──────────────┘
                         ▼
               📊 Agricultural
                 Recommendations
                         │
                         ▼
                🌾 Farmer Decision
```

---

## 🔄 Application Workflow

```text
User
 │
 ▼
Enter Soil & Environmental Data
 │
 ├── N
 ├── P
 ├── K
 ├── Temperature
 ├── Humidity
 ├── pH
 └── Rainfall
 │
 ▼
Machine Learning Model
 │
 ▼
Crop Prediction
 │
 ├── Best Crop
 └── Top-5 Predictions
 │
 ▼
AI Farming Assistant
 │
 ├── Crop Guidance
 ├── Fertilizer Guidance
 ├── Season Information
 ├── Sensor Context
 └── Agricultural Q&A
 │
 ▼
🌱 Smart Farming Recommendation
```

---

## 🧠 AI + Machine Learning

BhoomiSense combines two major intelligence layers:

### Machine Learning Layer

The ML model is responsible for numerical crop prediction based on agricultural parameters.

```text
N + P + K
    +
Temperature
    +
Humidity
    +
pH
    +
Rainfall
    ↓
Machine Learning Model
    ↓
Crop Prediction
```

### Generative AI Layer

The AI chatbot provides natural-language interaction and agricultural assistance.

```text
User Question
      ↓
AI Chatbot
      ↓
Agricultural Context
      +
ML Prediction Context
      +
Sensor Context
      ↓
AI-Generated Response
```

---

## 🛠️ Technology Stack

### Frontend

* React.js
* JavaScript / TypeScript
* HTML5
* CSS3
* Responsive Web UI

### Backend

* Python
* Flask
* SQLAlchemy with SQLite or PostgreSQL
* REST APIs

### Machine Learning

* Scikit-learn
* Pandas
* NumPy
* Pickle

### AI

* Hugging Face
* AI-powered chatbot
* Context-aware agricultural responses

### Deployment

* GitHub
* Vercel — Frontend
* Render — Backend

---

## 📊 Input Parameters

| Parameter   | Description                |
| ----------- | -------------------------- |
| N           | Nitrogen content in soil   |
| P           | Phosphorus content in soil |
| K           | Potassium content in soil  |
| Temperature | Environmental temperature  |
| Humidity    | Environmental humidity     |
| pH          | Soil acidity/alkalinity    |
| Rainfall    | Expected/recorded rainfall |

---

## 🌾 Supported Intelligence

BhoomiSense combines multiple information sources:

```text
                    BhoomiSense AI
                          │
       ┌──────────────────┼──────────────────┐
       │                  │                  │
       ▼                  ▼                  ▼
   ML Model          Sensor Data       Agriculture DB
       │                  │                  │
       └──────────────────┼──────────────────┘
                          │
                          ▼
                    AI Assistant
                          │
             ┌────────────┼────────────┐
             ▼            ▼            ▼
         Crop Advice  Fertilizer    Season Info
```

---

## 📁 Project Structure

```text
BhoomiSense/
│
├── frontend/
│   ├── src/
│   ├── public/
│   ├── components/
│   ├── pages/
│   └── ...
│
├── backend/
│   ├── app/
│   ├── models/
│   ├── routes/
│   ├── services/
│   ├── chatbot/
│   ├── requirements.txt
│   └── ...
│
├── model/
│   └── crop_prediction_model.pkl
│
├── .env
├── .gitignore
└── README.md
```

> The exact structure may vary depending on your current repository organization.

---

## ⚙️ Installation & Setup

Run these commands from the repository root with Python 3.11 and Node.js installed.

### Start Flask

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe -m flask --app app run
```

On macOS or Linux, use `.venv/bin/python` in place of `.\.venv\Scripts\python.exe`. Flask listens on `http://127.0.0.1:5000`.

The assistant can answer common farming questions without an API key. For open-ended chat, configure `HUGGINGFACE_API_KEY` with inference access and available credits. Set `HUGGINGFACE_MODEL` to choose a supported chat model.

### Continue with Google (optional)

**Sign in** and **Create account** both support Google's account chooser. Email and password continue to work when Google is disabled or unavailable. The Google button stays hidden until Flask has a web client ID.

1. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), select or create a project. If prompted, choose **Get started**, enter **BhoomiSense**, supply the support and contact emails, and select **External** for users outside your organization. See [Google's setup guide](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid).
2. Choose **Clients → Create client → Web application**. Under **Authorized JavaScript origins**, add `http://localhost` and `http://localhost:5173` for development. If Vite uses another port, add that exact origin too. Leave redirect URIs empty. This integration uses the popup callback.
3. Copy the public client ID ending in `.apps.googleusercontent.com`. Set `GOOGLE_CLIENT_ID` to this value in the backend environment or in the ignored `backend/.env` file. No client secret or Vite Google setting is needed. Restart Flask, start Vite, then open [the local sign-in page](http://localhost:5173/#signin). Use the exact hostname registered in Google.
4. Choose **Continue with Google**. For an existing account, select the matching email and enter the **BhoomiSense password** once. Check that the same farms and history appear and that email sign-in still works. For a new account, confirm your name, city and phone. Sign out, open a fresh browser session and choose the same Google account again. New Google-only accounts use Google to return and have no usable local password.

Flask [verifies the Google ID token](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token) before looking up the stable Google subject. A matching email by itself cannot sign someone into an existing account. The app stores the account link and uses the usual BhoomiSense session. It does not save the Google credential. Keep the owner on a password-backed account. Signing in with Google still requires the owner's BhoomiSense password to unlock **Admin**.

For a future hosted release, first have the database owner review and apply [the Google account migration](backend/migrations/google_identities.sql) after approval, with the backend role substituted for `bhoomi_api`. It creates an empty link table and grants only read and insert access. Add the exact HTTPS frontend origin (currently `https://ai-base-crop-recommendation-system-swart.vercel.app`) to the production web client, configure branding and audience for the intended users, then set `GOOGLE_CLIENT_ID` on the backend. Use the frontend origin without a path or hash. Removing the setting hides Google sign-in and preserves existing links, but Google-only users will need it restored to sign in.

### Crop calendar and daily tasks (Phase 2A)

1. Open **My farms** and add or select an active farm. Choose **Start cultivation** on the farm, a new crop result, or **Recommendation history → View details**. On mobile the **Crop calendar** is under **More**.
2. Check the farm, area in hectares, crop, variety, sowing date and days to harvest. The crop field also accepts names outside the suggestions. Choose **Create calendar**. Farm and recommendation records are left intact.
3. In **Daily tasks**, review every active farm's open tasks through today or switch to the next seven days. Tick a task to complete it and untick to reopen. Dates use India Standard Time. Pick a date on the monthly calendar to see that day's tasks or add your own for today or later.
4. In **Growth tracker**, use **Log growth** to record an observed stage and an optional note from sowing through today. The progress bar measures time only. **End cycle** requires confirmation, stops reminders and preserves a read-only record. Archiving a farm pauses its reminders and edits until restored.

Example using sample dates: maize sown on 15 June 2027 with a 125-day duration gives an estimated 18 October 2027 harvest. The actual date depends on variety and conditions. The calendar schedules checks, not automatic instructions to irrigate, spray, fertilize or harvest. It skips reminders that predate calendar creation. Scouting and moisture reminders recur every seven days, or every 30 days for cycles longer than a year.

Suggested durations are rounded midpoints of the indicative ranges in [FAO training manual 3, tables 6–7](https://www.fao.org/4/s2022e/s2022e07.htm). Adjust them using seed information and local advice. Maize means grain maize. Within supported ranges, stage dates interpolate between FAO examples. Rice uses an illustrative tropical pattern with about 35 reproductive days and 30 ripening days, based on [PhilRice, figure 2.6](https://www.philrice.gov.ph/wp-content/uploads/2023/05/Rice-Breeding-Manual_May-2023.pdf#page=41). For other crops or durations outside the reference range, enter a duration and record stages manually. No sensor or weather readings are used to infer growth.

SQLite creates the three missing tables at startup. For PostgreSQL, the separately approved database owner migration is [cultivation.sql](backend/migrations/cultivation.sql), after the farm workspace migration. Review the runtime role name before applying. The application does not create these tables on Neon. Run backend tests with `python -m unittest discover -s backend/tests` from the repository root and date tests with `node --test tests/calendar.test.mjs` from `frontend`.

### My farms, profile and recommendation history

Sign in to use your personal workspace. On a phone, open **More** for the farm list, history and account controls.

* **My profile** is under your name in the sidebar. Update your full name, city and phone. The city is the default for weather lookups and new farms. The sign-in email and account role stay unchanged.
* **My farms** → **Add farm** saves a field name, district or nearby city and area. Choose hectares or acres. You can add irrigation availability, soil type, current and previous crops, a soil test date, N, P and K in mg/kg, and pH. Leave unknown readings blank. An actual zero is kept. Archive unused fields and restore them later.
* **Get recommendation** on a farm fills the area, known soil readings and weather location. Check the season, weather and measured values. Selecting another farm resets weather and missing measurements. The sowing planner starts with the farm's irrigation setting. Editing the prediction form does not change a saved farm.
* **Recommendation history** lists new signed-in results, newest first. Filter by farm, including archived farms. **View details** shows the submitted readings, season, crop rankings, yield estimates and fertilizer guidance. **Reuse inputs** opens a fresh form. Check the values before submitting again. A farm rename preserves the original name on earlier results. Reusing an archived farm's result starts without a linked farm.

The normal login token authenticates these requests. The server scopes each query to the signed-in account. The admin directory cannot read another farmer's fields or prediction history. Anonymous predictions and earlier results from before history was enabled are unavailable in history. A failed history write displays a warning alongside the prediction.

### Local database

On first start, Flask creates `backend/instance/bhoomisense.sqlite3` and a private `backend/instance/session.key`. This works without a separate database server. Both files are ignored by Git. Keep this folder private. The database contains contact information and password hashes.

* `bhoomi_users` stores the farmer's name, normalized email, phone, city, password hash and registration time. Accounts persist after a restart. Sessions expire after one day. A new sign-in uses the same account.
* `bhoomi_google_identities` links one Google subject to one user ID. Deleting the user removes this link automatically.
* `bhoomi_sensor_readings` stores each accepted ESP32 update with a UTC timestamp. A partial update keeps previous values for missing fields. Send `null` or `"N/A"` to clear a reading. The dashboard returns the latest 50 snapshots and the assistant reads the latest one. Older rows remain in the database.
* `bhoomi_farms` stores the owner's fields, normalized area in hectares, optional soil test values and archive status.
* `bhoomi_recommendations` stores a timestamped copy of the validated inputs and model result, with an optional farm ID and name. The stored result excludes session and assistant context tokens.
* The sensor feed is shared across users. The existing `/data` and `/api/dashboard-data` endpoints have no device or per-farm authentication. Use a trusted network. Photographs, scanned documents and chat messages are not stored. Values applied to a recommendation become part of that saved result.

Accounts from the old in-memory version cannot be recovered once that process stops. Register once in the updated app, stop and restart Flask, then sign in again with the same email and password.

To back up SQLite, stop all backend processes and copy `backend/instance/bhoomisense.sqlite3` to a private backup location. To restore, stop Flask, save a separate copy of the current database and put the backup back at the same path. Replacing or losing the signing key ends existing sessions but preserves accounts.

### Optional PostgreSQL database

Set `DATABASE_URL` and a stable, private `SECRET_KEY` in the backend environment or a Git-ignored `backend/.env`. Use a PostgreSQL URL such as `postgresql://USER:PASSWORD@HOST:5432/DATABASE` with the connection settings supplied by the database administrator. Use a dedicated database with permission to create tables. Keep these secrets out of Vite and the browser. Use persistent storage when hosting the app.

SQLite creates missing tables at startup. On PostgreSQL, Flask only initializes the base account and sensor tables. Before releasing the personal workspace, have the database owner review [the farm workspace migration](backend/migrations/farm_workspace.sql) and replace `bhoomi_api` with the actual backend role. Apply it once to an approved database after the base tables and account management changes exist. It creates the two personal tables and indexes, grants profile updates on name, city and phone, permits farm creation and editing, and permits reading and inserting recommendations. It does not backfill previous predictions. The runtime role does not need table creation rights once provisioned.

Pointing to a different database does not transfer existing records. If a configured database fails to connect, the app reports an error instead of creating a second local database.

Run the isolated database tests from the repository root with `python -m unittest discover -s backend/tests -v` in the activated Python environment.

### Website registrations and the desktop viewer

The Vercel frontend uses `VITE_API_URL` to reach Flask. Keep all database connection strings, signing keys and viewer credentials out of Vite, Git and screenshots.

1. For a hosted installation, use a dedicated PostgreSQL database. Configure the Render backend with the provider's TLS-enabled `DATABASE_URL` and a stable random `SECRET_KEY`. On Render the app refuses to start if either is missing or the database is SQLite. Set these before deploying.
2. On the owner's computer only, run `python backend/pair_viewer.py`. This creates a private signing key in the ignored `backend/instance` directory. Repeating the command reuses that key.
3. Set `BHOOMI_VIEWER_PUBLIC_KEY` on the backend to the contents of `backend/instance/viewer-public.txt`. Keep `viewer-private.pem` on the owner's computer. Anyone able to read this file can request registration details. To revoke access, clear the public key on the backend and redeploy.
4. Open the paired desktop viewer, select **Live users**, then **Refresh**. New accounts appear first. Local accounts remain in SQLite. The viewer does not copy website accounts into the local database.

The read-only `GET /api/owner/registrations` route is disabled without a public key. Each request needs a short-lived viewer signature covering the page and phone visibility. Website login tokens have no access. Responses omit password hashes and hide phone numbers unless requested.

### Admin dashboard

Sign in on the website with the designated owner account and select **Admin**. The dashboard lists registrations in groups of 20, newest first. Search by name, city, email or phone. Select a row to review the account ID, registration time and status. **Show phone numbers** requests those fields from the server. **Lock dashboard** clears the directory from the current tab.

* **Block user** keeps the registration and prevents sign-in. Existing sessions fail server verification immediately. Open tabs check every minute while visible and when they return to the foreground or reconnect. Public endpoints, including the shared sensor feed, remain public.
* **Unblock user** allows a fresh sign-in. Previous sessions stay invalid.
* **Delete user** requires the owner's current password and an explicit confirmation. It permanently removes the registration from the active database, including contact details, password hash, farms and recommendation history. The email can be registered again with a new account ID. Shared sensor readings are unaffected.

The website cannot block, unblock or delete the configured owner. The server checks the owner ID, admin session and target account version on each change. If another tab has changed the account, review the refreshed list before trying again. The paired desktop viewer remains read-only.

For existing databases the app adds `blocked` and `account_version` on startup if missing. For a restricted PostgreSQL application role, have the database owner apply [the account management migration](backend/migrations/account_management.sql) before deployment, substituting the actual role name. Moderation needs permission to delete registrations and to update these two columns.

To designate the owner, verify the account in the paired viewer and set `BHOOMI_ADMIN_USER_ID` on the backend to its exact account ID. Redeploy after changing this setting. Leave it unset to disable web admin access. Each database has separate account IDs. Neither the email address nor signup order determines who has access.

An owner password sign-in or a successful `POST /api/admin/unlock` gives the tab a separate 15-minute token, held in memory. After a reload or timeout, enter the owner password again. The server checks the signed token, its audience, the configured owner ID and the current account on every directory request. Lock and sign-out discard the tab's token. To revoke all web admin access before outstanding tokens expire, clear the setting and redeploy. The paired desktop viewer is managed separately.

### Start Vite

In a second terminal from the repository root, run the following commands.

```bash
cd frontend
npm ci
npm run dev
```

Vite listens on `http://localhost:5173` and proxies API requests to Flask. Set `VITE_API_URL` to the Flask origin when deploying the frontend separately.

City temperature lookups and the five-day forecast use the [Open-Meteo non-commercial API](https://open-meteo.com/en/terms) by default. To use OpenWeather instead, configure `VITE_OPENWEATHER_API_KEY` with a key intended for browser requests. For local development, put it in `frontend/.env.local` and restart Vite.

Run `npm run build` in `frontend` to produce the static bundle in `frontend/dist`.

---

## 🔌 API Workflow

The application follows a frontend → backend → AI/ML architecture.

```text
Frontend
   │
   ├── Crop Prediction Request
   │
   └── Chatbot Request
          │
          ▼
        Flask
          │
     ┌────┴─────┐
     ▼          ▼
 ML Prediction  AI Service
     │          │
     └────┬─────┘
          ▼
      JSON Response
          │
          ▼
       Frontend
```

---

## 🚀 Deployment Architecture

BhoomiSense uses a separate frontend and backend deployment architecture.

```text
                    GitHub
                       │
            ┌──────────┴──────────┐
            │                     │
            ▼                     ▼
        Vercel                  Render
       Frontend                 Backend
            │                     │
            └──────────┬──────────┘
                       │
                       ▼
                 🌱 BhoomiSense
```

### Frontend

Deployed using:

**Vercel**

### Backend

Deployed using:

**Render**

### Source Code

Hosted using:

**GitHub**

---

## 🌐 Live Application

🚀 **BhoomiSense Live Demo**

https://ai-base-crop-recommendation-system-swart.vercel.app/

---

## 🔐 Security

API credentials should always be stored using environment variables.

Do **not** commit:

```text
.env
API keys
Access tokens
Secret keys
Private credentials
```

Recommended `.gitignore` entries:

```gitignore
.env
.env.local
.env.production
venv/
__pycache__/
node_modules/
*.pyc
```

---

## 🎯 Future Improvements

BhoomiSense can be extended with:

* 📡 IoT-based real-time soil monitoring
* 🌦️ Weather API integration
* 🛰️ Satellite-based crop monitoring
* 🗺️ GPS-based agricultural recommendations
* 📷 Plant disease detection using Computer Vision
* 📈 Crop yield prediction
* 💰 Market price prediction
* 🧑‍🌾 Regional-language AI assistant
* 📱 Android/mobile application
* 🔔 Smart irrigation alerts
* 🌱 Soil health monitoring
* 📊 Farmer analytics dashboard

---

## 🌟 Vision

The goal of **BhoomiSense** is to combine **Artificial Intelligence, Machine Learning, IoT, and agricultural data** into a single platform that can help farmers make more informed and data-driven decisions.

```text
                    🌱 BhoomiSense

        Sense → Analyze → Predict → Recommend

             🌾 Smarter Farming with AI
```

---

## 👨‍💻 Developer

**Akash Kumar**

B.Tech — Computer Science and Engineering

### Areas of Interest

* Artificial Intelligence
* Machine Learning
* Computer Vision
* IoT
* Embedded Systems
* Smart Agriculture
* Robotics

---

## ⭐ Support

If you find this project useful, consider giving the repository a ⭐ on GitHub.

---

## 📜 License

This project is intended for educational, research, and demonstration purposes.

Add an appropriate open-source license to the repository if you plan to distribute or reuse the project publicly.
