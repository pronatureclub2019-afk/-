import { FridayDateInfo } from "./types";

/**
 * Calculates the next N Fridays dynamically starting from the current date.
 * Adjusts correctly based on the local system time.
 */
export function getUpcomingFridays(count: number = 10): FridayDateInfo[] {
  const fridays: FridayDateInfo[] = [];
  const today = new Date();
  
  const thaiMonthsShort = [
    "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
    "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."
  ];

  // Align to beginning of local calendar day
  let current = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  
  while (fridays.length < count) {
    if (current.getDay() === 5) { // 5 corresponds to Friday
      const year = current.getFullYear();
      const month = current.getMonth() + 1; // 0-indexed to 1-indexed
      const day = current.getDate();
      
      const mm = month < 10 ? `0${month}` : `${month}`;
      const dd = day < 10 ? `0${day}` : `${day}`;
      const dateString = `${year}-${mm}-${dd}`;
      
      const formattedThai = `วันศุกร์ที่ ${day} ${thaiMonthsShort[month - 1]} ${year + 543}`;
      
      fridays.push({
        dateString,
        formattedThai,
        day,
        month,
        year
      });
    }
    current.setDate(current.getDate() + 1);
  }
  
  return fridays;
}

export const VALID_SLOTS = [
  "13:00", "13:15", "13:30", "13:45",
  "14:00", "14:15", "14:30", "14:45",
  "15:00", "15:15", "15:30", "15:45",
  "16:00", "16:15", "16:30", "16:45"
];

export function formatThaiDateLong(dateString: string): string {
  const parts = dateString.split("-");
  if (parts.length !== 3) return dateString;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  
  const thaiMonths = [
    "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
    "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
  ];
  
  const thaiYear = year + 543;
  return `วันศุกร์ที่ ${day} ${thaiMonths[month - 1]} พ.ศ. ${thaiYear}`;
}
