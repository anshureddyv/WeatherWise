 WeatherWise — Weather That Helps You Decide

A responsive weather dashboard built with HTML, CSS, JavaScript, XMLHttpRequest wrapped in Promises, WeatherAPI.com, Chart.js, Leaflet/OpenStreetMap, geolocation and PWA features.

## Features

- Current conditions, feels-like temperature, humidity, wind, pressure, UV and air quality.
- Five-day and next-24-hour forecast.
- Activity decision score for running, laundry, cycling, watering, walking and outdoor events.
- Everyday, Farmer and Event Planner modes.
- Weather alerts when WeatherAPI supplies them.
- Weather-only commute window comparison.
- Up to three-city hourly temperature chart.
- Clickable Leaflet map for point weather lookups.
- Celsius/Fahrenheit, light/dark appearance, geolocation.
- PWA shell caching and timestamped cached weather display.

## Requirements

- macOS, Windows or Linux
- Node.js 18 or newer (Node 18+ includes `fetch`)
- A WeatherAPI.com account and API key
- Internet access for live weather, map tiles, fonts and CDN libraries

## 1. Configure the API key

The key supplied with the project brief is an OpenWeatherMap key. It cannot be used with WeatherAPI.com.

1. Create an account at https://www.weatherapi.com/
2. Copy your WeatherAPI key.
3. In the project root, copy `.env.example` to `.env`.
4. Put the key after `WEATHERAPI_KEY=`.

Example:

```env
WEATHERAPI_KEY=your_actual_weatherapi_key
PORT=3000
```

Never commit `.env` or publish your key. `.env` is intentionally excluded from source control guidance; add it to `.gitignore` if using Git.

## 2. Install and run on macOS

Open Terminal and move into this folder. For example, if it is in Downloads:

```bash
cd ~/Downloads/WeatherWise
```

Install server dependencies:

```bash
npm install
```

Create your local environment file:

```bash
cp .env.example .env
```

Edit `.env` in VS Code and add your WeatherAPI key. Start the app:

```bash
npm start
```

Open http://localhost:3000 in Chrome or Safari.

The backend proxy keeps the WeatherAPI key on the server. The browser makes XMLHttpRequest calls to `/api/weather`; the server requests WeatherAPI and returns its JSON response.

## 3. Mobile testing

For a phone on the same Wi-Fi network:

1. Find your Mac's local IP address in System Settings → Wi-Fi → Details, or run `ipconfig getifaddr en0` in Terminal.
2. Start the server with `npm start`.
3. On your phone, open `http://MAC_LOCAL_IP:3000` (replace the placeholder with the IP).
4. Ensure the Mac firewall allows incoming connections on the selected port.

Geolocation and PWA installation generally require HTTPS or localhost. For phone geolocation testing, deploy to an HTTPS host or use a secure tunnel. The browser may request permission.

## 4. Production deployment

Deploy the Node app to a host that supports Node.js (for example Render, Railway or a VPS):

1. Push the project to a private or public Git repository, excluding `.env`.
2. Create a Node web service.
3. Set the build command to `npm install`.
4. Set the start command to `npm start`.
5. Add `WEATHERAPI_KEY` as a server-side environment variable in the hosting dashboard.
6. Deploy and open the HTTPS URL.
7. Test city search, geolocation, alerts, map clicks, comparisons and mobile layout.

Do not deploy a static-only copy if you need the protected server-side API key proxy.

## 5. API behaviour and limitations

- The app requests `/api/weather?q=...` from its own server. The server calls `https://api.weatherapi.com/v1/forecast.json` with `days=5`, `aqi=yes` and `alerts=yes`.
- WeatherAPI account plans and quotas determine which data fields are available. Alerts may be empty or unavailable for a location or plan; the app displays only alerts returned by the provider.
- The activity score is a transparent, simple heuristic for planning, not medical, agricultural, aviation or emergency advice.
- Commute suggestions compare forecast conditions at the two city locations. They are not route, traffic or road-safety forecasts.
- The service worker caches the static application shell only. The last successful weather response is separately saved in browser local storage with a timestamp. Offline mode never claims the saved response is live.
- Leaflet map tiles, Chart.js and Leaflet are loaded from CDNs; those external resources need connectivity unless separately self-hosted.

## Project structure

```text
WeatherWise/
├── .env.example
├── package.json
├── server.js
├── README.md
└── public/
    ├── index.html
    ├── styles.css
    ├── app.js
    ├── manifest.webmanifest
    ├── sw.js
    └── assets/
        └── icons/
            └── icon.svg
```

## Troubleshooting

- **503 / key not configured:** check that `.env` exists in the project root and contains `WEATHERAPI_KEY=...`; restart the server.
- **401 / invalid key:** confirm it is a WeatherAPI key, not an OpenWeatherMap key.
- **403 / plan restriction:** check endpoint access and quota in your WeatherAPI account.
- **No alerts:** the provider may not have supplied any alerts for the location.
- **Map or chart missing:** check your internet connection and browser console; their libraries load from CDNs.
- **Location denied:** allow location access in browser settings or search by city.

## Accessibility and responsive testing

Test at browser viewport widths of 360, 390, 768, 1024 and 1440 pixels. Use keyboard Tab navigation, visible focus outlines, screen-reader status updates, and the operating system's reduced-motion preference.
