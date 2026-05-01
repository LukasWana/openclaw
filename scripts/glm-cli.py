#!/usr/bin/env python3
"""
Simple CLI wrapper for GLM-4.7 API via Zai
"""

import os
import sys
import json
import requests
from pathlib import Path

# Load API key from .env
def load_api_key():
    env_path = Path(__file__).parent.parent / ".env"
    if env_path.exists():
        with open(env_path) as f:
            for line in f:
                if line.startswith("ZAI_API_KEY="):
                    return line.split("=", 1)[1].strip()
    return os.getenv("ZAI_API_KEY")

API_KEY = load_api_key()
BASE_URL = "https://api.z.ai/api/coding/paas/v4/chat/completions"
MODEL = "glm-4.6"

def chat(messages, temperature=0.7, max_tokens=4096):
    """Send chat request to GLM-4.7"""
    headers = {
        "Content-Type": "application/json",
        "Accept-Language": "en-US,en",
        "Authorization": f"Bearer {API_KEY}"
    }

    data = {
        "model": MODEL,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens
    }

    response = requests.post(BASE_URL, headers=headers, json=data)
    response.raise_for_status()
    return response.json()

def main():
    if len(sys.argv) < 2:
        print("Usage: python glm-cli.py 'Your prompt here'")
        print("       python glm-cli.py --interactive")
        sys.exit(1)

    if sys.argv[1] == "--interactive":
        print("GLM-4.7 Interactive Chat (Ctrl+C to exit)")
        print("=" * 50)
        messages = []
        while True:
            try:
                user_input = input("\nYou: ")
                if user_input.lower() in ["quit", "exit", "q"]:
                    break

                messages.append({"role": "user", "content": user_input})
                response = chat(messages)
                assistant_message = response["choices"][0]["message"]["content"]
                print(f"\nGLM-4.7: {assistant_message}")
                messages.append({"role": "assistant", "content": assistant_message})
            except KeyboardInterrupt:
                print("\nExiting...")
                break
            except Exception as e:
                print(f"Error: {e}")
    else:
        # Single prompt mode
        prompt = " ".join(sys.argv[1:])
        messages = [
            {"role": "system", "content": "You are a helpful AI assistant."},
            {"role": "user", "content": prompt}
        ]

        try:
            response = chat(messages)
            print(response["choices"][0]["message"]["content"])
        except Exception as e:
            print(f"Error: {e}")
            sys.exit(1)

if __name__ == "__main__":
    main()