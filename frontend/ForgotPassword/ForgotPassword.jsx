import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { postApi } from "../src/api";
import "./ForgotPassword.css";

function ForgotPassword() {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [verificationId, setVerificationId] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);

  useEffect(() => {
    if (!resendSeconds) return undefined;
    const timer = setTimeout(() => {
      setResendSeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [resendSeconds]);

  const sendOtp = async (e) => {
    e.preventDefault();
    try {
      const result = await postApi("/auth/password/forgot", { email: email.trim() });
      setVerificationId(result.data.verificationId);
      setOtp("");
      setPassword("");
      setConfirmPassword("");
      setResendSeconds(60);
      setIsError(false);
      setMessage(result.message);
      setStep(2);
    } catch (error) {
      setIsError(true);
      setMessage(error.message);
    }
  };

  const resendOtp = async () => {
    try {
      const result = await postApi("/auth/password/forgot", { email: email.trim() });
      setVerificationId(result.data.verificationId);
      setOtp("");
      setResendSeconds(60);
      setIsError(false);
      setMessage(result.message);
    } catch (error) {
      setIsError(true);
      setMessage(error.message);
    }
  };

  const resetPassword = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp)) {
      setIsError(true);
      setMessage("Enter the 6-digit code from your email.");
      return;
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setIsError(true);
      setMessage("Password must be at least 8 characters and contain a letter and a number.");
      return;
    }
    if (password !== confirmPassword) {
      setIsError(true);
      setMessage("Passwords do not match.");
      return;
    }

    try {
      const result = await postApi("/auth/password/reset", {
        verificationId,
        otp,
        password
      });
      setIsError(false);
      setMessage(result.message);
      setStep(3);
    } catch (error) {
      setIsError(true);
      setMessage(error.message);
    }
  };

  return (
    <div className="forgot-container">
      <div className="forgot-card">
        <div className="forgot-logo">🌱 FarmConnect</div>

        {step === 1 && (
          <>
            <h2>Forgot Password?</h2>
            <p>Enter your email to receive a password reset code.</p>

            <form onSubmit={sendOtp}>
              <label>Email Address</label>
              <input
                type="email"
                placeholder="Enter your registered email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <button type="submit">Send Reset Code</button>
            </form>
          </>
        )}

        {step === 2 && (
          <>
            <h2>Verify and Reset Password</h2>
            <p>Enter the code sent to your email and choose a new password.</p>
            {!isError && message && <div className="step-message">{message}</div>}

            <form onSubmit={resetPassword}>
              <label htmlFor="reset-otp">Email verification code</label>
              <input
                id="reset-otp"
                type="text"
                placeholder="Enter 6-digit code"
                maxLength="6"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                required
              />

              <label htmlFor="reset-password">New Password</label>
              <input
                id="reset-password"
                type="password"
                placeholder="Enter new password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />

              <label htmlFor="confirm-password">Confirm Password</label>
              <input
                id="confirm-password"
                type="password"
                placeholder="Confirm new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />

              <button type="submit">Verify Code and Reset Password</button>
            </form>

            <button
              className="back-button"
              onClick={resendOtp}
              disabled={resendSeconds > 0}
              type="button"
            >
              {resendSeconds > 0 ? `Resend code in ${resendSeconds}s` : "Resend Code"}
            </button>
            <button
              className="back-button"
              type="button"
              onClick={() => {
                setStep(1);
                setVerificationId("");
                setMessage("");
              }}
            >
              Change Email
            </button>
          </>
        )}

        {step === 3 && (
          <>
            <div className="success-icon">✓</div>
            <h2>Password Reset Successful!</h2>
            <p>{message}</p>
            <Link to="/login" className="login-link">
              Back to Login
            </Link>
          </>
        )}

        {message && isError && step !== 3 && (
          <div className="error-message" role="alert">{message}</div>
        )}

        {step !== 3 && (
          <Link to="/login" className="back-login">
            Back to Login
          </Link>
        )}
      </div>
    </div>
  );
}

export default ForgotPassword;
