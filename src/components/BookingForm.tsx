import React, { useState } from "react";
import { FridayDateInfo } from "../types";
import { formatThaiDateLong } from "../utils";
import { Calendar, Clock, User, Phone, MessageSquare, Mail, AlertTriangle, CheckCircle, ArrowLeft, Building } from "lucide-react";
import { motion } from "motion/react";

interface BookingFormProps {
  key?: string;
  dateInfo: FridayDateInfo;
  timeSlot: string;
  onBack: () => void;
  onSuccess: () => void;
}

export default function BookingForm({ dateInfo, timeSlot, onBack, onSuccess }: BookingFormProps) {
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [phone, setPhone] = useState("");
  const [lineId, setLineId] = useState("");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDone, setIsDone] = useState(false);

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/[^0-9-]/g, "");
    setPhone(val);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("กรุณากรอกชื่อ-นามสกุล");
      return;
    }
    if (!phone.trim() || phone.trim().length < 9) {
      setError("กรุณากรอกเบอร์โทรศัพท์ที่ถูกต้อง (อย่างน้อย 9 หลัก)");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: dateInfo.dateString,
          timeSlot,
          name,
          company: company ? company.trim() : undefined,
          phone,
          lineId: lineId ? lineId.trim() : undefined,
          email: email ? email.trim() : undefined,
          notes: notes ? notes.trim() : undefined
        })
      });

      const resData = await response.json();
      if (!response.ok) {
        throw new Error(resData.error || "ไม่สามารถจองเวลานี้ได้ในขณะนี้");
      }

      setIsDone(true);
    } catch (err: any) {
      setError(err.message || "เกิดข้อผิดพลาดในการติดต่อกับเซิร์ฟเวอร์");
    } finally {
      setLoading(false);
    }
  };

  if (isDone) {
    return (
      <motion.div 
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.2 }}
        className="w-full bg-white border-2 border-slate-900 shadow-sm"
        id="booking-success-view"
      >
        <div className="bg-green-600 text-white p-6 border-b-2 border-slate-900 text-center">
          <div className="mx-auto w-12 h-12 bg-white/20 flex items-center justify-center mb-3">
            <CheckCircle className="w-8 h-8 text-white" />
          </div>
          <h2 className="text-xl font-black tracking-widest uppercase">นัดหมายสำเร็จ!</h2>
          <p className="mt-1 text-xs uppercase tracking-wide opacity-90 font-medium">
            Booking Dispatched & SMS/Line Sync Signal Sent
          </p>
        </div>

        <div className="p-6 space-y-6">
          <div className="bg-slate-50 border-2 border-slate-900 p-4 space-y-4">
            <h3 className="font-bold text-slate-900 border-b border-slate-300 pb-2 text-xs uppercase tracking-widest">
              ข้อมูลหลักฐานการจอง (Receipt Info)
            </h3>
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">วันที่นัดหมาย</span>
                <span className="font-bold text-slate-800 text-sm">{formatThaiDateLong(dateInfo.dateString)}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">ช่วงเวลา</span>
                <span className="font-bold text-indigo-600 text-sm">{timeSlot} - {(() => {
                  const [h, m] = timeSlot.split(":").map(Number);
                  const end = new Date(0, 0, 0, h, m + 15);
                  const pad = (n: number) => n.toString().padStart(2, "0");
                  return `${pad(end.getHours())}:${pad(end.getMinutes())}`;
                })()} น.</span>
              </div>
            </div>

            <hr className="border-t border-slate-200" />

            <div className="grid grid-cols-2 gap-4">
              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">ผู้จอง</span>
                <span className="font-bold text-slate-800 text-sm">{name} {company ? `(${company})` : ""}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">เบอร์ติดต่อ</span>
                <span className="font-bold text-slate-800 text-sm">{phone}</span>
              </div>
            </div>

            {lineId && (
              <div className="pt-2 border-t border-slate-100">
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">LINE ID ผู้จอง</span>
                <span className="font-mono bg-indigo-50 text-indigo-700 text-xs px-2 py-0.5 border border-indigo-200 mt-1 inline-block font-bold">
                  @{lineId}
                </span>
              </div>
            )}
          </div>

          <div className="bg-slate-900 text-white p-4 border border-slate-900 flex items-start space-x-3">
            <span className="text-xl">🔔</span>
            <div className="text-xs space-y-1">
              <span className="font-bold block uppercase tracking-widest text-indigo-300">LINE Notify Dispatched</span>
              <p className="opacity-95 leading-relaxed">
                ระบบส่งคำขอขึ้นคิวและเรียกสัญญาณเสียงแจ้งเตือนระบบ LINE ของเจ้าหน้าที่เรียบร้อยแล้ว
              </p>
            </div>
          </div>

          <button
            onClick={onSuccess}
            className="w-full bg-indigo-600 text-white font-bold py-3.5 text-xs uppercase tracking-widest hover:bg-slate-900 hover:text-white border-2 border-slate-900 transition-colors cursor-pointer"
            id="close-success-btn"
          >
            กลับสู่หน้าหลัก (Back to Board)
          </button>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="bg-indigo-600 text-white border-2 border-slate-900 p-6 shadow-sm"
      id="booking-form-box"
    >
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-xs font-bold uppercase tracking-widest text-[11px]">Confirm Appointment</h3>
        <button
          onClick={onBack}
          className="group inline-flex items-center gap-1.5 text-[10px] uppercase tracking-widest font-bold opacity-80 hover:opacity-100 transition-opacity cursor-pointer text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>ย้อนกลับ</span>
        </button>
      </div>

      <div className="space-y-4 mb-6">
        <div>
          <label className="text-[10px] uppercase font-bold opacity-70 block mb-1">วันที่เลือกนัดหมาย</label>
          <div className="font-bold text-sm tracking-wide bg-indigo-700 border border-indigo-500 p-2 font-mono flex items-center justify-between">
            <span>{dateInfo.formattedThai}</span>
            <span className="text-[10px] bg-slate-900 text-white px-2 py-0.5 tracking-tighter">FRI ONLY</span>
          </div>
        </div>

        <div>
          <label className="text-[10px] uppercase font-bold opacity-70 block mb-1 font-mono">Reserved Slot Interval</label>
          <p className="text-2xl font-mono font-bold tracking-tight text-white mb-1">
            {timeSlot} - {(() => {
              const [h, m] = timeSlot.split(":").map(Number);
              const end = new Date(0, 0, 0, h, m + 15);
              const pad = (n: number) => n.toString().padStart(2, "0");
              return `${pad(end.getHours())}:${pad(end.getMinutes())}`;
            })()} น.
          </p>
          <span className="text-[9px] uppercase font-black text-indigo-200">รอบระยะเวลา 15 นาที • สูงสุด 1 ตัวจอง</span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="bg-red-500 border border-slate-900 text-white p-3 text-xs flex gap-2 items-center font-bold">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <p className="leading-tight">{error}</p>
          </div>
        )}

        {/* Name Field */}
        <div>
          <label className="text-[10px] uppercase font-black tracking-widest block mb-1 text-indigo-100" htmlFor="guest-name">
            ชื่อ - นามสกุล <span className="text-red-300">*</span>
          </label>
          <div className="relative">
            <span className="absolute left-3 top-2.5 text-indigo-300">
              <User className="w-4 h-4" />
            </span>
            <input
              id="guest-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="กรอกชื่อสกุลจริง"
              className="w-full bg-indigo-700 border border-indigo-500 rounded-none pl-10 pr-3 py-2 text-white placeholder:text-indigo-300 focus:outline-none focus:border-white text-sm"
            />
          </div>
        </div>

        {/* Company Field */}
        <div>
          <label className="text-[10px] uppercase font-black tracking-widest block mb-1 text-indigo-100" htmlFor="guest-company">
            บริษัท / สังกัดผู้จอง
          </label>
          <div className="relative">
            <span className="absolute left-3 top-2.5 text-indigo-300">
              <Building className="w-4 h-4" />
            </span>
            <input
              id="guest-company"
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="ระบุบริษัท หรือชื่อหน่วยงานสังกัด"
              className="w-full bg-indigo-700 border border-indigo-500 rounded-none pl-10 pr-3 py-2 text-white placeholder:text-indigo-300 focus:outline-none focus:border-white text-sm"
            />
          </div>
        </div>

        {/* Phone Field */}
        <div>
          <label className="text-[10px] uppercase font-black tracking-widest block mb-1 text-indigo-100" htmlFor="guest-phone">
            เบอร์โทรศัพท์ <span className="text-red-300">*</span>
          </label>
          <div className="relative">
            <span className="absolute left-3 top-2.5 text-indigo-300">
              <Phone className="w-4 h-4" />
            </span>
            <input
              id="guest-phone"
              type="tel"
              required
              value={phone}
              onChange={handlePhoneChange}
              placeholder="เช่น 0812345678"
              className="w-full bg-indigo-700 border border-indigo-500 rounded-none pl-10 pr-3 py-2 text-white placeholder:text-indigo-300 focus:outline-none focus:border-white text-sm"
            />
          </div>
        </div>

        {/* LINE ID / Email grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-[10px] uppercase font-black tracking-widest block mb-1 text-indigo-100" htmlFor="guest-line">
              LINE ID
            </label>
            <input
              id="guest-line"
              type="text"
              value={lineId}
              onChange={(e) => setLineId(e.target.value)}
              placeholder="ไอดีไลน์"
              className="w-full bg-indigo-700 border border-indigo-500 rounded-none px-3 py-2 text-white placeholder:text-indigo-300 focus:outline-none focus:border-white text-sm"
            />
          </div>

          <div>
            <label className="text-[10px] uppercase font-black tracking-widest block mb-1 text-indigo-100" htmlFor="guest-email">
              อีเมล
            </label>
            <input
              id="guest-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="example@domain.com"
              className="w-full bg-indigo-700 border border-indigo-500 rounded-none px-3 py-2 text-white placeholder:text-indigo-300 focus:outline-none focus:border-white text-sm"
            />
          </div>
        </div>

        {/* Description Notes Field */}
        <div>
          <label className="text-[10px] uppercase font-black tracking-widest block mb-1 text-indigo-100" htmlFor="guest-notes">
            วัตถุประสงค์การจองคิว / รายละเอียดเพิ่มเติม
          </label>
          <textarea
            id="guest-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="ระบุสิ่งที่ต้องการปรึกษา..."
            className="w-full bg-indigo-700 border border-indigo-500 rounded-none px-3 py-2 text-white placeholder:text-indigo-300 focus:outline-none focus:border-white text-xs resize-none"
          />
        </div>

        {/* Button */}
        <button
          id="confirm-booking-btn"
          type="submit"
          disabled={loading}
          className={`w-full bg-white text-slate-900 font-bold py-3.5 uppercase text-xs tracking-widest border border-slate-900 hover:bg-slate-100 active:bg-slate-200 transition-colors duration-100 cursor-pointer ${
            loading ? "opacity-60 cursor-not-allowed" : ""
          }`}
        >
          {loading ? (
            <div className="flex items-center justify-center gap-2">
              <svg className="animate-spin h-4 w-4 text-slate-900" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              <span>กำลังส่งข้อมูลการจอง...</span>
            </div>
          ) : (
            <span>จองคิววันศุกร์รอบนี้</span>
          )}
        </button>

        <div className="text-[9px] uppercase tracking-wide text-indigo-200 text-center leading-relaxed pt-2">
          🔒 ข้อมูลการส่งสัญญาณจองตรงถึง LINE Notify ไปยังโฮสอย่างราบรื่น
        </div>
      </form>
    </motion.div>
  );
}
