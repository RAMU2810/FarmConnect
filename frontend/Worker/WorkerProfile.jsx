import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getApi, requestApi } from "../src/api";
import { normalizePersonName } from "../../shared/nameUtils.js";
import "./worker.css";

const emptyProfile = { name: "", phone: "", email: "", address: "" };

function WorkerProfile() {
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
    Promise.allSettled([getApi("/auth/profile"), getApi("/workers/my-profile")])
      .then(([accountResult, workerResult]) => {
        if (accountResult.status === "rejected") throw accountResult.reason;
        const account = accountResult.value.data?.user;
        if (!account) throw new Error("The server returned an invalid profile.");

        let worker = null;
        if (workerResult.status === "fulfilled") {
          worker = workerResult.value.data?.worker;
          if (!worker?.id) throw new Error("The server returned an invalid worker profile.");
        } else if (workerResult.reason.message !== "Create a worker profile before viewing it.") {
          throw workerResult.reason;
        }

        if (active) {
          setProfile({
            name: worker?.fullName || account.name || "",
            phone: worker?.mobileNumber || account.mobileNumber || "",
            email: account.email || "",
            address: account.address || worker?.location || account.location || ""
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

  const handleSubmit = async (event) => {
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
          address: profile.address.trim()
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
        address: user.address || profile.address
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
    <div className="worker-page">
      <h1>{profileAction === "settings" ? "Account Settings" : "My Profile"}</h1>
      <p className="worker-subtitle">View and update your details.</p>

      {notice && (
        <p
          className={`worker-message ${notice.type}`}
          role={notice.type === "error" ? "alert" : "status"}
        >
          {notice.message}
        </p>
      )}

      {loading ? (
        <p>Loading profile...</p>
      ) : (
        <form className="worker-profile-form compact-form" onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="worker-profile-name">Name</label>
            <input
              id="worker-profile-name"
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
            <label htmlFor="worker-profile-phone">Phone Number</label>
            <input
              id="worker-profile-phone"
              name="phone"
              value={profile.phone}
              onChange={handleChange}
              maxLength={25}
              required
              disabled={!isEditing || saving}
            />
          </div>

          <div className="form-field">
            <label htmlFor="worker-profile-email">Email</label>
            <input
              id="worker-profile-email"
              type="email"
              name="email"
              value={profile.email}
              onChange={handleChange}
              maxLength={254}
              required
              disabled={!isEditing || saving}
            />
          </div>

          <div className="form-field form-field-wide">
            <label htmlFor="worker-profile-address">Address</label>
            <textarea
              id="worker-profile-address"
              name="address"
              value={profile.address}
              onChange={handleChange}
              maxLength={500}
              disabled={!isEditing || saving}
            />
          </div>

          <div className="form-actions">
            {isEditing ? (
              <button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save Changes"}
              </button>
            ) : (
              <button type="button" onClick={startEditing}>
                Edit
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

export default WorkerProfile;
