"""Private line-based inference worker. Started only by district_insights.py."""
import hashlib
import json
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn

MODEL_SHA = "c8c4cea92213d09bb8e1dd5e828f59b5fb7d608ba6cb85d7286574bda8137731"


def load():
    if sklearn.__version__ != "1.6.1":
        raise RuntimeError("District pipeline requires scikit-learn 1.6.1")
    model = Path(__file__).parent / "data" / "district_crop_model_v2.pkl"
    with model.open("rb") as source:
        if hashlib.file_digest(source, "sha256").hexdigest() != MODEL_SHA:
            raise RuntimeError("Unexpected district model file")
        source.seek(0)
        pipeline = joblib.load(source)
    pipeline.steps[-1][1].n_jobs = 1
    return pipeline


def predict_many(pipeline, rows):
    frame = pd.DataFrame(rows)
    if list(frame.columns) != list(pipeline.feature_names_in_):
        raise ValueError("Feature mismatch")
    probabilities = pipeline.predict_proba(frame)
    if probabilities.shape[1] < 3 or not np.isfinite(probabilities).all():
        raise ValueError("Invalid model output")
    return [[{"crop": str(pipeline.classes_[i]), "probability": float(row[i])}
             for i in np.argsort(-row, kind="stable")[:3]] for row in probabilities]


if __name__ == "__main__":
    model = load()
    for line in sys.stdin:
        payload = json.loads(line)
        if isinstance(payload, list):
            result = predict_many(model, payload)
        else:
            result = predict_many(model, [payload])[0]
        print(json.dumps(result, allow_nan=False), flush=True)
