import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { postApi } from "../src/api";

const roleRoutes = {
  farmer: "/farmer/dashboard",
  buyer: "/customer/dashboard",
  worker: "/worker/dashboard",
  equipment_owner: "/equipment/dashboard"
};

function Login() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState({ type: "", message: "" });

  const handleLogin = async (e) => {
    e.preventDefault();

    if (!email.trim() || !password) {
      setStatus({ type: "error", message: "Please fill all fields." });
      return;
    }

    try {
      const result = await postApi("/auth/login", {
        email: email.trim(),
        password
      });
      const { user, token } = result.data;
      const dashboard = roleRoutes[user.role];
      if (!dashboard) {
        setStatus({ type: "error", message: "This account does not have a supported dashboard." });
        return;
      }

      localStorage.setItem("currentUser", JSON.stringify(user));
      localStorage.setItem("authToken", token);
      navigate(dashboard, { replace: true });
    } catch (error) {
      setStatus({ type: "error", message: error.message });
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1 className="auth-logo">
          🌱 FarmConnect
        </h1>

        <h2 className="auth-heading">
          Welcome Back!
        </h2>

        <p className="auth-subtitle">
          Login to your account
        </p>

        <form onSubmit={handleLogin}>
          <div className="form-group">
            <label htmlFor="login-email">Email Address</label>

            <input
              id="login-email"
              type="email"
              placeholder="Enter your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="login-password">Password</label>

            <input
              id="login-password"
              type="password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <div className="forgot-password-link">
              <Link to="/forgot-password">
                Forgot Password?
              </Link>
            </div>
          </div>

          {status.message && (
            <p className={`form-feedback ${status.type}`} role="alert">
              {status.type === "error" ? "! " : ""}
              {status.message}
            </p>
          )}

          <button type="submit" className="auth-submit">
            Login
          </button>
        </form>

        <p className="auth-switch">
          Don&apos;t have an account?{" "}
          <Link to="/register">Register</Link>
        </p>

        <Link to="/" className="back-home">
          ← Back to Home
        </Link>
      </div>
    </div>
  );
}

export default Login;
