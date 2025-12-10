// src/App.jsx
import React, { useState } from "react";
import LoginForm from "./components/LoginForm";
import WebcamFeed from "./components/WebcamFeed";
import EmotionDashboard from "./components/EmotionDashboard";
import "./styles.css";

export default function App() {
  const [username, setUsername] = useState(localStorage.getItem("username"));
  const [lastDetection, setLastDetection] = useState(null);

  const handleLogout = () => {
    localStorage.clear();
    window.location.reload();
  };

  if (!username) {
    return (
      <div className="app-root app-root--auth">
        <div className="auth-card">
          <h1 className="app-title">Real-Time Emotion Detection System</h1>
          <p className="app-subtitle">
            Login to start live emotion analysis with webcam and AI.
          </p>
          <LoginForm onLogin={setUsername} />
        </div>
      </div>
    );
  }

  return (
    <div className="app-root">
      <header className="app-header">
        <div>
          <h1 className="app-title">Real-Time Emotion Detection System</h1>
          <p className="app-subtitle">
            AI-powered dashboard for live facial emotion analysis
          </p>
        </div>

        <div className="header-right">
          <span className="header-user">Logged in as: {username}</span>
          <button className="btn btn-outline" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      <main className="app-main">
        <section className="grid-two-cols">
          <div className="column">
            <WebcamFeed
              username={username}
              onNewDetection={(rec) => setLastDetection(rec)}
            />
          </div>

          <div className="column">
            <EmotionDashboard
  lastDetection={lastDetection}
  username={username}
/>

          </div>
        </section>
      </main>
    </div>
  );
}
