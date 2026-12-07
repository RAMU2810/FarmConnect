import { useEffect, useState } from "react";
import BookingRequests from "../components/BookingRequests";
import { getApi, postApi } from "../src/api";
import "./workerMarket.css";

const readCurrentUser = () => {
  try {
    return JSON.parse(localStorage.getItem("currentUser") || "{}");
  } catch {
    return {};
  }
};

function Workers() {
  const [workers, setWorkers] = useState([]);
  const [forms, setForms] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null);
  const [submittingWorker, setSubmittingWorker] = useState("");
  const user = readCurrentUser();

  const loadWorkers = async () => {
    const result = await getApi("/workers");
    if (!Array.isArray(result?.data?.workers)) {
      throw new Error("The server returned an invalid worker list.");
    }
    setWorkers(result.data.workers);
    setError("");
  };

  useEffect(() => {
    let active = true;
    getApi("/workers")
      .then((result) => {
        if (!Array.isArray(result?.data?.workers)) {
          throw new Error("The server returned an invalid worker list.");
        }
        if (active) setWorkers(result.data.workers);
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

  const updateForm = (worker, field, value) => {
    setForms((current) => ({
      ...current,
      [worker.id]: {
        ...current[worker.id],
        [field]: value
      }
    }));
  };

  const requestWorker = async (event, worker) => {
    event.preventDefault();
    const form = forms[worker.id] || {};
    setSubmittingWorker(worker.id);
    setNotice(null);
    try {
      await postApi("/bookings", {
        serviceType: "WORKER",
        serviceId: worker.id,
        bookingDate: form.bookingDate,
        duration: Number(form.duration || 1),
        location: form.location?.trim() || user.location || user.city || "",
        workType: form.workType?.trim() || "General farm work",
        description: form.description?.trim() || ""
      });
      setNotice({
        type: "success",
        message: `Work request sent to ${worker.fullName}. Their response will appear in your bookings.`
      });
      await loadWorkers();
    } catch (requestError) {
      setNotice({ type: "error", message: requestError.message });
    } finally {
      setSubmittingWorker("");
    }
  };

  return (
    <div className="farmer-page worker-market">
      <h2>Find Agricultural Workers</h2>
      <p className="page-description">
        Review worker skills and availability, then send a work request.
      </p>

      {notice && (
        <p className={`worker-market-message ${notice.type}`} role={notice.type === "error" ? "alert" : "status"}>
          {notice.message}
        </p>
      )}
      {error && <p className="worker-market-message error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading available workers...</p>
      ) : workers.length === 0 ? (
        <p>No available workers are listed at the moment.</p>
      ) : (
        <div className="worker-market-grid">
          {workers.map((worker) => {
            const availableDates = (worker.availableDates || [])
              .filter((date) => date >= new Date().toISOString().slice(0, 10));
            const form = forms[worker.id] || {};
            return (
              <article className="worker-market-card" key={worker.id}>
                <h3>{worker.fullName}</h3>
                <p><strong>Location:</strong> {worker.location}</p>
                <p><strong>Rate:</strong> ₹{Number(worker.wageAmount).toLocaleString("en-IN")} / {worker.wageType === "hourly" ? "hour" : "day"}</p>
                <p><strong>Experience:</strong> {worker.experienceYears} year(s)</p>
                <div className="worker-market-skills">
                  {(worker.skills || []).map((skill) => <span key={skill}>{skill}</span>)}
                </div>
                <form onSubmit={(event) => requestWorker(event, worker)}>
                  <label>
                    Available date
                    <select
                      required
                      value={form.bookingDate || ""}
                      onChange={(event) => updateForm(worker, "bookingDate", event.target.value)}
                    >
                      <option value="">Choose a date</option>
                      {availableDates.map((date) => (
                        <option value={date} key={date}>{date}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {worker.wageType === "hourly" ? "Hours" : "Days"}
                    <input
                      type="number"
                      min="1"
                      max="365"
                      step="1"
                      required
                      value={form.duration || "1"}
                      onChange={(event) => updateForm(worker, "duration", event.target.value)}
                    />
                  </label>
                  <label>
                    Work location
                    <input
                      maxLength="200"
                      required
                      value={form.location ?? user.location ?? user.city ?? ""}
                      onChange={(event) => updateForm(worker, "location", event.target.value)}
                    />
                  </label>
                  <label>
                    Work type
                    <input
                      maxLength="100"
                      value={form.workType || ""}
                      onChange={(event) => updateForm(worker, "workType", event.target.value)}
                      placeholder="e.g. Harvesting"
                    />
                  </label>
                  <label>
                    Details
                    <textarea
                      maxLength="2000"
                      value={form.description || ""}
                      onChange={(event) => updateForm(worker, "description", event.target.value)}
                      placeholder="Add timing or work details"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={submittingWorker !== "" || availableDates.length === 0}
                  >
                    {submittingWorker === worker.id ? "Sending request..." : "Request worker"}
                  </button>
                </form>
              </article>
            );
          })}
        </div>
      )}

      <BookingRequests serviceType="WORKER" title="My Worker Requests" />
    </div>
  );
}

export default Workers;
