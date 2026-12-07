import { useEffect, useState } from "react";
import { deleteApi, getApi, postApi, resolveImageUrl } from "../src/api";
import {
  formatEquipmentAvailability,
  getEquipmentHourRange
} from "./equipmentAvailability";
import "./equipment.css";

const hours = Array.from({ length: 24 }, (_, hour) => hour);
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const rentalUnit = (rateType) =>
  rateType === "perAcre" ? "Acre" : rateType === "hourly" ? "Hour" : "Day";

const dateKey = (date) => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, "0"),
  String(date.getDate()).padStart(2, "0")
].join("-");

const parseDateKey = (value) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
};

const addDays = (value, count) => {
  const date = parseDateKey(value);
  date.setDate(date.getDate() + count);
  return dateKey(date);
};

const calendarDays = (month) => {
  const year = month.getFullYear();
  const monthNumber = month.getMonth();
  const firstWeekday = new Date(year, monthNumber, 1).getDay();
  const daysInMonth = new Date(year, monthNumber + 1, 0).getDate();
  return [
    ...Array(firstWeekday).fill(null),
    ...Array.from({ length: daysInMonth }, (_, index) =>
      dateKey(new Date(year, monthNumber, index + 1))
    )
  ];
};

const equipmentAvailability = async (id) => {
  const { data } = await getApi(`/equipment/${encodeURIComponent(id)}/availability`);
  if (
    !Array.isArray(data?.availability?.availableDates) ||
    !Array.isArray(data?.availability?.reservedSlots)
  ) {
    throw new Error("The server returned invalid equipment availability.");
  }
  return data.availability;
};

