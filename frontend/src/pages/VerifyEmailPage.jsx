import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../services/api';

export default function VerifyEmailPage() {
  const location = useLocation();
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const email = location.state?.email || '';

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    try {
      await api.post('/auth/verify-email', { email, otp });
      navigate('/login');
    } catch (apiError) {
      setError(apiError?.response?.data?.message || 'Verification failed.');
    }
  };

  return (
    <div className="auth-shell">
      <form className="auth-card" onSubmit={handleSubmit}>
        <h2>Verify your email</h2>
        <p>Enter the 6-digit code sent to {email || 'your email'}.</p>
        <label>
          OTP code
          <input type="text" value={otp} onChange={(e) => setOtp(e.target.value)} maxLength={6} required />
        </label>
        {error && <div className="error-box">{error}</div>}
        <button className="primary-btn" type="submit">Verify</button>
      </form>
    </div>
  );
}
