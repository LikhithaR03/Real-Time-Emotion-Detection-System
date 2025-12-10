// frontend/src/components/LoginForm.jsx
import React, { useState } from "react";
import api from "../services/api";

export default function LoginForm({ onLogin }) {
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState(""); // only used in register
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState(""); // only used in register
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const resetMessages = () => {
    setError("");
    setSuccessMsg("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    resetMessages();

    try {
      if (mode === "login") {
        // ---------- LOGIN ----------
        const res = await api.post("/login", { username, password });
        const { token } = res.data;

        localStorage.setItem("token", token);
        localStorage.setItem("username", username);

        onLogin(username);
      } else {
        // ---------- REGISTER ----------
        if (!username || !email || !password || !confirmPassword) {
          setError("Please fill all fields.");
          return;
        }

        if (password !== confirmPassword) {
          setError("Passwords do not match.");
          return;
        }

        // Call your backend register API
        await api.post("/register", {
          username,
          email,
          password,
        });

        setSuccessMsg("Registration successful! You can now login.");
        // Optionally switch to login mode after successful register
        setMode("login");
        setPassword("");
        setConfirmPassword("");
      }
    } catch (err) {
      console.error("Auth error:", err.response?.data || err);
      if (mode === "login") {
        setError(
          err.response?.data?.error || "Invalid username or password."
        );
      } else {
        setError(
          err.response?.data?.error || "Registration failed. Try another email/username."
        );
      }
    }
  };

  return (
    <div className="card auth-card">
      <h2>{mode === "login" ? "Login" : "Register"}</h2>

      <form onSubmit={handleSubmit} className="auth-form">
        {/* Username */}
        <input
          type="text"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="Username"
          autoComplete="username"
        />

        {/* Email (register only) */}
        {mode === "register" && (
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            autoComplete="email"
          />
        )}

        {/* Password */}
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
        />

        {/* Confirm Password (register only) */}
        {mode === "register" && (
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirm Password"
            autoComplete="new-password"
          />
        )}

        <button type="submit">
          {mode === "login" ? "Login" : "Register"}
        </button>

        {error && <p className="error">{error}</p>}
        {successMsg && <p className="success">{successMsg}</p>}
      </form>

      <p style={{ marginTop: "10px", fontSize: "0.9rem" }}>
        {mode === "login" ? (
          <>
            New user?{" "}
            <button
              type="button"
              onClick={() => {
                resetMessages();
                setMode("register");
              }}
              style={{
                border: "none",
                background: "none",
                color: "#38bdf8",
                cursor: "pointer",
                padding: 0,
              }}
            >
              Create an account
            </button>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <button
              type="button"
              onClick={() => {
                resetMessages();
                setMode("login");
              }}
              style={{
                border: "none",
                background: "none",
                color: "#38bdf8",
                cursor: "pointer",
                padding: 0,
              }}
            >
              Login here
            </button>
          </>
        )}
      </p>
    </div>
  );
}
