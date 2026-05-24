import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { Booking, Settings } from "./src/types";

const app = express();
const PORT = 3000;

// Pathing for persistent data storage
const DATA_DIR = path.join(process.cwd(), "data");
const BOOKINGS_FILE = path.join(DATA_DIR, "bookings.json");
const SETTINGS_FILE = path.join(DATA_DIR, "settings.json");

// Parse requests
app.use(express.json());

// Initialize persistent directories and files
function initData() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  
  if (!fs.existsSync(BOOKINGS_FILE)) {
    fs.writeFileSync(BOOKINGS_FILE, JSON.stringify([], null, 2), "utf-8");
  }
  
  if (!fs.existsSync(SETTINGS_FILE)) {
    const defaultSettings: Settings = {
      lineNotifyToken: "",
      adminPasswordHash: "1234", // Default admin password
      blockedSlots: []
    };
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(defaultSettings, null, 2), "utf-8");
  }
}
initData();

// Load data helpers
function getBookings(): Booking[] {
  try {
    const data = fs.readFileSync(BOOKINGS_FILE, "utf-8");
    return JSON.parse(data) as Booking[];
  } catch (e) {
    console.error("Error reading bookings file, resetting...", e);
    return [];
  }
}

function saveBookings(bookings: Booking[]) {
  fs.writeFileSync(BOOKINGS_FILE, JSON.stringify(bookings, null, 2), "utf-8");
}

function getSettings(): Settings {
  try {
    const data = fs.readFileSync(SETTINGS_FILE, "utf-8");
    return JSON.parse(data) as Settings;
  } catch (e) {
    console.error("Error reading settings file, resetting...", e);
    return { lineNotifyToken: "", adminPasswordHash: "1234", blockedSlots: [] };
  }
}

function saveSettings(settings: Settings) {
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2), "utf-8");
}

// Helpers for Friday date validation and Thai months formatting
function isFriday(dateString: string): boolean {
  // dateString is "YYYY-MM-DD"
  const parts = dateString.split("-");
  if (parts.length !== 3) return false;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1; // 0-indexed
  const day = parseInt(parts[2], 10);
  
  const d = new Date(year, month, day);
  return d.getDay() === 5; // 0 = Sunday, 5 = Friday
}

function formatThaiDate(dateString: string): string {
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
  return `${day} ${thaiMonths[month - 1]} ${thaiYear}`;
}

const VALID_SLOTS = [
  "13:00", "13:15", "13:30", "13:45",
  "14:00", "14:15", "14:30", "14:45",
  "15:00", "15:15", "15:30", "15:45",
  "16:00", "16:15", "16:30", "16:45"
];

// Line notify sender helper
async function sendLineNotification(token: string, message: string): Promise<boolean> {
  if (!token) {
    console.log("LINE Notify Token is blank, skipping notification.");
    return false;
  }
  try {
    const response = await fetch("https://notify-api.line.me/api/notify", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "Authorization": `Bearer ${token}`
      },
      body: new URLSearchParams({ message }).toString()
    });
    
    if (!response.ok) {
      const text = await response.text();
      console.error("LINE Notify returned error response:", text);
      return false;
    }
    return true;
  } catch (error) {
    console.error("Error communicating with LINE Notify:", error);
    return false;
  }
}

// Authentication middleware
function checkAdminAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    res.status(401).json({ error: "โปรดเข้าสู่ระบบผู้ดูแลระบบเพื่อเข้าถึง" });
    return;
  }
  
  const actualToken = authHeader.replace("Bearer ", "").trim();
  const settings = getSettings();
  
  if (actualToken === settings.adminPasswordHash) {
    next();
  } else {
    res.status(401).json({ error: "รหัสผ่านผู้ดูแลระบบไม่ถูกต้อง" });
  }
}

// ================= API ENDPOINTS =================

// 1. PUBLIC: Get all bookings (safe to return date & slot to show occupied states, but block details for general users unless admin is authenticated)
app.get("/api/bookings", (req, res) => {
  const bookings = getBookings();
  const authHeader = req.headers.authorization;
  const isAdmin = authHeader && authHeader.replace("Bearer ", "").trim() === getSettings().adminPasswordHash;
  
  if (isAdmin) {
    res.json(bookings);
  } else {
    // Hide private info like name, phone, email, notes for public calendar
    const safeBookings = bookings.map(b => ({
      id: b.id,
      date: b.date,
      timeSlot: b.timeSlot
    }));
    res.json(safeBookings);
  }
});

