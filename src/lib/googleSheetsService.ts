/**
 * Google Sheets Service for Friday Queue App
 * Interacts with Google Sheets API (v4) via client-side fetch requests
 */

import { Booking } from "../types";

export interface SheetExportResult {
  spreadsheetId: string;
  spreadsheetUrl: string;
}

/**
 * Creates a brand new Google Sheet, writes the bookings data, and styles it beautifully
 */
export async function exportToGoogleSheets(
  accessToken: string,
  fridayDateThai: string,
  bookings: Booking[]
): Promise<SheetExportResult> {
  // 1. Create a new Spreadsheet
  const createRes = await fetch("https://sheets.googleapis.com/v1/spreadsheets", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      properties: {
        title: `รายชื่อคิวนัดหมายวันศุกร์ที่ ${fridayDateThai}`,
      },
    }),
  });

  if (!createRes.ok) {
    const errData = await createRes.json();
    throw new Error(errData.error?.message || "ล้มเหลวในการสร้าง Google Sheet");
  }

  const sheetData = await createRes.json();
  const spreadsheetId = sheetData.spreadsheetId;
  const spreadsheetUrl = sheetData.spreadsheetUrl;

  // 2. Prepare headers and booking rows
  const headers = [
    "ลำดับ",
    "เวลานัดหมาย",
    "วันที่นัด",
    "ชื่อผู้จอง",
    "บริษัท / สังกัด",
    "เบอร์โทรศัพท์",
    "LINE ID",
    "อีเมล",
    "รายละเอียด / วัตถุประสงค์",
    "เวลาที่ทำรายการจอง"
  ];

  const rows = bookings.map((b, idx) => [
    (idx + 1).toString(),
    `${b.timeSlot} น.`,
    b.date,
    b.name,
    b.company || "-",
    b.phone,
    b.lineId || "-",
    b.email || "-",
    b.notes || "-",
    b.createdAt ? new Date(b.createdAt).toLocaleString("th-TH") : "-"
  ]);

  const allValues = [headers, ...rows];

  // 3. Write data values into the sheet
  const writeRes = await fetch(
    `https://sheets.googleapis.com/v1/spreadsheets/${spreadsheetId}/values/Sheet1!A1?valueInputOption=USER_ENTERED`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        range: "Sheet1!A1",
        majorDimension: "ROWS",
        values: allValues,
      }),
    }
  );

  if (!writeRes.ok) {
    const errWrite = await writeRes.json();
    throw new Error(errWrite.error?.message || "ล้มเหลวในการเขียนข้อมูลลงใน Google Sheet");
  }

  // 4. Batch update to format and beautify the sheet:
  // - Dark blue header row with white text and bold font
  // - Center alignment for columns A, B, C
  // - Alternating light background for data rows (Zebra striping #F8FAFC)
  // - Add thin borders for the entire active table
  // - Auto-fit column widths so no text runs out of screen or is truncated
  const rowCount = allValues.length;
  const colCount = headers.length;

  const batchRequests = [
    // Format Header Row (Row 0, Columns 0-10)
    {
      repeatCell: {
        range: {
          sheetId: 0,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: colCount,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.12, green: 0.16, blue: 0.23 }, // #1e293b dark slate/charcoal
            textFormat: {
              foregroundColor: { red: 1.0, green: 1.0, blue: 1.0 },
              bold: true,
              fontSize: 10,
              fontFamily: "Inter",
            },
            alignment: {
              horizontal: "CENTER",
              vertical: "MIDDLE",
            },
          },
        },
        fields: "userEnteredFormat(backgroundColor,textFormat,alignment)",
      },
    },
    // Alignment and styling for Data Rows (Columns A-C represent Metadata; Center align them)
    {
      repeatCell: {
        range: {
          sheetId: 0,
          startRowIndex: 1,
          endRowIndex: rowCount,
          startColumnIndex: 0,
          endColumnIndex: 3,
        },
        cell: {
          userEnteredFormat: {
            alignment: {
              horizontal: "CENTER",
              vertical: "MIDDLE",
            },
          },
        },
        fields: "userEnteredFormat(alignment)",
      },
    },
    // Zebra Stripe formatting (Even data rows got very subtle gray background)
    ...Array.from({ length: Math.floor((rowCount - 1) / 2) }).map((_, i) => ({
      repeatCell: {
        range: {
          sheetId: 0,
          startRowIndex: (i * 2) + 2, // Even rows (offset by 1 for header)
          endRowIndex: (i * 2) + 3,
          startColumnIndex: 0,
          endColumnIndex: colCount,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.97, green: 0.98, blue: 0.99 }, // #f8fafc slate bg
          },
        },
        fields: "userEnteredFormat(backgroundColor)",
      },
    })),
    // Apply gridlines borders to the entire written area
    {
      updateBorders: {
        range: {
          sheetId: 0,
          startRowIndex: 0,
          endRowIndex: rowCount,
          startColumnIndex: 0,
          endColumnIndex: colCount,
        },
        top: { style: "SOLID", width: 1, color: { red: 0.85, green: 0.88, blue: 0.9 } },
        bottom: { style: "SOLID", width: 1, color: { red: 0.85, green: 0.88, blue: 0.9 } },
        left: { style: "SOLID", width: 1, color: { red: 0.85, green: 0.88, blue: 0.9 } },
        right: { style: "SOLID", width: 1, color: { red: 0.85, green: 0.88, blue: 0.9 } },
        innerHorizontal: { style: "SOLID", width: 1, color: { red: 0.9, green: 0.92, blue: 0.94 } },
        innerVertical: { style: "SOLID", width: 1, color: { red: 0.9, green: 0.92, blue: 0.94 } },
      },
    },
    // Auto Resize Column Widths
    {
      autoResizeDimensions: {
        dimensions: {
          sheetId: 0,
          dimension: "COLUMNS",
          startIndex: 0,
          endIndex: colCount,
        },
      },
    },
  ];

  const formatRes = await fetch(
    `https://sheets.googleapis.com/v1/spreadsheets/${spreadsheetId}:batchUpdate`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        requests: batchRequests,
      }),
    }
  );

  if (!formatRes.ok) {
    const errFormat = await formatRes.json();
    console.warn("Failed standard sheets batch styling update, but spreadsheet is written successfully:", errFormat);
  }

  return {
    spreadsheetId,
    spreadsheetUrl,
  };
}
