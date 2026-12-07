import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';

const defaultForm = {
  name: '',
  email: '',
  password: '',
  role: 'farmer',
};

export default function RegisterPage() {
  const [form, setForm] = useState(defaultForm);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    try {
      await api.post('/auth/register', form);
      navigate('/verify-email', { state: { email: form.email } });
    } catch (apiError) {
      setError(apiError?.response?.data?.message || 'Unable to complete registration.');
    }
  };

  return (
    <div className="auth-shell">
      <form className="auth-card" onSubmit={handleSubmit}>
        <h2>Create account</h2>
        <p>Register to start trading and managing farm operations.</p>
        <label>
          Full name
          <input type="text" name="name" value={form.name} onChange={handleChange} required />
        </label>
        <label>
          Email
          <input type="email" name="email" value={form.email} onChange={handleChange} required />
        </label>
        <label>
          Password
          <input type="password" name="password" value={form.password} onChange={handleChange} required />
        </label>
        <label>
          Role
          <select name="role" value={form.role} onChange={handleChange}>
            <option value="farmer">Farmer</option>
            <option value="buyer">Buyer</option>
            <option value="worker">Worker</option>
            <option value="equipmentProvider">Equipment Provider</option>
          </select>
        </label>
        {error && <div className="error-box">{error}</div>}
        <button className="primary-btn" type="submit">Register</button>
        <div className="auth-links">
          <Link to="/login">Already have an account?</Link>
        </div>
      </form>
    </div>
  );
}