// 2. PUBLIC: Create booking
app.post("/api/bookings", async (req, res) => {
  try {
    const { date, timeSlot, name, company, phone, lineId, email, notes } = req.body;
    
    if (!date || !timeSlot || !name || !phone) {
      res.status(400).json({ error: "กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน (วันที่, เวลา, ชื่อ และเบอร์โทร)" });
      return;
    }
    
    // Check if designated date is a Friday
    if (!isFriday(date)) {
      res.status(400).json({ error: "สามารถนัดหมายได้เฉพาะวันศุกร์เท่านั้น" });
      return;
    }
    
    // Check if within valid slots
    if (!VALID_SLOTS.includes(timeSlot)) {
      res.status(400).json({ error: "ช่วงเวลานัดหมายไม่ถูกต้อง (ให้บริการช่วง 13:00-17:00 น. รอบละ 15 นาที)" });
      return;
    }
    
    // Check block list
    const settings = getSettings();
    const isSlotBlocked = settings.blockedSlots.includes(`${date}_${timeSlot}`);
    if (isSlotBlocked) {
      res.status(400).json({ error: "ช่วงเวลาที่คุณจองถูกปิดชั่วคราวโดยผู้ดูแลระบบ" });
      return;
    }
    
    // Check if already booked
    const currentBookings = getBookings();
    const alreadyBooked = currentBookings.some(b => b.date === date && b.timeSlot === timeSlot);
    if (alreadyBooked) {
      res.status(400).json({ error: "ช่วงเวลานี้มีผู้จองแล้ว กรุณาเลือกช่วงเวลาอื่น" });
      return;
    }
    
    const newBooking: Booking = {
      id: Math.random().toString(36).substring(2, 11),
      date,
      timeSlot,
      name: name.trim(),
      company: company ? company.trim() : undefined,
      phone: phone.trim(),
      lineId: lineId ? lineId.trim() : undefined,
      email: email ? email.trim() : undefined,
      notes: notes ? notes.trim() : undefined,
      createdAt: new Date().toISOString()
    };
    
    currentBookings.push(newBooking);
    saveBookings(currentBookings);
    
    // Send Line Notification
    const thaiDateStr = formatThaiDate(date);
    const lineMessage = `
🔔 มีคิวจองนัดหมายใหม่!
---------------------------
👤 ผู้จอง: คุณ ${newBooking.name}
🏢 บริษัท: ${newBooking.company || "ไม่ได้ระบุ"}
📞 เบอร์ติดต่อ: ${newBooking.phone}
💬 LINE ID: ${newBooking.lineId || "ไม่มีข้อมูล"}
📧 อีเมล: ${newBooking.email || "ไม่มีข้อมูล"}
🗓️ วันที่นัดหมาย: ${thaiDateStr}
⏰ เวลานัด: ${newBooking.timeSlot} น.
📝 หมายเหตุ: ${newBooking.notes || "-"}
---------------------------
จองสำเร็จผ่านระบบอัตโนมัติ`;
    
    if (settings.lineNotifyToken) {
      const successNotify = await sendLineNotification(settings.lineNotifyToken, lineMessage);
      if (!successNotify) {
        console.warn("LINE notification failed, but booking was saved successfully.");
      }
    }
    
    res.json({ success: true, booking: newBooking });
  } catch (error) {
    console.error("Booking creation failed:", error);
    res.status(500).json({ error: "เกิดข้อผิดพลาดในการบันทึกการจองคิว: " + (error as Error).message });
  }
});

// 3. ADMIN: Get public + blocked settings
app.get("/api/settings", (req, res) => {
  const settings = getSettings();
  const authHeader = req.headers.authorization;
  const isAdmin = authHeader && authHeader.replace("Bearer ", "").trim() === settings.adminPasswordHash;
  
  res.json({
    hasToken: !!settings.lineNotifyToken,
    blockedSlots: settings.blockedSlots,
    googleFormsMap: settings.googleFormsMap || {},
    googleSheetsMap: settings.googleSheetsMap || {},
    // Provide actual configs only if authenticated
    lineNotifyToken: isAdmin ? settings.lineNotifyToken : "masked-secure-token"
  });
});

