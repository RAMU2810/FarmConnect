import { useCallback, useEffect, useState } from "react";
import { getApi, requestApi } from "../src/api";
import "./bookingRequests.css";

const currentUser = () => {
  try {
    return JSON.parse(localStorage.getItem("currentUser") || "{}");
  } catch {
    return {};
  }
};

function BookingRequests({ serviceType, title }) {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionMessage, setActionMessage] = useState(null);
  const [activeAction, setActiveAction] = useState("");
  const user = currentUser();

  const refresh = useCallback(async () => {
    const result = await getApi("/bookings/my-bookings");
    if (!Array.isArray(result?.data?.bookings)) {
      throw new Error("The server returned an invalid booking list.");
    }
    setBookings(result.data.bookings.filter((booking) => booking.serviceType === serviceType));
    setError("");
  }, [serviceType]);

  useEffect(() => {
    let active = true;
    let requestInFlight = false;
    const load = async () => {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        await refresh();
      } catch (requestError) {
        if (active) setError(requestError.message);
      } finally {
        requestInFlight = false;
        if (active) setLoading(false);
      }
    };
    load();
    const intervalId = window.setInterval(load, 10000);
    window.addEventListener("focus", load);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", load);
    };
  }, [refresh]);

  const decide = async (booking, action) => {
    const key = `${booking.id}:${action}`;
    setActiveAction(key);
    setActionMessage(null);
    try {
      const result = await requestApi(`/bookings/${encodeURIComponent(booking.id)}/${action}`, {
        method: "PUT"
      });
      if (!result?.data?.booking?.id) {
        throw new Error("The server did not confirm the booking update.");
      }
      await refresh();
      const actionLabel = {
        accept: "accepted",
        reject: "rejected",
        cancel: "cancelled",
        complete: "completed"
      }[action];
      setActionMessage({
        type: "success",
        message: `Booking ${actionLabel} successfully.`
      });
    } catch (requestError) {
      setActionMessage({ type: "error", message: requestError.message });
    } finally {
      setActiveAction("");
    }
  };

  return (
    <section className="booking-requests">
      <h2>{title}</h2>
      {actionMessage && (
        <p className={`booking-message ${actionMessage.type}`} role={actionMessage.type === "error" ? "alert" : "status"}>
          {actionMessage.message}
        </p>
      )}
      {error && <p className="booking-message error" role="alert">{error}</p>}
      {loading ? (
        <p>Loading booking requests...</p>
      ) : bookings.length === 0 ? (
        <p className="booking-empty">No {serviceType === "WORKER" ? "worker" : "equipment"} bookings yet.</p>
      ) : (
        <div className="booking-list">
          {bookings.map((booking) => {
            const isProvider = booking.providerId === user.id;
            const canDecide = isProvider && booking.status === "Pending";
            const canComplete = isProvider && booking.status === "Accepted";
            const canCancel = !isProvider && ["Pending", "Accepted"].includes(booking.status);
            return (
              <article className="booking-card" key={booking.id}>
                <div className="booking-card-heading">
                  <div>
                    <h3>{booking.serviceName || booking.workType || (serviceType === "WORKER" ? "Worker booking" : "Equipment booking")}</h3>
                    <p>{booking.bookingDate}{booking.bookingEndDate !== booking.bookingDate ? ` – ${booking.bookingEndDate}` : ""} · {booking.duration} {booking.rateType === "hourly" ? "hour(s)" : booking.rateType === "perAcre" ? "acre(s)" : "day(s)"}</p>
                  </div>
                  <span className={`booking-status ${booking.status.toLowerCase()}`}>{booking.status}</span>
                </div>
                <p><strong>{isProvider ? "Requested by" : "Provider"}:</strong> {isProvider ? booking.requesterName || "FarmConnect user" : booking.providerName || "FarmConnect provider"}</p>
                {booking.workType && <p><strong>Work:</strong> {booking.workType}</p>}
                {booking.description && <p><strong>Details:</strong> {booking.description}</p>}
                <p><strong>Location:</strong> {booking.location}</p>
                <p><strong>Estimated payment:</strong> ₹{Number(booking.totalPrice).toLocaleString("en-IN")}</p>
                {booking.status === "Accepted" && (
                  <div className="booking-contacts">
                    <strong>Accepted booking contacts</strong>
                    {booking.requesterContactInformation && (
                      <p>Requester: <a href={`tel:${booking.requesterContactInformation}`}>{booking.requesterContactInformation}</a></p>
                    )}
                    {booking.providerContactInformation && (
                      <p>Provider: <a href={`tel:${booking.providerContactInformation}`}>{booking.providerContactInformation}</a></p>
                    )}
                  </div>
                )}
                {(canDecide || canComplete || canCancel) && (
                  <div className="booking-actions">
                    {canDecide && (
                      <>
                        <button
                          type="button"
                          disabled={activeAction !== ""}
                          onClick={() => decide(booking, "accept")}
                        >
                          {activeAction === `${booking.id}:accept` ? "Accepting..." : "Accept"}
                        </button>
                        <button
                          type="button"
                          className="secondary"
                          disabled={activeAction !== ""}
                          onClick={() => decide(booking, "reject")}
                        >
                          {activeAction === `${booking.id}:reject` ? "Rejecting..." : "Reject"}
                        </button>
                      </>
                    )}
                    {canComplete && (
                      <button
                        type="button"
                        disabled={activeAction !== ""}
                        onClick={() => decide(booking, "complete")}
                      >
                        {activeAction === `${booking.id}:complete` ? "Updating..." : "Mark completed"}
                      </button>
                    )}
                    {canCancel && (
                      <button
                        type="button"
                        className="secondary"
                        disabled={activeAction !== ""}
                        onClick={() => decide(booking, "cancel")}
                      >
                        {activeAction === `${booking.id}:cancel` ? "Cancelling..." : "Cancel request"}
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default BookingRequests;
