import logging
import math
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

logger = logging.getLogger(__name__)

CROP_FEATURES = (
    "Crop_Type", "N", "P", "K", "pH", "rainfall", "temperature", "Area_in_hectares",
)
YIELD_FEATURES = (CROP_FEATURES[0], "Crop", *CROP_FEATURES[1:])
NUMERIC_INPUTS = {
    "N": (80, 0, None),
    "P": (40, 0, None),
    "K": (40, 0, None),
    "pH": (6.5, 0, 14),
    "rainfall": (1000, 0, None),
    "temperature": (25, -50, 60),
    "Area_in_hectares": (1, 0, None),
}
MAX_MODEL_INPUT = float(np.finfo(np.float32).max)
DEFAULT_CROP_TYPES = ("kharif", "rabi", "summer", "whole year")


class CropRecommendationService:
    def __init__(self):
        self.crop_model = None
        self.yield_model = None
        self.crop_type_encoder = None
        self.crop_encoder = None
        self.models_loaded = False
        self.load_models()

    def load_models(self):
        """Load the classifier, regressor and encoders shipped with the API."""
        model_dir = Path(__file__).resolve().parent
        try:
            crop_model = joblib.load(model_dir / "crop_prediction_model.pkl")
            yield_model = joblib.load(model_dir / "yield_prediction_model.pkl")
            crop_type_encoder = joblib.load(model_dir / "crop_type_encoder.pkl")
            crop_encoder = joblib.load(model_dir / "crop_encoder.pkl")
        except Exception:
            logger.exception("Could not load the crop and yield models")
            self.models_loaded = False
            return False

        self.crop_model = crop_model
        self.yield_model = yield_model
        self.crop_type_encoder = crop_type_encoder
        self.crop_encoder = crop_encoder
        self.models_loaded = True
        return True

    def predict_top_5_crops_and_yields(self, input_data, *, validated=False):
        """Rank crop classes and estimate each selected crop's yield in one batch."""
        if not self.models_loaded:
            raise RuntimeError("ML models are unavailable")

        data = input_data if validated else self.validate_input_data(input_data)
        crop_features = pd.DataFrame([data], columns=CROP_FEATURES)
        probabilities = self.crop_model.predict_proba(crop_features)[0]
        ranked_indices = np.argsort(probabilities)[-5:][::-1]

        # Probability columns follow the classifier's class labels, which may
        # omit some labels known to the encoder.
        crop_labels = self.crop_model.classes_[ranked_indices]
        crop_names = self.crop_encoder.inverse_transform(crop_labels)
        yield_features = pd.DataFrame({**data, "Crop": crop_labels}, columns=YIELD_FEATURES)
        yields = self.yield_model.predict(yield_features)

        return [
            {
                "Crop": crop_name,
                "Predicted_Yield_t_ha": round(float(predicted_yield), 2),
                "Rank": rank,
                "Probability": round(float(probabilities[index]), 4),
            }
            for rank, (crop_name, predicted_yield, index) in enumerate(
                zip(crop_names, yields, ranked_indices), start=1
            )
        ]

    def get_crop_type_mapping(self):
        crop_types = (
            self.crop_type_encoder.classes_ if self.crop_type_encoder is not None
            else DEFAULT_CROP_TYPES
        )
        return {str(crop_type): index for index, crop_type in enumerate(crop_types)}

    def validate_input_data(self, data):
        """Apply defaults for omitted fields and reject invalid supplied values."""
        if not isinstance(data, dict):
            raise ValueError("Prediction inputs must be a JSON object")

        season_mapping = self.get_crop_type_mapping()
        crop_type = data.get("Crop_Type", "kharif")
        if isinstance(crop_type, str):
            crop_type = crop_type.strip().lower()
            if crop_type == "zaid":
                crop_type = "summer"
            crop_type = season_mapping.get(crop_type, crop_type)

        try:
            if isinstance(crop_type, bool):
                raise ValueError
            crop_type = float(crop_type)
            if crop_type not in season_mapping.values():
                raise ValueError
        except (TypeError, ValueError, OverflowError):
            raise ValueError("Crop_Type must be kharif, rabi, zaid or whole year") from None

        validated = {"Crop_Type": int(crop_type)}
        for key, (default, lower, upper) in NUMERIC_INPUTS.items():
            value = data.get(key, default)
            try:
                if isinstance(value, bool):
                    raise ValueError
                value = float(value)
            except (TypeError, ValueError, OverflowError):
                raise ValueError(f"{key} must be a number") from None

            if not math.isfinite(value) or abs(value) > MAX_MODEL_INPUT:
                raise ValueError(f"{key} must be a finite number within the model's range")
            if key == "Area_in_hectares" and value <= 0:
                raise ValueError(f"{key} must be greater than 0")
            if upper is not None and not lower <= value <= upper:
                raise ValueError(f"{key} must be between {lower} and {upper}")
            if value < lower:
                raise ValueError(f"{key} must be at least {lower}")
            validated[key] = value

        return validated

    def get_model_info(self):
        if not self.models_loaded:
            return {"status": "Models not loaded", "error": "Failed to load ML models"}

        return {
            "status": "Models loaded successfully",
            "crop_model": type(self.crop_model).__name__,
            "yield_model": type(self.yield_model).__name__,
            "crop_encoder_classes": len(self.crop_encoder.classes_),
            "crop_type_encoder_classes": len(self.crop_type_encoder.classes_),
        }


ml_service = CropRecommendationService()
