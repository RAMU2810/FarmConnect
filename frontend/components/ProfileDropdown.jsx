import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  LogOut,
  Mail,
  Pencil,
  Phone,
  Settings,
  UsersRound,
  UserRound
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getApi } from "../src/api";

const roleLabels = {
  buyer: "Customer",
  equipment_owner: "Equipment Owner"
};

const formatRole = (role) => roleLabels[role] || role
  ?.split("_")
  .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
  .join(" ");

function ProfileDropdown({ profilePath, onLogout }) {
  const navigate = useNavigate();
  const dropdownRef = useRef(null);
  const [profile, setProfile] = useState(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getApi("/auth/profile");
      const user = result.data?.user;
      if (!user) throw new Error("The server returned an invalid profile.");
      setProfile(user);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    const handleProfileUpdated = (event) => {
      if (!event.detail) return;
      setProfile(event.detail);
      setError("");
    };
    window.addEventListener("farmconnect:profile-updated", handleProfileUpdated);
    return () => {
      window.removeEventListener("farmconnect:profile-updated", handleProfileUpdated);
    };
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event) => {
      if (!dropdownRef.current?.contains(event.target)) setOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const openProfile = (profileAction) => {
    setOpen(false);
    navigate(profilePath, { state: { profileAction } });
  };

  const initial = profile?.name?.trim()?.charAt(0)?.toUpperCase() || "?";

  return (
    <div className="profile-dropdown-container" ref={dropdownRef}>
      <button
        className="profile-dropdown-trigger"
        type="button"
        aria-label="Open profile menu"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls="account-profile-menu"
        onClick={() => {
          const nextOpen = !open;
          setOpen(nextOpen);
          if (nextOpen) loadProfile();
        }}
      >
        <span className="profile-dropdown-avatar" aria-hidden="true">{initial}</span>
        <span className="profile-dropdown-trigger-name">{profile?.name || "Profile"}</span>
        <ChevronDown
          className={open ? "profile-dropdown-chevron is-open" : "profile-dropdown-chevron"}
          size={16}
          aria-hidden="true"
        />
      </button>

      {open && (
        <section
          className="profile-dropdown-panel"
          id="account-profile-menu"
          aria-label="Account profile"
        >
          {profile ? (
            <>
              <div className="profile-dropdown-summary">
                <span className="profile-dropdown-avatar large" aria-hidden="true">
                  {initial}
                </span>
                <div className="profile-dropdown-identity">
                  <strong>{profile.name}</strong>
                  <span>{formatRole(profile.role)}</span>
                </div>
              </div>

              <div className="profile-dropdown-details">
                <p>
                  <Mail size={16} aria-hidden="true" />
                  <span>{profile.email || "Email not provided"}</span>
                </p>
                <p>
                  <Phone size={16} aria-hidden="true" />
                  <span>{profile.mobileNumber || "Mobile number not provided"}</span>
                </p>
              </div>
              {error && (
                <p className="profile-dropdown-status error" role="alert">{error}</p>
              )}
            </>
          ) : loading ? (
            <p className="profile-dropdown-status">Loading profile...</p>
          ) : error ? (
            <p className="profile-dropdown-status error" role="alert">{error}</p>
          ) : (
            <p className="profile-dropdown-status error" role="alert">
              Profile details are unavailable.
            </p>
          )}

          <nav className="profile-dropdown-menu" role="menu" aria-label="Profile actions">
            <button type="button" role="menuitem" onClick={() => openProfile("view")}>
              <UserRound size={17} aria-hidden="true" />
              <span>My Profile</span>
            </button>
            <button type="button" role="menuitem" onClick={() => openProfile("edit")}>
              <Pencil size={17} aria-hidden="true" />
              <span>Edit Profile</span>
            </button>
            <button type="button" role="menuitem" onClick={() => openProfile("settings")}>
              <Settings size={17} aria-hidden="true" />
              <span>Account Settings</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                navigate("/manage-roles");
              }}
            >
              <UsersRound size={17} aria-hidden="true" />
              <span>Manage My Roles</span>
            </button>
            <button
              type="button"
              className="logout"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
            >
              <LogOut size={17} aria-hidden="true" />
              <span>Log Out</span>
            </button>
          </nav>
        </section>
      )}
    </div>
  );
}

export default ProfileDropdown;
