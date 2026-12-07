import { useEffect, useState } from "react";
import { getApi, postApi } from "../src/api";
import "./worker.css";

function AvailableJobs() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);
  const [applyingTo, setApplyingTo] = useState("");

  const fetchJobs = async () => {
    const result = await getApi("/jobs/available");
    if (!Array.isArray(result.data?.jobs)) {
      throw new Error("The server returned an invalid jobs list.");
    }
    setJobs(result.data.jobs);
  };

  useEffect(() => {
    let active = true;
    getApi("/jobs/available")
      .then((result) => {
        if (!Array.isArray(result.data?.jobs)) {
          throw new Error("The server returned an invalid jobs list.");
        }
        if (active) setJobs(result.data.jobs);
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

  const applyForJob = async (jobId) => {
    setApplyingTo(jobId);
    setNotice(null);
    try {
      await postApi(`/jobs/${jobId}/applications`, {});
      await fetchJobs();
      setNotice({ type: "success", message: "Your application was submitted." });
    } catch (error) {
      setNotice({ type: "error", message: error.message });
    } finally {
      setApplyingTo("");
    }
  };

  return (
    <div className="worker-page">
      <h1>Available Jobs</h1>
      <p className="worker-subtitle">
        Explore agricultural opportunities posted by farmers.
      </p>

      {notice && (
        <p className={`worker-message ${notice.type}`} role={notice.type === "error" ? "alert" : "status"}>
          {notice.message}
        </p>
      )}

      {loading ? (
        <p>Loading jobs...</p>
      ) : jobs.length === 0 ? (
        <p className="worker-empty">No available jobs at the moment.</p>
      ) : (
        <div className="worker-job-grid">
          {jobs.map((job) => (
            <article className="worker-job-card" key={job.id}>
              <span className="worker-job-category">{job.category}</span>
              <h3>{job.title}</h3>
              <p><strong>Farmer:</strong> {job.farmerName}</p>
              <p><strong>Location:</strong> {job.location}</p>
              <p><strong>Salary:</strong> ₹{job.salaryPerDay.toLocaleString("en-IN")} / day</p>
              <p><strong>Workers needed:</strong> {job.workersRequired}</p>
              <p><strong>Duration:</strong> {job.duration}</p>
              <p><strong>Start date:</strong> {new Date(`${job.startDate}T00:00:00`).toLocaleDateString("en-IN")}</p>
              <p><strong>Contact:</strong> Shared after the farmer accepts your application.</p>
              <p className="worker-description">{job.description}</p>
              <div className="worker-job-skills">
                {job.skills.map((skill) => <span key={skill}>{skill}</span>)}
              </div>
              <button
                onClick={() => applyForJob(job.id)}
                disabled={job.applied || applyingTo === job.id}
              >
                {job.applied ? "Applied" : applyingTo === job.id ? "Applying..." : "Apply for Job"}
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export default AvailableJobs;