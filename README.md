# ChatGPT-Style UI

A minimal, responsive ChatGPT-like chat interface built with pure HTML, CSS, and JavaScript.

## Files

- `index.html` — Semantic layout, header, minimal sidebar, chat viewport, composer, and settings `<dialog>`.
- `css/style.css` — Light and dark color tokens, responsive desktop/mobile layout, organic liquid-wave View Transition, spring toggle animations, and reduced-motion accessibility.
- `js/app.js` — Theme switching with liquid-wave animation, sidebar controls, persisted settings (`localStorage`), auto-resizing composer, copy button, multi-turn conversation history, and live Ollama streaming.
- `server.py` — Minimal Python HTTP server that serves the frontend and proxies streaming `POST /api/chat` requests to your local Ollama model (`gemma3:1b`).
- `README.md` — Project overview and usage notes.

## How to Run

1. Make sure Ollama is running and the model is available:

```bash
ollama pull gemma3:1b
```

2. Start the local server:

```bash
python server.py
```

3. Open `http://127.0.0.1:8000` in your browser and start chatting.

To use a different model, set the `OLLAMA_MODEL` environment variable before starting `server.py` (for example `OLLAMA_MODEL=llama3.2 python server.py`).
