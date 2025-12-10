// src/components/WebcamFeed.jsx
import React, { useEffect, useRef, useState } from "react";
import Webcam from "react-webcam";
import api from "../services/api";

export default function WebcamFeed({ username, onNewDetection }) {
  const webcamRef = useRef(null);
  const [currentEmotion, setCurrentEmotion] = useState("");
  const [loading, setLoading] = useState(false);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [expressionDebug, setExpressionDebug] = useState(null); // store all 7 emotions

  // ---------- LOAD MODELS ONCE ----------
  useEffect(() => {
    const loadModels = async () => {
      const faceapi = window.faceapi;
      if (!faceapi) {
        console.error("face-api.js not loaded. Check script tag in index.html.");
        setErrorMsg("face-api.js not loaded. Please check index.html <script> tag.");
        return;
      }

      try {
        const MODEL_URL =
          "https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js@0.22.2/weights";

        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL),
        ]);

        console.log("✅ face-api models loaded");
        setModelsLoaded(true);
        setErrorMsg("");
      } catch (err) {
        console.error("Error loading face-api models:", err);
        setErrorMsg("Error loading face expression models. See console.");
      }
    };

    loadModels();
  }, []);

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // ---------- ANALYZE FOR ~5 SECONDS WITH REAL % ----------
  const analyzeForFiveSeconds = async () => {
    const faceapi = window.faceapi;

    if (!faceapi) {
      setErrorMsg("face-api.js not available.");
      return;
    }

    const video = webcamRef.current?.video;
    if (!video || video.readyState !== 4) {
      setErrorMsg("Webcam not ready. Please wait.");
      return;
    }

    if (loading) return;
    setLoading(true);
    setErrorMsg("Analyzing for 5 seconds... Hold your expression.");

    try {
      const SAMPLE_DURATION_MS = 5000;
      const SAMPLE_INTERVAL_MS = 1000; // 1 second
      const SAMPLE_COUNT = Math.floor(SAMPLE_DURATION_MS / SAMPLE_INTERVAL_MS);

      const expressionSums = {
        neutral: 0,
        happy: 0,
        sad: 0,
        angry: 0,
        fearful: 0,
        disgusted: 0,
        surprised: 0,
      };
      let validSamples = 0;

      for (let i = 0; i < SAMPLE_COUNT; i++) {
        const detection = await faceapi
          .detectSingleFace(
            video,
            new faceapi.TinyFaceDetectorOptions({ scoreThreshold: 0.3 })
          )
          .withFaceExpressions();

        if (detection && detection.expressions) {
          const exp = detection.expressions;
          Object.keys(expressionSums).forEach((key) => {
            if (exp[key] !== undefined) {
              expressionSums[key] += exp[key];
            }
          });
          validSamples++;
          console.log(`Sample ${i + 1}/${SAMPLE_COUNT}:`, exp);
        } else {
          console.log(`Sample ${i + 1}/${SAMPLE_COUNT}: no face`);
        }

        if (i < SAMPLE_COUNT - 1) {
          await sleep(SAMPLE_INTERVAL_MS);
        }
      }

      if (validSamples === 0) {
        setErrorMsg(
          "No face detected during 5 seconds. Please try again closer to camera."
        );
        setLoading(false);
        return;
      }

      // Average expressions
      const avgExpressions = {};
      Object.entries(expressionSums).forEach(([key, sum]) => {
        avgExpressions[key] = sum / validSamples;
      });

      console.log("📊 Average expressions over 5s:", avgExpressions);
      setExpressionDebug(avgExpressions); // store for UI

      // Pick best emotion
      let bestKey = "neutral";
      let bestVal = 0;
      Object.entries(avgExpressions).forEach(([key, val]) => {
        if (val > bestVal) {
          bestVal = val;
          bestKey = key;
        }
      });

      const emotionMap = {
        neutral: "Neutral",
        happy: "Happy",
        sad: "Sad",
        angry: "Angry",
        fearful: "Fear",
        disgusted: "Disgust",
        surprised: "Surprised",
      };

      const emotion = emotionMap[bestKey] || "Neutral";
      const percentage = (bestVal * 100).toFixed(1); // REAL percentage, not forced 100

      setCurrentEmotion(`${emotion} (${percentage}%)`);
      setErrorMsg("");

      // Save main emotion label to backend
      try {
        const res = await api.post("/save-detection", {
          emotion,
          username,
        });

        if (onNewDetection) {
          onNewDetection(res.data);
        }
      } catch (saveErr) {
        console.error("Error saving detection:", saveErr);
        setErrorMsg("Detected emotion, but failed to save to server.");
      }
    } catch (err) {
      console.error("Local analyze error:", err);
      setErrorMsg("Error analyzing frame. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // For debug UI: sort emotions by descending probability
  const sortedExpressionEntries = expressionDebug
    ? Object.entries(expressionDebug).sort((a, b) => b[1] - a[1])
    : [];

  return (
    <div className="card webcam-card">
      <h2 className="card-title">Live Webcam</h2>

      <Webcam
        audio={false}
        ref={webcamRef}
        screenshotFormat="image/jpeg"
        className="webcam-view"
      />

      <button
        className="btn btn-primary"
        onClick={analyzeForFiveSeconds}
        disabled={loading || !modelsLoaded}
      >
        {modelsLoaded
          ? loading
            ? "Analyzing (5s)..."
            : "Analyze for 5 seconds"
          : "Loading model..."}
      </button>

      {currentEmotion && (
        <p className="current-emotion">
          Current Emotion: <span>{currentEmotion}</span>
        </p>
      )}

      {errorMsg && (
        <p className="muted" style={{ color: "#f97373", marginTop: "6px" }}>
          {errorMsg}
        </p>
      )}

      {sortedExpressionEntries.length > 0 && (
        <div className="expression-debug" style={{ marginTop: "10px", fontSize: "0.85rem" }}>
          <p style={{ marginBottom: "4px", opacity: 0.8 }}>All emotions (average over 5s):</p>
          <ul style={{ listStyle: "none", paddingLeft: 0, margin: 0 }}>
            {sortedExpressionEntries.map(([key, val]) => (
              <li key={key}>
                {key.charAt(0).toUpperCase() + key.slice(1)}:{" "}
                {(val * 100).toFixed(1)}%
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
