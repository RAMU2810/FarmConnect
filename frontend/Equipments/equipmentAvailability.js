export const EQUIPMENT_TIME_OPTIONS = Array.from({ length: 25 }, (_, hour) =>
  `${String(hour).padStart(2, "0")}:00`
);

export const timeToHour = (time) => time === "24:00" ? 24 : Number(time?.slice(0, 2));

export const addCalendarDays = (value, count) => {
  const date = new Date(`${value}T00:00:00`);
  date.setDate(date.getDate() + count);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
};

export const getEquipmentHourRange = (item) => ({
  startHour: timeToHour(item?.availableStartTime || "00:00"),
  endHour: timeToHour(item?.availableEndTime || "24:00")
});

export const formatEquipmentAvailability = (item) => {
  const dates = item?.availableDates || [];
  const startDate = item?.availableStartDate || dates[0];
  const endDate = item?.availableEndDate || dates.at(-1) || startDate;
  if (!startDate || !endDate) return "Availability not set";

  const formatDate = (date) => new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
  const dateRange = startDate === endDate
    ? formatDate(startDate)
    : `${formatDate(startDate)} – ${formatDate(endDate)}`;
  const startTime = item.availableStartTime || "00:00";
  const endTime = item.availableEndTime || "24:00";
  return `${dateRange}, ${startTime}–${endTime}`;
};
