
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "./admin.css";

function AdminLogin() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const handleLogin = (e) => {
    e.preventDefault();

    // Temporary frontend testing only
    if (
      email === "admin@farmconnect.com" &&
      password === "Admin@123"
    ) {
      sessionStorage.setItem("adminTest", "true");
      navigate("/admin/dashboard");
    } else {
      alert("Invalid Admin credentials");
    }
  };

  return (
    <div className="admin-login-page">
      <form className="admin-login-form compact-form" onSubmit={handleLogin}>
        <h2><Link to="/" className="brand-link">🌱 FarmConnect</Link></h2>
        <h3>Admin Login</h3>

        <div className="form-field">
          <label htmlFor="admin-login-email">Admin Email</label>
          <input
            id="admin-login-email"
            type="email"
            placeholder="Admin Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <div className="form-field">
          <label htmlFor="admin-login-password">Password</label>
          <input
            id="admin-login-password"
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        <button type="submit">Login</button>
      </form>
    </div>
  );
}

export default AdminLogin;
