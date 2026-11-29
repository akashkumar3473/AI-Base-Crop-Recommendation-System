import re

try:
    from .crop_seasons import crop_seasons
except ImportError:
    from crop_seasons import crop_seasons


_CROP_CHOICE = re.compile(
    r"\b(?:which|what|best|suitable|top) crops?\b|\bwhat (?:can|should) (?:i|we) (?:plant|grow)\b|"
    r"\bcrops? (?:recommend\w*|suggest\w*|sugget\w*|choice|options?)\b|"
    r"\b(?:recommend\w*|suggest\w*)\b.*\bcrops?\b|\b(?:my|latest) (?:prediction|recommendation|crop result)\b"
)
_SEASON = re.compile(r"\b(kharif|rabi|zaid)\b")
_READINGS = {
    "nitrogen": "Nitrogen (N)", "phosphorus": "Phosphorus (P)", "potassium": "Potassium (K)",
    "ph": "pH", "temperature": "Temperature", "moisture": "Moisture", "ec": "Electrical conductivity",
    "rainfall": "Rainfall",
}

_TOPICS = (
    (r"\b(?:pests?|insects?|diseases?|fungus|fungal|pesticides?|sprays?|wilt\w*|spots?|yellow\w*)\b",
     "Check several affected and healthy plants, including the underside of leaves. Note whether you see insects, spots, yellowing, or wilting and whether it starts on older leaves. Tell me the crop, its growth stage, and when the symptoms began. Ask your local Krishi Vigyan Kendra for identification before applying a pesticide."),
    (r"\b(?:irrigat\w*|water\w*|drought|drip|mulch\w*|drainage)\b",
     "Check moisture below the soil surface where the roots grow before irrigating. Soil type, crop stage, and recent rain affect when you need to water. For most upland crops, avoid letting water stand around the roots. What crop are you growing, and what kind of soil do you have?"),
    (r"\b(?:fertili[sz]\w*|urea|dap|npk|nutrients?|nitrogen|phosphorus|potassium|compost|manure)\b",
     "Nitrogen, phosphorus, and potassium are the N, P, and K on a soil report. Match fertilizer to your crop and Soil Health Card or lab test. The right amount depends on the test, plot area, growth stage, and local guidance. What crop and soil-test values are you working with?"),
    (r"\b(?:soil|ph|salinity|conductivity|loam|sandy|clay)\b",
     "Start with a soil test for pH and nutrients. Soil pH affects nutrient availability, and the right range depends on the crop. Use a Soil Health Card or a local lab report before deciding whether to add lime, fertilizer, or another amendment. What crop are you considering?"),
    (r"\b(?:seeds?|sow\w*|planting|spacing|nursery|germinat\w*|transplant\w*|variet\w*)\b",
     "Choose seed or planting material recommended for your district and season. Check the crop and variety guidance for sowing time, seed rate, and spacing. Tell me the crop, district, and planned sowing month so we can narrow it down."),
    (r"\b(?:harvest\w*|stor\w*|matur\w*)\b",
     "Check the variety's maturity signs before picking or cutting. For grain intended for dry storage, follow local guidance on the target moisture and use clean, dry storage. Timing differs by crop and by whether it will be sold fresh or stored. What crop are you harvesting?"),
    (r"\b(?:weather|forecast|rainfall|rain|temperature|humidity|wind)\b",
     "Open the Weather page and choose your city or district for the five-day outlook. In Crop Recommendation, Get temperature can fill in the local temperature. Use rainfall for the period asked for on the crop form instead of substituting a single day's weather."),
)


def _readings_reply(values, label):
    readings = [f"{name}: {values[key]}" for key, name in _READINGS.items() if key in values and values[key] not in (None, "N/A", "")]
    return f"{label}: " + ", ".join(readings) + "." if readings else f"{label} are unavailable right now."


