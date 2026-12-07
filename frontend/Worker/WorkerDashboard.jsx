import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getApi } from "../src/api";
import { getWelcomeGreeting, useAuthenticatedUser } from "../authenticatedUser";
import BookingRequests from "../components/BookingRequests";
import "./worker.css";

function WorkerDashboard() {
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
      Promise.all([
        getApi("/jobs/available"),
        getApi("/jobs/my-applications")
      ])
        .then(([jobsResult, tasksResult]) => {
          const applications = tasksResult.data?.applications;
          if (
            !Number.isInteger(jobsResult.data?.count) ||
            !Number.isInteger(tasksResult.data?.count) ||
            !Array.isArray(applications)
          ) {
            throw new Error("The server returned invalid worker dashboard counts.");
          }
          if (active) {
            setStats({
              availableJobs: jobsResult.data.count,
              myTasks: tasksResult.data.count,
              completedTasks: applications.filter(
                (task) => task.application?.status === "Completed"
              ).length
            });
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

    refreshStats();
    const intervalId = window.setInterval(refreshStats, 10000);
    window.addEventListener("focus", refreshStats);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshStats);
    };
  }, []);

  return (
    <div className="worker-page">
      <section className="worker-welcome">
        <h1>{getWelcomeGreeting(user)}</h1>
        <p>Find farming jobs and manage your assigned tasks.</p>

        <button onClick={() => navigate("/worker/jobs")}>
          Explore Available Jobs
        </button>
      </section>

      {error && <p className="worker-message error" role="alert">{error}</p>}

      <div className="dashboard-stat-grid">
        <div className="dashboard-stat-card">
          <div className="dashboard-stat-card-heading">
            <span className="dashboard-stat-label">Available Jobs</span>
          </div>
          <h3 className="dashboard-stat-value">
            {loading ? "..." : error ? "—" : stats?.availableJobs ?? "—"}
          </h3>
        </div>

        <div className="dashboard-stat-card">
          <div className="dashboard-stat-card-heading">
            <span className="dashboard-stat-label">My Tasks</span>
          </div>
          <h3 className="dashboard-stat-value">
            {loading ? "..." : error ? "—" : stats?.myTasks ?? "—"}
          </h3>
        </div>

        <div className="dashboard-stat-card">
          <div className="dashboard-stat-card-heading">
            <span className="dashboard-stat-label">Completed Tasks</span>
          </div>
          <h3 className="dashboard-stat-value">
            {loading ? "..." : error ? "—" : stats?.completedTasks ?? "—"}
          </h3>
        </div>
      </div>

      <section className="worker-section">
        <h2>Quick Actions</h2>

        <div className="worker-actions">
          <button onClick={() => navigate("/worker/jobs")}>
            View Available Jobs
          </button>

          <button onClick={() => navigate("/worker/tasks")}>
            Manage My Tasks
          </button>

          <button onClick={() => navigate("/worker/profile")}>
            View My Profile
          </button>
        </div>
      </section>
      <BookingRequests serviceType="WORKER" title="Farmer Work Requests" />
    </div>
  );
}

export default WorkerDashboard;
