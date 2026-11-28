import { WEATHER_API_KEY } from './config';
import { cityNotFound, findWeatherLocations } from './weatherLocations';

const unavailable = 'The forecast is temporarily unavailable. Try again.';
const emptyForecast = 'No forecast readings are available for this city.';
const weatherDescriptions = {
    0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast',
    45: 'Fog', 48: 'Freezing fog',
    51: 'Drizzle', 53: 'Drizzle', 55: 'Drizzle',
    56: 'Freezing drizzle', 57: 'Freezing drizzle',
    61: 'Rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain',
    71: 'Snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains',
    80: 'Showers', 81: 'Showers', 82: 'Heavy showers', 85: 'Snow showers', 86: 'Snow showers',
    95: 'Thunderstorms', 96: 'Thunderstorms with hail', 97: 'Heavy thunderstorms', 99: 'Thunderstorms with hail',
};

function measurement(value) {
    return Number.isFinite(value) ? value : null;
}

function selectDailyForecast(readings) {
    const days = new Map();
    for (const reading of readings) {
        if (!Number.isFinite(reading.local.getTime()) || !Number.isFinite(reading.temperature)) continue;
        const day = reading.local.toISOString().slice(0, 10);
        const minutes = reading.local.getUTCHours() * 60 + reading.local.getUTCMinutes();
        const best = days.get(day);
        if (!best || Math.abs(minutes - 720) < Math.abs(best.minutes - 720)) {
            days.set(day, { reading, minutes });
        }
    }
    if (!days.size) throw new Error(emptyForecast);
    return [...days.values()].map(({ reading }) => reading).sort((a, b) => a.local - b.local).slice(0, 5);
}

async function getOpenWeatherForecast(city, signal) {
    const params = new URLSearchParams({ q: city, appid: WEATHER_API_KEY, units: 'metric' });
    const response = await fetch(`https://api.openweathermap.org/data/2.5/forecast?${params}`, { signal });
    if (response.status === 404) throw new Error(cityNotFound);
    if (!response.ok) throw new Error(unavailable);

    const data = await response.json();
    const offset = measurement(data.city?.timezone) ?? 0;
    const readings = (data.list || []).map((reading) => ({
        local: new Date((reading.dt + offset) * 1000),
        temperature: reading.main?.temp,
        humidity: measurement(reading.main?.humidity),
        wind: measurement(reading.wind?.speed),
        description: reading.weather?.[0]?.description,
        icon: reading.weather?.[0]?.icon,
    }));
    const name = [data.city?.name || city, data.city?.country].filter(Boolean).join(', ');
    return { name, days: selectDailyForecast(readings) };
}

function openMeteoReadings({ hourly, timezone }) {
    if (!Array.isArray(hourly?.time) || !timezone) throw new Error(emptyForecast);
    const localClock = new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    });
    return hourly.time.flatMap((seconds, index) => {
        const temperature = hourly.temperature_2m?.[index];
        if (!Number.isFinite(seconds) || !Number.isFinite(temperature)) return [];

        const time = new Date(seconds * 1000);
        if (!Number.isFinite(time.getTime())) return [];
        const { year, month, day, hour, minute } = Object.fromEntries(
            localClock.formatToParts(time).map(({ type, value }) => [type, value]),
        );
        return [{
            // Store the city clock as UTC for the forecast cards' display formatters.
            local: new Date(`${year}-${month}-${day}T${hour}:${minute}:00Z`),
            temperature,
            humidity: measurement(hourly.relative_humidity_2m?.[index]),
            wind: measurement(hourly.wind_speed_10m?.[index]),
            description: weatherDescriptions[hourly.weather_code?.[index]],
        }];
    });
}

export async function getWeatherForecast(city, signal, selectedLocation) {
    if (WEATHER_API_KEY) return getOpenWeatherForecast(city, signal);

    let place = selectedLocation;
    if (!place) {
        const locations = await findWeatherLocations(city, signal);
        if (locations.length > 1) return { locations };
        [place] = locations;
    }

    const params = new URLSearchParams({
        latitude: place.latitude,
        longitude: place.longitude,
        hourly: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
        forecast_hours: 120,
        timezone: 'auto',
        timeformat: 'unixtime',
        temperature_unit: 'celsius',
        wind_speed_unit: 'ms',
    });
    const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal });
    if (!response.ok) throw new Error(unavailable);

    const data = await response.json();
    return { name: place.label, days: selectDailyForecast(openMeteoReadings(data)), source: 'Open-Meteo' };
}
