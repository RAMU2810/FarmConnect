import { useEffect, useMemo, useState } from "react";
import {
  Briefcase,
  CalendarDays,
  Check,
  Clock3,
  Eye,
  MapPin,
  Pencil,
  Plus,
  Search,
  Sprout,
  Trash2,
  Users,
  Wallet,
  X
} from "lucide-react";
import { deleteApi, getApi, patchApi, postApi } from "../src/api";

const categories = [
  "Paddy Plantation",
  "Crop Harvesting",
  "Irrigation Work",
  "Weed Removal",
  "Fertilizer Application",
  "Tractor Driver",
  "Vegetable Picking",
  "Land Preparation"
];

const emptyForm = {
  title: "",
  category: "",
  description: "",
  location: "",
  salaryPerDay: "",
  workersRequired: "",
  duration: "",
  startDate: "",
  skills: "",
  contactInformation: ""
};

const acceptedStatuses = ["Accepted", "In Progress", "Completed"];

const formatDate = (date) => {
  if (!date) return "Not specified";
  return new Date(`${date.slice(0, 10)}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
};

const statusClass = (status) =>
  `job-status job-status-${status.toLowerCase().replaceAll(" ", "-")}`;

function ManageJobs() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingJob, setEditingJob] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [search, setSearch] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedJob, setSelectedJob] = useState(null);
  const [selectedApplications, setSelectedApplications] = useState([]);
  const [dialog, setDialog] = useState("");
  const [updatingApplication, setUpdatingApplication] = useState("");

  const refreshJobs = async () => {
    const result = await getApi("/jobs/mine");
    const nextJobs = result.data?.jobs;
    if (!Array.isArray(nextJobs)) throw new Error("The server returned an invalid jobs list.");
    setJobs(nextJobs);
    setPageError("");
  };

  useEffect(() => {
    let active = true;
    getApi("/jobs/mine")
      .then((result) => {
        if (!Array.isArray(result.data?.jobs)) {
          throw new Error("The server returned an invalid jobs list.");
        }
        if (active) setJobs(result.data.jobs);
      })
      .catch((error) => {
        if (active) setPageError(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredJobs = useMemo(() => {
    const title = search.trim().toLowerCase();
    const location = locationFilter.trim().toLowerCase();
    return jobs.filter((job) =>
      (!title || job.title.toLowerCase().includes(title)) &&
      (!location || job.location.toLowerCase().includes(location)) &&
      (!categoryFilter || job.category === categoryFilter) &&
      (!statusFilter || job.status === statusFilter)
    );
  }, [jobs, search, locationFilter, categoryFilter, statusFilter]);

  const stats = useMemo(() => ({
    totalJobs: jobs.length,
    activeJobs: jobs.filter((job) => ["Open", "Filled", "In Progress"].includes(job.status)).length,
    applications: jobs.reduce((total, job) => total + job.applications.length, 0),
    acceptedWorkers: jobs.reduce(
      (total, job) => total + job.applications.filter((application) =>
        acceptedStatuses.includes(application.status)
      ).length,
      0
    )
  }), [jobs]);

  const resetForm = () => {
    setForm(emptyForm);
    setEditingJob(null);
    setFormOpen(false);
  };

  const startCreate = () => {
    setNotice(null);
    setForm(emptyForm);
    setEditingJob(null);
    setFormOpen(true);
  };

  const startEdit = (job) => {
    setNotice(null);
    setEditingJob(job);
    setForm({
      title: job.title,
      category: job.category,
      description: job.description,
      location: job.location,
      salaryPerDay: String(job.salaryPerDay),
      workersRequired: String(job.workersRequired),
      duration: job.duration,
      startDate: job.startDate,
      skills: job.skills.join(", "),
      contactInformation: job.contactInformation
    });
    setFormOpen(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setNotice(null);
    const payload = {
      ...form,
      salaryPerDay: Number(form.salaryPerDay),
      workersRequired: Number(form.workersRequired),
      skills: form.skills.split(",").map((skill) => skill.trim()).filter(Boolean)
    };
    try {
      if (editingJob) {
        await patchApi(`/jobs/${editingJob.id}`, payload);
      } else {
        await postApi("/jobs", payload);
      }
      await refreshJobs();
      setNotice({
        type: "success",
        message: editingJob ? "Job updated successfully." : "Your job was posted successfully."
      });
      resetForm();
    } catch (error) {
      setNotice({ type: "error", message: error.message });
    } finally {
      setSaving(false);
    }
  };

  const handleCloseJob = async (job) => {
    setNotice(null);
    try {
      await patchApi(`/jobs/${job.id}`, { status: "Closed" });
      await refreshJobs();
      setNotice({ type: "success", message: "Job closed successfully." });
    } catch (error) {
      setNotice({ type: "error", message: error.message });
    }
  };

  const handleDeleteJob = async (job) => {
    if (!window.confirm(`Delete "${job.title}"? This action cannot be undone.`)) return;
    setNotice(null);
    try {
      await deleteApi(`/jobs/${job.id}`);
      await refreshJobs();
      setNotice({ type: "success", message: "Job deleted successfully." });
    } catch (error) {
      setNotice({ type: "error", message: error.message });
    }
  };

  const showDetails = (job) => {
    setNotice(null);
    setSelectedJob(job);
    setDialog("details");
  };

  const showApplications = async (job) => {
    setNotice(null);
    try {
      const result = await getApi(`/jobs/${job.id}/applications`);
      setSelectedJob(job);
      setSelectedApplications(result.data?.applications || []);
      setDialog("applications");
    } catch (error) {
      setNotice({ type: "error", message: error.message });
    }
  };

  const updateApplication = async (application, status) => {
    setUpdatingApplication(application.id);
    setNotice(null);
    try {
      const result = await patchApi(
        `/jobs/${selectedJob.id}/applications/${application.id}/status`,
        { status }
      );
      setSelectedApplications((current) =>
        current.map((entry) => entry.id === application.id ? result.data.application : entry)
      );
      setSelectedJob(result.data.job);
      await refreshJobs();
      setNotice({
        type: "success",
        message: `Application ${status.toLowerCase()} successfully.`
      });
    } catch (error) {
      setNotice({ type: "error", message: error.message });
    } finally {
      setUpdatingApplication("");
    }
  };

  const closeDialog = () => {
    setDialog("");
    setSelectedJob(null);
    setSelectedApplications([]);
  };

  return (
    <div className="farmer-page jobs-page w-full min-w-0">
      <div className="jobs-heading">
        <div>
          <h2>Available Jobs / Manage Jobs</h2>
          <p className="page-description">
            Post farm opportunities, review applications, and manage your workforce.
          </p>
        </div>
        <button className="jobs-primary-button" onClick={startCreate}>
          <Plus size={18} aria-hidden="true" />
          Post New Job
        </button>
      </div>

      {notice && !dialog && (
        <div className={`jobs-notice ${notice.type}`} role={notice.type === "error" ? "alert" : "status"}>
          <span>{notice.message}</span>
          <button onClick={() => setNotice(null)} aria-label="Dismiss notification">
            <X size={17} aria-hidden="true" />
          </button>
        </div>
      )}

      {pageError && <p className="jobs-error" role="alert">{pageError}</p>}

      <section className="jobs-statistics" aria-label="Job statistics">
        <div className="jobs-stat-card">
          <span className="jobs-stat-icon green"><Briefcase size={19} aria-hidden="true" /></span>
          <div><p>Total Jobs Posted</p><strong>{stats.totalJobs}</strong></div>
        </div>
        <div className="jobs-stat-card">
          <span className="jobs-stat-icon blue"><Sprout size={19} aria-hidden="true" /></span>
          <div><p>Active Jobs</p><strong>{stats.activeJobs}</strong></div>
        </div>
        <div className="jobs-stat-card">
          <span className="jobs-stat-icon orange"><Users size={19} aria-hidden="true" /></span>
          <div><p>Total Applications</p><strong>{stats.applications}</strong></div>
        </div>
        <div className="jobs-stat-card">
          <span className="jobs-stat-icon purple"><Check size={19} aria-hidden="true" /></span>
          <div><p>Accepted Workers</p><strong>{stats.acceptedWorkers}</strong></div>
        </div>
      </section>

      {formOpen && (
        <section className="jobs-form-panel">
          <div className="jobs-section-heading">
            <div>
              <h3>{editingJob ? "Edit Job" : "Post a New Job"}</h3>
              <p>Share the details workers need to apply.</p>
            </div>
            <button className="jobs-icon-button" onClick={resetForm} aria-label="Close job form">
              <X size={19} aria-hidden="true" />
            </button>
          </div>
          <form className="jobs-form" onSubmit={handleSubmit}>
            <label>
              Job Title
              <input
                required
                maxLength={120}
                value={form.title}
                onChange={(event) => setForm({ ...form, title: event.target.value })}
                placeholder="e.g. Paddy field planting"
              />
            </label>
            <label>
              Job Category
              <select
                required
                value={form.category}
                onChange={(event) => setForm({ ...form, category: event.target.value })}
              >
                <option value="">Select a category</option>
                {categories.map((category) => <option key={category}>{category}</option>)}
              </select>
            </label>
            <label className="jobs-form-wide">
              Job Description
              <textarea
                required
                maxLength={3000}
                rows={4}
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
                placeholder="Describe the work and any important details."
              />
            </label>
            <label>
              Job Location
              <input
                required
                maxLength={200}
                value={form.location}
                onChange={(event) => setForm({ ...form, location: event.target.value })}
                placeholder="Village, town or district"
              />
            </label>
            <label>
              Salary Per Day (₹)
              <input
                required
                type="number"
                min="1"
                step="0.01"
                value={form.salaryPerDay}
                onChange={(event) => setForm({ ...form, salaryPerDay: event.target.value })}
                placeholder="e.g. 700"
              />
            </label>
            <label>
              Number of Workers Required
              <input
                required
                type="number"
                min="1"
                max="10000"
                step="1"
                value={form.workersRequired}
                onChange={(event) => setForm({ ...form, workersRequired: event.target.value })}
                placeholder="e.g. 5"
              />
            </label>
            <label>
              Job Duration
              <input
                required
                maxLength={100}
                value={form.duration}
                onChange={(event) => setForm({ ...form, duration: event.target.value })}
                placeholder="e.g. 5 days"
              />
            </label>
            <label>
              Job Start Date
              <input
                required
                type="date"
                value={form.startDate}
                onChange={(event) => setForm({ ...form, startDate: event.target.value })}
              />
            </label>
            <label>
              Required Skills
              <input
                required
                value={form.skills}
                onChange={(event) => setForm({ ...form, skills: event.target.value })}
                placeholder="Separate skills with commas"
              />
            </label>
            <label>
              Contact Information
              <input
                required
                maxLength={150}
                value={form.contactInformation}
                onChange={(event) => setForm({ ...form, contactInformation: event.target.value })}
                placeholder="Phone number or email"
              />
            </label>
            <div className="jobs-form-actions jobs-form-wide">
              <button type="button" className="jobs-secondary-button" onClick={resetForm}>
                Cancel
              </button>
              <button type="submit" className="jobs-primary-button" disabled={saving}>
                {saving ? "Saving..." : editingJob ? "Save Changes" : "Post Job"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="jobs-list-section">
        <div className="jobs-section-heading">
          <div>
            <h3>Your Posted Jobs</h3>
            <p>Manage your opportunities and worker applications.</p>
          </div>
          <span className="jobs-count">{filteredJobs.length} {filteredJobs.length === 1 ? "job" : "jobs"}</span>
        </div>

        <div className="jobs-filters">
          <label className="jobs-search-field">
            <Search size={17} aria-hidden="true" />
            <input
              aria-label="Search by job title"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by job title"
            />
          </label>
          <label>
            <span className="sr-only">Filter by location</span>
            <input
              value={locationFilter}
              onChange={(event) => setLocationFilter(event.target.value)}
              placeholder="Filter by location"
            />
          </label>
          <label>
            <span className="sr-only">Filter by category</span>
            <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
              <option value="">All categories</option>
              {categories.map((category) => <option key={category}>{category}</option>)}
            </select>
          </label>
          <label>
            <span className="sr-only">Filter by status</span>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="">All statuses</option>
              {["Open", "Filled", "Closed", "In Progress", "Completed"].map((status) =>
                <option key={status}>{status}</option>
              )}
            </select>
          </label>
        </div>

        {loading ? (
          <div className="jobs-empty-state">Loading your jobs...</div>
        ) : filteredJobs.length === 0 ? (
          <div className="jobs-empty-state">
            <Sprout size={32} aria-hidden="true" />
            <strong>{jobs.length ? "No jobs match these filters" : "You have not posted a job yet"}</strong>
            <span>{jobs.length ? "Try changing or clearing the filters." : "Post your first job to find farm workers."}</span>
            {!jobs.length && <button className="jobs-primary-button" onClick={startCreate}><Plus size={17} />Post New Job</button>}
          </div>
        ) : (
          <div className="jobs-card-grid">
            {filteredJobs.map((job) => (
              <article className="managed-job-card" key={job.id}>
                <div className="managed-job-card-top">
                  <span className="jobs-category-tag">{job.category}</span>
                  <span className={statusClass(job.status)}>{job.status}</span>
                </div>
                <h4>{job.title}</h4>
                <p className="managed-job-location"><MapPin size={15} aria-hidden="true" />{job.location}</p>
                <div className="managed-job-facts">
                  <span><Wallet size={15} aria-hidden="true" />₹{job.salaryPerDay.toLocaleString("en-IN")} / day</span>
                  <span><Users size={15} aria-hidden="true" />{job.workersRequired} workers</span>
                  <span><Clock3 size={15} aria-hidden="true" />{job.duration}</span>
                  <span><CalendarDays size={15} aria-hidden="true" />{formatDate(job.startDate)}</span>
                </div>
                <p className="managed-job-applications">
                  <Users size={15} aria-hidden="true" />
                  {job.applications.length} {job.applications.length === 1 ? "application" : "applications"}
                </p>
                <div className="managed-job-actions">
                  <button onClick={() => showDetails(job)}><Eye size={16} aria-hidden="true" />Details</button>
                  <button onClick={() => showApplications(job)}><Users size={16} aria-hidden="true" />Applications</button>
                  <button
                    onClick={() => startEdit(job)}
                    disabled={["Closed", "Completed"].includes(job.status)}
                    aria-label={`Edit ${job.title}`}
                    title="Edit job"
                  ><Pencil size={16} aria-hidden="true" /><span>Edit</span></button>
                  {job.status !== "Closed" && job.status !== "Completed" && (
                    <button onClick={() => handleCloseJob(job)} aria-label={`Close ${job.title}`} title="Close job">
                      <X size={16} aria-hidden="true" /><span>Close</span>
                    </button>
                  )}
                  <button
                    className="jobs-delete-action"
                    onClick={() => handleDeleteJob(job)}
                    aria-label={`Delete ${job.title}`}
                    title="Delete job"
                  ><Trash2 size={16} aria-hidden="true" /><span>Delete</span></button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {dialog && selectedJob && (
        <div className="jobs-dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeDialog();
        }}>
          <section className="jobs-dialog" role="dialog" aria-modal="true" aria-labelledby="jobs-dialog-title">
            <div className="jobs-dialog-heading">
              <div>
                <span className="jobs-category-tag">{selectedJob.category}</span>
                <h3 id="jobs-dialog-title">
                  {dialog === "details" ? selectedJob.title : `Applications for ${selectedJob.title}`}
                </h3>
              </div>
              <button className="jobs-icon-button" onClick={closeDialog} aria-label="Close dialog">
                <X size={19} aria-hidden="true" />
              </button>
            </div>

            {notice && (
              <div className={`jobs-notice ${notice.type}`} role={notice.type === "error" ? "alert" : "status"}>
                <span>{notice.message}</span>
                <button onClick={() => setNotice(null)} aria-label="Dismiss notification">
                  <X size={17} aria-hidden="true" />
                </button>
              </div>
            )}

            {dialog === "details" ? (
              <div className="jobs-detail-content">
                <span className={statusClass(selectedJob.status)}>{selectedJob.status}</span>
                <p>{selectedJob.description}</p>
                <dl>
                  <div><dt>Location</dt><dd>{selectedJob.location}</dd></div>
                  <div><dt>Salary per day</dt><dd>₹{selectedJob.salaryPerDay.toLocaleString("en-IN")}</dd></div>
                  <div><dt>Workers required</dt><dd>{selectedJob.workersRequired}</dd></div>
                  <div><dt>Duration</dt><dd>{selectedJob.duration}</dd></div>
                  <div><dt>Start date</dt><dd>{formatDate(selectedJob.startDate)}</dd></div>
                  <div><dt>Contact</dt><dd>{selectedJob.contactInformation}</dd></div>
                </dl>
                <div>
                  <strong>Required skills</strong>
                  <div className="jobs-skill-list">{selectedJob.skills.map((skill) =>
                    <span key={skill}>{skill}</span>
                  )}</div>
                </div>
              </div>
            ) : (
              <div className="jobs-application-list">
                {selectedApplications.length === 0 ? (
                  <div className="jobs-empty-state">No workers have applied for this job yet.</div>
                ) : selectedApplications.map((application) => (
                  <article className="jobs-application-card" key={application.id}>
                    <div className="jobs-application-heading">
                      <div>
                        <h4>{application.workerName}</h4>
                        <p>{application.contactInformation || "Contact shared after acceptance"}</p>
                      </div>
                      <span className={statusClass(application.status)}>{application.status}</span>
                    </div>
                    <p><strong>Applied:</strong> {new Date(application.appliedAt).toLocaleDateString("en-IN")}</p>
                    <div className="jobs-skill-list">
                      {application.skills.map((skill) => <span key={skill}>{skill}</span>)}
                    </div>
                    {application.status === "Pending" && (
                      <div className="jobs-application-actions">
                        <button
                          className="jobs-accept-button"
                          disabled={updatingApplication === application.id}
                          onClick={() => updateApplication(application, "Accepted")}
                        ><Check size={16} aria-hidden="true" />Accept</button>
                        <button
                          className="jobs-reject-button"
                          disabled={updatingApplication === application.id}
                          onClick={() => updateApplication(application, "Rejected")}
                        ><X size={16} aria-hidden="true" />Reject</button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default ManageJobs;
