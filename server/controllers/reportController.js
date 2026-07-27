const ExcelJS = require("exceljs");
const PDFDocument = require("pdfkit");
const db = require("../config/db");

const reportTableAllowlist = [
  "accounts",
  "accthead",
  "asthadidi_reg",
  "asthadidi_reg_backu",
  "asthadidi_reg_backup",
  "asthama_reg",
  "asthama_reg_backup",
  "dist",
  "dist_ngo_reg",
  "nngo",
  "product",
  "ProTran",
  "state",
  "state_ngo_reg",
  "supliers",
  "suppliers",
  "support_tokens",
  "suvervisor_reg",
  "supervisor_reg",
  "trntype",
  "userinfo",
  "userslogin",
  "userssignup",
];

const allowedTableKeys = new Set(
  reportTableAllowlist.map((tableName) => tableName.toLowerCase()),
);

const queryAsync = (query, params = []) =>
  new Promise((resolve, reject) => {
    db.query(query, params, (err, rows, fields) => {
      if (err) return reject(err);
      resolve({ rows, fields });
    });
  });

const formatTableLabel = (tableName) =>
  tableName
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const sanitizeFileName = (name) =>
  String(name || "report")
    .replace(/[^a-z0-9_-]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();

const sanitizeSheetName = (name, existingNames) => {
  const cleaned = String(name)
    .replace(/[\[\]:*?/\\]/g, " ")
    .trim()
    .slice(0, 31);
  let sheetName = cleaned || "Report";
  let counter = 1;
  while (existingNames.has(sheetName)) {
    const suffix = ` ${counter}`;
    sheetName = `${cleaned.slice(0, 31 - suffix.length)}${suffix}`;
    counter += 1;
  }
  existingNames.add(sheetName);
  return sheetName;
};

const formatCellValue = (value) => {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  if (Buffer.isBuffer(value)) return value.toString("base64");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

const formatPdfValue = (value) => {
  const formatted = formatCellValue(value);
  if (formatted.length <= 300) return formatted || "-";
  return `${formatted.slice(0, 300)}...`;
};

const getExistingReportTables = async () => {
  const { rows } = await queryAsync("SHOW TABLES");
  const availableTables = rows
    .map((row) => Object.values(row)[0])
    .filter((tableName) => allowedTableKeys.has(String(tableName).toLowerCase()));

  return availableTables.sort((left, right) => {
    const leftIndex = reportTableAllowlist.findIndex(
      (tableName) => tableName.toLowerCase() === String(left).toLowerCase(),
    );
    const rightIndex = reportTableAllowlist.findIndex(
      (tableName) => tableName.toLowerCase() === String(right).toLowerCase(),
    );
    return leftIndex - rightIndex || String(left).localeCompare(String(right));
  });
};

const resolveRequestedTables = async (requestedTable) => {
  const availableTables = await getExistingReportTables();
  if (String(requestedTable).toLowerCase() === "all") {
    return availableTables;
  }

  const matchedTable = availableTables.find(
    (tableName) =>
      String(tableName).toLowerCase() === String(requestedTable).toLowerCase(),
  );

  if (!matchedTable) {
    const error = new Error("Requested report table is not available.");
    error.statusCode = 404;
    throw error;
  }

  return [matchedTable];
};

const getTableData = async (tableName) => {
  const { rows, fields } = await queryAsync("SELECT * FROM ??", [tableName]);
  return {
    tableName,
    columns: fields.map((field) => field.name),
    rows,
  };
};

const writeExcelReport = async (res, reportData, fileName) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Astha Didi Report Generator";
  workbook.created = new Date();
  const sheetNames = new Set();

  reportData.forEach(({ tableName, columns, rows }) => {
    const worksheet = workbook.addWorksheet(
      sanitizeSheetName(tableName, sheetNames),
    );

    worksheet.columns = columns.map((column) => ({
      header: column,
      key: column,
      width: Math.min(Math.max(column.length + 2, 14), 35),
    }));

    rows.forEach((row) => {
      worksheet.addRow(
        Object.fromEntries(
          columns.map((column) => [column, formatCellValue(row[column])]),
        ),
      );
    });

    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFE8F3FC" },
    };
    worksheet.views = [{ state: "frozen", ySplit: 1 }];
  });

  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${sanitizeFileName(fileName)}.xlsx"`,
  );
  await workbook.xlsx.write(res);
  res.end();
};

const writePdfReport = (res, reportData, fileName) => {
  const doc = new PDFDocument({
    size: "A4",
    layout: "landscape",
    margin: 32,
  });

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${sanitizeFileName(fileName)}.pdf"`,
  );

  doc.pipe(res);
  doc
    .font("Helvetica-Bold")
    .fontSize(18)
    .text("Astha Didi Database Report", { align: "center" });
  doc
    .font("Helvetica")
    .fontSize(9)
    .text(`Generated on ${new Date().toLocaleString("en-IN")}`, {
      align: "center",
    });

  reportData.forEach(({ tableName, columns, rows }, tableIndex) => {
    if (tableIndex > 0) doc.addPage();

    doc.moveDown(1.5);
    doc
      .font("Helvetica-Bold")
      .fontSize(14)
      .text(`${formatTableLabel(tableName)} (${tableName})`);
    doc
      .font("Helvetica")
      .fontSize(9)
      .text(`${rows.length} record(s), ${columns.length} column(s)`);
    doc.moveDown();

    if (!rows.length) {
      doc.text("No records found.");
      return;
    }

    rows.forEach((row, rowIndex) => {
      if (doc.y > doc.page.height - 90) doc.addPage();
      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .text(`Record ${rowIndex + 1}`, { underline: true });

      columns.forEach((column) => {
        if (doc.y > doc.page.height - 60) doc.addPage();
        doc
          .font("Helvetica-Bold")
          .fontSize(8)
          .text(`${column}: `, { continued: true });
        doc.font("Helvetica").text(formatPdfValue(row[column]));
      });

      doc.moveDown(0.5);
    });
  });

  doc.end();
};

exports.getReportTables = async (req, res) => {
  try {
    const tables = await getExistingReportTables();
    res.json(
      tables.map((tableName) => ({
        name: tableName,
        label: formatTableLabel(tableName),
      })),
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.downloadReport = async (req, res) => {
  try {
    const format = String(req.params.format || "").toLowerCase();
    if (!["excel", "pdf"].includes(format)) {
      return res.status(400).json({ error: "Invalid report format." });
    }

    const tables = await resolveRequestedTables(req.params.table);
    const reportData = await Promise.all(tables.map(getTableData));
    const fileName =
      tables.length === 1 ? `${tables[0]}-${format}` : `all-tables-${format}`;

    if (format === "excel") {
      return writeExcelReport(res, reportData, fileName);
    }

    writePdfReport(res, reportData, fileName);
  } catch (err) {
    if (res.headersSent) return;
    res.status(err.statusCode || 500).json({ error: err.message });
  }
};