function AvailableEquipment({
  embedded = false,
  equipmentItems,
  renderEquipment,
  showFilters = true
}) {
  const [equipment, setEquipment] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [availability, setAvailability] = useState(null);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState("");
  const [bookingDate, setBookingDate] = useState("");
  const [calendarMonth, setCalendarMonth] = useState(new Date());
  const [startHour, setStartHour] = useState(null);
  const [requester, setRequester] = useState({
    name: "",
    phone: "",
    email: "",
    duration: "1",
    acreage: ""
  });
  const [bookingMessage, setBookingMessage] = useState("");
  const [equipmentMessage, setEquipmentMessage] = useState("");
  const [actionMessage, setActionMessage] = useState(null);

  useEffect(() => {
    if (equipmentItems !== undefined) {
      setLoading(false);
      return undefined;
    }

    let active = true;
    let requestInFlight = false;
    const refreshEquipment = async () => {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const { data } = await getApi("/equipment");
        if (!Array.isArray(data?.equipment)) {
          throw new Error("The server returned an invalid equipment list.");
        }
        if (active) {
          setEquipment(data.equipment.map((item) => ({
            ...item,
            name: item.equipmentName,
            image: resolveImageUrl(item.imageUrl)
          })));
          setEquipmentMessage("");
        }
      } catch (error) {
        if (active) setEquipmentMessage(error.message);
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
  }, [equipmentItems]);

  useEffect(() => {
    const equipmentId = selected?.id;
    if (!equipmentId) return undefined;

    let active = true;
    let requestInFlight = false;
    const refresh = () => {
      if (requestInFlight) return;
      requestInFlight = true;
      getApi(`/equipment/${encodeURIComponent(equipmentId)}/availability`)
        .then(({ data }) => {
          if (
            !Array.isArray(data?.availability?.availableDates) ||
            !Array.isArray(data?.availability?.reservedSlots)
          ) {
            throw new Error("The server returned invalid equipment availability.");
          }
          if (active) {
            setAvailability({ ...data.availability, equipmentId });
            setAvailabilityError("");
          }
        })
        .catch((error) => {
          if (active) setAvailabilityError(error.message);
        })
        .finally(() => {
          requestInFlight = false;
          if (active) setAvailabilityLoading(false);
        });
    };

    Promise.resolve().then(refresh);
    const intervalId = window.setInterval(refresh, 10000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refresh);
    };
  }, [selected?.id]);

  const inventory = equipmentItems === undefined
    ? equipment
    : equipmentItems.map((item) => ({
      ...item,
      name: item.equipmentName,
      image: resolveImageUrl(item.imageUrl)
    }));
  const filteredEquipment = inventory.filter((item) =>
    item.name?.toLowerCase().includes(search.toLowerCase())
  );
  const isAvailabilityReady = Boolean(
    selected &&
    availability?.equipmentId === selected.id
  );
  const availableDates = new Set(availability?.availableDates || []);
  const reservedSlots = new Set(availability?.reservedSlots || []);
  const rateType = selected?.rentalRateType || "daily";
  const duration = Math.max(1, Number(requester.duration) || 1);
  const { startHour: availableStartHour, endHour: availableEndHour } =
    getEquipmentHourRange(availability || selected || {});
  const availableHours = hours.filter((hour) =>
    hour >= availableStartHour && hour < availableEndHour
  );

  const isHourReserved = (date, hour) =>
    reservedSlots.has(`${date}:${String(hour).padStart(2, "0")}`);

  const canStartAt = (date, hour) =>
    rateType === "hourly" &&
    hour >= availableStartHour &&
    hour + duration <= availableEndHour &&
    hour + duration <= 24 &&
    Array.from({ length: duration }, (_, offset) =>
      !isHourReserved(date, hour + offset)
    ).every(Boolean);

  const canBookDate = (date) => {
    if (
      !isAvailabilityReady ||
      date < dateKey(new Date()) ||
      !availableDates.has(date)
    ) return false;
    if (rateType === "hourly") {
      return hours.some((hour) => canStartAt(date, hour));
    }
    return Array.from({ length: duration }, (_, offset) => addDays(date, offset))
      .every((bookableDate) =>
        availableDates.has(bookableDate) &&
        availableHours.length > 0 &&
        availableHours.every((hour) => !isHourReserved(bookableDate, hour))
      );
  };

  const getDateStatus = (date) => {
    if (
      !isAvailabilityReady ||
      date < dateKey(new Date()) ||
      !availableDates.has(date)
    ) return "unavailable";
    const reservedCount = availableHours.filter((hour) => isHourReserved(date, hour)).length;
    if (availableHours.length > 0 && reservedCount === availableHours.length) return "booked";
    if (!canBookDate(date)) return "unavailable";
    return "available";
  };

  const isBookingSelectionAvailable = Boolean(
    bookingDate &&
    canBookDate(bookingDate) &&
    (rateType !== "perAcre" ||
      (Number.isFinite(Number(requester.acreage)) && Number(requester.acreage) > 0)) &&
    (rateType !== "hourly" ||
      (startHour !== null && canStartAt(bookingDate, startHour)))
  );

  const openBooking = (item) => {
    const today = dateKey(new Date());
    const firstDate = item.availableDates?.find((date) => date >= today) || "";
    setSelected(item);
    setAvailability(null);
    setAvailabilityLoading(true);
    setAvailabilityError("");
    setBookingDate(firstDate);
    setCalendarMonth(firstDate ? parseDateKey(firstDate) : new Date());
    setStartHour(null);
    setRequester({ name: "", phone: "", email: "", duration: "1", acreage: "" });
    setBookingMessage("");
    setEquipmentMessage("");
  };

  const closeBooking = () => {
    setSelected(null);
    setAvailability(null);
    setAvailabilityLoading(false);
    setStartHour(null);
  };

  const submitRequest = async (e) => {
    e.preventDefault();
    if (!selected || !isBookingSelectionAvailable) return;

    setBookingMessage("");
    try {
      const booking = {
        serviceType: "EQUIPMENT",
        serviceId: selected.id,
        bookingDate,
        duration,
        location: selected.location,
        requesterName: requester.name.trim(),
        requesterPhone: requester.phone.trim(),
        requesterEmail: requester.email.trim()
      };
      if (rateType === "hourly") booking.startHour = startHour;
      if (rateType === "perAcre") booking.acreage = Number(requester.acreage);

      const result = await postApi("/bookings", booking);
      setBookingMessage(result.message || "Equipment booking submitted successfully.");
      setStartHour(null);

      try {
        const freshAvailability = await equipmentAvailability(selected.id);
        setAvailability({ ...freshAvailability, equipmentId: selected.id });
        setAvailabilityError("");
      } catch (error) {
        setAvailabilityError(error.message);
      }
    } catch (error) {
      setBookingMessage(error.message);
    }
  };

  const deleteEquipment = async (item) => {
    if (!item.isOwner || !window.confirm("Are you sure you want to delete this equipment?")) {
      return;
    }

    setActionMessage(null);
    try {
      await deleteApi(`/equipment/${encodeURIComponent(item.id)}`);
      setEquipment((previous) => previous.filter((equipmentItem) => equipmentItem.id !== item.id));
      setActionMessage({ type: "success", text: "Equipment deleted successfully." });
    } catch (error) {
      setActionMessage({ type: "error", text: error.message });
    }
  };

  const monthLabel = new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric"
  }).format(calendarMonth);
  const durationLabel = rateType === "hourly" ? "Number of Hours" : "Number of Days";

  return (
    <div className={`equipment-page${embedded ? " equipment-page-embedded" : ""}`}>
      {!embedded && (
        <>
          <h1>Available Equipment</h1>
          <p className="equipment-subtitle">
            Browse farming equipment available for rent.
          </p>
        </>
      )}

      {equipmentMessage && <p className="equipment-message">{equipmentMessage}</p>}
      {actionMessage && (
        <p
          className={`equipment-message ${actionMessage.type === "error" ? "equipment-action-error" : ""}`}
          role={actionMessage.type === "error" ? "alert" : "status"}
        >
          {actionMessage.text}
        </p>
      )}

      {showFilters && (
        <div className="equipment-filters">
          <input
            placeholder="Search equipment..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      )}

      {loading ? (
        <p>Loading equipment...</p>
      ) : equipmentMessage ? null : filteredEquipment.length === 0 ? (
        <p className="equipment-empty">No available equipment found.</p>
      ) : renderEquipment ? (
        renderEquipment(filteredEquipment, openBooking)
      ) : (
        <div className="equipment-grid">
          {filteredEquipment.map((item) => (
            <div className="equipment-card" key={item.id}>
              {item.image ? (
                <img src={item.image} alt={item.name} />
              ) : (
                <div className="equipment-no-image">🚜</div>
              )}

              <div className="equipment-card-info">
                <h3>{item.name}</h3>
                <p><strong>Owner:</strong> {item.ownerName || "Equipment owner"}</p>
                <p><strong>Location:</strong> {item.location}</p>
                <p>
                  <strong>Price:</strong>{" "}
                  {`₹${item.rentalPrice} / ${rentalUnit(item.rentalRateType).toLowerCase()}`}
                </p>
                <p>
                  <strong>Availability:</strong>{" "}
                  <span className={`equipment-availability-status ${item.availabilityStatus === "Available" ? "available" : "booked"}`}>
                    {item.availabilityStatus}
                  </span>
                </p>
                <p>
                  <strong>Availability window:</strong>{" "}
                  {formatEquipmentAvailability(item)}
                </p>
                <p>{item.description}</p>

                <div className="equipment-card-actions">
                  <button type="button" onClick={() => openBooking(item)}>
                    Book Equipment
                  </button>
                  {item.isOwner && (
                    <button
                      type="button"
                      className="equipment-delete"
                      onClick={() => deleteEquipment(item)}
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {selected && (
        <div className="equipment-modal">
          <form className="equipment-request-form" onSubmit={submitRequest}>
            <button
              type="button"
              className="equipment-close"
              onClick={closeBooking}
              aria-label="Close booking calendar"
            >
              ×
            </button>

            <h2 className="form-field-wide">Book {selected.name}</h2>
            <p className="form-field-wide">
              {`₹${selected.rentalPrice} per ${rentalUnit(rateType).toLowerCase()}`}
            </p>

            <section className="equipment-calendar" aria-label="Equipment availability calendar">
              <div className="equipment-calendar-heading">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() => setCalendarMonth(new Date(
                    calendarMonth.getFullYear(),
                    calendarMonth.getMonth() - 1,
                    1
                  ))}
                >
                  ‹
                </button>
                <strong>{monthLabel}</strong>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() => setCalendarMonth(new Date(
                    calendarMonth.getFullYear(),
                    calendarMonth.getMonth() + 1,
                    1
                  ))}
                >
                  ›
                </button>
              </div>

              <div className="equipment-calendar-grid equipment-calendar-weekdays">
                {weekdays.map((day) => <span key={day}>{day}</span>)}
              </div>
              <div className="equipment-calendar-grid">
                {calendarDays(calendarMonth).map((day, index) => {
                  if (!day) return <span className="equipment-calendar-blank" key={`blank-${index}`} />;
                  const status = getDateStatus(day);
                  return (
                    <button
                      type="button"
                      key={day}
                      className={[
                        "equipment-calendar-day",
                        `equipment-calendar-day-${status}`,
                        bookingDate === day && status === "available"
                          ? "equipment-calendar-day-selected"
                          : ""
                      ].filter(Boolean).join(" ")}
                      disabled={status !== "available"}
                      aria-label={`${day}, ${status}`}
                      aria-pressed={bookingDate === day}
                      onClick={() => {
                        setBookingDate(day);
                        setStartHour(null);
                      }}
                    >
                      {parseDateKey(day).getDate()}
                    </button>
                  );
                })}
              </div>

              <div className="equipment-calendar-legend">
                <span><i className="equipment-legend-available" />Available</span>
                <span><i className="equipment-legend-booked" />Booked/Unavailable</span>
              </div>
            </section>

            {availabilityLoading && <p className="form-field-wide">Refreshing availability...</p>}
            {availabilityError && (
              <p className="equipment-booking-error form-field-wide" role="alert">{availabilityError}</p>
            )}

            {bookingDate && (
              <div className="form-field">
                <label htmlFor="equipment-duration">{durationLabel}</label>
                <input
                  id="equipment-duration"
                  type="number"
                  min="1"
                  max={rateType === "hourly" ? "24" : "30"}
                  required
                  value={requester.duration}
                  onChange={(e) => {
                    setRequester({ ...requester, duration: e.target.value });
                    setStartHour(null);
                  }}
                />
              </div>
            )}

            {rateType === "perAcre" && (
              <div className="form-field">
                <label htmlFor="equipment-acreage">Number of Acres</label>
                <input
                  id="equipment-acreage"
                  type="number"
                  min="0.01"
                  step="any"
                  required
                  value={requester.acreage}
                  onChange={(e) => setRequester({ ...requester, acreage: e.target.value })}
                />
                {Number(requester.acreage) > 0 && (
                  <p className="equipment-estimated-total">
                    Estimated total: ₹{(Number(selected.rentalPrice) * Number(requester.acreage)).toLocaleString("en-IN", {
                      maximumFractionDigits: 2
                    })}
                  </p>
                )}
              </div>
            )}

            {rateType === "hourly" && bookingDate && (
              <div className="equipment-time-selection form-field-wide">
                <label>Select a start hour</label>
                <div className="equipment-time-grid">
                  {hours.map((hour) => {
                    const reserved = isHourReserved(bookingDate, hour);
                    const outsideWindow = hour < availableStartHour || hour >= availableEndHour;
                    const selectedHour = startHour !== null &&
                      hour >= startHour &&
                      hour < startHour + duration;
                    return (
                      <button
                        type="button"
                        key={hour}
                        className={[
                          "equipment-time-slot",
                          reserved
                            ? "equipment-time-slot-booked"
                            : outsideWindow
                              ? "equipment-time-slot-unavailable"
                              : "equipment-time-slot-available",
                          selectedHour ? "equipment-time-slot-selected" : ""
                        ].filter(Boolean).join(" ")}
                        disabled={!isAvailabilityReady || reserved || outsideWindow || !canStartAt(bookingDate, hour)}
                        aria-pressed={selectedHour}
                        aria-label={`${String(hour).padStart(2, "0")}:00, ${reserved ? "booked" : outsideWindow ? "unavailable" : "available"}`}
                        title={reserved ? "Already reserved" : outsideWindow ? "Outside owner availability" : `${String(hour).padStart(2, "0")}:00`}
                        onClick={() => setStartHour(hour)}
                      >
                        {String(hour).padStart(2, "0")}:00
                      </button>
                    );
                  })}
                </div>
                <p className="equipment-slot-hint">
                  Each slot is one hour. Select consecutive available hours.
                </p>
              </div>
            )}

            <div className="form-field">
              <label htmlFor="equipment-request-name">Your Name</label>
              <input
                id="equipment-request-name"
                required
                value={requester.name}
                onChange={(e) => setRequester({ ...requester, name: e.target.value })}
                placeholder="Enter your name"
              />
            </div>

            <div className="form-field">
              <label htmlFor="equipment-request-phone">Contact Number</label>
              <input
                id="equipment-request-phone"
                required
                type="tel"
                value={requester.phone}
                onChange={(e) => setRequester({ ...requester, phone: e.target.value })}
                placeholder="Enter phone number"
              />
            </div>

            <div className="form-field form-field-wide">
              <label htmlFor="equipment-request-email">Email</label>
              <input
                id="equipment-request-email"
                type="email"
                value={requester.email}
                onChange={(e) => setRequester({ ...requester, email: e.target.value })}
                placeholder="Enter email"
              />
            </div>

            {bookingMessage && (
              <p className="equipment-message form-field-wide" role="status">{bookingMessage}</p>
            )}

            <button
              className="form-field-wide"
              type="submit"
              disabled={!isAvailabilityReady || !isBookingSelectionAvailable}
            >
              Submit Booking
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export default AvailableEquipment;
