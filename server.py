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
FALLBACK_NUM_CTX = 4096
FALLBACK_NUM_PREDICT = 512
BASE_DIR = Path(__file__).resolve().parent

USAGE_FIELDS = (
    "done_reason",
    "prompt_eval_count",
    "eval_count",
    "prompt_eval_duration",
    "eval_duration",
    "total_duration",
)


def _load_num_ctx() -> int:
    """Read and validate OLLAMA_NUM_CTX from the environment."""
    raw = os.environ.get("OLLAMA_NUM_CTX")
    if raw is None or raw.strip() == "":
        return FALLBACK_NUM_CTX
    try:
        value = int(raw.strip())
    except ValueError:
        print(
            f"[Config Warning] Invalid OLLAMA_NUM_CTX={raw!r}; "
            f"expected a positive integer. Falling back to {FALLBACK_NUM_CTX}."
        )
        return FALLBACK_NUM_CTX
    if value <= 0:
        print(
            f"[Config Warning] Invalid OLLAMA_NUM_CTX={value}; "
            f"must be > 0. Falling back to {FALLBACK_NUM_CTX}."
        )
        return FALLBACK_NUM_CTX
    return value


def _extract_field(chunk: Any, key: str) -> Any:
    """Safely read a field from either a dict or an Ollama response object."""
    if isinstance(chunk, dict):
        return chunk.get(key)
    return getattr(chunk, key, None)


