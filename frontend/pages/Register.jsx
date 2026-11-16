
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { postApi } from "../src/api";

const backendRoles = {
  farmer: "farmer",
  customer: "buyer",
  worker: "worker",
  equipment: "equipment_owner"
};

const roleRoutes = {
  farmer: "/farmer/dashboard",
  buyer: "/customer/dashboard",
  worker: "/worker/dashboard",
  equipment_owner: "/equipment/dashboard"
};

function PasswordRule({ valid, children }) {
  return (
    <p className={valid ? "rule-valid" : "rule-invalid"}>
      <span className="rule-circle">{valid ? "✓" : ""}</span>
      {children}
    </p>
  );
}

function Register() {
  const navigate = useNavigate();

  const [role, setRole] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [verificationId, setVerificationId] = useState("");
  const [verified, setVerified] = useState(false);
  const [showPasswordRules, setShowPasswordRules] = useState(false);
  const [status, setStatus] = useState({ type: "", message: "" });
  const [resendSeconds, setResendSeconds] = useState(0);

  useEffect(() => {
    if (!resendSeconds) return undefined;
    const timer = setTimeout(() => {
      setResendSeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [resendSeconds]);

  const rules = {
    length: password.length >= 8,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
    special: /[^A-Za-z0-9]/.test(password)
  };

  const handleSendOTP = async () => {
    if (!role || !name.trim() || !email.trim() || !password) {
      setStatus({ type: "error", message: "Complete the registration fields before requesting a code." });
      return;
    }
    if (!Object.values(rules).every(Boolean)) {
      setStatus({ type: "error", message: "Please satisfy all password requirements first." });
      return;
    }

    try {
      const result = await postApi("/auth/register", {
        name: name.trim(),
        email: email.trim(),
        password,
        role: backendRoles[role]
      });
      setVerificationId(result.data.verificationId);
      setVerified(false);
      setOtp("");
      setResendSeconds(60);
      setStatus({ type: "info", message: "A verification code has been sent to your email." });
    } catch (error) {
      setStatus({ type: "error", message: error.message });
    }
  };

  const handleResendOTP = async () => {
    try {
      const result = await postApi("/auth/register/resend-otp", { email: email.trim() });
      setVerificationId(result.data.verificationId);
      setOtp("");
      setVerified(false);
      setResendSeconds(60);
      setStatus({ type: "info", message: "A new verification code has been sent to your email." });
    } catch (error) {
      setStatus({ type: "error", message: error.message });
    }
  };

  const handleVerifyOTP = async () => {
    if (!verificationId) {
      setStatus({ type: "error", message: "Request a verification code first." });
      return;
    }
    if (!/^\d{6}$/.test(otp)) {
      setStatus({ type: "error", message: "Please enter the 6-digit code from your email." });
      return;
    }

    try {
      const result = await postApi("/auth/register/verify", { verificationId, otp });
      const { user, token } = result.data;
      const dashboard = roleRoutes[user.role];
      if (!dashboard) {
        setStatus({ type: "error", message: "Your account role does not have a dashboard." });
        return;
      }
      localStorage.setItem("currentUser", JSON.stringify(user));
      localStorage.setItem("authToken", token);
      setVerified(true);
      setStatus({ type: "success", message: "Email verified. Opening your dashboard..." });
      navigate(dashboard, { replace: true });
    } catch (error) {
      setVerified(false);
      setStatus({ type: "error", message: error.message });
    }
  };

  const handleRegister = (e) => {
    e.preventDefault();

    if (!role || !name.trim() || !email.trim() || !password) {
      setStatus({ type: "error", message: "Please fill all fields." });
      return;
    }

    if (!verified) {
      setStatus({ type: "error", message: "Please verify your email before registering." });
      return;
    }

    if (!Object.values(rules).every(Boolean)) {
      setStatus({ type: "error", message: "Please satisfy all password requirements." });
      return;
    }

    setStatus({ type: "success", message: "Registration successful. Opening your dashboard..." });
    navigate(roleRoutes[backendRoles[role]], { replace: true });
  };

  return (
    <div className="auth-page">
      <div className="auth-card">

        <h1 className="auth-logo">
          🌱 FarmConnect
        </h1>

        <h2 className="auth-heading">
          Create Account
        </h2>

        <p className="auth-subtitle">
          Register to get started
        </p>

        <form onSubmit={handleRegister}>

          <div className="form-group">
            <label>Select Your Role</label>

            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              disabled={Boolean(verificationId)}
              required
            >
              <option value="">Choose your role</option>
              <option value="farmer">Farmer</option>
              <option value="customer">Customer</option>
              <option value="worker">Worker</option>
              <option value="equipment">Equipment Owner</option>
            </select>
          </div>

          <div className="form-group">
            <label>Full Name</label>

            <input
              type="text"
              placeholder="Enter your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={Boolean(verificationId)}
              required
            />
          </div>

          <div className="form-group">
            <label>Email Address</label>

            <div className="email-otp">
              <input
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setVerified(false);
                  setOtp("");
                }}
                disabled={Boolean(verificationId)}
                required
              />

              <button
                type="button"
                className="otp-send"
                onClick={handleSendOTP}
                disabled={Boolean(verificationId)}
              >
                Send OTP
              </button>
            </div>
          </div>

          <div className="form-group">
            <label>Enter OTP</label>

            <div className="email-otp">
              <input
                type="text"
                placeholder="Enter 6-digit OTP"
                maxLength="6"
                inputMode="numeric"
                value={otp}
                onChange={(e) => {
                  setOtp(e.target.value.replace(/\D/g, ""));
                  setVerified(false);
                }}
                disabled={!verificationId || verified}
              />

              <button
                type="button"
                className="otp-send"
                onClick={handleVerifyOTP}
                disabled={!verificationId || verified}
              >
                Verify
              </button>
            </div>
          </div>

          {verificationId && !verified && (
            <div className="otp-resend-row">
              <button
                type="button"
                className="otp-resend"
                onClick={handleResendOTP}
                disabled={resendSeconds > 0}
              >
                {resendSeconds > 0 ? `Resend in ${resendSeconds}s` : "Resend OTP"}
              </button>
            </div>
          )}

          {status.message && (
            <p className={`form-feedback ${status.type}`} role="status" aria-live="polite">
              {status.type === "success" ? "✓ " : status.type === "error" ? "! " : "• "}
              {status.message}
            </p>
          )}

          <div className="form-group">
            <label>Password</label>

            <input
              type="password"
              placeholder="Create a password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setShowPasswordRules(e.target.value.length > 0);
              }}
              disabled={Boolean(verificationId)}
              required
            />

            {showPasswordRules && (
              <div className="password-rules">

                <PasswordRule valid={rules.length}>
                  At least 8 characters
                </PasswordRule>

                <PasswordRule valid={rules.uppercase}>
                  One uppercase letter
                </PasswordRule>

                <PasswordRule valid={rules.lowercase}>
                  One lowercase letter
                </PasswordRule>

                <PasswordRule valid={rules.number}>
                  One number
                </PasswordRule>

                <PasswordRule valid={rules.special}>
                  One special character
                </PasswordRule>

              </div>
            )}
          </div>

          <button type="submit" className="auth-submit">
            Register
          </button>

        </form>

        <p className="auth-switch">
          Already have an account?{" "}
          <Link to="/login">Login</Link>
        </p>

        <Link to="/" className="back-home">
          ← Back to Home
        </Link>

      </div>
    </div>
  );
}

export default Register;
