import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getApi } from "../src/api";
import { getWelcomeGreeting, useAuthenticatedUser } from "../authenticatedUser";
import BookingRequests from "../components/BookingRequests";
import "./equipment.css";

function EquipmentDashboard() {
  const navigate = useNavigate();
  const user = useAuthenticatedUser();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let requestInFlight = false;
    const refreshStats = () => {
      if (requestInFlight) return;
      requestInFlight = true;
      getApi("/equipment/stats")
        .then(({ data }) => {
          if (
            !Number.isInteger(data?.totalListings) ||
            !Number.isInteger(data?.availableEquipment)
          ) {
            throw new Error("The server returned invalid equipment counts.");
          }
          if (active) {
            setStats(data);
            setError("");
          }
        })
        .catch((requestError) => {
          if (active) setError(requestError.message);
        })
        .finally(() => {
          requestInFlight = false;
          if (active) setLoading(false);
        });
    };

    Promise.resolve().then(refreshStats);
    const intervalId = window.setInterval(refreshStats, 10000);
    window.addEventListener("focus", refreshStats);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshStats);
    };
  }, []);

  return (
    <div className="equipment-page">
      <section className="equipment-welcome">
        <h1>{getWelcomeGreeting(user)}</h1>
        <p>
          Buy, rent, list and discover farming equipment in one place.
          Everyone is welcome!
        </p>

        <div className="equipment-welcome-buttons">
          <button onClick={() => navigate("/equipment/available")}>
            Explore Equipment
          </button>

          <button onClick={() => navigate("/equipment/add")}>
            Add Your Equipment
          </button>
        </div>
      </section>

      {error && <p className="equipment-message" role="alert">{error}</p>}

      <div className="dashboard-stat-grid">
        <div className="dashboard-stat-card">
          <div className="dashboard-stat-card-heading">
            <span className="dashboard-stat-label">Total Listings</span>
          </div>
          <h3 className="dashboard-stat-value">
            {loading ? "..." : error ? "—" : stats?.totalListings ?? "—"}
          </h3>
        </div>

        <div className="dashboard-stat-card">
          <div className="dashboard-stat-card-heading">
            <span className="dashboard-stat-label">Available Equipment</span>
          </div>
          <h3 className="dashboard-stat-value">
            {loading ? "..." : error ? "—" : stats?.availableEquipment ?? "—"}
          </h3>
        </div>
      </div>

      <section className="equipment-section">
        <h2>What Can You Do?</h2>

        <div className="equipment-actions">
          <button onClick={() => navigate("/equipment/available")}>
            Browse Equipment
          </button>

          <button onClick={() => navigate("/equipment/add")}>
            List Equipment
          </button>

          <button onClick={() => navigate("/equipment/my-equipment")}>
            My Listings
          </button>
        </div>
      </section>
      <BookingRequests serviceType="EQUIPMENT" title="Equipment Booking Requests" />
    </div>
  );
}

export default EquipmentDashboard;