// 4. ADMIN: Validate/Login Admin Password
app.post("/api/admin/login", (req, res) => {
  const { password } = req.body;
  const settings = getSettings();
  if (password === settings.adminPasswordHash) {
    res.json({ success: true, token: settings.adminPasswordHash });
  } else {
    res.status(401).json({ error: "รหัสผ่านไม่ถูกต้อง" });
  }
});

// 5. ADMIN: Save Settings (LINE token & Admin password & Google Forms & Google Sheets mapping)
app.post("/api/settings", checkAdminAuth, (req, res) => {
  const { lineNotifyToken, adminPassword, blockedSlots, googleFormsMap, googleSheetsMap } = req.body;
  const currentSettings = getSettings();
  
  if (typeof lineNotifyToken === "string") {
    currentSettings.lineNotifyToken = lineNotifyToken.trim();
  }
  
  if (typeof adminPassword === "string" && adminPassword.trim().length > 0) {
    currentSettings.adminPasswordHash = adminPassword.trim();
  }
  
  if (Array.isArray(blockedSlots)) {
    currentSettings.blockedSlots = blockedSlots;
  }

  if (googleFormsMap && typeof googleFormsMap === "object") {
    currentSettings.googleFormsMap = {
      ...(currentSettings.googleFormsMap || {}),
      ...googleFormsMap
    };
  }

  if (googleSheetsMap && typeof googleSheetsMap === "object") {
    currentSettings.googleSheetsMap = {
      ...(currentSettings.googleSheetsMap || {}),
      ...googleSheetsMap
    };
  }
  
  saveSettings(currentSettings);
  res.json({ 
    success: true, 
    googleFormsMap: currentSettings.googleFormsMap,
    googleSheetsMap: currentSettings.googleSheetsMap || {}
  });
});

// 5.5 ADMIN: Sync Google Form bookings to local database and fire LINE notifications
app.post("/api/admin/sync-form-bookings", checkAdminAuth, async (req, res) => {
  try {
    const { bookings } = req.body;
    if (!Array.isArray(bookings)) {
      res.status(400).json({ error: "รูปแบบข้อมูลไม่ถูกต้อง" });
      return;
    }
    
    const settings = getSettings();
    const currentBookings = getBookings();
    let newCount = 0;
    const addedBookings: Booking[] = [];
    
    for (const item of bookings) {
      const { date, timeSlot, name, company, phone, lineId, email, notes } = item;
      if (!date || !timeSlot || !name || !phone) continue;
      
      // Blocked or already booked?
      const isSlotBlocked = settings.blockedSlots.includes(`${date}_${timeSlot}`);
      const alreadyBooked = currentBookings.some(b => b.date === date && b.timeSlot === timeSlot);
      
      if (!isSlotBlocked && !alreadyBooked) {
        const newBooking: Booking = {
          id: Math.random().toString(36).substring(2, 11),
          date,
          timeSlot,
          name: name.trim(),
          company: company ? company.trim() : undefined,
          phone: phone.trim(),
          lineId: lineId ? lineId.trim() : undefined,
          email: email ? email.trim() : undefined,
          notes: notes ? notes.trim() : undefined,
          createdAt: new Date().toISOString()
        };
        
        currentBookings.push(newBooking);
        addedBookings.push(newBooking);
        newCount++;
        
        // Send notification for each newly synced booking from Google Form!
        const thaiDateStr = formatThaiDate(date);
        const lineMessage = `
📝 จองใหม่จาก Google Form!
---------------------------
👤 ผู้จอง: คุณ ${newBooking.name}
🏢 บริษัท: ${newBooking.company || "ไม่ได้ระบุ"}
📞 เบอร์ติดต่อ: ${newBooking.phone}
💬 LINE ID: ${newBooking.lineId || "ไม่มีข้อมูล"}
📧 อีเมล: ${newBooking.email || "ไม่มีข้อมูล"}
🗓️ วันที่นัดหมาย: ${thaiDateStr}
⏰ เวลานัด: ${newBooking.timeSlot} น.
📝 หมายเหตุ: ${newBooking.notes || "-"}
---------------------------
ซิงก์เข้าระบบอัตโนมัติ`;
        if (settings.lineNotifyToken) {
          await sendLineNotification(settings.lineNotifyToken, lineMessage);
        }
      }
    }
    
    if (newCount > 0) {
      saveBookings(currentBookings);
    }
    
    res.json({ success: true, addedCount: newCount, addedBookings });
  } catch (error) {
    console.error("Failed syncing bookings:", error);
    res.status(500).json({ error: (error as Error).message });
  }
});

