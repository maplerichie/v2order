import asyncio
import requests
from config import OLLAMA_HOST

class LLMService:
    def __init__(self, host: str = OLLAMA_HOST):
        self.url = f"{host.rstrip('/')}/api/chat"

    async def chat(self, model: str, messages: list[dict], tools: list[dict] = None, options: dict = None) -> dict:
        """
        Sends chat request to Ollama and returns the JSON response.
        Runs synchronously in a separate thread to prevent blocking the event loop.
        """
        payload = {
            "model": model,
            "messages": messages,
            "stream": False
        }
        if tools:
            payload["tools"] = tools
        if options:
            payload["options"] = options

        def _send():
            try:
                response = requests.post(self.url, json=payload, timeout=30)
                response.raise_for_status()
                return response.json()
            except Exception as e:
                # Fallback / Error response
                return {
                    "message": {
                        "role": "assistant",
                        "content": f"Error: Unable to reach AI assistant. {str(e)}"
                    }
                }

        return await asyncio.to_thread(_send)

# Singleton instance
llm_service = LLMService()
