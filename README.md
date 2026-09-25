# ag-fallback

Failover proxy between Google Antigravity and the Gemini API.

## What it does

Listens for requests from Antigravity agents and routes them to fallback Gemini endpoints if the primary session is throttled or interrupted.

## Setup

```bash
npm install
npm run build
```

## License

MIT License. Copyright (c) 2026 Darnell Dijksteel.
