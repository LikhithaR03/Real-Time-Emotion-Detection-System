# backend/app.py
import os
from datetime import datetime, timezone

from flask import Flask, request, jsonify
from flask_cors import CORS
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from dotenv import load_dotenv
import requests

# Make sure models.py defines Base, EmotionRecord, and User (if you use registration)
from models import Base, EmotionRecord, User

# -------------------------------------
# HELPERS
# -------------------------------------
def iso_from_dt(dt: datetime) -> str:
    """
    Return an explicit UTC ISO string like: 2025-12-03T07:16:02.123456Z
    """
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


# -------------------------------------
# LOAD ENV
# -------------------------------------
load_dotenv()

GROQ_API_KEY = os.getenv("GROQ_API_KEY")
if not GROQ_API_KEY:
    raise RuntimeError("GROQ_API_KEY not set in .env")

GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
# NOTE: ensure this model is available in your Groq account; this example is optional
VISION_MODEL = "meta-llama/llama-4-scout-17b-16e-instruct"

# -------------------------------------
# FLASK APP
# -------------------------------------
app = Flask(__name__)
CORS(app)


@app.route("/", methods=["GET"])
def home():
    return jsonify(
        {
            "status": "OK",
            "message": "Groq Emotion Detection API is running!",
            "routes": [
                "/api/register",
                "/api/login",
                "/api/analyze-frame",
                "/api/save-detection",
                "/api/history",
            ],
        }
    )


# -------------------------------------
# DATABASE
# -------------------------------------
DATABASE_URL = "sqlite:///database.db"
engine = create_engine(DATABASE_URL, echo=False)
Base.metadata.create_all(engine)
SessionLocal = sessionmaker(bind=engine)


# -------------------------------------
# AUTH: REGISTER + LOGIN
# -------------------------------------
@app.route("/api/register", methods=["POST"])
def register():
    data = request.get_json() or {}
    username = (data.get("username") or "").strip()
    email = (data.get("email") or "").strip()
    password = data.get("password") or ""

    if not username or not email or not password:
        return jsonify({"error": "username, email and password are required"}), 400

    db = SessionLocal()
    try:
        # check duplicates
        existing_user = (
            db.query(User)
            .filter((User.username == username) | (User.email == email))
            .first()
        )
        if existing_user:
            return jsonify({"error": "Username or email already registered"}), 400

        # NOTE: For production, hash the password (bcrypt/scrypt/argon2). This demo stores plaintext.
        new_user = User(username=username, email=email, password=password)
        db.add(new_user)
        db.commit()
        db.refresh(new_user)

        return jsonify(
            {
                "message": "User registered successfully",
                "username": new_user.username,
                "email": new_user.email,
            }
        )
    except Exception as e:
        db.rollback()
        print("Register error:", e)
        return jsonify({"error": "Registration failed", "details": str(e)}), 500
    finally:
        db.close()


@app.route("/api/login", methods=["POST"])
def login():
    data = request.get_json() or {}
    username = (data.get("username") or "").strip()
    password = data.get("password") or ""

    if not username or not password:
        return jsonify({"error": "Username and password required"}), 400

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.username == username).first()

        # fallback admin account (optional)
        if not user:
            if username == "admin" and password == "admin123":
                return jsonify({"token": "demo-token", "username": "admin"})
            return jsonify({"error": "Invalid credentials"}), 401

        if user.password != password:
            return jsonify({"error": "Invalid credentials"}), 401

        # Simple demo token — replace with JWT for production
        token = f"token-{user.id}-{user.username}"
        return jsonify({"token": token, "username": user.username})
    except Exception as e:
        print("Login error:", e)
        return jsonify({"error": "Login failed", "details": str(e)}), 500
    finally:
        db.close()


