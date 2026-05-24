/**
 * Google Forms Service for Friday Queue App
 * Uses Google Forms API v1 via client-side fetch requests
 */

export interface FormCreationResult {
  formId: string;
  responderUri: string;
}

export interface SyncedFormBooking {
  date: string;
  timeSlot: string;
  name: string;
  company?: string;
  phone: string;
  lineId?: string;
  notes?: string;
}

/**
 * Creates a brand new Google Form with proper questions and open slots
 */
export async function createFridayForm(
  accessToken: string,
  fridayDateThai: string,
  availableSlots: string[]
): Promise<FormCreationResult> {
  // 1. Create a blank form
  const createRes = await fetch("https://forms.googleapis.com/v1/forms", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      info: {
        title: `จองคิวนัดหมายวันศุกร์ที่ ${fridayDateThai}`,
        documentTitle: `คิวนัดวันศุกร์ที่ ${fridayDateThai}`,
        description: "แบบบริการจองส่งประวัติการปรึกษารายสัปดาห์เฉพาะวันศุกร์ (เวลา 13:00 - 17:00 น. รอบละ 15 นาที • จำกัดสิทธิ์ 1 คนต่อช่วงเวลา)",
      },
    }),
  });

  if (!createRes.ok) {
    const errData = await createRes.json();
    throw new Error(errData.error?.message || "ล้มเหลวในการเริ่มต้นสร้าง Google Form");
  }

  const form = await createRes.json();
  const formId = form.formId;

  // 2. Prepare choice list for available slots
  const slotOptions = availableSlots.length > 0 
    ? availableSlots.map(s => ({ value: `${s} น.` }))
    : [{ value: "เต็มแล้ว (No available slots)" }];

  // 3. Batch update the form structure to add inputs
  const batchRes = await fetch(`https://forms.googleapis.com/v1/forms/${formId}:batchUpdate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      requests: [
        {
          createItem: {
            item: {
              title: "ชื่อ - นามสกุล ผู้จอง",
              questionItem: {
                question: {
                  required: true,
                  textQuestion: {},
                },
              },
            },
            location: { index: 0 },
          },
        },
        {
          createItem: {
            item: {
              title: "บริษัท / สังกัดผู้จอง",
              questionItem: {
                question: {
                  required: false,
                  textQuestion: {},
                },
              },
            },
            location: { index: 1 },
          },
        },
        {
          createItem: {
            item: {
              title: "เบอร์โทรศัพท์มือถือติดต่อ",
              questionItem: {
                question: {
                  required: true,
                  textQuestion: {},
                },
              },
            },
            location: { index: 2 },
          },
        },
        {
          createItem: {
            item: {
              title: "LINE ID หรือข้อมูลติดต่ออื่น ๆ",
              questionItem: {
                question: {
                  required: false,
                  textQuestion: {},
                },
              },
            },
            location: { index: 3 },
          },
        },
        {
          createItem: {
            item: {
              title: "ช่วงเวลาที่เลือกจองคิว (เลือกเวลาที่ต้องการจอง)",
              questionItem: {
                question: {
                  required: true,
                  choiceQuestion: {
                    type: "DROP_DOWN",
                    options: slotOptions,
                  },
                },
              },
            },
            location: { index: 4 },
          },
        },
        {
          createItem: {
            item: {
              title: "รายละเอียด / วัตถุประสงค์เพิ่มเติม",
              questionItem: {
                question: {
                  required: false,
                  textQuestion: { paragraph: true },
                },
              },
            },
            location: { index: 5 },
          },
        },
      ],
    }),
  });

  if (!batchRes.ok) {
    const errBatch = await batchRes.json();
    throw new Error(errBatch.error?.message || "ล้มเหลวในการกำหนดคำสั่งโครงสร้างข้อซักถามในบอร์ด Form");
  }

  return {
    formId,
    responderUri: form.responderUri,
  };
}

/**
 * Retrieves responses from a linked Google Form, maps them, and returns raw payload
 */
export async function syncGoogleFormResponses(
  accessToken: string,
  formId: string,
  dateString: string
): Promise<SyncedFormBooking[]> {
  // 1. Get Form Definition to retrieve Question IDs dynamically mapped by title
  const formDefRes = await fetch(`https://forms.googleapis.com/v1/forms/${formId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!formDefRes.ok) {
    const errForm = await formDefRes.json();
    throw new Error(errForm.error?.message || "ไม่สามารถดึงข้อมูลโครงตัวเลือกฟอร์มเพื่อซิงก์ตำแหน่งคำตอบ");
  }

  const formDef = await formDefRes.json();
  const items = formDef.items || [];

  // Find exact question IDs from title keywords
  const nameQId = items.find((i: any) => i.title?.includes("ชื่อ"))?.questionItem?.question?.questionId;
  const companyQId = items.find((i: any) => i.title?.includes("บริษัท"))?.questionItem?.question?.questionId;
  const phoneQId = items.find((i: any) => i.title?.includes("โทรศัพท์"))?.questionItem?.question?.questionId;
  const lineQId = items.find((i: any) => i.title?.includes("LINE") || i.title?.includes("ติดต่ออื่น"))?.questionItem?.question?.questionId;
  const slotQId = items.find((i: any) => i.title?.includes("ช่วงเวลา"))?.questionItem?.question?.questionId;
  const notesQId = items.find((i: any) => i.title?.includes("วัตถุประสงค์") || i.title?.includes("รายละเอียด"))?.questionItem?.question?.questionId;

  if (!nameQId || !phoneQId || !slotQId) {
    throw new Error("แบบฟอร์ม Google Form นี้ขาดคำถามที่จำเป็นสำหรับระบบนำเข้ารวมคิว (ต้องการข้อมูลคำถาม 'ชื่อ', 'เบอร์โทร', และ 'ช่วงเวลา')");
  }

  // 2. Fetch Form Responses
  const responsesRes = await fetch(`https://forms.googleapis.com/v1/forms/${formId}/responses`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!responsesRes.ok) {
    const errResponses = await responsesRes.json();
    if (responsesRes.status === 404) {
      // No answers submitted yet
      return [];
    }
    throw new Error(errResponses.error?.message || "ล้มเหลวในการตรวจสอบสัญญาณคำตอบจากเซิร์ฟเวอร์ Google Forms");
  }

  const responsesData = await responsesRes.json();
  const responsesList = responsesData.responses || [];
  const results: SyncedFormBooking[] = [];

  for (const resp of responsesList) {
    const answers = resp.answers || {};

    const nameVal = answers[nameQId]?.textAnswers?.answers?.[0]?.value || "";
    const companyVal = companyQId ? (answers[companyQId]?.textAnswers?.answers?.[0]?.value || "") : "";
    const phoneVal = answers[phoneQId]?.textAnswers?.answers?.[0]?.value || "";
    const lineVal = lineQId ? (answers[lineQId]?.textAnswers?.answers?.[0]?.value || "") : "";
    const notesVal = notesQId ? (answers[notesQId]?.textAnswers?.answers?.[0]?.value || "") : "";
    const slotRaw = answers[slotQId]?.textAnswers?.answers?.[0]?.value || "";

    if (!nameVal || !phoneVal || !slotRaw) continue;

    // Parse the correct slot (e.g., matching "14:15" from "14:15 น.")
    const match = slotRaw.match(/(\d{2}:\d{2})/);
    if (!match) continue;

    const parsedTimeSlot = match[1];

    results.push({
      date: dateString,
      timeSlot: parsedTimeSlot,
      name: nameVal.trim(),
      company: companyVal ? companyVal.trim() : undefined,
      phone: phoneVal.trim(),
      lineId: lineVal ? lineVal.trim() : undefined,
      notes: notesVal ? notesVal.trim() : `นำเข้าผ่าน Google Forms Sync (ID: ${resp.responseId.slice(0, 8)})`,
    });
  }

  return results;
}
