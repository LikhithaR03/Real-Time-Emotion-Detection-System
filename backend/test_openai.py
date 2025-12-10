# backend/test_openai.py
from dotenv import load_dotenv
from openai import OpenAI
import os

load_dotenv()
key = os.getenv("OPENAI_API_KEY")
print("Key prefix:", key[:8] if key else "MISSING")

client = OpenAI(api_key=key)

try:
    resp = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[{"role": "user", "content": "Say hi in one word"}],
        max_tokens=5,
    )
    print("API OK ->", resp.choices[0].message.content)
except Exception as e:
    print("ERROR:", e)
