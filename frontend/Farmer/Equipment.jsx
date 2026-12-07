import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import AvailableEquipment from "../Equipments/AvailableEquipment";
import BookingRequests from "../components/BookingRequests";
import { formatEquipmentAvailability } from "../Equipments/equipmentAvailability";
import { deleteApi, getApi, requestApi, resolveImageUrl } from "../src/api";

const formatCurrency = (amount) => amount.toLocaleString("en-IN", {
  maximumFractionDigits: 2
});

const rentalUnit = (rateType) =>
  rateType === "perAcre" ? "Acre" : rateType === "hourly" ? "Hour" : "Day";

const getEquipmentFromDirectory = (result) => {
  if (!Array.isArray(result?.data?.equipment)) {
    throw new Error("The server returned an invalid equipment list.");
  }
  return result.data.equipment;
};

function FarmerEquipment() {
  const [equipment, setEquipment] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [bookingError, setBookingError] = useState("");
  const [actionMessage, setActionMessage] = useState(null);
  const currentUserId = JSON.parse(localStorage.getItem("currentUser") || "{}").id;

  useEffect(() => {
    let active = true;
    let requestInFlight = false;

    const refreshEquipment = async () => {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const result = await getApi("/equipment/directory?includeOwned=true");
        if (active) {
          setEquipment(getEquipmentFromDirectory(result));
          setError("");
        }
      } catch (requestError) {
        if (active) setError(requestError.message);
      } finally {
        requestInFlight = false;
        if (active) setLoading(false);
      }
    };

    refreshEquipment();
    const intervalId = window.setInterval(refreshEquipment, 10000);
    window.addEventListener("focus", refreshEquipment);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshEquipment);
    };
  }, []);

  useEffect(() => {
    let active = true;
    let requestInFlight = false;

    const refreshBookings = async () => {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const result = await getApi("/bookings/my-bookings");
        if (!Array.isArray(result?.data?.bookings)) {
          throw new Error("The server returned an invalid booking list.");
        }
        if (active) {
          setBookings(result.data.bookings);
          setBookingError("");
        }
      } catch (requestError) {
        if (active) {
          setBookings([]);
          setBookingError(requestError.message);
        }
      } finally {
        requestInFlight = false;
      }
    };

    refreshBookings();
    const intervalId = window.setInterval(refreshBookings, 10000);
    window.addEventListener("focus", refreshBookings);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshBookings);
    };
  }, []);

  const deleteEquipment = async (item) => {
    if (
      !item.isOwner ||
      !window.confirm("Are you sure you want to delete this equipment?")
    ) return;

    setActionMessage(null);
    try {
      await deleteApi(`/equipment/${encodeURIComponent(item.id)}`);
      setEquipment((previous) => previous.filter((equipmentItem) => equipmentItem.id !== item.id));
      setActionMessage({
        type: "success",
        text: `${item.equipmentName} was deleted.`
      });
    } catch (deleteError) {
      setActionMessage({ type: "error", text: deleteError.message });
    }
  };

  const cancelEquipmentBooking = async (booking) => {
    if (!window.confirm("Are you sure you want to cancel this equipment booking?")) return;

    setActionMessage(null);
    try {
      const result = await requestApi(
        `/bookings/${encodeURIComponent(booking.id)}/cancel`,
        { method: "PUT" }
      );
      if (
        result?.data?.booking?.id !== booking.id ||
        result.data.booking.status !== "Cancelled"
      ) {
        throw new Error("The server did not confirm the booking cancellation.");
      }
      setBookings((previous) =>
        previous.filter((previousBooking) => previousBooking.id !== booking.id)
      );

      try {
        const directory = await getApi("/equipment/directory?includeOwned=true");
        setEquipment(getEquipmentFromDirectory(directory));
        setActionMessage({
          type: "success",
          text: "Booking cancelled. The equipment listing is still available."
        });
      } catch (refreshError) {
        setActionMessage({
          type: "error",
          text: `Booking cancelled, but equipment availability could not be refreshed: ${refreshError.message}`
        });
      }
    } catch (cancelError) {
      setActionMessage({ type: "error", text: cancelError.message });
    }
  };

  return (
    <div className="farmer-page">
      <h2>Equipment</h2>
      <p className="page-description">
        Browse equipment listed by you and other farmers and equipment owners.
      </p>

      {actionMessage && (
        <p
          className={`farmer-equipment-action-message ${actionMessage.type}`}
          role={actionMessage.type === "error" ? "alert" : "status"}
        >
          {actionMessage.text}
        </p>
      )}
      {bookingError && (
        <p className="farmer-dashboard-error" role="alert">
          Could not load your equipment bookings: {bookingError}
        </p>
      )}

      <section className="farmer-equipment-panel">
        {loading ? (
          <p>Loading equipment...</p>
        ) : error ? (
          <p className="farmer-dashboard-error" role="alert">{error}</p>
        ) : equipment.length === 0 ? (
          <p>No equipment from other users is available yet.</p>
        ) : (
          <AvailableEquipment
            embedded
            equipmentItems={equipment}
            showFilters={false}
            renderEquipment={(items, openBooking) => (
              <div className="farmer-equipment-grid">
                {items.map((item) => {
                  const imageUrl = resolveImageUrl(item.imageUrl);
                  const activeBooking = bookings.find((booking) =>
                    booking.serviceType === "EQUIPMENT" &&
                    booking.serviceId === item.id &&
                    booking.farmerId === currentUserId &&
                    ["Pending", "Accepted"].includes(booking.status)
                  );
                  return (
                    <article className="farmer-equipment-card" key={item.id}>
                      {imageUrl ? (
                        <img
                          className="farmer-equipment-image"
                          src={imageUrl}
                          alt={item.equipmentName}
                        />
                      ) : (
                        <div className="farmer-equipment-image farmer-equipment-placeholder" aria-hidden="true">
                          🚜
                        </div>
                      )}
                      <div className="farmer-equipment-info">
                        <h4>{item.equipmentName}</h4>
                        <p><strong>Owner:</strong> {item.ownerName}</p>
                        <p>
                          <strong>{`Price Per ${rentalUnit(item.rentalRateType)}:`}</strong>{" "}
                          ₹{formatCurrency(item.rentalPrice)}
                        </p>
                        <p><strong>Location:</strong> {item.location}</p>
                        <p>
                          <strong>Availability:</strong>{" "}
                          <span className={`farmer-equipment-availability ${item.availabilityStatus === "Available" ? "available" : "booked"}`}>
                            {item.availabilityStatus}
                          </span>
                        </p>
                        <p>
                          <strong>Availability window:</strong>{" "}
                          {formatEquipmentAvailability(item)}
                        </p>
                        <div className="farmer-equipment-actions">
                          <button
                            type="button"
                            className="primary-btn"
                            onClick={() => openBooking(item)}
                          >
                            Book Equipment
                          </button>
                          {item.isOwner && (
                            <button
                              type="button"
                              className="farmer-equipment-delete"
                              onClick={() => deleteEquipment(item)}
                            >
                              <Trash2 size={16} aria-hidden="true" />
                              <span>Delete Equipment</span>
                            </button>
                          )}
                          {activeBooking && (
                            <>
                              {activeBooking.status === "Accepted" && activeBooking.providerContactInformation && (
                                <p>
                                  <strong>Equipment owner contact:</strong>{" "}
                                  <a href={`tel:${activeBooking.providerContactInformation}`}>
                                    {activeBooking.providerContactInformation}
                                  </a>
                                </p>
                              )}
                              {["Pending", "Accepted"].includes(activeBooking.status) && (
                                <button
                                  type="button"
                                  className="farmer-equipment-delete"
                                  onClick={() => cancelEquipmentBooking(activeBooking)}
                                >
                                  <Trash2 size={16} aria-hidden="true" />
                                  <span>Cancel Booking</span>
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          />
        )}
      </section>
      <BookingRequests serviceType="EQUIPMENT" title="My Equipment Booking Requests" />
    </div>
  );
}

export default FarmerEquipment;