// 6. ADMIN: Toggle block / unblock slot directly
app.post("/api/admin/toggle-block-slot", checkAdminAuth, (req, res) => {
  const { date, timeSlot, block } = req.body;
  if (!date || !timeSlot) {
    res.status(400).json({ error: "ข้อมูลช่วงเวลาไม่ครบถ้วน" });
    return;
  }
  
  const settings = getSettings();
  const slotKey = `${date}_${timeSlot}`;
  
  if (block) {
    if (!settings.blockedSlots.includes(slotKey)) {
      settings.blockedSlots.push(slotKey);
    }
  } else {
    settings.blockedSlots = settings.blockedSlots.filter(s => s !== slotKey);
  }
  
  saveSettings(settings);
  res.json({ success: true, blockedSlots: settings.blockedSlots });
});

// 7. PUBLIC/ADMIN: Live test LINE Notify Token connection before saving it!
app.post("/api/test-line", async (req, res) => {
  const { token, message } = req.body;
  
  // Decide which token to use (either custom test token from front setting form or persistent config)
  const settings = getSettings();
  let finalToken = token ? token.trim() : null;
  
  if (!finalToken) {
    // If not supplied, must prove admin credentials to test the persistent token
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.replace("Bearer ", "").trim() === settings.adminPasswordHash) {
      finalToken = settings.lineNotifyToken;
    }
  }
  
  if (!finalToken) {
    res.status(400).json({ error: "กรุณาระบุ LINE Notify Token หรือล็อกอินผู้ดูแลระบบก่อนทำการทดสอบ" });
    return;
  }
  
  const testMessage = message || "🟢 ระบบทดสอบเสร็จสมบูรณ์!\nการเชื่อมต่อกับระบบจองเวลานัดหมายวันศุกร์ทำงานได้สมบูรณ์แบบแล้ว!";
  const successNotification = await sendLineNotification(finalToken, testMessage);
  
  if (successNotification) {
    res.json({ success: true, message: "ส่งข้อความทดสอบไปยัง Line สำเร็จแล้ว!" });
  } else {
    res.status(400).json({ error: "ไม่สามารถส่งการแจ้งเตือนได้ โปรดตรวจสอบว่า Token ถูกต้องและไม่ได้หมดอายุ" });
  }
});

// 8. ADMIN: Delete a booking
app.delete("/api/bookings/:id", checkAdminAuth, (req, res) => {
  const { id } = req.params;
  const currentBookings = getBookings();
  const targetBooking = currentBookings.find(b => b.id === id);
  const updatedBookings = currentBookings.filter(b => b.id !== id);
  
  if (currentBookings.length === updatedBookings.length) {
    res.status(404).json({ error: "ไม่พบรายการจองนี้" });
    return;
  }
  
  saveBookings(updatedBookings);
  
  // Send notification for canceled booking if token exists
  const settings = getSettings();
  if (settings.lineNotifyToken && targetBooking) {
    const thaiDateStr = formatThaiDate(targetBooking.date);
    const cancelMessage = `
❌ ยกเลิกคิวจองนัดหมายแล้ว!
---------------------------
👤 ผู้จองเดิม: คุณ ${targetBooking.name}
🗓️ วันที่จองเดิม: ${thaiDateStr}
⏰ เวลาเดิม: ${targetBooking.timeSlot} น.
---------------------------
รายการจองได้ถูกลบ/ยกเลิกจากระบบแล้ว`;
    sendLineNotification(settings.lineNotifyToken, cancelMessage);
  }
  
  res.json({ success: true });
});

// =========== VITE INTEGRATION FOR ASSETS ===========

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Serve production static assets
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
