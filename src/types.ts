export interface Booking {
  id: string;
  date: string;       // YYYY-MM-DD
  timeSlot: string;   // HH:MM (e.g., "13:00")
  name: string;       // Guest's name
  company?: string;   // Guest's company name
  phone: string;      // Guest's phone number
  lineId?: string;    // Guest's LINE ID
  email?: string;     // Guest's email
  notes?: string;     // Reason or topic for meeting
  createdAt: string;  // ISO timestamp
}

export interface Settings {
  lineNotifyToken: string;
  adminPasswordHash: string; // Plain-text or hashed, standard plain for simplicity & editability
  blockedSlots: string[];    // Format: "YYYY-MM-DD_HH:MM"
  googleFormsMap?: Record<string, string>; // Format: {"YYYY-MM-DD": "formId"}
  googleSheetsMap?: Record<string, string>; // Format: {"YYYY-MM-DD": "spreadsheetId"}
}

export interface TimeSlot {
  time: string;       // HH:MM
  available: boolean;
  booking?: Booking;
  isBlocked: boolean;
}

export interface FridayDateInfo {
  dateString: string; // YYYY-MM-DD
  formattedThai: string; // "วันศุกร์ที่ 12 ธ.ค. 2569" etc.
  day: number;
  month: number;
  year: number;
}