def _load_num_predict(num_ctx: int) -> int:
    """Read and validate OLLAMA_NUM_PREDICT, ensuring it stays safely below num_ctx."""
    safe_default = min(FALLBACK_NUM_PREDICT, max(1, num_ctx // 4))
    raw = os.environ.get("OLLAMA_NUM_PREDICT")
    if raw is None or raw.strip() == "":
        return safe_default
    try:
        value = int(raw.strip())
    except ValueError:
        print(
            f"[Config Warning] Invalid OLLAMA_NUM_PREDICT={raw!r}; "
            f"expected a positive integer. Falling back to {safe_default}."
        )
        return safe_default
    if value <= 0:
        print(
            f"[Config Warning] Invalid OLLAMA_NUM_PREDICT={value}; "
            f"must be > 0. Falling back to {safe_default}."
        )
        return safe_default
    max_predict = max(1, num_ctx // 2)
    if value > max_predict:
        print(
            f"[Config Warning] OLLAMA_NUM_PREDICT={value} exceeds half of num_ctx={num_ctx}; "
            f"clamping to {max_predict}."
        )
        return max_predict
    return value


DEFAULT_NUM_CTX = _load_num_ctx()
DEFAULT_NUM_PREDICT = _load_num_predict(DEFAULT_NUM_CTX)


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
            self._send_json(
                {
                    "status": "ok",
                    "model": DEFAULT_MODEL,
                    "num_ctx": DEFAULT_NUM_CTX,
                    "num_predict": DEFAULT_NUM_PREDICT,
                }
            )
            return
        if self.path == "/":
            self.path = "/index.html"
        super().do_GET()

    def _handle_summarize(self, data: dict[str, Any]) -> None:
        """Non-streaming incremental summarization with its own bounded context budget."""
        messages = data.get("messages")
        if not isinstance(messages, list) or not messages:
            self._send_json(
                {"error": "messages must be a non-empty list"}, HTTPStatus.BAD_REQUEST
            )
            return

        model = str(data.get("model") or DEFAULT_MODEL).strip() or DEFAULT_MODEL
        previous_summary = data.get("previous_summary")
        prev_text = previous_summary.strip() if isinstance(previous_summary, str) else ""

        clean_lines: list[str] = []
        for msg in messages:
            if not isinstance(msg, dict):
                continue
            role = msg.get("role")
            content = msg.get("content")
            if role in ("user", "assistant", "system") and isinstance(content, str) and content.strip():
                clean_lines.append(f"{role.upper()}: {content.strip()}")

        if not clean_lines:
            self._send_json(
                {"error": "No valid messages provided for summarization"},
                HTTPStatus.BAD_REQUEST,
            )
            return

        # Dedicated bounded context budget for summarization itself
        summary_output_reserve = min(384, max(64, DEFAULT_NUM_CTX // 6))
        summarizer_margin = max(96, int(DEFAULT_NUM_CTX * 0.08))
        max_prompt_est = max(128, DEFAULT_NUM_CTX - summary_output_reserve - summarizer_margin)

        transcript = "\n\n".join(clean_lines)
        system_prompt = (
            "You are a precise conversation memory summarizer.\n"
            "Merge the previous summary (if any) with the newly provided conversation excerpt.\n"
            "Rules:\n"
            "- Keep facts, confirmed user decisions, unapproved suggestions, completed tasks, "
            "pending tasks, and rejected/superseded decisions clearly labeled.\n"
            "- NEVER turn a suggestion into a confirmed decision.\n"
            "- NEVER invent progress or claim a task is complete unless explicitly confirmed.\n"
            "- Preserve exact technical names, numbers, filenames, and constraints.\n"
            "- Write concisely in plain bullet points. Output ONLY the updated summary."
        )
        user_prompt = (
            f"Previous summary:\n{prev_text if prev_text else '(None)'}\n\n"
            f"New messages to merge:\n{transcript}"
        )

        # Conservative ~4 chars/token check with 1.2x safety factor
        raw_est = (len(system_prompt) + len(user_prompt) + 3) // 4 + 10
        adjusted_est = int(raw_est * 1.2) + 1
        if adjusted_est > max_prompt_est:
            self._send_json(
                {
                    "error": (
                        f"Summarization batch too large (~{adjusted_est} adjusted est. tokens "
                        f"> {max_prompt_est} summarizer budget)."
                    )
                },
                HTTPStatus.BAD_REQUEST,
            )
            return

        try:
            response = ollama.chat(
                model=model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                options={
                    "num_ctx": DEFAULT_NUM_CTX,
                    "num_predict": summary_output_reserve,
                },
                stream=False,
            )
        except Exception as exc:
            self._send_json(
                {"error": f"Summarization failed for model '{model}': {exc}"},
                HTTPStatus.BAD_GATEWAY,
            )
            return

        msg_obj = _extract_field(response, "message")
        summary_text = (_extract_field(msg_obj, "content") or "").strip() if msg_obj is not None else ""
        if not summary_text:
            self._send_json(
                {"error": "Ollama returned an empty summary."},
                HTTPStatus.BAD_GATEWAY,
            )
            return

        payload: dict[str, Any] = {
            "summary": summary_text,
            "num_ctx": DEFAULT_NUM_CTX,
        }
        for field in USAGE_FIELDS:
            val = _extract_field(response, field)
            if val is not None:
                payload[field] = val

        self._send_json(payload, HTTPStatus.OK)

    def _handle_extract_memory(self, data: dict[str, Any]) -> None:
        """Non-streaming structured personal memory candidate extraction."""
        messages = data.get("messages")
        if not isinstance(messages, list) or not messages:
            self._send_json(
                {"error": "messages must be a non-empty list"}, HTTPStatus.BAD_REQUEST
            )
            return

        model = str(data.get("model") or DEFAULT_MODEL).strip() or DEFAULT_MODEL

        # Extract strictly from explicit user messages only
        user_lines: list[str] = []
        for msg in messages:
            if not isinstance(msg, dict):
                continue
            if msg.get("role") != "user":
                continue
            msg_id = str(msg.get("id") or "").strip()
            content = msg.get("content")
            if msg_id and isinstance(content, str) and content.strip():
                user_lines.append(f"[sourceMessageId={msg_id}] {content.strip()}")

        if not user_lines:
            self._send_json({"items": [], "num_ctx": DEFAULT_NUM_CTX}, HTTPStatus.OK)
            return

        extract_output_reserve = min(384, max(64, DEFAULT_NUM_CTX // 6))
        extract_margin = max(96, int(DEFAULT_NUM_CTX * 0.08))
        max_prompt_est = max(128, DEFAULT_NUM_CTX - extract_output_reserve - extract_margin)

        system_prompt = (
            "You extract structured personal memory candidates from explicit USER messages.\n"
            "Return ONLY a JSON object: {\"items\": [...]}.\n"
            "Each item must have:\n"
            "- category: one of identity|education|skills|hardware|career|preferences|other\n"
            "- recordType: one of confirmed_personal_fact|current_skill|learning_in_progress|learning_goal|career_goal|current_role|completed_experience|preference|temporary_info|uncertain\n"
            "- entity: short lowercase name ONLY if explicitly named (otherwise null; NEVER invent 'primary_device')\n"
            "- attribute: short lowercase singular/topic label or null\n"
            "- subject: short lowercase retrieval topic or null\n"
            "- content: concise single-claim statement preserving original meaning\n"
            "- sourceMessageId: exact sourceMessageId from the input tag\n"
            "- confidence: high|medium|low\n"
            "Rules:\n"
            "- Extract ONLY facts explicitly stated by the user.\n"
            "- Distinguish learning_in_progress from current_skill, and career_goal/learning_goal from current_role.\n"
            "- NEVER extract passwords, API keys, tokens, emails, phone numbers, or secrets.\n"
            "- If nothing durable is present, return {\"items\": []}."
        )
        user_prompt = "User messages:\n" + "\n\n".join(user_lines)

        raw_est = (len(system_prompt) + len(user_prompt) + 3) // 4 + 10
        adjusted_est = int(raw_est * 1.2) + 1
        if adjusted_est > max_prompt_est:
            self._send_json(
                {
                    "error": (
                        f"Extraction batch too large (~{adjusted_est} adjusted est. tokens "
                        f"> {max_prompt_est} extractor budget)."
                    )
                },
                HTTPStatus.BAD_REQUEST,
            )
            return

        try:
            response = ollama.chat(
                model=model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                options={
                    "num_ctx": DEFAULT_NUM_CTX,
                    "num_predict": extract_output_reserve,
                },
                format="json",
                stream=False,
            )
        except Exception as exc:
            self._send_json(
                {"error": f"Memory extraction failed for model '{model}': {exc}"},
                HTTPStatus.BAD_GATEWAY,
            )
            return

        msg_obj = _extract_field(response, "message")
        raw_content = (_extract_field(msg_obj, "content") or "").strip() if msg_obj is not None else ""
        # Strip accidental markdown code fences
        if raw_content.startswith("```"):
            lines = raw_content.splitlines()
            if lines and lines[0].startswith("```"):
                lines = lines[1:]
            if lines and lines[-1].strip() == "```":
                lines = lines[:-1]
            raw_content = "\n".join(lines).strip()

        items: list[Any] = []
        warning: str | None = None
        if raw_content:
            try:
                parsed = json.loads(raw_content)
                if isinstance(parsed, dict) and isinstance(parsed.get("items"), list):
                    items = parsed["items"]
                elif isinstance(parsed, list):
                    items = parsed
                else:
                    warning = "unexpected_json_shape"
            except ValueError:
                warning = "invalid_json"
        else:
            warning = "empty_response"

        payload: dict[str, Any] = {
            "items": items,
            "num_ctx": DEFAULT_NUM_CTX,
        }
        if warning:
            payload["warning"] = warning
        for field in USAGE_FIELDS:
            val = _extract_field(response, field)
            if val is not None:
                payload[field] = val

        self._send_json(payload, HTTPStatus.OK)

    def do_POST(self) -> None:
        if self.path not in ("/api/chat", "/api/summarize", "/api/extract-memory"):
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

        if self.path == "/api/summarize":
            self._handle_summarize(data)
            return

        if self.path == "/api/extract-memory":
            self._handle_extract_memory(data)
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
                options={
                    "num_ctx": DEFAULT_NUM_CTX,
                    "num_predict": DEFAULT_NUM_PREDICT,
                },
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

        usage_metrics: dict[str, Any] = {}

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

                if _extract_field(chunk, "done"):
                    for field in USAGE_FIELDS:
                        val = _extract_field(chunk, field)
                        if val is not None:
                            usage_metrics[field] = val

            done_payload: dict[str, Any] = {
                "done": True,
                "num_ctx": DEFAULT_NUM_CTX,
            }
            done_payload.update(usage_metrics)
            done_line = json.dumps(done_payload) + "\n"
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
    print(
        f"AI_Chatbot server running at http://{HOST}:{PORT} "
        f"(model: {DEFAULT_MODEL}, num_ctx: {DEFAULT_NUM_CTX}, num_predict: {DEFAULT_NUM_PREDICT})"
    )
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
