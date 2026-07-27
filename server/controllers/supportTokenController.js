const db = require("../config/db");

const tokenTableName = "support_tokens";

const queryAsync = (query, params = []) =>
  new Promise((resolve, reject) => {
    db.query(query, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });

const ensureSupportTokenTable = async () => {
  await queryAsync(`
    CREATE TABLE IF NOT EXISTS ${tokenTableName} (
      TokenId INT NOT NULL AUTO_INCREMENT,
      TokenNo VARCHAR(40) NOT NULL,
      SubmittedByName VARCHAR(120) NOT NULL,
      ContactNo VARCHAR(20) NOT NULL,
      Email VARCHAR(120) DEFAULT NULL,
      TokenCategory VARCHAR(40) NOT NULL,
      Priority VARCHAR(20) NOT NULL DEFAULT 'Normal',
      IssueTitle VARCHAR(180) NOT NULL,
      IssueDescription TEXT NOT NULL,
      StateNGOName VARCHAR(180) DEFAULT NULL,
      DistrictNGOName VARCHAR(180) DEFAULT NULL,
      SupervisorName VARCHAR(180) DEFAULT NULL,
      AsthaDidiName VARCHAR(180) DEFAULT NULL,
      Status VARCHAR(30) NOT NULL DEFAULT 'Open',
      SubmittedDate DATE NOT NULL,
      SubmittedTime TIME NOT NULL,
      CreatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (TokenId),
      UNIQUE KEY UK_support_tokens_TokenNo (TokenNo)
    )
  `);
};

const cleanString = (value) => {
  const cleaned = String(value ?? "").trim();
  return cleaned || null;
};

const generateTokenNo = () => {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randomPart = Math.floor(100000 + Math.random() * 900000);
  return `TOK-${datePart}-${randomPart}`;
};

const normalizeTokenRow = (row) => ({
  ...row,
  SubmittedDate: row.SubmittedDate
    ? String(row.SubmittedDate).substring(0, 10)
    : "",
  SubmittedTime: row.SubmittedTime ? String(row.SubmittedTime) : "",
});

exports.getSupportTokens = async (req, res) => {
  try {
    await ensureSupportTokenTable();
    const rows = await queryAsync(`
      SELECT
        *,
        DATE_FORMAT(SubmittedDate, '%Y-%m-%d') AS SubmittedDate,
        TIME_FORMAT(SubmittedTime, '%H:%i:%s') AS SubmittedTime
      FROM ${tokenTableName}
      ORDER BY TokenId DESC
    `);
    res.json(rows.map(normalizeTokenRow));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.createSupportToken = async (req, res) => {
  try {
    await ensureSupportTokenTable();

    const data = req.body || {};
    const submittedByName = cleanString(data.SubmittedByName);
    const contactNo = cleanString(data.ContactNo);
    const tokenCategory = cleanString(data.TokenCategory);
    const issueTitle = cleanString(data.IssueTitle);
    const issueDescription = cleanString(data.IssueDescription);

    if (
      !submittedByName ||
      !contactNo ||
      !tokenCategory ||
      !issueTitle ||
      !issueDescription
    ) {
      return res.status(400).json({
        error:
          "Name, contact number, category, issue title, and details are required.",
      });
    }

    const tokenNo = generateTokenNo();
    const values = [
      tokenNo,
      submittedByName,
      contactNo,
      cleanString(data.Email),
      tokenCategory,
      cleanString(data.Priority) || "Normal",
      issueTitle,
      issueDescription,
      cleanString(data.StateNGOName),
      cleanString(data.DistrictNGOName),
      cleanString(data.SupervisorName),
      cleanString(data.AsthaDidiName),
      cleanString(data.Status) || "Open",
    ];

    const result = await queryAsync(
      `
        INSERT INTO ${tokenTableName} (
          TokenNo, SubmittedByName, ContactNo, Email, TokenCategory, Priority,
          IssueTitle, IssueDescription, StateNGOName, DistrictNGOName,
          SupervisorName, AsthaDidiName, Status, SubmittedDate, SubmittedTime
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURDATE(), CURTIME())
      `,
      values,
    );

    res.status(201).json({
      message: "Token created successfully",
      id: result.insertId,
      TokenNo: tokenNo,
    });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") {
      return exports.createSupportToken(req, res);
    }
    res.status(500).json({ error: err.message });
  }
};

exports.getSupportTokenSummary = async (req, res) => {
  try {
    await ensureSupportTokenTable();
    const rows = await queryAsync(`
      SELECT COUNT(*) AS OpenTokenCount
      FROM ${tokenTableName}
      WHERE Status IS NULL OR Status NOT IN ('Closed', 'Resolved')
    `);
    res.json({ openTokenCount: rows[0]?.OpenTokenCount || 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
