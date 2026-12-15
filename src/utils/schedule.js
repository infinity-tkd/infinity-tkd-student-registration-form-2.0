// Khmer names the part of the day: ព្រឹក morning, រសៀល afternoon (before
// 5 PM) and ល្ងាច evening (from 5 PM).
const khmerPeriod = (hour, period) =>
  period === "AM" ? "ព្រឹក" : (hour % 12) + 12 < 17 ? "រសៀល" : "ល្ងាច";

// Display label for a class time slot such as "3:30 - 5:30 PM (Kid Class)".
// The slot value itself is what the backend stores and never changes.
export function timeSlotLabel(slot, lang) {
  if (!slot) return "";
  let label = slot;
  if (lang === "km") {
    label = label.replace(
      /^(\d{1,2})(:\d{2}) - (\d{1,2})(:\d{2}) (AM|PM)/,
      (_, startHour, startMinutes, endHour, endMinutes, period) => {
        const start = khmerPeriod(Number(startHour), period);
        const end = khmerPeriod(Number(endHour), period);
        return (
          startHour +
          startMinutes +
          (start === end ? "" : " " + start) +
          " - " +
          endHour +
          endMinutes +
          " " +
          end
        );
      },
    );
    label = label
      .replace("(Kid Class)", "(ថ្នាក់កុមារ)")
      .replace("(General)", "(ទូទៅ)");
  } else if (lang === "zh") {
    // One word before the range, from its start: 上午 morning, 下午 afternoon,
    // 晚上 evening (classes starting from 6 PM).
    label = label.replace(
      /^((\d{1,2}):\d{2} - .+?) (AM|PM)/,
      (_, time, startHour, period) =>
        (period === "AM"
          ? "上午 "
          : (Number(startHour) % 12) + 12 >= 18
            ? "晚上 "
            : "下午 ") + time,
    );
    label = label
      .replace("(Kid Class)", "(儿童班)")
      .replace("(General)", "(普通班)");
  }
  return label;
}