def _season_examples(season):
    return [crop.capitalize() for crop, seasons in crop_seasons.items() if season in seasons]


def _mentioned_crop(query):
    return next((crop for crop in crop_seasons if re.search(rf"\b{re.escape(crop)}\b", query)), None)


def _crop_reply(prediction):
    crop = prediction.get("recommended_crop")
    if not crop:
        examples = "\n".join(
            f"For {season}, BhoomiSense lists {', '.join(_season_examples(season)[:3])}."
            for season in ("Kharif", "Rabi", "Zaid")
        )
        return (
            f"{examples}\n\n"
            "Tell me your district, planting month, soil type, and whether the field is irrigated. "
            "For a ranking based on your soil readings, enter your field details on the Crop Recommendation page."
        )
    reply = f"BhoomiSense's latest crop recommendation is {crop.capitalize()}."
    if prediction.get("confidence"):
        reply += f" Model confidence: {prediction['confidence']}."
    other_crops = [item["crop"].capitalize() for item in prediction.get("top_predictions", []) if item.get("crop") and item["crop"] != crop]
    if other_crops:
        reply += f" Other crops ranked by the model: {', '.join(other_crops)}."
    return reply + " Before planting, check the local sowing window, water availability, and suitable varieties."


def contextual_farm_reply(message, sensor_data, prediction, history):
    query = message.casefold().strip()
    if re.fullmatch(r"[\W_]*(?:hi+|hello|hey|namaste|good (?:morning|afternoon|evening)|नमस्ते)[\W_]*", query):
        return "Hello! I can help you choose a crop or answer questions about soil, fertilizer, irrigation, and crop problems. What are you growing, or where is your farm?"
    if re.fullmatch(r"[\W_]*(?:thanks|thank you)[\W_]*", query):
        return "You're welcome! Ask me if you want to compare crops or discuss your field conditions."

    crop_choice = _CROP_CHOICE.search(query) or query in {"crop", "crops"}
    season = _SEASON.search(query)
    asks_about_season = crop_choice or re.search(r"\b(?:crops?|season|plant|sow|grow|what about)\b", query)
    if not season and crop_choice and not prediction.get("recommended_crop"):
        for item in reversed(history):
            if item["role"] == "user" and (match := _SEASON.search(item["content"].casefold())):
                season = match
                break
    if season:
        season_name = season[0].capitalize()
        crop = _mentioned_crop(query)
        if crop:
            seasons = ", ".join(crop_seasons[crop])
            return f"BhoomiSense lists {crop} for {seasons}. Check your district's sowing window and water availability before choosing a variety."
        if asks_about_season or query.strip("?.! ") == season[0]:
            choices = ", ".join(_season_examples(season_name)[:5])
            return f"BhoomiSense lists {choices} as {season_name} crop examples. Tell me your district and whether you have irrigation to narrow down the options."
    if crop_choice:
        return _crop_reply(prediction)
    if re.search(r"\b(?:sensor|sensors|live readings?)\b", query):
        return _readings_reply(sensor_data, "Live sensor readings")
    if re.search(r"\b(?:prediction inputs?|values? (?:did i enter|used)|(?:i entered|my input)\b)", query):
        return _readings_reply(prediction.get("input_data", {}), "Inputs from your latest crop prediction")
    return None


def general_farm_reply(message):
    query = message.casefold().strip()
    if re.search(r"\b(?:when|season|sow|plant|grow)\b", query):
        crop = _mentioned_crop(query)
        if crop:
            seasons = ", ".join(crop_seasons[crop])
            return f"BhoomiSense lists {crop} for {seasons}. Sowing dates vary by district, variety, and water availability. What district and planting month are you considering?"
    for pattern, reply in _TOPICS:
        if re.search(pattern, query):
            return reply
    return "I can offer general guidance on crop selection, seasons, soil, fertilizer, irrigation, pests, and harvest. Tell me your crop, district, and what decision or problem you are working on."
