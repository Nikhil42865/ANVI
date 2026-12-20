"""Minimal local server connecting the AI_Chatbot frontend to Ollama.

Run:
    python server.py

Then open:
    http://127.0.0.1:8000
"""

from __future__ import annotations

import json
import os
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

import ollama

HOST = os.environ.get("CHAT_HOST", "127.0.0.1")
PORT = int(os.environ.get("CHAT_PORT", "8000"))
DEFAULT_MODEL = os.environ.get("OLLAMA_MODEL", "gemma3:1b")
BASE_DIR = Path(__file__).resolve().parent


class ChatbotHandler(SimpleHTTPRequestHandler):
    """Serves static frontend assets and proxies streaming chat requests to Ollama."""

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def _send_json(self, payload: dict[str, Any], status: HTTPStatus = HTTPStatus.OK) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        if self.path == "/api/health":
            self._send_json({"ok": True, "model": DEFAULT_MODEL})
            return
        if self.path == "/":
            self.path = "/index.html"
        super().do_GET()

    def do_POST(self) -> None:
        if self.path != "/api/chat":
            self._send_json({"error": "Not found"}, HTTPStatus.NOT_FOUND)
            return

        content_length = int(self.headers.get("Content-Length", "0"))
        if content_length <= 0:
            self._send_json({"error": "Empty request body"}, HTTPStatus.BAD_REQUEST)
            return

        try:
            raw_body = self.rfile.read(content_length)
            data = json.loads(raw_body.decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            self._send_json({"error": "Invalid JSON body"}, HTTPStatus.BAD_REQUEST)
            return

        messages = data.get("messages")
        if not isinstance(messages, list) or not messages:
            self._send_json({"error": "messages must be a non-empty list"}, HTTPStatus.BAD_REQUEST)
            return

        model = str(data.get("model") or DEFAULT_MODEL).strip() or DEFAULT_MODEL

        # Sanitize messages strictly to role/content strings
        clean_messages = []
        for msg in messages:
            if not isinstance(msg, dict):
                continue
            role = msg.get("role")
            content = msg.get("content")
            if role in ("system", "user", "assistant") and isinstance(content, str) and content.strip():
                clean_messages.append({"role": role, "content": content})

        if not clean_messages:
            self._send_json({"error": "No valid messages provided"}, HTTPStatus.BAD_REQUEST)
            return

        try:
            stream = ollama.chat(
                model=model,
                messages=clean_messages,
                stream=True,
            )
        except Exception as exc:
            self._send_json(
                {
                    "error": f"Could not reach Ollama model '{model}': {exc}. "
                    "Make sure Ollama is running (ollama serve) and the model is pulled."
                },
                HTTPStatus.BAD_GATEWAY,
            )
            return

        # Stream NDJSON chunks back to the browser as tokens arrive
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", "application/x-ndjson; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Accel-Buffering", "no")
        self.end_headers()

        try:
            for chunk in stream:
                piece = ""
                if isinstance(chunk, dict):
                    piece = chunk.get("message", {}).get("content", "") or ""
                else:
                    msg = getattr(chunk, "message", None)
                    piece = getattr(msg, "content", "") if msg is not None else ""

                if piece:
                    line = json.dumps({"content": piece}) + "\n"
                    self.wfile.write(line.encode("utf-8"))
                    self.wfile.flush()

            done_line = json.dumps({"done": True}) + "\n"
            self.wfile.write(done_line.encode("utf-8"))
            self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError):
            # Client cancelled generation or closed the tab
            return
        except Exception as exc:
            err_line = json.dumps({"error": str(exc)}) + "\n"
            try:
                self.wfile.write(err_line.encode("utf-8"))
                self.wfile.flush()
            except OSError:
                pass


def main() -> None:
    server = ThreadingHTTPServer((HOST, PORT), ChatbotHandler)
    print(f"AI_Chatbot server running at http://{HOST}:{PORT} (model: {DEFAULT_MODEL})")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
