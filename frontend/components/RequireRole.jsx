import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { getApi, patchApi } from '../src/api';
import { roleRoutes } from '../roleUtils';

function RequireRole({ role, children }) {
  const [access, setAccess] = useState({ status: 'checking' });

  useEffect(() => {
    let active = true;
    const updateAccess = (value) => {
      if (active) setAccess(value);
    };
    if (!localStorage.getItem('authToken')) {
      updateAccess({ status: 'login' });
      return () => {
        active = false;
      };
    }

    const verifyRole = async () => {
      try {
        const result = await getApi('/auth/roles');
        const roleStatuses = result.data?.roles;
        if (!Array.isArray(roleStatuses)) {
          throw new Error('The server returned invalid role information.');
        }
        const assignment = roleStatuses.find((entry) => entry.role === role);
        if (!assignment) {
          updateAccess({
            status: 'redirect',
            path: roleRoutes[result.data.activeRole] || '/manage-roles'
          });
          return;
        }
        if (assignment.status !== 'active') {
          updateAccess({ status: 'profile_required' });
          return;
        }
        if (result.data.activeRole !== role) {
          const switched = await patchApi('/auth/active-role', { role });
          const user = switched.data?.user;
          if (!user) throw new Error('The server did not confirm the selected role.');
          localStorage.setItem('currentUser', JSON.stringify(user));
          window.dispatchEvent(new CustomEvent('farmconnect:profile-updated', { detail: user }));
        }
        updateAccess({ status: 'allowed' });
      } catch (error) {
        updateAccess({ status: 'error', message: error.message });
      }
    };

    verifyRole();
    return () => {
      active = false;
    };
  }, [role]);

  if (access.status === 'checking') {
    return <p className="role-access-status" role="status">Checking role access...</p>;
  }
  if (access.status === 'login') return <Navigate to="/login" replace />;
  if (access.status === 'redirect') return <Navigate to={access.path} replace />;
  if (access.status === 'profile_required') {
    return <Navigate to="/manage-roles" replace state={{ requiredRole: role }} />;
  }
  if (access.status === 'error') {
    return (
      <div className="role-access-error" role="alert">
        <p>{access.message}</p>
        <Link to="/login">Return to login</Link>
      </div>
    );
  }
  return children;
}

export default RequireRole;
