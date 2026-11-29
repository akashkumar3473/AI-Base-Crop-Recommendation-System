import re
from unicodedata import category, normalize

try:
    from .crop_seasons import crop_seasons
    from .farm_language import FARM_LOCALES
except ImportError:
    from crop_seasons import crop_seasons
    from farm_language import FARM_LOCALES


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
    ("pests", r"\b(?:pests?|insects?|diseases?|fungus|fungal|pesticides?|sprays?|wilt\w*|spots?|yellow\w*)\b",
     "Check several affected and healthy plants, including the underside of leaves. Note whether you see insects, spots, yellowing, or wilting and whether it starts on older leaves. Tell me the crop, its growth stage, and when the symptoms began. Ask your local Krishi Vigyan Kendra for identification before applying a pesticide."),
    ("irrigation", r"\b(?:irrigat\w*|water\w*|drought|drip|mulch\w*|drainage)\b",
     "Check moisture below the soil surface where the roots grow before irrigating. Soil type, crop stage, and recent rain affect when you need to water. For most upland crops, avoid letting water stand around the roots. What crop are you growing, and what kind of soil do you have?"),
    ("fertilizer", r"\b(?:fertili[sz]\w*|urea|dap|npk|nutrients?|nitrogen|phosphorus|potassium|compost|manure)\b",
     "Nitrogen, phosphorus, and potassium are the N, P, and K on a soil report. Match fertilizer to your crop and Soil Health Card or lab test. The right amount depends on the test, plot area, growth stage, and local guidance. What crop and soil-test values are you working with?"),
    ("soil", r"\b(?:soil|ph|salinity|conductivity|loam|sandy|clay)\b",
     "Start with a soil test for pH and nutrients. Soil pH affects nutrient availability, and the right range depends on the crop. Use a Soil Health Card or a local lab report before deciding whether to add lime, fertilizer, or another amendment. What crop are you considering?"),
    ("seeds", r"\b(?:seeds?|sow\w*|planting|spacing|nursery|germinat\w*|transplant\w*|variet\w*)\b",
     "Choose seed or planting material recommended for your district and season. Check the crop and variety guidance for sowing time, seed rate, and spacing. Tell me the crop, district, and planned sowing month so we can narrow it down."),
    ("harvest", r"\b(?:harvest\w*|stor\w*|matur\w*)\b",
     "Check the variety's maturity signs before picking or cutting. For grain intended for dry storage, follow local guidance on the target moisture and use clean, dry storage. Timing differs by crop and by whether it will be sold fresh or stored. What crop are you harvesting?"),
    ("weather", r"\b(?:weather|forecast|rainfall|rain|temperature|humidity|wind)\b",
     "Open the Weather page and choose your city or district for the five-day outlook. In Crop Recommendation, Get temperature can fill in the local temperature. Use rainfall for the period asked for on the crop form instead of substituting a single day's weather."),
)


def _text(locale, key, default, **values):
    return locale.get("text", {}).get(key, default).format(**values)


def _has_keyword(query, locale, key):
    return any(keyword in query for keyword in locale.get("keywords", {}).get(key, ()))


def _find_season(query, locale):
    match = _SEASON.search(query)
    if match:
        return match[0].capitalize()
    aliases = locale.get("season_aliases", {})
    return next(
        (season for season, label in locale.get("seasons", {}).items()
         if any(name.casefold() in query for name in (label, *aliases.get(season, ())))),
        None,
    )


def _crop_name(locale, crop, capitalize=True):
    return locale.get("crops", {}).get(crop.casefold(), crop.capitalize() if capitalize else crop)


def _season_name(locale, season):
    return locale.get("seasons", {}).get(season, season)


def _readings_reply(values, locale, label_key, default_label):
    label = _text(locale, label_key, default_label)
    local_names = locale.get("readings", {})
    readings = [
        f"{local_names.get(key, name)}: {values[key]}"
        for key, name in _READINGS.items()
        if key in values and values[key] not in (None, "N/A", "")
    ]
    return (f"{label}: " + ", ".join(readings) + "." if readings else
            _text(locale, "readings_unavailable", "{label} are unavailable right now.", label=label))


def _season_examples(season, locale, limit):
    choices = [_crop_name(locale, crop) for crop, seasons in crop_seasons.items() if season in seasons]
    return ", ".join(choices[:limit])


def _mentioned_crop(query, locale):
    names = locale.get("crops", {})
    # Indic vowel signs are marks, so Python's regex word boundary can split a word.
    words = " ".join("".join(char if category(char)[0] in "LM" else " " for char in query).split())
    spaced_query = f" {words} "
    return next((
        crop for crop in crop_seasons
        if re.search(rf"\b{re.escape(crop)}\b", query) or (crop in names and f" {names[crop].casefold()} " in spaced_query)
    ), None)


