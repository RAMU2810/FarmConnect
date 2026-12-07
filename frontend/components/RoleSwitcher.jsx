import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getApi, patchApi } from '../src/api';
import { roleLabel, roleRoutes } from '../roleUtils';

function RoleSwitcher() {
  const navigate = useNavigate();
  const [roles, setRoles] = useState([]);
  const [activeRole, setActiveRole] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getApi('/auth/roles')
      .then((result) => {
        const roleStatuses = result.data?.roles;
        if (!Array.isArray(roleStatuses)) {
          throw new Error('The server returned invalid role information.');
        }
        if (!active) return;
        setRoles(roleStatuses.filter(({ status }) => status === 'active').map(({ role }) => role));
        setActiveRole(result.data.activeRole || '');
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleChange = async (event) => {
    const role = event.target.value;
    setSaving(true);
    setError('');
    try {
      const result = await patchApi('/auth/active-role', { role });
      const user = result.data?.user;
      if (!user) throw new Error('The server did not confirm the selected role.');
      localStorage.setItem('currentUser', JSON.stringify(user));
      window.dispatchEvent(new CustomEvent('farmconnect:profile-updated', { detail: user }));
      setActiveRole(role);
      navigate(roleRoutes[role], { replace: true });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="role-switcher">
      <label>
        <span>Current role</span>
        <select
          aria-label="Switch dashboard role"
          value={activeRole}
          onChange={handleChange}
          disabled={loading || saving || roles.length < 2}
        >
          {roles.map((role) => (
            <option key={role} value={role}>{roleLabel(role)}</option>
          ))}
        </select>
      </label>
      <Link to="/manage-roles">Manage My Roles</Link>
      {error && <span className="role-switcher-error" role="alert">{error}</span>}
    </div>
  );
}

export default RoleSwitcher;
