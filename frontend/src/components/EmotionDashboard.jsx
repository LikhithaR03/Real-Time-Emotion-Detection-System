// src/components/EmotionDashboard.jsx
import React, { useEffect, useState } from "react";
import api from "../services/api";
import { Pie, Line } from "react-chartjs-2";
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  TimeScale,
} from "chart.js";

ChartJS.register(
  ArcElement,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  TimeScale
);

// Emotion → Color mapping
const emotionColors = {
  Happy: "#22c55e",
  Sad: "#3b82f6",
  Angry: "#ef4444",
  Neutral: "#94a3b8",
  Surprised: "#eab308",
  Fear: "#8b5cf6",
  Disgust: "#10b981",
};

export default function EmotionDashboard({ lastDetection, username }) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);

  // Fetch history for the currently logged-in user (use username param)
  const fetchHistory = async () => {
    setLoading(true);
    try {
      const res = await api.get("/history", {
        params: username ? { username } : {},
      });
      // Ensure records are sorted newest-first
      const data = Array.isArray(res.data) ? res.data : [];
      data.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      setHistory(data);
    } catch (err) {
      console.error("History fetch error:", err.response?.data || err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
    // refresh periodically (optional)
    const t = setInterval(fetchHistory, 30 * 1000); // every 30s
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [username]);

  // whenever new detection comes from webcam (saved via /save-detection), push to history
  useEffect(() => {
    if (lastDetection) {
      setHistory((prev) => [
        {
          id: lastDetection.id || Date.now(),
          username: lastDetection.username,
          emotion: lastDetection.emotion,
          timestamp: lastDetection.timestamp,
        },
        ...prev,
      ]);
    }
  }, [lastDetection]);

  // Aggregations
  const emotionCounts = history.reduce((acc, rec) => {
    acc[rec.emotion] = (acc[rec.emotion] || 0) + 1;
    return acc;
  }, {});

  // Format timestamps for x-axis (Indian locale)
  const formatTimeLabel = (isoTs) => {
    try {
      const d = new Date(isoTs);
      // Example: 7:16:02 am (en-IN)
      return d.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      });
    } catch {
      return isoTs;
    }
  };

  const lineLabels = history
    .slice()
    .reverse()
    .map((r) => formatTimeLabel(r.timestamp));

  // PIE CHART DATA (colorful)
  const pieData = {
    labels: Object.keys(emotionCounts),
    datasets: [
      {
        data: Object.values(emotionCounts),
        backgroundColor: Object.keys(emotionCounts).map(
          (emotion) => emotionColors[emotion] || "#ffffff"
        ),
        borderColor: "#0b1220",
        borderWidth: 2,
      },
    ],
  };

  // LINE CHART DATA (dots colored by emotion)
  const lineData = {
    labels: lineLabels,
    datasets: [
      {
        label: "Detections over time",
        data: history.slice().reverse().map((_, idx) => idx + 1),
        // Dot colors map to the matching detection emotion (reverse order because labels are reversed)
        pointBackgroundColor: history
          .slice()
          .reverse()
          .map((rec) => emotionColors[rec.emotion] || "#ffffff"),
        borderColor: "#6366f1",
        tension: 0.3,
        borderWidth: 2,
        pointRadius: 6,
        pointHoverRadius: 8,
        fill: false,
      },
    ],
  };

  // Chart options
  const pieOptions = {
    responsive: true,
    plugins: {
      legend: {
        position: "top",
        labels: {
          boxWidth: 14,
          padding: 12,
        },
      },
      tooltip: {
        callbacks: {
          label: function (context) {
            const label = context.label || "";
            const value = context.parsed || 0;
            return `${label}: ${value}`;
          },
        },
      },
    },
  };

  const lineOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          title: function (items) {
            // show full local datetime (use original history timestamps)
            const idx = items[0].dataIndex;
            const rec = history.slice().reverse()[idx];
            if (!rec) return "";
            const d = new Date(rec.timestamp);
            return d.toLocaleString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
              hour12: true,
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
            });
          },
          label: function (context) {
            const idx = context.dataIndex;
            const rec = history.slice().reverse()[idx];
            if (!rec) return "";
            return `${rec.emotion} — ${rec.username || "user"}`;
          },
        },
      },
    },
    scales: {
      x: {
        ticks: {
          maxRotation: 45,
          minRotation: 30,
          autoSkip: true,
          maxTicksLimit: 8,
        },
        grid: {
          display: false,
        },
      },
      y: {
        beginAtZero: true,
        ticks: { stepSize: 1 },
        grid: {
          color: "rgba(255,255,255,0.03)",
        },
      },
    },
  };

  return (
    <div className="card dashboard-card">
      <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2 style={{ margin: 0 }}>Analytics Overview</h2>
        <span className="badge">
          Total Detections: <strong>{history.length}</strong>
        </span>
      </div>

      <div className="dashboard-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "22px", marginTop: "18px" }}>
        <div className="dashboard-panel" style={{ minHeight: 320 }}>
          <h3>Emotion Distribution</h3>
          {Object.keys(emotionCounts).length === 0 ? (
            <p className="muted">No data yet. Capture a few frames.</p>
          ) : (
            <div className="chart-wrapper" style={{ height: 260 }}>
              <Pie data={pieData} options={pieOptions} />
            </div>
          )}
        </div>

        <div className="dashboard-panel" style={{ minHeight: 320 }}>
          <h3>Detections Timeline</h3>
          {history.length === 0 ? (
            <p className="muted">History is empty.</p>
          ) : (
            <div className="chart-wrapper" style={{ height: 260 }}>
              <Line data={lineData} options={lineOptions} />
            </div>
          )}
        </div>
      </div>

      <div className="dashboard-panel history-panel" style={{ marginTop: 18 }}>
        <h3>Recent Detections</h3>
        {history.length === 0 ? (
          <p className="muted">No detections recorded yet.</p>
        ) : (
          <div className="table-wrapper">
            <table style={{ width: "100%" }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left" }}>Time</th>
                  <th style={{ textAlign: "left" }}>User</th>
                  <th style={{ textAlign: "left" }}>Emotion</th>
                </tr>
              </thead>
              <tbody>
                {history.map((rec) => (
                  <tr key={rec.id || rec.timestamp}>
                    <td>{new Date(rec.timestamp).toLocaleString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true, day: "2-digit", month: "2-digit", year: "numeric" })}</td>
                    <td>{rec.username}</td>
                    <td>
                      <span
                        style={{
                          padding: "6px 10px",
                          borderRadius: 999,
                          background: "#0b1220",
                          color: "#fff",
                          display: "inline-block",
                          border: `1px solid ${emotionColors[rec.emotion] || "#666"}`,
                        }}
                      >
                        {rec.emotion}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