# -------------------------------------
# EMOTION ANALYSIS (GROQ) - OPTIONAL
# -------------------------------------
@app.route("/api/analyze-frame", methods=["POST"])
def analyze_frame():
    data = request.get_json() or {}
    image_data_url = data.get("image")
    username = data.get("username", "anonymous")

    if not image_data_url:
        return jsonify({"error": "No image received"}), 400

    try:
        headers = {
            "Authorization": f"Bearer {GROQ_API_KEY}",
            "Content-Type": "application/json",
        }

        payload = {
            "model": VISION_MODEL,
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "You are an emotion classifier. Respond ONLY with one of: "
                        "Happy, Sad, Angry, Neutral, Surprised, Fear, Disgust."
                    ),
                },
                {
                    "role": "user",
                    # GROQ expects 'content' as a string OR a structured list depending on API.
                    # If your Groq endpoint expects a string, send a textual instruction and a separate "image" field.
                    # Here we keep the structured list, but be prepared to adapt if Groq schema differs.
                    "content": [
                        {"type": "text", "text": "Detect emotion"},
                        {
                            "type": "image_url",
                            "image_url": {"url": image_data_url},
                        },
                    ],
                },
            ],
            "max_tokens": 5,
        }

        groq_response = requests.post(GROQ_URL, json=payload, headers=headers, timeout=30)
        # handle non-200 responses
        if groq_response.status_code != 200:
            print("Groq API status:", groq_response.status_code, groq_response.text)
            return (
                jsonify(
                    {
                        "error": "Groq API error",
                        "status_code": groq_response.status_code,
                        "details": groq_response.text,
                    }
                ),
                502,
            )

        result = groq_response.json()
        print("\n========== RAW GROQ RESPONSE ==========")
        print(result)
        print("=======================================\n")

        if "choices" not in result or not result["choices"]:
            return jsonify({"error": "Groq error", "details": result}), 500

        emotion_raw = result["choices"][0]["message"]["content"].strip()
        emotion = emotion_raw.split()[0].capitalize()

        db = SessionLocal()
        try:
            record = EmotionRecord(username=username, emotion=emotion, timestamp=datetime.utcnow())
            db.add(record)
            db.commit()
            db.refresh(record)
        finally:
            db.close()

        return jsonify(
            {
                "emotion": emotion,
                "timestamp": iso_from_dt(record.timestamp),
                "username": username,
            }
        )

    except requests.exceptions.RequestException as re:
        print("Groq request error:", re)
        return jsonify({"error": "Groq request failed", "details": str(re)}), 502
    except Exception as e:
        print("Groq Vision Error:", e)
        return jsonify({"error": "Processing failed", "details": str(e)}), 500


# -------------------------------------
# SAVE DETECTION (from frontend model - Option 2)
# -------------------------------------
@app.route("/api/save-detection", methods=["POST"])
def save_detection():
    data = request.get_json() or {}
    emotion = data.get("emotion")
    username = data.get("username", "anonymous")

    if not emotion:
        return jsonify({"error": "emotion is required"}), 400

    db = SessionLocal()
    try:
        record = EmotionRecord(username=username, emotion=emotion, timestamp=datetime.utcnow())
        db.add(record)
        db.commit()
        db.refresh(record)

        return (
            jsonify(
                {
                    "id": record.id,
                    "emotion": record.emotion,
                    "timestamp": iso_from_dt(record.timestamp),
                    "username": record.username,
                }
            ),
            200,
        )
    except Exception as e:
        db.rollback()
        print("Save detection error:", e)
        return jsonify({"error": "Failed to save detection", "details": str(e)}), 500
    finally:
        db.close()


# -------------------------------------
# HISTORY
# -------------------------------------
@app.route("/api/history", methods=["GET"])
def history():
    db = SessionLocal()
    try:
        username_q = request.args.get("username")
        query = db.query(EmotionRecord).order_by(EmotionRecord.timestamp.desc())
        if username_q:
            query = query.filter(EmotionRecord.username == username_q)
        records = query.all()

        payload = [
            {
                "id": r.id,
                "username": r.username,
                "emotion": r.emotion,
                "timestamp": iso_from_dt(r.timestamp),
            }
            for r in records
        ]
    finally:
        db.close()

    return jsonify(payload)


# -------------------------------------
# RUN SERVER
# -------------------------------------
if __name__ == "__main__":
    app.run(debug=True, port=5000)
