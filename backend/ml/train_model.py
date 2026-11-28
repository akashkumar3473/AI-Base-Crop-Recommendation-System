
from pathlib import Path

import joblib
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score

# This standalone classifier uses the sample dataset. The deployed crop and
# yield models in backend/ use a different training schema.
backend_dir = Path(__file__).resolve().parents[1]
df = pd.read_csv(backend_dir / "dataset" / "Crop_recommendation.csv")

# Features and labels
X = df.drop("label", axis=1)
y = df["label"]

# Split dataset
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42
)

# Create model
model = RandomForestClassifier(
    n_estimators=100,
    random_state=42
)

# Train model
model.fit(X_train, y_train)

# Predictions
y_pred = model.predict(X_test)

# Accuracy
accuracy = accuracy_score(y_test, y_pred)

print(f"Model Accuracy: {accuracy * 100:.2f}%")

model_path = backend_dir / "models" / "crop_recommendation_model.pkl"
model_path.parent.mkdir(exist_ok=True)
joblib.dump(model, model_path)
print(f"Model saved to {model_path}")
