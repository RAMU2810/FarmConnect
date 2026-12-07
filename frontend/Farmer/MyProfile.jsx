import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getApi, requestApi } from "../src/api";
import { normalizePersonName } from "../../shared/nameUtils.js";
import "./farmer.css";

const emptyProfile = {
  name: "",
  phone: "",
  email: "",
  farmLocation: "",
  farmSize: ""
};

function MyProfile() {
  const location = useLocation();
  const navigate = useNavigate();
  const [profile, setProfile] = useState(emptyProfile);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const profileAction = location.state?.profileAction;
  const isEditing = profileAction === "edit" || (profileAction == null && editing);

  useEffect(() => {
    let active = true;
    getApi("/auth/profile")
      .then((result) => {
        const user = result.data?.user;
        if (!user) throw new Error("The server returned an invalid profile.");
        if (active) {
          setProfile({
            name: user.name || "",
            phone: user.mobileNumber || "",
            email: user.email || "",
            farmLocation: user.location || "",
            farmSize: user.farmSize || ""
          });
        }
      })
      .catch((error) => {
        if (active) setNotice({ type: "error", message: error.message });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setProfile((current) => ({ ...current, [name]: value }));
  };

  const startEditing = () => {
    setEditing(false);
    navigate(location.pathname, { replace: true, state: { profileAction: "edit" } });
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setSaving(true);
    setNotice(null);

    try {
      const result = await requestApi("/auth/profile", {
        method: "PUT",
        body: {
          name: normalizePersonName(profile.name),
          mobileNumber: profile.phone.trim(),
          email: profile.email.trim(),
          location: profile.farmLocation.trim(),
          farmSize: profile.farmSize.trim()
        }
      });
      const user = result.data?.user;
      if (!user) throw new Error("The server returned an invalid updated profile.");
      const storedUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
      localStorage.setItem("currentUser", JSON.stringify({ ...storedUser, ...user }));
      window.dispatchEvent(new CustomEvent("farmconnect:profile-updated", { detail: user }));
      setProfile({
        name: user.name || "",
        phone: user.mobileNumber || "",
        email: user.email || "",
        farmLocation: user.location || "",
        farmSize: user.farmSize || ""
      });
      setEditing(false);
      navigate(location.pathname, { replace: true, state: { profileAction: "view" } });
      setNotice({ type: "success", message: result.message || "Profile updated successfully." });
    } catch (error) {
      setNotice({ type: "error", message: error.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="farmer-page">
      <h2>{profileAction === "settings" ? "Account Settings" : "My Profile"}</h2>
      <p className="page-description">
        Update your personal and farm information.
      </p>

      {notice && (
        <p className={`profile-message ${notice.type}`} role={notice.type === "error" ? "alert" : "status"}>
          {notice.message}
        </p>
      )}

      {loading ? (
        <p>Loading profile...</p>
      ) : (
        <form className="farmer-form compact-form" onSubmit={handleSave}>
          <div className="form-field">
            <label htmlFor="farmer-profile-name">Name</label>
            <input
              id="farmer-profile-name"
              name="name"
              value={profile.name}
              onChange={handleChange}
              onBlur={() => setProfile((current) => ({
                ...current,
                name: normalizePersonName(current.name)
              }))}
              maxLength={100}
              required
              disabled={!isEditing || saving}
            />
          </div>

          <div className="form-field">
            <label htmlFor="farmer-profile-phone">Phone Number</label>
            <input
              id="farmer-profile-phone"
              name="phone"
              value={profile.phone}
              onChange={handleChange}
              maxLength={25}
              required
              disabled={!isEditing || saving}
            />
          </div>

          <div className="form-field">
            <label htmlFor="farmer-profile-email">Email</label>
            <input
              id="farmer-profile-email"
              type="email"
              name="email"
              value={profile.email}
              onChange={handleChange}
              maxLength={254}
              required
              disabled={!isEditing || saving}
            />
          </div>

          <div className="form-field">
            <label htmlFor="farmer-profile-location">Farm Location</label>
            <input
              id="farmer-profile-location"
              name="farmLocation"
              value={profile.farmLocation}
              onChange={handleChange}
              maxLength={100}
              disabled={!isEditing || saving}
            />
          </div>

          <div className="form-field">
            <label htmlFor="farmer-profile-size">Farm Size</label>
            <input
              id="farmer-profile-size"
              name="farmSize"
              value={profile.farmSize}
              onChange={handleChange}
              maxLength={500}
              placeholder="For example, 5 acres"
              disabled={!isEditing || saving}
            />
          </div>

          <div className="form-actions">
            {isEditing ? (
              <button type="submit" className="primary-btn" disabled={saving}>
                {saving ? "Saving..." : "Save Changes"}
              </button>
            ) : (
              <button type="button" className="primary-btn" onClick={startEditing}>
                Edit
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

export default MyProfile;
