import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import WorkerRoleProfileFields from '../components/WorkerRoleProfileFields';
import { getApi, postApi } from '../src/api';
import { roleLabel, roleOptions, roleRoutes } from '../roleUtils';

const emptyWorkerProfile = {
  location: '',
  skills: '',
  experienceYears: '0',
  wageType: 'daily',
  wageAmount: '',
  availableDate: '',
  mobileNumber: ''
};

function ManageRoles() {
  const location = useLocation();
  const [user, setUser] = useState(null);
  const [roleStatuses, setRoleStatuses] = useState([]);
  const [selectedRole, setSelectedRole] = useState(location.state?.requiredRole || '');
  const [workerProfile, setWorkerProfile] = useState(emptyWorkerProfile);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    if (!localStorage.getItem('authToken')) {
      return () => {
        active = false;
      };
    }

    Promise.all([getApi('/auth/roles'), getApi('/auth/profile')])
      .then(([rolesResult, profileResult]) => {
        const roleEntries = rolesResult.data?.roles;
        const currentUser = profileResult.data?.user;
        if (!Array.isArray(roleEntries) || !currentUser) {
          throw new Error('The server returned incomplete account information.');
        }
        if (!active) return;
        setRoleStatuses(roleEntries);
        setUser(currentUser);
        setWorkerProfile((current) => ({
          ...current,
          mobileNumber: currentUser.mobileNumber || ''
        }));
        const incompleteWorker = roleEntries.find(
          (entry) => entry.role === 'worker' && entry.status === 'profile_required'
        );
        if (incompleteWorker) setSelectedRole('worker');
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

  const availableRoles = useMemo(() => roleOptions.filter((option) => {
    const assigned = roleStatuses.find((entry) => entry.role === option.value);
    return !assigned || assigned.status === 'profile_required';
  }), [roleStatuses]);

  const handleWorkerProfileChange = (name, value) => {
    setWorkerProfile((current) => ({ ...current, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!selectedRole) {
      setError('Choose a role to add.');
      return;
    }

    setSaving(true);
    setError('');
    setMessage('');
    try {
      const body = { role: selectedRole };
      if (selectedRole === 'worker') {
        body.workerProfile = {
          fullName: user.name,
          mobileNumber: workerProfile.mobileNumber.trim(),
          location: workerProfile.location.trim(),
          skills: workerProfile.skills.split(',').map((skill) => skill.trim()).filter(Boolean),
          experienceYears: Number(workerProfile.experienceYears),
          wageType: workerProfile.wageType,
          wageAmount: Number(workerProfile.wageAmount),
          availableDates: workerProfile.availableDate ? [workerProfile.availableDate] : []
        };
      }

      const result = await postApi('/auth/roles', body);
      const updatedUser = result.data?.user;
      if (!updatedUser) throw new Error('The server did not confirm the role update.');
      localStorage.setItem('currentUser', JSON.stringify(updatedUser));
      window.dispatchEvent(new CustomEvent('farmconnect:profile-updated', {
        detail: updatedUser
      }));
      setMessage(result.message || 'Role added successfully.');
      const rolesResult = await getApi('/auth/roles');
      setRoleStatuses(rolesResult.data.roles);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  if (!localStorage.getItem('authToken')) return <Navigate to="/login" replace />;
  if (loading) return <p className="role-access-status" role="status">Loading your roles...</p>;
  if (user?.activeRole === 'admin' || user?.role === 'admin') {
    return <Navigate to="/admin/dashboard" replace />;
  }
  if (!user) {
    return (
      <main className="manage-roles-page">
        <div className="role-access-error" role="alert">
          <p>{error || 'Account information is unavailable.'}</p>
          <Link to="/login">Return to login</Link>
        </div>
      </main>
    );
  }

  const activeRole = user?.activeRole || user?.role;
  const returnPath = roleRoutes[activeRole] || '/';

  return (
    <main className="manage-roles-page">
      <section className="manage-roles-card">
        <Link className="manage-roles-back" to={returnPath}>Back to dashboard</Link>
        <p className="eyebrow">Account Settings</p>
        <h1>Manage My Roles</h1>
        <p className="manage-roles-intro">
          Add roles to this account and use your existing sign-in for each dashboard.
        </p>

        {error && <p className="form-feedback error" role="alert">{error}</p>}
        {message && <p className="form-feedback success" role="status">{message}</p>}

        <section className="assigned-roles" aria-labelledby="assigned-roles-heading">
          <h2 id="assigned-roles-heading">Your roles</h2>
          {roleStatuses.map(({ role, status }) => (
            <div className="assigned-role" key={role}>
              <span>{roleLabel(role)}</span>
              <span className={status === 'active' ? 'role-status active' : 'role-status needs-setup'}>
                {status === 'active' ? 'Active' : 'Profile setup required'}
              </span>
            </div>
          ))}
        </section>

        {availableRoles.length ? (
          <form className="manage-role-form compact-form" onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="additional-role">Add or complete a role</label>
              <select
                id="additional-role"
                value={selectedRole}
                onChange={(event) => setSelectedRole(event.target.value)}
                required
              >
                <option value="">Choose a role</option>
                {availableRoles.map(({ value, label }) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>

            {selectedRole === 'worker' && (
              <>
                {!user?.mobileNumber && (
                  <div className="form-group">
                    <label htmlFor="worker-role-phone">Phone number</label>
                    <input
                      id="worker-role-phone"
                      value={workerProfile.mobileNumber}
                      onChange={(event) => handleWorkerProfileChange('mobileNumber', event.target.value)}
                      maxLength={25}
                      required
                    />
                  </div>
                )}
                <WorkerRoleProfileFields
                  value={workerProfile}
                  onChange={handleWorkerProfileChange}
                  disabled={saving}
                />
              </>
            )}

            <button type="submit" className="auth-submit" disabled={saving}>
              {saving ? 'Saving role...' : selectedRole === 'worker' &&
                roleStatuses.some((entry) => entry.role === 'worker')
                ? 'Complete Worker Profile'
                : 'Add Role'}
            </button>
          </form>
        ) : (
          <p>All available roles are assigned to this account.</p>
        )}

        <Link className="manage-roles-dashboard-link" to={returnPath}>Return to dashboard</Link>
      </section>
    </main>
  );
}

export default ManageRoles;
