import React, { useState, useEffect } from "react";
import { FridayDateInfo, Booking, Settings } from "./types";
import { getUpcomingFridays, formatThaiDateLong } from "./utils";
import BookingForm from "./components/BookingForm";
import { initAuth, googleSignIn, logoutGoogle } from "./lib/googleAuth";
import { createFridayForm, syncGoogleFormResponses } from "./lib/googleFormsService";
import { exportToGoogleSheets } from "./lib/googleSheetsService";
import { syncBookingsToGoogleCalendar } from "./lib/googleCalendarService";
import { 
  Calendar, 
  Clock, 
  Settings as SettingsIcon, 
  Lock, 
  Unlock, 
  Trash2, 
  Check, 
  Smartphone,
  Send,
  LogOut, 
  RefreshCw, 
  AlertTriangle, 
  Activity, 
  Bell, 
  Sliders,
  ChevronRight,
  User,
  ExternalLink,
  FileSpreadsheet
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

export default function App() {
  const [fridays, setFridays] = useState<FridayDateInfo[]>([]);
  const [selectedFriday, setSelectedFriday] = useState<FridayDateInfo | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  
  // App data states
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [systemSettings, setSystemSettings] = useState<{
    hasToken: boolean;
    blockedSlots: string[];
    lineNotifyToken?: string;
    googleFormsMap?: Record<string, string>;
    googleSheetsMap?: Record<string, string>;
  }>({ hasToken: false, blockedSlots: [], googleFormsMap: {}, googleSheetsMap: {} });
  
  const [loading, setLoading] = useState(false);

  // Google Workspace state
  const [googleUser, setGoogleUser] = useState<any | null>(null);
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(null);
  const [googleAuthLoading, setGoogleAuthLoading] = useState(false);
  
  // Forms processing states
  const [formsLoading, setFormsLoading] = useState(false);
  const [formsError, setFormsError] = useState<string | null>(null);
  const [formsSuccess, setFormsSuccess] = useState<string | null>(null);
  
  // Sheets processing states
  const [sheetsLoading, setSheetsLoading] = useState(false);
  const [sheetsError, setSheetsError] = useState<string | null>(null);
  const [sheetsSuccess, setSheetsSuccess] = useState<string | null>(null);
  
  // Calendar processing states
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [calendarSuccess, setCalendarSuccess] = useState<string | null>(null);
  
  // Administrator interface states
  const [adminToken, setAdminToken] = useState<string | null>(() => {
    return localStorage.getItem("admin_session") || null;
  });
  const [adminPasswordInput, setAdminPasswordInput] = useState("");
  const [adminLoginError, setAdminLoginError] = useState<string | null>(null);
  const [adminLoginLoading, setAdminLoginLoading] = useState(false);
  const [showAdminTab, setShowAdminTab] = useState(false);
  
  // Admin edits settings
  const [editLineToken, setEditLineToken] = useState("");
  const [editAdminPassword, setEditAdminPassword] = useState("");
  const [settingsStatusMessage, setSettingsStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [saveSettingsLoading, setSaveSettingsLoading] = useState(false);

  // Line alert test controller
  const [testLineMessage, setTestLineMessage] = useState("");
  const [testLineLoading, setTestLineLoading] = useState(false);
  const [testLineStatus, setTestLineStatus] = useState<{ success: boolean; text: string } | null>(null);

  // Load upcoming fridays
  useEffect(() => {
    const list = getUpcomingFridays(10);
    setFridays(list);
    if (list.length > 0) {
      setSelectedFriday(list[0]);
    }
  }, []);

  // Sync auth state
  useEffect(() => {
    const unsubscribe = initAuth(
      (user, token) => {
        setGoogleUser(user);
        setGoogleAccessToken(token);
      },
      () => {
        setGoogleUser(null);
        setGoogleAccessToken(null);
      }
    );
    return () => unsubscribe();
  }, [adminToken]);

  // Sync data function
  const fetchData = async () => {
    setLoading(true);
    try {
      // 1. Fetch bookings
      const bookingHeaders: HeadersInit = {};
      if (adminToken) {
        bookingHeaders["Authorization"] = `Bearer ${adminToken}`;
      }
      const bookRes = await fetch("/api/bookings", { headers: bookingHeaders });
      if (bookRes.status === 401) {
        // Stale admin token
        setAdminToken(null);
        localStorage.removeItem("admin_session");
      }
      const bookData = await bookRes.json();
      setBookings(Array.isArray(bookData) ? bookData : []);

      // 2. Fetch settings
      const settingsHeaders: HeadersInit = {};
      if (adminToken) {
        settingsHeaders["Authorization"] = `Bearer ${adminToken}`;
      }
      const settingsRes = await fetch("/api/settings", { headers: settingsHeaders });
      const settingsData = await settingsRes.json();
      setSystemSettings(settingsData);
      
      if (settingsData && settingsData.lineNotifyToken && settingsData.lineNotifyToken !== "masked-secure-token") {
        setEditLineToken(settingsData.lineNotifyToken);
      } else {
        setEditLineToken("");
      }
    } catch (e) {
      console.error("Failed syncing reservation list & configurations", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [adminToken]);

  // Handle Admin Log In
  const handleAdminAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminLoginError(null);
    setAdminLoginLoading(true);

    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: adminPasswordInput })
      });

      const resData = await response.json();
      if (!response.ok) {
        throw new Error(resData.error || "รหัสผ่านผู้ดูแลระบบไม่ถูกต้อง");
      }

      setAdminToken(resData.token);
      localStorage.setItem("admin_session", resData.token);
      setAdminPasswordInput("");
    } catch (err: any) {
      setAdminLoginError(err.message || "เกิดข้อผิดพลาดในการตรวจสอบสิทธิ์");
    } finally {
      setAdminLoginLoading(false);
    }
  };

  // Handle Admin Log Out
  const handleAdminLogout = () => {
    setAdminToken(null);
    localStorage.removeItem("admin_session");
    setShowAdminTab(false);
  };

  // Handle deleting a booking (Admin only)
  const handleDeleteBooking = async (id: string) => {
    if (!window.confirm("คุณต้องการจะลบหรือยกเลิกการนัดหมายรายการนี้จริงหรือไม่? ระบบจะส่งฟีดแบ็คข้อความยกเลิกเข้าระบบ LINE Notify ของคุณอัตโนมัติ")) {
      return;
    }
    try {
      const response = await fetch(`/api/bookings/${id}`, {
        method: "DELETE",
        headers: {
          "Authorization": `Bearer ${adminToken}`
        }
      });
      if (response.ok) {
        fetchData();
      } else {
        const d = await response.json();
        alert(d.error || "ไม่สามารถลบรายการจองนัดหมายนี้ได้");
      }
    } catch (e: any) {
      alert("Error: " + e.message);
    }
  };

  // Admin toggling slot block directly
  const handleToggleBlockSlot = async (timeSlot: string) => {
    if (!selectedFriday || !adminToken) return;
    const dateStr = selectedFriday.dateString;
    const isCurrentlyBlocked = systemSettings.blockedSlots.includes(`${dateStr}_${timeSlot}`);
    
    try {
      const response = await fetch("/api/admin/toggle-block-slot", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${adminToken}`
        },
        body: JSON.stringify({
          date: dateStr,
          timeSlot,
          block: !isCurrentlyBlocked
        })
      });

      if (response.ok) {
        const d = await response.json();
        setSystemSettings(prev => ({
          ...prev,
          blockedSlots: d.blockedSlots
        }));
      } else {
        const res = await response.json();
        alert(res.error || "เกิดความผิดพลาดในการสลับสถานะบล็อก");
      }
    } catch (error: any) {
      alert("ข้อผิดพลาดเซิร์ฟเวอร์: " + error.message);
    }
  };

  // Admin submits settings updates
  const handleUpdateSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsStatusMessage(null);
    setSaveSettingsLoading(true);

    try {
      const response = await fetch("/api/settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${adminToken}`
        },
        body: JSON.stringify({
          lineNotifyToken: editLineToken,
          adminPassword: editAdminPassword ? editAdminPassword.trim() : undefined
        })
      });

      if (!response.ok) {
        const r = await response.json();
        throw new Error(r.error || "เกิดข้อผิดพลาดขณะส่งบันทึก");
      }

      setSettingsStatusMessage({
        type: "success",
        text: "อัปเดตระบบการแจ้งเตือนและการตั้งค่าทั้งหมดสำเร็จเรียบร้อยแล้ว!"
      });
      setEditAdminPassword("");
      fetchData();
    } catch (err: any) {
      setSettingsStatusMessage({
        type: "error",
        text: err.message || "เกิดปัญหาในการปรับปรุงระบบข้อมูล"
      });
    } finally {
      setSaveSettingsLoading(false);
    }
  };

  // Admin test line notification connection directly from settings box
  const handleTestLineConnection = async () => {
    if (!editLineToken && !systemSettings.hasToken) {
      setTestLineStatus({ success: false, text: "โปรดป้อน LINE Token สำเร็จเพื่อรับสัญญาณซิงก์" });
      return;
    }
    
    setTestLineLoading(true);
    setTestLineStatus(null);
    
    try {
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (adminToken) {
        headers["Authorization"] = `Bearer ${adminToken}`;
      }

      const response = await fetch("/api/test-line", {
        method: "POST",
        headers,
        body: JSON.stringify({
          token: editLineToken || undefined,
          message: testLineMessage ? `⚠️ ข้อความทดสอบสถานะ:\n${testLineMessage}` : undefined
        })
      });

      const resText = await response.json();

      if (response.ok) {
        setTestLineStatus({ success: true, text: "🟢 ส่งแจ้งเตือนทดสอบตรงเข้าไลน์สตรีมเรียบร้อยแล้ว!" });
        setTestLineMessage("");
      } else {
        throw new Error(resText.error || "การพิสูจน์สัญญาณล้มเหลว");
      }
    } catch (err: any) {
      setTestLineStatus({ success: false, text: err.message || "ล้มเหลวในการส่งข้อความจำลอง" });
    } finally {
      setTestLineLoading(false);
    }
  };

  // Google Workspace Handlers
  const handleGoogleLogin = async () => {
    setGoogleAuthLoading(true);
    setFormsError(null);
    setFormsSuccess(null);
    try {
      const res = await googleSignIn();
      if (res) {
        setGoogleUser(res.user);
        setGoogleAccessToken(res.accessToken);
        setFormsSuccess("เชื่อมต่อบัญชี Google Google Workspace สำเร็จ!");
      }
    } catch (err: any) {
      setFormsError("เชื่อมต่อบัญชี Google ล้มเหลว: " + err.message);
    } finally {
      setGoogleAuthLoading(false);
    }
  };

  const handleGoogleLogout = async () => {
    try {
      await logoutGoogle();
      setGoogleUser(null);
      setGoogleAccessToken(null);
      setFormsSuccess("ยกเลิกการเชื่อมบัญชีสำเร็จ");
    } catch (err: any) {
      setFormsError(err.message);
    }
  };

  const handleCreateGoogleForm = async () => {
    if (!selectedFriday || !googleAccessToken) {
      setFormsError("โปรดเลือกวันศุกร์และเชื่อมต่อบัญชี Google ก่อน");
      return;
    }
    
    setFormsLoading(true);
    setFormsError(null);
    setFormsSuccess(null);
    
    try {
      const dateStr = selectedFriday.dateString;
      // Filter out currently booked or blocked slots
      const availableSlots = slots.filter(time => {
        const booked = bookings.some(b => b.date === dateStr && b.timeSlot === time);
        const blocked = systemSettings.blockedSlots.includes(`${dateStr}_${time}`);
        return !booked && !blocked;
      });
      
      const result = await createFridayForm(
        googleAccessToken,
        selectedFriday.formattedThai,
        availableSlots
      );
      
      const saveRes = await fetch("/api/settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${adminToken}`
        },
        body: JSON.stringify({
          googleFormsMap: { [dateStr]: result.formId }
        })
      });
      
      if (!saveRes.ok) {
        throw new Error("บันทึกการจัดแผนที่รหัส Form บนระบบเซิร์ฟเวอร์สำรองขัดข้อง");
      }
      
      const saveJson = await saveRes.json();
      setSystemSettings(prev => ({
        ...prev,
        googleFormsMap: saveJson.googleFormsMap
      }));
      
      setFormsSuccess(`สร้าง Google Form สำเร็จ! คุณสามารถเปิดหรือคัดลอกลิงก์แบบฟอร์มด้านล่างไปใช้รับการจองได้แล้ว`);
    } catch (err: any) {
      setFormsError(err.message || "เกิดข้อผิดพลาดในการสร้างฟอร์ม");
    } finally {
      setFormsLoading(false);
    }
  };

  const handleSyncGoogleForm = async () => {
    if (!selectedFriday || !googleAccessToken) return;
    const dateStr = selectedFriday.dateString;
    const formId = systemSettings.googleFormsMap?.[dateStr];
    if (!formId) return;
    
    setFormsLoading(true);
    setFormsError(null);
    setFormsSuccess(null);
    
    try {
      const parsedBookings = await syncGoogleFormResponses(
        googleAccessToken,
        formId,
        dateStr
      );
      
      if (parsedBookings.length === 0) {
        setFormsSuccess("ดึงข้อมูลเสร็จสิ้น: ยังไม่มีรายการตอบกลับในแบบฟอร์ม");
        setFormsLoading(false);
        return;
      }
      
      const syncRes = await fetch("/api/admin/sync-form-bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${adminToken}`
        },
        body: JSON.stringify({
          bookings: parsedBookings
        })
      });
      
      const syncJson = await syncRes.json();
      if (!syncRes.ok) {
        throw new Error(syncJson.error || "ระบบนำเข้าข้อมูลฐานนัดจองแบบกลุ่มผิดพลาด");
      }
      
      fetchData();
      setFormsSuccess(`ซิงก์ข้อมูลเสร็จสิ้น! บันทึกและแจ้งเตือนผ่าน LINE สำเร็จลุล่วง ${syncJson.addedCount} รายการนัดหมาย`);
    } catch (err: any) {
      setFormsError(err.message || "เกิดปัญหาในการซิงเกิลอินพุตทางอินเทอร์เน็ต");
    } finally {
      setFormsLoading(false);
    }
  };

  const handleUnlinkForm = async () => {
    if (!selectedFriday || !adminToken) return;
    const dateStr = selectedFriday.dateString;
    const confirmed = window.confirm("คุณต้องการยกเลิกการเชื่อมโยง Google Form จากวันศุกร์นี้ใช่หรือไม่?");
    if (!confirmed) return;
    
    setFormsLoading(true);
    setFormsError(null);
    setFormsSuccess(null);
    
    try {
      const saveRes = await fetch("/api/settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${adminToken}`
        },
        body: JSON.stringify({
          googleFormsMap: { [dateStr]: "" }
        })
      });
      
      if (!saveRes.ok) {
        throw new Error("ปรับปรุงข้อมูลการบันทึกล้มเหลว");
      }
      
      const saveJson = await saveRes.json();
      setSystemSettings(prev => ({
        ...prev,
        googleFormsMap: saveJson.googleFormsMap
      }));
      setFormsSuccess("ยกเลิกการเชื่อมโยงแบบฟอร์มเรียบร้อย");
    } catch (err: any) {
      setFormsError(err.message);
    } finally {
      setFormsLoading(false);
    }
  };

  const handleExportToGoogleSheets = async () => {
    if (!selectedFriday || !googleAccessToken) {
      setSheetsError("โปรดเลือกวันศุกร์และเชื่อมต่อบัญชี Google ก่อน");
      return;
    }
    
    // Group active bookings for selected Friday
    const currentFridayBookings = bookings.filter(b => b.date === selectedFriday.dateString);
    const count = currentFridayBookings.length;
    
    // Request end user confirmation as mandated
    const confirmed = window.confirm(
      `คุณต้องการสร้างตาราง Google Sheet เพื่อสืบค้นและแสดงรายการคิวนัดหมายของวันศุกร์นี้จำนวน ${count} รายการ ใช่หรือไม่?`
    );
    if (!confirmed) return;
    
    setSheetsLoading(true);
    setSheetsError(null);
    setSheetsSuccess(null);
    
    try {
      const dateStr = selectedFriday.dateString;
      
      const result = await exportToGoogleSheets(
        googleAccessToken,
        selectedFriday.formattedThai,
        currentFridayBookings
      );
      
      const saveRes = await fetch("/api/settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${adminToken}`
        },
        body: JSON.stringify({
          googleSheetsMap: { [dateStr]: result.spreadsheetId }
        })
      });
      
      if (!saveRes.ok) {
        throw new Error("บันทึกลิงก์ Google Sheet เข้าสู่ระบบฐานข้อมูลหลักไม่สำเร็จ");
      }
      
      const saveJson = await saveRes.json();
      setSystemSettings(prev => ({
        ...prev,
        googleSheetsMap: saveJson.googleSheetsMap
      }));
      
      setSheetsSuccess(`ส่งออกไปยัง Google Sheets สำเร็จ! ค้นพบและตกแต่งตารางสวยงามแล้ว`);
    } catch (err: any) {
      setSheetsError(err.message || "เกิดข้อผิดพลาดในการสร้างระบบ Google Sheets");
    } finally {
      setSheetsLoading(false);
    }
  };

  const handleUnlinkSheet = async () => {
    if (!selectedFriday || !adminToken) return;
    const dateStr = selectedFriday.dateString;
    const confirmed = window.confirm("คุณต้องการยกเลิกการเชื่อมโยง Google Sheet จากวันศุกร์นี้ใช่หรือไม่?");
    if (!confirmed) return;
    
    setSheetsLoading(true);
    setSheetsError(null);
    setSheetsSuccess(null);
    
    try {
      const saveRes = await fetch("/api/settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${adminToken}`
        },
        body: JSON.stringify({
          googleSheetsMap: { [dateStr]: "" }
        })
      });
      
      if (!saveRes.ok) {
        throw new Error("ปรับปรุงข้อมูลการยกเลิกเชื่อมโยงล้มเหลว");
      }
      
      const saveJson = await saveRes.json();
      setSystemSettings(prev => ({
        ...prev,
        googleSheetsMap: saveJson.googleSheetsMap
      }));
      setSheetsSuccess("ยกเลิกการเชื่อมโยง Google Sheet เรียบร้อย");
    } catch (err: any) {
      setSheetsError(err.message);
    } finally {
      setSheetsLoading(false);
    }
  };

  const handleSyncGoogleCalendar = async () => {
    if (!selectedFriday || !googleAccessToken) {
      setCalendarError("โปรดเลือกวันศุกร์และเชื่อมต่อบัญชี Google ก่อน");
      return;
    }
    
    // Group active bookings for selected Friday
    const currentFridayBookings = bookings.filter(b => b.date === selectedFriday.dateString);
    const count = currentFridayBookings.length;
    
    // Request end user confirmation as mandated
    const confirmed = window.confirm(
      `คุณต้องการนำส่ง/ซิงก์รอบคิวเวลานัดหมายวันศุกร์นี้จำนวน ${count} รายการ ไปยัง Google Calendar ปฏิทินหลักของคุณ ใช่หรือไม่? (ระบบจะหลีกเลี่ยงการสร้างชื่อคิวที่ซ้ำซ้อนกัน)`
    );
    if (!confirmed) return;
    
    setCalendarLoading(true);
    setCalendarError(null);
    setCalendarSuccess(null);
    
    try {
      const result = await syncBookingsToGoogleCalendar(
        googleAccessToken,
        selectedFriday.dateString,
        currentFridayBookings
      );
      
      setCalendarSuccess(`ซิงก์ปฏิทินสำเร็จ! (สร้างปฏิทินใหม่ ${result.addedCount} คิว, อัปเดต ${result.updatedCount} คิว) บนปฏิทิน: "${result.calendarName}"`);
    } catch (err: any) {
      setCalendarError(err.message || "เกิดข้อผิดพลาดขณะทำงานซิงก์ Google Calendar");
    } finally {
      setCalendarLoading(false);
    }
  };

  // Render variables helper
  const slots = [
    "13:00", "13:15", "13:30", "13:45",
    "14:00", "14:15", "14:30", "14:45",
    "15:00", "15:15", "15:30", "15:45",
    "16:00", "16:15", "16:30", "16:45"
  ];

  const getSlotState = (time: string) => {
    if (!selectedFriday) return { isBooked: false, isBlocked: false, booking: undefined };
    const dateStr = selectedFriday.dateString;
    const booking = bookings.find(b => b.date === dateStr && b.timeSlot === time);
    const isBlocked = systemSettings.blockedSlots.includes(`${dateStr}_${time}`);
    
    return {
      isBooked: !!booking,
      isBlocked,
      booking
    };
  };

  const getBookedCountForSelectedDay = () => {
    if (!selectedFriday) return 0;
    return bookings.filter(b => b.date === selectedFriday.dateString).length;
  };

  const totalSlotsCount = slots.length;

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 flex flex-col justify-between p-4 sm:p-8" id="geo-styled-container">
      
      {/* Header View Area */}
      <header className="flex flex-col md:flex-row justify-between items-start md:items-end border-b-2 border-slate-900 pb-6 mb-8 gap-4" id="geo-app-header">
        <div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight uppercase leading-none text-slate-900">
            ระบบจองคิวนัดหมายวันศุกร์
          </h1>
          <p className="mt-2 text-slate-500 font-bold uppercase tracking-wider text-xs">
            EXCLUSIVE WEEKLY WINDOW: FRIDAYS ONLY (13:00 — 17:00) • 15 MIN INTERVALS
          </p>
        </div>
        
        <div className="flex flex-col items-start md:items-end w-full md:w-auto">
          <div className="flex items-center space-x-2.5 mb-2 bg-white border border-slate-200 px-3 py-1.5 shadow-xs">
            <div className={`h-2.5 w-2.5 rounded-full ${systemSettings.hasToken ? "bg-green-500 animate-pulse" : "bg-amber-400 animate-bounce"}`}></div>
            <span className="text-[10px] uppercase font-black tracking-widest text-slate-500">
              {systemSettings.hasToken ? "LINE NOTIFY: Connected" : "LINE NOTIFY: Configuration Needed"}
            </span>
          </div>
          <div className="text-normal sm:text-xl font-mono font-bold text-slate-700 bg-slate-100 px-3 py-1 border border-slate-300">
            {new Date().toLocaleDateString("th-TH", { year: "numeric", month: "long", day: "numeric" })}
          </div>
        </div>
      </header>

      {/* Date Option Stream Column (Dynamic Carousel) */}
      <div className="mb-6" id="date-selection-container">
        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 block mb-3">
          Select Friday Appointment Date (กรุณาเลือกวันศุกร์ที่ต้องการจองคิว)
        </label>
        
        <div className="grid grid-cols-2 sm:grid-cols-5 md:grid-cols-10 gap-2">
          {fridays.map((fri) => {
            const isTodayChosen = selectedFriday?.dateString === fri.dateString;
            const dayBookings = bookings.filter(b => b.date === fri.dateString).length;
            const dayBlocked = slots.filter(s => systemSettings.blockedSlots.includes(`${fri.dateString}_${s}`)).length;
            const isFullyBooked = dayBookings + dayBlocked === totalSlotsCount;

            return (
              <button
                key={fri.dateString}
                onClick={() => {
                  setSelectedFriday(fri);
                  setSelectedSlot(null); // Clear selected slot when date changes
                }}
                className={`border-2 border-slate-900 p-2 text-left flex flex-col justify-between transition-all min-h-[75px] cursor-pointer ${
                  isTodayChosen 
                    ? "bg-indigo-600 text-white shadow-sm ring-1 ring-slate-900" 
                    : isFullyBooked
                    ? "bg-slate-200 text-slate-400 opacity-60 hover:bg-slate-300"
                    : "bg-white text-slate-800 hover:bg-slate-100"
                }`}
              >
                <span className="text-xl font-mono font-black">{fri.day}</span>
                <span className="text-[9px] uppercase font-bold tracking-tight opacity-90 truncate">
                  {new Date(fri.dateString).toLocaleString("en-US", { month: "short" }).toUpperCase()} '{String(fri.year + 543).slice(-2)}
                </span>
                
                <span className="text-[8px] mt-1 block font-mono font-black">
                  {isFullyBooked ? "FULL" : `${dayBookings} BOOKED`}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Container Layout */}
      <main className="grid grid-cols-1 md:grid-cols-12 gap-6 flex-grow" id="geo-app-main">
        
        {/* Left Side: 4x4 Grid Board or Schedule Loader Slot Room */}
        <section className="col-span-12 md:col-span-8 flex flex-col justify-between">
          <div className="mb-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
            <h2 className="text-xs font-black uppercase tracking-widest text-slate-500">
              {selectedFriday ? `ตารางช่วงเวลานัดหมาย : ${formatThaiDateLong(selectedFriday.dateString)}` : "กำลังโหลดตารางเวลานัดหมาย..."}
            </h2>
            
            {/* Legend indicators */}
            <div className="flex flex-wrap gap-3 text-[10px] font-black uppercase tracking-wider text-slate-500">
              <span className="flex items-center"><span className="h-3.5 w-3.5 bg-white border-2 border-slate-900 mr-1.5 inline-block"></span> Available (ว่าง)</span>
              <span className="flex items-center"><span className="h-3.5 w-3.5 bg-slate-900 mr-1.5 inline-block"></span> Reserved (จองแล้ว)</span>
              <span className="flex items-center"><span className="h-3.5 w-3.5 bg-red-100 border-2 border-red-400 text-red-700 mr-1.5 inline-block"></span> Blocked (ปิดบริการ)</span>
            </div>
          </div>

          {/* Time Slots Grid Board */}
          {selectedFriday && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-grow" id="slots-geometric-grid">
              {slots.map((time) => {
                const { isBooked, isBlocked, booking } = getSlotState(time);
                const isSelected = selectedSlot === time;
                
                // Set custom layout styling depending on slot state
                let cardStyles = "border-2 border-slate-900 bg-white p-4 flex flex-col justify-between hover:bg-slate-100 transition-colors cursor-pointer";
                let badgeLabel = <span className="text-[10px] font-black uppercase text-slate-400">Available 1/1</span>;
                let description = <span></span>;

                if (isSelected) {
                  cardStyles = "border-2 border-slate-900 bg-indigo-500 p-4 flex flex-col justify-between border-l-8 border-l-amber-400 text-white font-bold transition-all transform scale-[1.01]";
                  badgeLabel = <span className="text-[10px] font-black uppercase text-amber-300">Selected (กำลังดำเนินการ)</span>;
                } else if (isBlocked) {
                  cardStyles = "border-2 border-slate-900 bg-red-50 border-red-900 p-4 flex flex-col justify-between text-red-900 cursor-not-allowed text-opacity-80";
                  badgeLabel = <span className="text-[10px] font-black uppercase text-red-600 tracking-wider">🚫 Closed Block</span>;
                  description = <span className="text-[9px] uppercase tracking-tight text-red-500">ผู้ดูแลระบบปิดงดรับจอง</span>;
                } else if (isBooked) {
                  cardStyles = "border-2 border-slate-900 bg-slate-950 text-white p-4 flex flex-col justify-between opacity-95";
                  badgeLabel = <span className="text-[10px] font-black uppercase text-indigo-300 tracking-wider">🔒 Reserved • 1/1</span>;
                  // If admin is signed in, display private info in slots
                  description = (
                    <span className="text-[10px] font-bold block pt-1 border-t border-slate-800 text-slate-300 truncate font-sans">
                      {adminToken && booking ? `👤 คุณ: ${booking.name}` : "ไม่สามารถระบุซ้ำได้"}
                    </span>
                  );
                }

                return (
                  <button
                    key={time}
                    disabled={(!adminToken && (isBooked || isBlocked))}
                    onClick={() => {
                      if (adminToken) {
                        // Admin mode: Clicking switches configuration, allows togglers or booking form
                        // Let admin block/unblock, but also select slot for booking if they want of behalf of someone.
                        // Let's pop prompt options: Block/Unblock, or select slot helper.
                        const choice = window.confirm(`คุณต้องการเลือกสถานะช่วงเวลา นัดหมาย ${time} น. ใช่หรือไม่?\n\n- กด OK เพื่อสลับสถานะ (บล็อก / เปิดบริการ) ชั่วคราวในช่วงเวลาคิวนี้\n- กด Cancel เพื่อสลับเลือกกรอกข้อมูลจองประวัติแทนผู้โดยสาร`);
                        if (choice) {
                          handleToggleBlockSlot(time);
                        } else {
                          setSelectedSlot(isSelected ? null : time);
                        }
                      } else {
                        // Public mode: Select/Deselect
                        setSelectedSlot(isSelected ? null : time);
                      }
                    }}
                    className={`${cardStyles} min-h-[90px] text-left relative focus:outline-none`}
                    title={adminToken ? "คลิกเพื่อจำลองบล็อกคิว หรือจัดการเบื้องลึก" : "คลิกเพื่อเลือกจองเวลา"}
                  >
                    <div className="flex justify-between items-start w-full">
                      <span className="text-2xl font-mono font-bold">{time} น.</span>
                      {isBlocked && adminToken && (
                        <span className="text-[9px] font-bold bg-amber-400 text-slate-900 px-1">BLOCKED</span>
                      )}
                    </div>
                    <div>
                      {badgeLabel}
                      {description}
                    </div>
                    {/* Tiny Admin indicator helper */}
                    {adminToken && (
                      <div className="absolute top-1 right-1 flex items-center gap-1">
                        <span className="text-[8px] bg-indigo-100 text-indigo-800 px-1 font-mono uppercase tracking-tighter">ADMIN APIS</span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Quick Stats Grid Informative Banner */}
          <div className="mt-4 border-2 border-slate-900 bg-white p-4 justify-between items-center hidden sm:flex">
            <div className="flex items-center gap-3">
              <span className="text-xl">📊</span>
              <div>
                <span className="text-[10px] font-black uppercase text-slate-400 block tracking-wider font-mono">Friday Capacity Status</span>
                <span className="text-xs font-bold font-sans">
                  จองนัดแล้ว {getBookedCountForSelectedDay()} คิว / ว่าง {totalSlotsCount - getBookedCountForSelectedDay() - slots.filter(s => systemSettings.blockedSlots.includes(`${selectedFriday?.dateString}_${s}`)).length} คิว
                </span>
              </div>
            </div>
            
            <button
              onClick={fetchData}
              className="px-3 py-1.5 border border-slate-900 hover:bg-slate-50 transition active:scale-95 text-[10px] font-bold uppercase tracking-widest inline-flex items-center gap-1 cursor-pointer font-sans"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
              <span>ดึงข้อมูลล่าสุด (Sync Board)</span>
            </button>
          </div>
        </section>

        {/* Right Side: Appointment booking entry OR general administrator system configurations */}
        <aside className="col-span-12 md:col-span-4 flex flex-col space-y-6">
          <AnimatePresence mode="wait">
            {selectedSlot && selectedFriday ? (
              // If slot selection is active, show the dynamic form component
              <BookingForm 
                key={`form-${selectedFriday.dateString}-${selectedSlot}`}
                dateInfo={selectedFriday}
                timeSlot={selectedSlot}
                onBack={() => setSelectedSlot(null)}
                onSuccess={() => {
                  setSelectedSlot(null);
                  fetchData();
                }}
              />
            ) : (
              // Standard System Logger Info & Configuration Portal
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-col space-y-6"
                key="details-log-tab"
              >
                
                {/* Admin Quick Panel View */}
                {adminToken ? (
                  // Admin Logged in Module
                  <div className="bg-white border-2 border-slate-900 p-6 flex flex-col space-y-5" id="admin-active-station shadow-xs">
                    <div className="flex justify-between items-center border-b border-slate-200 pb-3">
                      <div>
                        <h3 className="text-sm font-black uppercase tracking-widest text-slate-800 flex items-center">
                          <Sliders className="w-4 h-4 text-indigo-600 mr-2" />
                          <span>Admin Control Center</span>
                        </h3>
                        <p className="text-[9px] uppercase font-bold text-slate-400 mt-1">เจ้าหน้าที่ดูแลระบบ / การจองทั้งหมด</p>
                      </div>
                      <button
                        onClick={handleAdminLogout}
                        className="text-[10px] uppercase font-black text-red-600 bg-red-50 hover:bg-red-100 p-1.5 border border-red-300 flex items-center gap-1 cursor-pointer"
                        title="ออกจากระบบผู้ดูแล"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>LOGOUT</span>
                      </button>
                    </div>

                    {/* View Options */}
                    <div className="flex border-b border-slate-900">
                      <button 
                        onClick={() => setShowAdminTab(false)}
                        className={`flex-1 py-1.5 text-center text-xs font-bold uppercase tracking-widest border-r border-slate-900 cursor-pointer ${!showAdminTab ? "bg-slate-900 text-white" : "hover:bg-slate-50 text-slate-600"}`}
                      >
                        รายการจองคิว ({bookings.length})
                      </button>
                      <button 
                        onClick={() => setShowAdminTab(true)}
                        className={`flex-1 py-1.5 text-center text-xs font-bold uppercase tracking-widest cursor-pointer ${showAdminTab ? "bg-slate-900 text-white" : "hover:bg-slate-50 text-slate-600"}`}
                      >
                        ตั้งค่าระบบแอป
                      </button>
                    </div>

                    {!showAdminTab ? (
                      // Tab 1: Bookings management
                      <div className="space-y-3 max-h-[450px] overflow-y-auto pr-1">
                        <div className="flex justify-between items-center">
                          <span className="text-[10px] uppercase font-black text-slate-400">คิวทั้งหมดในระบบ (ทุกสัปดาห์)</span>
                          <button 
                            onClick={fetchData}
                            className="text-[9px] text-indigo-600 font-bold uppercase underline pointer-events-auto"
                          >
                            รีเฟรชคิว
                          </button>
                        </div>
                        
                        {bookings.length === 0 ? (
                          <div className="text-center py-8 bg-slate-50 border border-slate-200">
                            <p className="text-xs text-slate-400 font-bold uppercase font-sans">ยังไม่มีผู้ทำการจองคิว</p>
                          </div>
                        ) : (
                          bookings.map((booking) => {
                            const isSpecificFriday = selectedFriday ? booking.date === selectedFriday.dateString : false;
                            
                            return (
                              <div 
                                key={booking.id} 
                                className={`p-3.5 border border-slate-900 bg-white flex flex-col justify-between space-y-2 text-xs text-slate-800 ${isSpecificFriday ? "bg-indigo-50 border-indigo-400 shadow-xs" : ""}`}
                              >
                                <div className="flex justify-between items-start">
                                  <div>
                                    <span className="font-mono text-[9px] bg-slate-900 text-slate-100 px-1 inline-block uppercase mr-1">
                                      {booking.timeSlot} น.
                                    </span>
                                    <span className="text-[10px] uppercase font-black tracking-tight text-slate-500 font-mono">
                                      {booking.date}
                                    </span>
                                  </div>
                                  <button
                                    onClick={() => handleDeleteBooking(booking.id)}
                                    className="text-red-600 hover:text-red-800 hover:bg-red-50 p-1 border border-slate-200 shrink-0 cursor-pointer"
                                    title="ลบหรือยกเลิกการนัดหมาย"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                <div className="space-y-1 mt-1 border-t border-slate-100 pt-1 text-[11px]">
                                  <p className="font-sans font-bold text-slate-900">
                                    👤 ผู้จอง: คุณ {booking.name} {booking.company ? `(${booking.company})` : ""}
                                  </p>
                                  <p className="font-mono text-slate-600 flex items-center gap-1">
                                    <Smartphone className="w-3.5 h-3.5 text-slate-400" />
                                    <span>{booking.phone}</span>
                                  </p>
                                  {booking.lineId && (
                                    <p className="text-slate-500">
                                      <span className="font-bold text-emerald-600">LINE:</span> {booking.lineId}
                                    </p>
                                  )}
                                  {booking.email && (
                                    <p className="text-slate-500 truncate" title={booking.email}>
                                      <span className="font-bold">EMAIL:</span> {booking.email}
                                    </p>
                                  )}
                                  {booking.notes && (
                                    <p className="text-slate-500 italic bg-slate-50 p-1.5 border border-slate-200 mt-1 rounded-xs">
                                      📝 "{booking.notes}"
                                    </p>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    ) : (
                      // Tab 2: General settings inside admin credentials
                      <div className="space-y-4">
                        <form onSubmit={handleUpdateSettings} className="space-y-4">
                          <div>
                            <label className="text-[10px] uppercase font-black tracking-widest text-slate-500 block mb-1">
                              LINE Notify Secure Token
                            </label>
                            <input
                              type="password"
                              value={editLineToken}
                              onChange={(e) => setEditLineToken(e.target.value)}
                              placeholder="กรณีอัปเดต / ป้อน Token แทนของปัจจุบัน"
                              className="w-full bg-slate-50 border-2 border-slate-900 px-3 py-1.5 text-xs focus:outline-none focus:bg-white text-slate-900 placeholder:text-slate-400 rounded-none"
                            />
                            <p className="text-[9px] text-slate-400 mt-1 italic uppercase leading-none">
                              สำหรับส่งข้อความด่วนพร้อมเสียงแจ้งเตือนอัตโนมัติเมื่อมีรายการนัด
                            </p>
                          </div>

                          <div>
                            <label className="text-[10px] uppercase font-black tracking-widest text-slate-500 block mb-1">
                              New Admin Password (เปลี่ยนรหัสผ่าน)
                            </label>
                            <input
                              type="password"
                              value={editAdminPassword}
                              onChange={(e) => setEditAdminPassword(e.target.value)}
                              placeholder="เว้นว่างไว้หากไม่ต้องการเปลี่ยนแปลงรหัสผ่าน"
                              className="w-full bg-slate-50 border-2 border-slate-900 px-3 py-1.5 text-xs focus:outline-none focus:bg-white text-slate-900 placeholder:text-slate-400 rounded-none"
                            />
                          </div>

                          {settingsStatusMessage && (
                            <div className={`p-2.5 text-xs font-bold leading-relaxed border ${
                              settingsStatusMessage.type === "success" 
                                ? "bg-emerald-50 border-emerald-500 text-emerald-800" 
                                : "bg-red-50 border-red-500 text-red-800"
                            }`}>
                              {settingsStatusMessage.text}
                            </div>
                          )}

                          <button
                            type="submit"
                            disabled={saveSettingsLoading}
                            className={`w-full bg-indigo-600 text-white font-black py-2.5 text-xs uppercase tracking-widest border border-slate-900 hover:bg-indigo-700 transition ${
                              saveSettingsLoading ? "opacity-60 cursor-not-allowed" : ""
                            }`}
                          >
                            {saveSettingsLoading ? "บันทึกการเปลี่ยนแปลงอยู่..." : "Save Settings CONFIG"}
                          </button>
                        </form>

                        {/* Direct LINE Notification Connection Sync Tester */}
                        <div className="border-t border-slate-200 pt-4 space-y-3">
                          <div className="flex justify-between items-center">
                            <span className="text-[10px] uppercase font-black text-rose-500 tracking-wider">Line Notify Tester</span>
                            <span className="text-[8px] bg-slate-100 border border-slate-200 px-1 font-mono">SANDBOX</span>
                          </div>
                          
                          <p className="text-[9px] text-slate-400 uppercase leading-normal">
                            กรอกข้อความจำลองและทดลองส่งเพื่อยืนยันว่าการทำงานของคุณได้รับการอนุมัติกับ API สมบูรณ์
                          </p>
                          
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={testLineMessage}
                              onChange={(e) => setTestLineMessage(e.target.value)}
                              placeholder="ป้อนข้อความจำลองเพื่อทดสอบ..."
                              className="flex-grow bg-slate-50 border border-slate-900 p-2 text-xs focus:outline-none placeholder:text-slate-400"
                            />
                            <button
                              type="button"
                              onClick={handleTestLineConnection}
                              disabled={testLineLoading}
                              className="bg-slate-900 text-white hover:bg-slate-800 p-2 border border-slate-900 transition-colors flex items-center justify-center cursor-pointer"
                              title="ทดลองส่งสัญญาณ"
                            >
                              {testLineLoading ? (
                                <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                </svg>
                              ) : (
                                <Send className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>

                          {testLineStatus && (
                            <div className={`p-2 text-[10px] font-bold leading-normal border ${
                              testLineStatus.success 
                                ? "bg-emerald-50 border-emerald-400 text-emerald-800" 
                                : "bg-rose-50 border-rose-400 text-rose-800"
                            }`}>
                              {testLineStatus.text}
                            </div>
                          )}
                        </div>

                        {/* Google Forms Connection Panel */}
                        <div className="border-t-2 border-slate-900 pt-5 mt-5 space-y-4">
                          <div className="flex justify-between items-center">
                            <span className="text-xs font-black uppercase text-indigo-600 tracking-wider flex items-center gap-1.5">
                              <ExternalLink className="w-4 h-4 text-indigo-600" />
                              <span>Google Forms Automation</span>
                            </span>
                            <span className="text-[8px] bg-indigo-100 text-indigo-800 border border-indigo-200 px-1 font-mono uppercase font-black">Workspace Sync</span>
                          </div>

                          {!googleUser ? (
                            <div className="bg-slate-50 border border-slate-200 p-4 space-y-3">
                              <p className="text-[10px] text-slate-500 uppercase leading-relaxed font-bold">
                                เปิดฟังก์ชันสร้างคิวและดึงประวัติการจองจากแบบฟอร์ม Google Form โดยอัตโนมัติ (เชื่อมโยงเข้ากับบัญชีของคุณ)
                              </p>
                              
                              <button
                                type="button"
                                onClick={handleGoogleLogin}
                                disabled={googleAuthLoading}
                                className="gsi-material-button w-full cursor-pointer hover:bg-slate-50 border border-slate-300 rounded px-3 py-2 flex items-center justify-center space-x-2 bg-white text-xs font-bold transition-colors shadow-xs"
                                style={{
                                  color: "#1f1f1f",
                                  fontFamily: "Inter, sans-serif",
                                  height: "40px",
                                }}
                              >
                                <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: "block", width: "18px", height: "18px" }}>
                                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                                </svg>
                                <span>เชื่อมต่อด้วยบัญชี Google Workspace</span>
                              </button>
                            </div>
                          ) : (
                            // Logged in Workspace Actions
                            <div className="bg-indigo-50 border border-indigo-200 p-4 space-y-4">
                              <div className="flex justify-between items-center border-b border-indigo-100 pb-2">
                                <div className="flex items-center space-x-2">
                                  {googleUser.photoURL ? (
                                    <img src={googleUser.photoURL} alt="Avatar" referrerPolicy="no-referrer" className="w-6 h-6 rounded-full" />
                                  ) : (
                                    <span className="w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center text-xs font-bold font-sans">
                                      {googleUser.displayName?.slice(0, 1) || "G"}
                                    </span>
                                  )}
                                  <div>
                                    <p className="text-[10px] font-black uppercase text-indigo-950 font-sans leading-none">{googleUser.displayName || "Google Account"}</p>
                                    <p className="text-[9px] text-indigo-700 font-mono mt-0.5 leading-none">{googleUser.email}</p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={handleGoogleLogout}
                                  className="text-[8px] tracking-widest bg-red-50 text-red-600 border border-red-300 font-bold px-1.5 py-0.5 uppercase cursor-pointer"
                                >
                                  DISCONNECT
                                </button>
                              </div>

                              {/* Form Details depending on Selected Friday */}
                              {selectedFriday && (
                                <div className="space-y-3">
                                  <span className="text-[9.5px] font-black uppercase tracking-wider text-indigo-900 block font-mono">
                                    🔴 ACTIVE TARGET: {selectedFriday.dateString}
                                  </span>

                                  {systemSettings.googleFormsMap?.[selectedFriday.dateString] ? (
                                    // Form exists for this date
                                    <div className="space-y-3 bg-white p-3 border border-indigo-200">
                                      <div>
                                        <p className="text-[10px] uppercase font-black text-slate-400">Linked Form ID</p>
                                        <code className="text-[9px] font-mono text-indigo-700 bg-indigo-50 px-1 border border-indigo-100 font-bold break-all block py-1 mt-1 leading-normal">
                                          {systemSettings.googleFormsMap[selectedFriday.dateString]}
                                        </code>
                                      </div>

                                      <div className="flex gap-1.5 pt-1">
                                        <a
                                          href={`https://docs.google.com/forms/d/${systemSettings.googleFormsMap[selectedFriday.dateString]}/viewform`}
                                          target="_blank"
                                          referrerPolicy="no-referrer"
                                          className="flex-1 bg-slate-900 text-white font-bold py-1.5 text-[10px] uppercase tracking-wide border border-slate-900 hover:bg-slate-800 text-center flex items-center justify-center gap-1 cursor-pointer"
                                        >
                                          <ExternalLink className="w-3 h-3" />
                                          <span>ดูฟอร์ม</span>
                                        </a>

                                        <button
                                          type="button"
                                          onClick={handleSyncGoogleForm}
                                          disabled={formsLoading}
                                          className="flex-1 bg-indigo-600 text-white font-bold py-1.5 text-[10px] uppercase tracking-wide border border-indigo-800 hover:bg-indigo-700 flex items-center justify-center gap-1 cursor-pointer"
                                        >
                                          <RefreshCw className={`w-3 h-3 ${formsLoading ? "animate-spin" : ""}`} />
                                          <span>ดึงคำจอง</span>
                                        </button>

                                        <button
                                          type="button"
                                          onClick={handleUnlinkForm}
                                          disabled={formsLoading}
                                          className="bg-red-50 text-red-600 border border-red-300 font-bold px-2 py-1.5 text-[10px] hover:bg-red-100 cursor-pointer"
                                          title="ยกเลิกเชื่อมโยง"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    // No Link for this Friday date
                                    <div className="text-center bg-indigo-100/40 border border-dashed border-indigo-300 py-5 px-3 space-y-2.5">
                                      <p className="text-[10px] font-bold text-indigo-950 uppercase leading-snug">
                                        ยังไม่ได้ตั้งหรือสร้างแบบฟอร์มรับจองของวันศุกร์นี้
                                      </p>
                                      <button
                                        type="button"
                                        onClick={handleCreateGoogleForm}
                                        disabled={formsLoading}
                                        className="bg-indigo-600 text-white font-black py-2 px-3 border border-indigo-800 hover:bg-indigo-700 transition text-[10px] uppercase tracking-widest w-full cursor-pointer flex items-center justify-center space-x-1.5"
                                      >
                                        {formsLoading ? (
                                          <svg className="animate-spin h-3 w-3 text-white" fill="none" viewBox="0 0 24 24">
                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                          </svg>
                                        ) : (
                                          <span>✨ สั่งสร้างคิวแบบฟอร์ม Auto-Form</span>
                                        )}
                                      </button>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          {formsError && (
                            <div className="p-2 text-[10px] font-bold leading-normal border bg-rose-50 border-rose-400 text-rose-800 uppercase">
                              ⚠️ {formsError}
                            </div>
                          )}

                          {formsSuccess && (
                            <div className="p-2.5 text-[10px] font-bold leading-relaxed border bg-indigo-900 border-indigo-950 text-indigo-50">
                              🎉 {formsSuccess}
                            </div>
                          )}
                        </div>

                        {/* Google Sheets Connection Panel */}
                        <div className="border-t-2 border-slate-900 pt-5 mt-5 space-y-4">
                          <div className="flex justify-between items-center">
                            <span className="text-xs font-black uppercase text-emerald-600 tracking-wider flex items-center gap-1.5 font-sans">
                              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                              <span>Google Sheets Exportation</span>
                            </span>
                            <span className="text-[8px] bg-emerald-100 text-emerald-800 border border-emerald-200 px-1 font-mono uppercase font-black">Workspace Tables</span>
                          </div>

                          {!googleUser ? (
                            <div className="bg-slate-50 border border-slate-200 p-4 space-y-3">
                              <p className="text-[10px] text-slate-500 uppercase leading-relaxed font-bold">
                                เปิดฟังก์ชันสร้างเอกสารรายงานและจดบันทึกรายชื่อคิวการส่งเข้า Google Sheets สะดวกสบายในการจัดทำและนำส่งรายงาน
                              </p>
                              
                              <button
                                type="button"
                                onClick={handleGoogleLogin}
                                disabled={googleAuthLoading}
                                className="gsi-material-button w-full cursor-pointer hover:bg-slate-50 border border-slate-300 rounded px-3 py-2 flex items-center justify-center space-x-2 bg-white text-xs font-bold transition-colors shadow-xs"
                                style={{
                                  color: "#1f1f1f",
                                  fontFamily: "Inter, sans-serif",
                                  height: "40px",
                                }}
                              >
                                <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: "block", width: "18px", height: "18px" }}>
                                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                                </svg>
                                <span>เชื่อมต่อด้วยบัญชี Google Workspace</span>
                              </button>
                            </div>
                          ) : (
                            // Logged in Workspace Actions
                            <div className="bg-emerald-50 border border-emerald-200 p-4 space-y-4">
                              {/* Selected Friday Sheet Details */}
                              {selectedFriday && (
                                <div className="space-y-3">
                                  <span className="text-[9.5px] font-black uppercase tracking-wider text-emerald-900 block font-mono">
                                    🔴 ACTIVE TARGET: {selectedFriday.dateString}
                                  </span>

                                  {systemSettings.googleSheetsMap?.[selectedFriday.dateString] ? (
                                    // Spreadsheet link exists
                                    <div className="space-y-3 bg-white p-3 border border-emerald-200">
                                      <div>
                                        <p className="text-[10px] uppercase font-black text-slate-400">Linked Spreadsheet ID</p>
                                        <code className="text-[9px] font-mono text-emerald-700 bg-emerald-50 px-1 border border-emerald-100 font-bold break-all block py-1 mt-1 leading-normal">
                                          {systemSettings.googleSheetsMap[selectedFriday.dateString]}
                                        </code>
                                      </div>

                                      <div className="flex gap-1.5 pt-1">
                                        <a
                                          href={`https://docs.google.com/spreadsheets/d/${systemSettings.googleSheetsMap[selectedFriday.dateString]}`}
                                          target="_blank"
                                          referrerPolicy="no-referrer"
                                          className="flex-1 bg-slate-900 text-white font-bold py-1.5 text-[10px] uppercase tracking-wide border border-slate-900 hover:bg-slate-800 text-center flex items-center justify-center gap-1 cursor-pointer"
                                        >
                                          <ExternalLink className="w-3 h-3" />
                                          <span>เปิดแผ่นงาน</span>
                                        </a>

                                        <button
                                          type="button"
                                          onClick={handleExportToGoogleSheets}
                                          disabled={sheetsLoading}
                                          className="flex-grow flex-[1.5] bg-emerald-600 text-white font-bold py-1.5 text-[10px] uppercase tracking-wide border border-emerald-800 hover:bg-emerald-700 flex items-center justify-center gap-1 cursor-pointer"
                                        >
                                          <RefreshCw className={`w-3 h-3 ${sheetsLoading ? "animate-spin" : ""}`} />
                                          <span>เขียนทับ/อัปเดต</span>
                                        </button>

                                        <button
                                          type="button"
                                          onClick={handleUnlinkSheet}
                                          disabled={sheetsLoading}
                                          className="bg-red-50 text-red-600 border border-red-300 font-bold px-2 py-1.5 text-[10px] hover:bg-red-100 cursor-pointer"
                                          title="ยกเลิกเชื่อมโยงแผ่นงาน"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    // Spreadsheet does not exist
                                    <div className="text-center bg-emerald-100/40 border border-dashed border-emerald-300 py-5 px-3 space-y-2.5">
                                      <p className="text-[10px] font-bold text-emerald-950 uppercase leading-snug">
                                        มีคิวนัดหมาย {bookings.filter(b => b.date === selectedFriday.dateString).length} รายการที่พร้อมส่งออก
                                      </p>
                                      <button
                                        type="button"
                                        onClick={handleExportToGoogleSheets}
                                        disabled={sheetsLoading}
                                        className="bg-emerald-600 text-white font-black py-2 px-3 border border-emerald-800 hover:bg-emerald-700 transition text-[10px] uppercase tracking-widest w-full cursor-pointer flex items-center justify-center space-x-1.5"
                                      >
                                        {sheetsLoading ? (
                                          <svg className="animate-spin h-3 w-3 text-white" fill="none" viewBox="0 0 24 24">
                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                          </svg>
                                        ) : (
                                          <span>📊 ส่งออกคิวนัดหมายไป Google Sheets</span>
                                        )}
                                      </button>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          {sheetsError && (
                            <div className="p-2 text-[10px] font-bold leading-normal border bg-rose-50 border-rose-400 text-rose-800 uppercase">
                              ⚠️ {sheetsError}
                            </div>
                          )}

                          {sheetsSuccess && (
                            <div className="p-2.5 text-[10px] font-bold leading-relaxed border bg-emerald-900 border-emerald-950 text-emerald-50">
                              🎉 {sheetsSuccess}
                            </div>
                          )}
                        </div>

                        {/* Google Calendar Connection Panel */}
                        <div className="border-t-2 border-slate-900 pt-5 mt-5 space-y-4">
                          <div className="flex justify-between items-center">
                            <span className="text-xs font-black uppercase text-blue-600 tracking-wider flex items-center gap-1.5 font-sans">
                              <Calendar className="w-4 h-4 text-blue-600" />
                              <span>Google Calendar Scheduling</span>
                            </span>
                            <span className="text-[8px] bg-blue-100 text-blue-800 border border-blue-200 px-1 font-mono uppercase font-black font-sans">Workspace Calendar</span>
                          </div>

                          {!googleUser ? (
                            <div className="bg-slate-50 border border-slate-200 p-4 space-y-3">
                              <p className="text-[10px] text-slate-500 uppercase leading-relaxed font-bold font-sans">
                                เปิดฟังก์ชันโอนย้ายนัดหมายและเชิญร่วมเข้าห้องประชุมปฏิทิน Google Calendar อัตโนมัติ สะดวกต่อแผนงานและการแจ้งเตือนบนอุปกรณ์เคลื่อนที่
                              </p>
                              
                              <button
                                type="button"
                                onClick={handleGoogleLogin}
                                disabled={googleAuthLoading}
                                className="gsi-material-button w-full cursor-pointer hover:bg-slate-50 border border-slate-300 rounded px-3 py-2 flex items-center justify-center space-x-2 bg-white text-xs font-bold transition-colors shadow-xs"
                                style={{
                                  color: "#1f1f1f",
                                  fontFamily: "Inter, sans-serif",
                                  height: "40px",
                                }}
                              >
                                <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: "block", width: "18px", height: "18px" }}>
                                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                                </svg>
                                <span>เชื่อมต่อด้วยบัญชี Google Workspace</span>
                              </button>
                            </div>
                          ) : (
                            // Logged in Workspace Actions
                            <div className="bg-blue-50/50 border border-blue-200 p-4 space-y-4 font-sans">
                              {/* Selected Friday Calendar Details */}
                              {selectedFriday && (
                                <div className="space-y-3">
                                  <span className="text-[9.5px] font-black uppercase tracking-wider text-blue-900 block font-mono">
                                    🔴 ACTIVE TARGET: {selectedFriday.dateString}
                                  </span>

                                  <div className="text-center bg-blue-100/20 border border-dashed border-blue-300 py-5 px-3 space-y-2.5">
                                    <p className="text-[10px] font-bold text-blue-950 uppercase leading-snug">
                                      มีคิวนัดหมาย {bookings.filter(b => b.date === selectedFriday.dateString).length} รายการที่พร้อมนำส่ง/ซิงก์
                                    </p>
                                    <button
                                      type="button"
                                      onClick={handleSyncGoogleCalendar}
                                      disabled={calendarLoading}
                                      className="bg-blue-600 text-white font-black py-2.5 px-3 border border-blue-800 hover:bg-blue-700 transition text-[10px] uppercase tracking-widest w-full cursor-pointer flex items-center justify-center space-x-1.5"
                                    >
                                      {calendarLoading ? (
                                        <svg className="animate-spin h-3 w-3 text-white" fill="none" viewBox="0 0 24 24">
                                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                        </svg>
                                      ) : (
                                        <span>📅 นำส่งคิวนัดไป Google Calendar</span>
                                      )}
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          {calendarError && (
                            <div className="p-2 text-[10px] font-bold leading-normal border bg-rose-50 border-rose-400 text-rose-800 uppercase">
                              ⚠️ {calendarError}
                            </div>
                          )}

                          {calendarSuccess && (
                            <div className="p-2.5 text-[10px] font-bold leading-relaxed border bg-blue-900 border-blue-950 text-blue-50">
                              🎉 {calendarSuccess}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  // General Landing Instruction Station & System Log status
                  <div className="bg-indigo-600 p-6 text-white border-2 border-slate-900 flex flex-col justify-between" id="landing-guide-panel">
                    <h3 className="text-sm font-black uppercase tracking-widest mb-3 text-indigo-200">
                      ⚡ การจองและระบบการคิว
                    </h3>
                    
                    <div className="space-y-4">
                      <div className="bg-indigo-700 border border-indigo-400 p-3 flex justify-between items-center">
                        <span className="text-xs uppercase font-bold text-indigo-100 font-sans">ผู้สามารถจอง/รอบ</span>
                        <span className="text-[10px] bg-slate-900 text-white px-2 py-0.5 tracking-tight font-mono font-bold">1 คนเท่านั้น</span>
                      </div>
                      
                      <div className="space-y-3 text-xs leading-relaxed">
                        <p>
                          ระบบออกแบบเป็นแบบ <strong>Single Guest Limit</strong> สัญญาณการจองสำเร็จแต่ละรายการจะล็อกเวลา <strong>15 นาที</strong> สมาชิกคนอื่นๆ จะไม่สามารถแทรกจองในรอบนัดหมายที่ถูกยืนยันแล้วได้
                        </p>
                        <p>
                          ทันทีที่คุณกดยืนยันการจองข้อมูลจริง ระบบจะส่งข้อความแจ้งเตือน <strong>LINE Notify Connection Sync</strong> ตรงถึงเจ้าหน้าที่โฮสต์ทันทีเพื่อให้ตระหนักรับประวัติการพูดคุยของคุณ
                        </p>
                      </div>

                      {/* Developer metadata logs */}
                      <div className="pt-4 border-t border-indigo-500 font-mono text-[9.5px]">
                        <span className="text-indigo-200 uppercase font-bold tracking-tight block mb-2 italic">📌 DIAGNOSTIC TERMINAL LOGS:</span>
                        <div className="bg-slate-950 p-2.5 space-y-1 font-mono text-emerald-400 tracking-tighter shadow-sm border border-indigo-700">
                          <div>&gt; HOST_PING: ACTIVE</div>
                          <div>&gt; SLOT_INTERVAL_M: 15MIN</div>
                          <div>&gt; MAX_PEOPLE_LIMIT: 1</div>
                          <div>&gt; WEEK_DAY_TARGET_VAL: FRI_DAY</div>
                          <div>&gt; INSTANT_LINE_NOTIFY: ENABLED</div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Secure Gatekeeper door (Admin Login Gate) */}
                {!adminToken && (
                  <div className="bg-white border-2 border-slate-900 p-6 flex flex-col justify-between" id="admin-gatekeeper">
                    <h3 className="text-xs font-black uppercase tracking-widest text-slate-800 mb-2 flex items-center">
                      <Lock className="w-4 h-4 text-slate-800 mr-2" />
                      <span>Security Admin Door</span>
                    </h3>
                    
                    <p className="text-[10px] text-slate-400 uppercase tracking-tight mb-4 leading-normal">
                      สำหรับผู้ดูแลระบบ ล็อกอิน เพื่อสลับการปิดรับจองชั่วคราว, จัดการประวัติ และทดสอบระบบแจ้งเตือน (รหัสผ่านเริ่มต้น: <strong>1234</strong>)
                    </p>

                    <form onSubmit={handleAdminAuth} className="space-y-3">
                      <div className="flex gap-2">
                        <input
                          id="admin-pass-field"
                          type="password"
                          required
                          value={adminPasswordInput}
                          onChange={(e) => setAdminPasswordInput(e.target.value)}
                          placeholder="กรอกรหัสผ่านผู้ดูแลระบบที่นี่..."
                          className="flex-grow bg-slate-50 border-2 border-slate-900 px-3 py-2 text-xs focus:outline-none focus:bg-white text-slate-900 placeholder:text-slate-400"
                        />
                        <button
                          type="submit"
                          disabled={adminLoginLoading}
                          className="bg-slate-900 text-white font-bold px-4 hover:bg-slate-800 border-2 border-slate-900 text-xs uppercase tracking-wider transition active:scale-95 cursor-pointer flex items-center gap-1.5"
                        >
                          {adminLoginLoading ? "..." : <Unlock className="w-3.5 h-3.5" />}
                          <span>AUTH</span>
                        </button>
                      </div>

                      {adminLoginError && (
                        <div className="text-[10px] text-red-600 font-bold bg-red-50 p-1 px-2 border border-red-300">
                          {adminLoginError}
                        </div>
                      )}
                    </form>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </aside>
      </main>

      {/* Footer bar visual alignment */}
      <footer className="mt-8 pt-6 border-t border-slate-200 flex flex-col sm:flex-row justify-between items-center text-[10px] font-black uppercase tracking-[0.16em] text-slate-400 gap-4" id="geo-styled-footer">
        <div>Friday Queue App v2.4.0</div>
        <div className="flex flex-wrap gap-4 sm:gap-6 text-slate-400">
          <span>ระบบจองคิวอัตโนมัติ 15 นาที</span>
          <span>ติดต่อโฮสต์</span>
          <span className="text-slate-800">© 2026 GEOMETRIC RESERVATIONS INC.</span>
        </div>
      </footer>
    </div>
  );
}