def _crop_reply(prediction, locale):
    crop = prediction.get("recommended_crop")
    if not crop:
        examples = "\n".join(
            _text(locale, "examples", "For {season}, BhoomiSense lists {crops}.",
                  season=_season_name(locale, season), crops=_season_examples(season, locale, 3))
            for season in ("Kharif", "Rabi", "Zaid")
        )
        details = _text(
            locale, "crop_details",
            "Tell me your district, planting month, soil type, and whether the field is irrigated. "
            "For a ranking based on your soil readings, enter your field details on the Crop Recommendation page.",
        )
        return f"{examples}\n\n{details}"

    reply = [_text(locale, "recommendation", "BhoomiSense's latest crop recommendation is {crop}.",
                   crop=_crop_name(locale, crop))]
    if prediction.get("confidence"):
        reply.append(_text(locale, "confidence", "Model confidence: {confidence}.",
                           confidence=prediction["confidence"]))
    other_crops = [
        _crop_name(locale, item["crop"])
        for item in prediction.get("top_predictions", [])
        if item.get("crop") and item["crop"] != crop
    ]
    if other_crops:
        reply.append(_text(locale, "other_crops", "Other crops ranked by the model: {crops}.",
                           crops=", ".join(other_crops)))
    reply.append(_text(locale, "before_planting",
                       "Before planting, check the local sowing window, water availability, and suitable varieties."))
    return " ".join(reply)


def contextual_farm_reply(message, sensor_data, prediction, history, language="en-IN"):
    locale = FARM_LOCALES.get(language, {})
    query = normalize("NFC", message.casefold()).strip()
    short_query = query.strip(" .!?।॥,؛؟…")
    greetings = locale.get("keywords", {}).get("greeting", ())
    thanks = locale.get("keywords", {}).get("thanks", ())
    if short_query in greetings or re.fullmatch(r"[\W_]*(?:hi+|hello|hey|namaste|good (?:morning|afternoon|evening)|नमस्ते)[\W_]*", query):
        return _text(locale, "greeting", "Hello! I can help you choose a crop or answer questions about soil, fertilizer, irrigation, and crop problems. What are you growing, or where is your farm?")
    if short_query in thanks or re.fullmatch(r"[\W_]*(?:thanks|thank you)[\W_]*", query):
        return _text(locale, "thanks", "You're welcome! Ask me if you want to compare crops or discuss your field conditions.")

    crop_choice = _CROP_CHOICE.search(query) or query in {"crop", "crops"} or _has_keyword(query, locale, "crop_choice")
    season = _find_season(query, locale)
    asks_about_season = crop_choice or re.search(r"\b(?:crops?|season|plant|sow|grow|what about)\b", query) or _has_keyword(query, locale, "sowing")
    if not season and crop_choice and not prediction.get("recommended_crop"):
        for item in reversed(history):
            if item["role"] == "user" and (season := _find_season(normalize("NFC", item["content"].casefold()), locale)):
                break
    if season:
        crop = _mentioned_crop(query, locale)
        if crop:
            seasons = ", ".join(_season_name(locale, entry) for entry in crop_seasons[crop])
            return _text(locale, "season_crop",
                         "BhoomiSense lists {crop} for {seasons}. Check your district's sowing window and water availability before choosing a variety.",
                         crop=_crop_name(locale, crop, capitalize=False), seasons=seasons)
        local_season = _season_name(locale, season)
        names = (season, local_season, *locale.get("season_aliases", {}).get(season, ()))
        if asks_about_season or short_query in {name.casefold() for name in names}:
            return _text(locale, "season_examples",
                         "BhoomiSense lists {crops} as {season} crop examples. Tell me your district and whether you have irrigation to narrow down the options.",
                         crops=_season_examples(season, locale, 5), season=local_season)
    if crop_choice:
        return _crop_reply(prediction, locale)
    if re.search(r"\b(?:sensor|sensors|live readings?)\b", query) or _has_keyword(query, locale, "sensors"):
        return _readings_reply(sensor_data, locale, "live_readings", "Live sensor readings")
    if re.search(r"\b(?:prediction inputs?|values? (?:did i enter|used)|(?:i entered|my input)\b)", query) or _has_keyword(query, locale, "inputs"):
        return _readings_reply(prediction.get("input_data", {}), locale, "prediction_inputs", "Inputs from your latest crop prediction")
    return None


def general_farm_reply(message, language="en-IN"):
    locale = FARM_LOCALES.get(language, {})
    query = normalize("NFC", message.casefold()).strip()
    if re.search(r"\b(?:when|season|sow|plant|grow)\b", query) or _has_keyword(query, locale, "sowing"):
        crop = _mentioned_crop(query, locale)
        if crop:
            seasons = ", ".join(_season_name(locale, season) for season in crop_seasons[crop])
            return _text(locale, "sowing_crop",
                         "BhoomiSense lists {crop} for {seasons}. Sowing dates vary by district, variety, and water availability. What district and planting month are you considering?",
                         crop=_crop_name(locale, crop, capitalize=False), seasons=seasons)
    for key, pattern, reply in _TOPICS:
        if re.search(pattern, query) or _has_keyword(query, locale, key):
            return _text(locale, key, reply)
    return _text(locale, "general", "I can offer general guidance on crop selection, seasons, soil, fertilizer, irrigation, pests, and harvest. Tell me your crop, district, and what decision or problem you are working on.")
