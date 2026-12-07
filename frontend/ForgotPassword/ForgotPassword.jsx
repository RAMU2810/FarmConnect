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
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!resendSeconds) return undefined;
    const timer = setTimeout(() => {
      setResendSeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [resendSeconds]);

  const sendOtp = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setMessage("");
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
    } finally {
      setIsSubmitting(false);
    }
  };

  const resendOtp = async () => {
    if (isSubmitting || resendSeconds > 0) return;
    setIsSubmitting(true);
    setMessage("");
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
    } finally {
      setIsSubmitting(false);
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
      setIsSubmitting(true);
      setMessage("");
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
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="forgot-container">
      <div className="forgot-card">
        <Link to="/" className="forgot-logo">🌱 FarmConnect</Link>

        {step === 1 && (
          <>
            <h2>Forgot Password?</h2>
            <p>Enter your email to receive a password reset code.</p>

            <form className="compact-form" onSubmit={sendOtp}>
              <div className="form-field form-field-wide">
                <label htmlFor="forgot-email">Email Address</label>
                <input
                  id="forgot-email"
                  type="email"
                  placeholder="Enter your registered email"
                  autoComplete="email"
                  maxLength="254"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Sending..." : "Send Reset Code"}
              </button>
            </form>
          </>
        )}

        {step === 2 && (
          <>
            <h2>Verify and Reset Password</h2>
            <p>Enter the code sent to your email and choose a new password.</p>
            {!isError && message && <div className="step-message" role="status">{message}</div>}
            <p className="reset-email-help">
              For privacy, we can&apos;t confirm whether an email is registered. Check the inbox and
              spam folder for the verified FarmConnect email address. If you requested a code
              recently, use the latest code.
            </p>

            <form className="compact-form" onSubmit={resetPassword}>
              <div className="form-field">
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
              </div>

              <div className="form-field">
                <label htmlFor="reset-password">New Password</label>
                <input
                  id="reset-password"
                  type="password"
                  placeholder="Enter new password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>

              <div className="form-field form-field-wide">
                <label htmlFor="confirm-password">Confirm Password</label>
                <input
                  id="confirm-password"
                  type="password"
                  placeholder="Confirm new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>

              <button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Please wait..." : "Verify Code and Reset Password"}
              </button>
            </form>

            <button
              className="back-button"
              onClick={resendOtp}
              disabled={isSubmitting || resendSeconds > 0}
              type="button"
            >
              {isSubmitting
                ? "Sending..."
                : resendSeconds > 0 ? `Resend code in ${resendSeconds}s` : "Resend Code"}
            </button>
            <button
              className="back-button"
              type="button"
              onClick={() => {
                setStep(1);
                setVerificationId("");
                setOtp("");
                setPassword("");
                setConfirmPassword("");
                setResendSeconds(0);
                setMessage("");
                setIsError(false);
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
