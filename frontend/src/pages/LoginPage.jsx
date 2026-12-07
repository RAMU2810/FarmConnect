import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const { login } = useAuth();

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    try {
      const response = await login(form);
      if (response?.data?.user?.role) {
        navigate('/dashboard');
      }
    } catch (apiError) {
      setError(apiError?.response?.data?.message || 'Unable to sign in. Please try again.');
    }
  };

  return (
    <div className="auth-shell">
      <form className="auth-card" onSubmit={handleSubmit}>
        <h2>Welcome back</h2>
        <p>Sign in to your FarmConnect account.</p>
        <label>
          Email
          <input type="email" name="email" value={form.email} onChange={handleChange} required />
        </label>
        <label>
          Password
          <input type="password" name="password" value={form.password} onChange={handleChange} required />
        </label>
        {error && <div className="error-box">{error}</div>}
        <button className="primary-btn" type="submit">Login</button>
        <div className="auth-links">
          <Link to="/register">Create account</Link>
          <Link to="/verify-email">Verify email</Link>
        </div>
      </form>
    </div>
  );
}
