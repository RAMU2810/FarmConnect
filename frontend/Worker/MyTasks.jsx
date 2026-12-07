import { useEffect, useState } from "react";
import { deleteApi, getApi } from "../src/api";
import "./worker.css";

function MyTasks() {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);
  const [deletingTask, setDeletingTask] = useState("");

  useEffect(() => {
    let active = true;
    getApi("/jobs/my-applications")
      .then((result) => {
        if (!Array.isArray(result.data?.applications)) {
          throw new Error("The server returned an invalid assigned jobs list.");
        }
        if (active) setTasks(result.data.applications);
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

  const deleteApplication = async (task) => {
    const applicationId = task.application.id;
    if (!window.confirm(`Delete your application for "${task.job.title}"? This will withdraw it from the farmer's application list.`)) {
      return;
    }

    setDeletingTask(applicationId);
    setNotice(null);
    try {
      await deleteApi(`/jobs/${task.job.id}/applications/${applicationId}`);
      setTasks((currentTasks) => currentTasks.filter(
        (entry) => entry.application.id !== applicationId
      ));
      setNotice({ type: "success", message: "Application withdrawn successfully." });
    } catch (error) {
      setNotice({ type: "error", message: error.message });
    } finally {
      setDeletingTask("");
    }
  };

  return (
    <div className="worker-page">
      <h1>My Tasks</h1>
      <p className="worker-subtitle">
        Track your job applications and assigned work.
      </p>

      {notice && (
        <p className={`worker-message ${notice.type}`} role={notice.type === "error" ? "alert" : "status"}>
          {notice.message}
        </p>
      )}

      {loading ? (
        <p>Loading your tasks...</p>
      ) : tasks.length === 0 ? (
        <p className="worker-empty">You have not applied for any jobs yet.</p>
      ) : (
        <div className="worker-task-list">
          {tasks.map((task) => {
            const { job, application } = task;
            return (
              <article className="worker-task-card" key={application.id}>
                <div>
                  <span className="worker-job-category">{job.category}</span>
                  <h3>{job.title}</h3>
                  <p><strong>Farmer:</strong> {job.farmerName}</p>
                  <p><strong>Location:</strong> {job.location}</p>
                  <p><strong>Salary:</strong> ₹{job.salaryPerDay.toLocaleString("en-IN")} / day</p>
                  <p><strong>Duration:</strong> {job.duration}</p>
                  <p><strong>Start date:</strong> {new Date(`${job.startDate}T00:00:00`).toLocaleDateString("en-IN")}</p>
                  <p><strong>Description:</strong> {job.description}</p>
                  {["Accepted", "In Progress", "Completed"].includes(application.status) && (
                    <div className="worker-task-contact">
                      {job.farmerContactInformation && (
                        <p>
                          <strong>Farmer contact:</strong>{" "}
                          <a href={`tel:${job.farmerContactInformation}`}>
                            {job.farmerContactInformation}
                          </a>
                        </p>
                      )}
                      {application.contactInformation && (
                        <p><strong>Your contact:</strong> {application.contactInformation}</p>
                      )}
                    </div>
                  )}
                </div>

                <div className="worker-task-update">
                  {["Pending", "Rejected"].includes(application.status) && (
                    <>
                      <span className="worker-application-status-label">Application Status</span>
                      <span className={`task-status ${application.status.toLowerCase()}`}>
                        {application.status}
                      </span>
                    </>
                  )}
                  <p className="worker-applied-date">
                    Applied {new Date(application.appliedAt).toLocaleDateString("en-IN")}
                  </p>
                  <button
                    type="button"
                    className="worker-delete-application"
                    disabled={deletingTask !== ""}
                    onClick={() => deleteApplication(task)}
                  >
                    {deletingTask === application.id ? "Deleting..." : "Delete"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default MyTasks;