/**
 * Google Calendar Service for Friday Queue App
 * Communicates with Google Calendar API v3 via client-side fetch requests
 */

import { Booking } from "../types";

export interface CalendarSyncResult {
  addedCount: number;
  updatedCount: number;
  calendarName: string;
}

/**
 * Syncs the current bookings of a selected Friday to the user's primary Google Calendar.
 * It queries existing events for the day to update/skip duplicate intervals.
 */
export async function syncBookingsToGoogleCalendar(
  accessToken: string,
  dateString: string,
  bookings: Booking[]
): Promise<CalendarSyncResult> {
  // 1. Get user's calendar info to show the correct target name
  const calendarInfoRes = await fetch("https://www.googleapis.com/calendar/v3/users/me/calendarList/primary", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  
  let calendarName = "Primary Calendar";
  if (calendarInfoRes.ok) {
    const info = await calendarInfoRes.ok ? await calendarInfoRes.json() : null;
    if (info && info.summary) {
      calendarName = info.summary;
    }
  }

  // 2. Query existing events on that specific day to perform incremental updates and prevent duplication
  // Specify Bangkok timezone boundaries (UTC+7)
  const timeMin = `${dateString}T00:00:00%2B07:00`;
  const timeMax = `${dateString}T23:59:59%2B07:00`;

  const listRes = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${timeMin}&timeMax=${timeMax}&singleEvents=true`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!listRes.ok) {
    const errData = await listRes.json();
    throw new Error(errData.error?.message || "ล้มเหลวในการอ่านประวัติปฏิทิน Google Calendar");
  }

  const listData = await listRes.json();
  const existingEvents: any[] = listData.items || [];

  let addedCount = 0;
  let updatedCount = 0;

  // Process each booking
  for (const b of bookings) {
    // Calculate end time (15 minutes duration)
    const [hourStr, minStr] = b.timeSlot.split(":");
    const startHour = parseInt(hourStr, 10);
    const startMin = parseInt(minStr, 10);
    
    const startDateObj = new Date(2000, 0, 1, startHour, startMin);
    const endDateObj = new Date(startDateObj.getTime() + 15 * 60 * 1000);
    
    const pad = (n: number) => String(n).padStart(2, "0");
    const endTimeSlot = `${pad(endDateObj.getHours())}:${pad(endDateObj.getMinutes())}`;

    const startISO = `${b.date}T${b.timeSlot}:00`;
    const endISO = `${b.date}T${endTimeSlot}:00`;

    const summary = `นัดหมายวันศุกร์: คุณ ${b.name}${b.company ? ` (${b.company})` : ""}`;
    const description = `👤 ชื่อผู้จอง: คุณ ${b.name}
🏢 บริษัท: ${b.company || "ไม่ได้ระบุ"}
📞 เบอร์ติดต่อ: ${b.phone}
💬 LINE ID: ${b.lineId || "ไม่มีข้อมูล"}
📧 อีเมล: ${b.email || "ไม่มีข้อมูล"}
🗓️ วันที่นัดหมาย: ${b.date}
⏰ เวลานัด: ${b.timeSlot} - ${endTimeSlot} น.
📝 หมายเหตุ: ${b.notes || "-"}
-------------------------------------------
นำส่งคิวปฏิทินอัตโนมัติรอบ 15 นาที • Friday Queue App`;

    // Construct attendees if a valid email is provided
    const attendees = [];
    if (b.email && b.email.includes("@")) {
      attendees.push({ email: b.email });
    }

    const eventPayload = {
      summary,
      description,
      start: {
        dateTime: startISO,
        timeZone: "Asia/Bangkok",
      },
      end: {
        dateTime: endISO,
        timeZone: "Asia/Bangkok",
      },
      attendees: attendees.length > 0 ? attendees : undefined,
      reminders: {
        useDefault: false,
        overrides: [
          { method: "popup", minutes: 15 },
          { method: "email", minutes: 120 }
        ]
      }
    };

    // Find if an event already exists at this exact start hour on this calendar day
    const matchingEvent = existingEvents.find((evt: any) => {
      if (!evt.start || !evt.start.dateTime) return false;
      // Match starts e.g. "2026-05-29T14:15:00" string prefix or timezone conversion
      const evtStartLocal = new Date(evt.start.dateTime).toLocaleTimeString("en-US", { hour12: false });
      const bTimeWithSecs = `${b.timeSlot}:00`;
      return evtStartLocal.startsWith(bTimeWithSecs) || evt.start.dateTime.includes(startISO);
    });

    if (matchingEvent) {
      // Update existing event to reflect new/updated guest reservation details
      const updateRes = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events/${matchingEvent.id}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify(eventPayload),
        }
      );

      if (!updateRes.ok) {
        const errUpdate = await updateRes.json();
        console.warn(`Failed to update calendar event for slot ${b.timeSlot}:`, errUpdate);
      } else {
        updatedCount++;
      }
    } else {
      // Create new calendar event
      const createEventRes = await fetch(
        "https://www.googleapis.com/calendar/v3/calendars/primary/events",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify(eventPayload),
        }
      );

      if (!createEventRes.ok) {
        const errCreate = await createEventRes.json();
        throw new Error(errCreate.error?.message || `ล้มเหลวในการสร้างปฏิทินที่รอบเวลา ${b.timeSlot}`);
      } else {
        addedCount++;
      }
    }
  }

  return {
    addedCount,
    updatedCount,
    calendarName,
  };
}
