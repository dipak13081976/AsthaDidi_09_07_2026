const db = require("../config/db");

const developerRole = {
  UserType: "Developer",
  UserRole: "Superadmin",
  ActStatus: 1,
};

const developerTestUser = {
  UserSignUpRole: developerRole.UserType,
  SignupUserName: process.env.DEVELOPER_SEED_USERNAME || "Developer",
  UserSignUpEmail:
    process.env.DEVELOPER_SEED_EMAIL || "developer@asthadidi.local",
  UserSignUpPassword:
    process.env.DEVELOPER_SEED_PASSWORD || "Developer@123",
};

const normalizeRoleName = (value) => String(value || "").trim().toLowerCase();

const resolveStoredRoleName = (role) =>
  normalizeRoleName(role) === normalizeRoleName(developerRole.UserType)
    ? developerRole.UserType
    : String(role || "").trim();

const defaultUserRoles = [
  {
    UserType: "State Super Administrator",
    UserRole: "Superadmin",
    ActStatus: 1,
  },
  { UserType: "District Administrator", UserRole: "Admin", ActStatus: 1 },
  { UserType: "Supervisor", UserRole: "", ActStatus: 1 },
  { UserType: "Astha Didi", UserRole: "", ActStatus: 1 },
  { UserType: "Astha Maa", UserRole: "", ActStatus: 1 },
  developerRole,
  { UserType: "National NGO", UserRole: "Superadmin", ActStatus: 1 },
];

const runSequentialQueries = (queries, callback) => {
  let index = 0;

  const runNext = (err) => {
    if (err) return callback(err);

    const queryConfig = queries[index];
    index += 1;

    if (!queryConfig) return callback(null);

    return db.query(queryConfig.query, queryConfig.params || [], runNext);
  };

  runNext();
};

const ensureAuthSchema = (callback) => {
  const schemaQueries = [
    {
      query: `
        CREATE TABLE IF NOT EXISTS userinfo (
          UserInfoId INT NOT NULL AUTO_INCREMENT,
          UserType VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT NULL,
          UserRole VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT NULL,
          ActStatus INT DEFAULT 1,
          PRIMARY KEY (UserInfoId)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
      `,
    },
    {
      query: `
        CREATE TABLE IF NOT EXISTS userssignup (
          UserSignUpId INT NOT NULL AUTO_INCREMENT,
          UserSignUpRole VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL,
          SignupUserName VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT NULL,
          UserSignUpEmail VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL,
          UserSignUpPassword VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL,
          ProfileRegId INT DEFAULT NULL,
          UserAtuorizedRegId INT DEFAULT NULL,
          UserSignIsActive INT DEFAULT 1,
          PRIMARY KEY (UserSignUpId),
          UNIQUE KEY email (UserSignUpEmail)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
      `,
    },
    ...defaultUserRoles.map((role) => ({
      query: `
        INSERT INTO userinfo (UserType, UserRole, ActStatus)
        SELECT ?, ?, ?
        WHERE NOT EXISTS (
          SELECT 1 FROM userinfo WHERE LOWER(TRIM(UserType)) = ? LIMIT 1
        )
      `,
      params: [
        role.UserType,
        role.UserRole,
        role.ActStatus,
        normalizeRoleName(role.UserType),
      ],
    })),
    {
      query: `
        INSERT INTO userssignup (
          UserSignUpRole,
          SignupUserName,
          UserSignUpEmail,
          UserSignUpPassword,
          UserSignIsActive
        )
        VALUES (?, ?, ?, ?, 1)
        ON DUPLICATE KEY UPDATE
          UserSignUpRole = VALUES(UserSignUpRole),
          SignupUserName = VALUES(SignupUserName),
          UserSignUpPassword = VALUES(UserSignUpPassword),
          UserSignIsActive = 1
      `,
      params: [
        developerTestUser.UserSignUpRole,
        developerTestUser.SignupUserName,
        developerTestUser.UserSignUpEmail,
        developerTestUser.UserSignUpPassword,
      ],
    },
  ];

  runSequentialQueries(schemaQueries, callback);
};

const ensureDeveloperRole = (callback) => {
  db.query(
    "SELECT UserInfoId, UserType, UserRole, ActStatus FROM userinfo WHERE LOWER(TRIM(UserType)) = ? LIMIT 1",
    [normalizeRoleName(developerRole.UserType)],
    (selectErr, results) => {
      if (selectErr) return callback(selectErr);

      if (results.length > 0) {
        const existingRole = results[0];
        const hasCanonicalUserType =
          String(existingRole.UserType || "").trim() === developerRole.UserType;
        const hasUserRole = String(existingRole.UserRole || "").trim();
        const isActive = String(existingRole.ActStatus) === "1";

        if (hasCanonicalUserType && hasUserRole && isActive) {
          return callback(null);
        }

        return db.query(
          `UPDATE userinfo
           SET
             UserType = ?,
             UserRole = CASE
               WHEN UserRole IS NULL OR TRIM(UserRole) = '' THEN ?
               ELSE UserRole
             END,
             ActStatus = 1
           WHERE UserInfoId = ?`,
          [
            developerRole.UserType,
            developerRole.UserRole,
            existingRole.UserInfoId,
          ],
          callback,
        );
      }

      return db.query(
        "INSERT INTO userinfo (UserType, UserRole, ActStatus) VALUES (?, ?, ?)",
        [developerRole.UserType, developerRole.UserRole, developerRole.ActStatus],
        callback,
      );
    },
  );
};

exports.signup = async (req, res) => {
  const { role, username, email, password } = req.body;
  const cleanRole = resolveStoredRoleName(role);
  try {
    ensureAuthSchema((schemaErr) => {
      if (schemaErr) {
        console.error("❌ DB ERROR (Ensure Auth Schema):", schemaErr);
        return res.status(500).json({
          error: "Database error",
          details: schemaErr.message,
          code: schemaErr.code,
        });
      }

      db.query(
        "SELECT * FROM userssignup WHERE TRIM(UserSignUpEmail) = TRIM(?)",
        [email],
        async (err, results) => {
          if (err) {
            console.error("❌ DB ERROR (Signup Check):", err);
            return res
              .status(500)
              .json({
                error: "Database error",
                details: err.message,
                code: err.code,
              });
          }
          if (results.length > 0)
            return res.status(400).json({ error: "Email already exists" });

          // ✅ Mapped to exact database columns including the new SignupUserName
          const query = `INSERT INTO userssignup (UserSignUpRole, SignupUserName, UserSignUpEmail, UserSignUpPassword, UserSignIsActive) VALUES (?, ?, ?, ?, 1)`;
          db.query(query, [cleanRole, username, email, password], (err) => {
            if (err) {
              console.error("❌ DB ERROR (Signup Insert):", err);
              return res
                .status(500)
                .json({
                  error: "Failed to register",
                  details: err.message,
                  code: err.code,
                });
            }
            res.status(201).json({ message: "User registered successfully!" });
          });
        },
      );
    });
  } catch (error) {
    console.error("❌ SERVER ERROR (Signup):", error);
    res.status(500).json({ error: "Server error", details: error.message });
  }
};

exports.login = (req, res) => {
  const { role, email, password } = req.body;
  const cleanRole = resolveStoredRoleName(role);

  if (normalizeRoleName(cleanRole) === "national ngo") {
    const nationalNgoQuery = `
            SELECT * FROM nngo
            WHERE TRIM(SignupEmail) = TRIM(?)
              AND (IsActive = 'T' OR IsActive = '1' OR IsActive = 1)
            LIMIT 1
        `;

    db.query(nationalNgoQuery, [email], (err, results) => {
      if (err) {
        console.error("❌ CRITICAL DB ERROR (National NGO Login):", err);
        return res
          .status(500)
          .json({
            error: "Database error",
            details: err.message,
            code: err.code,
          });
      }

      if (results.length === 0) {
        return res
          .status(400)
          .json({ error: "User not found or role mismatch" });
      }

      const user = results[0];
      if (
        String(password).trim() !== String(user.SignupPassword || "").trim()
      ) {
        return res.status(400).json({ error: "Incorrect password" });
      }

      res.status(200).json({
        message: "Login successful",
        user: {
          id: user.AcctId,
          role: "National NGO",
          username:
            user.AcctName || String(user.SignupEmail || "").split("@")[0],
          email: String(user.SignupEmail || "").trim(),
          UserSignUpId: user.AcctId,
          UserSignUpRole: "National NGO",
          UserSignUpEmail: String(user.SignupEmail || "").trim(),
          UserSignUpPassword: user.SignupPassword,
          ProfileRegId: user.AcctId,
          UserAtuorizedRegId: user.ParentAcctNo,
          UserSignIsActive: user.IsActive,
          SignupUserName: user.AcctName,
          AcctId: user.AcctId,
          AcctNo: user.AcctNo,
          AcctHead: user.AcctHead,
        },
      });
    });
    return;
  }

  ensureAuthSchema((schemaErr) => {
    if (schemaErr) {
      console.error("❌ DB ERROR (Ensure Auth Schema):", schemaErr);
      return res.status(500).json({
        error: "Database error",
        details: schemaErr.message,
        code: schemaErr.code,
      });
    }

    db.query(
      "SELECT * FROM userssignup WHERE TRIM(UserSignUpEmail) = TRIM(?) AND LOWER(TRIM(UserSignUpRole)) = LOWER(TRIM(?))",
      [email, cleanRole],
      async (err, results) => {
        if (err) {
          // ✅ This will print the EXACT reason to your Render logs
          console.error("❌ CRITICAL DB ERROR (Login):", err);
          // ✅ This will send the EXACT reason to your browser's Network tab
          return res
            .status(500)
            .json({
              error: "Database error",
              details: err.message,
              code: err.code,
            });
        }

        if (results.length === 0) {
          return res
            .status(400)
            .json({ error: "User not found or role mismatch" });
        }

        const user = results[0];
        const resolvedRole = resolveStoredRoleName(user.UserSignUpRole);

        if (String(user.UserSignIsActive) === "0") {
          return res
            .status(403)
            .json({ error: "Account is inactive or deleted" });
        }

        // Check password against the mapped column
        if (password !== user.UserSignUpPassword) {
          return res.status(400).json({ error: "Incorrect password" });
        }

        // ✅ Returning ALL columns exactly as they appear in the database for Local Storage
        res.status(200).json({
          message: "Login successful",
          user: {
            id: user.UserSignUpId,
            role: resolvedRole,
            username: user.SignupUserName || user.UserSignUpEmail.split("@")[0],
            email: user.UserSignUpEmail,
            UserSignUpId: user.UserSignUpId,
            UserSignUpRole: resolvedRole,
            UserSignUpEmail: user.UserSignUpEmail,
            UserSignUpPassword: user.UserSignUpPassword,
            ProfileRegId: user.ProfileRegId,
            UserAtuorizedRegId: user.UserAtuorizedRegId,
            UserSignIsActive: user.UserSignIsActive,
            SignupUserName: user.SignupUserName,
          },
        });
      },
    );
  });
};

exports.getUserInfo = (req, res) => {
  ensureAuthSchema((schemaErr) => {
    if (schemaErr) {
      console.error("❌ DB ERROR (Ensure Auth Schema):", schemaErr);
      return res
        .status(500)
        .json({
          error: "Database error while fetching roles",
          details: schemaErr.message,
          code: schemaErr.code,
        });
    }

    ensureDeveloperRole((roleErr) => {
      if (roleErr) {
        console.error("❌ DB ERROR (Ensure Developer Role):", roleErr);
        return res
          .status(500)
          .json({
            error: "Database error while fetching roles",
            details: roleErr.message,
            code: roleErr.code,
          });
      }

      // SMART FILTER: Only select roles where ActStatus is exactly 1
      db.query("SELECT * FROM userinfo WHERE ActStatus = 1", (err, results) => {
        if (err) {
          console.error("❌ DB ERROR (Get User Info):", err);
          return res
            .status(500)
            .json({
              error: "Database error while fetching roles",
              details: err.message,
              code: err.code,
            });
        }
        const nationalNgoRole = {
          UserInfoId: 0,
          UserType: "National NGO",
          UserRole: "Superadmin",
          ActStatus: 1,
        };
        const roleList = [...results];
        const hasNationalNgo = roleList.some(
          (role) => normalizeRoleName(role.UserType) === "national ngo",
        );
        const hasDeveloper = roleList.some(
          (role) =>
            normalizeRoleName(role.UserType) ===
            normalizeRoleName(developerRole.UserType),
        );

        if (!hasNationalNgo) roleList.unshift(nationalNgoRole);
        if (!hasDeveloper) {
          roleList.push({ UserInfoId: "developer", ...developerRole });
        }

        const seenRoleNames = new Set();
        const uniqueRoles = roleList.filter((role) => {
          const roleName = normalizeRoleName(role.UserType);
          if (!roleName || seenRoleNames.has(roleName)) return false;
          seenRoleNames.add(roleName);
          return true;
        });

        res.json(uniqueRoles);
      });
    });
  });
};

// ==========================================
// ROLE MANAGEMENT ENDPOINTS (userinfo table)
// ==========================================
exports.createUserRole = (req, res) => {
  const { UserType, UserRole, ActStatus } = req.body;
  db.query(
    "INSERT INTO userinfo (UserType, UserRole, ActStatus) VALUES (?, ?, ?)",
    [UserType, UserRole, ActStatus],
    (err, result) => {
      if (err) {
        console.error("❌ DB ERROR (Create Role):", err);
        return res
          .status(500)
          .json({
            error: "Database error",
            details: err.message,
            code: err.code,
          });
      }
      res
        .status(201)
        .json({ message: "Role added successfully", id: result.insertId });
    },
  );
};

exports.updateUserRole = (req, res) => {
  const { id } = req.params;
  const { UserType, UserRole, ActStatus } = req.body;
  db.query(
    "UPDATE userinfo SET UserType = ?, UserRole = ?, ActStatus = ? WHERE UserInfoId = ?",
    [UserType, UserRole, ActStatus, id],
    (err) => {
      if (err) {
        console.error("❌ DB ERROR (Update Role):", err);
        return res
          .status(500)
          .json({
            error: "Database error",
            details: err.message,
            code: err.code,
          });
      }
      res.json({ message: "Role updated successfully" });
    },
  );
};

exports.deleteUserRole = (req, res) => {
  const { id } = req.params;
  db.query("DELETE FROM userinfo WHERE UserInfoId = ?", [id], (err) => {
    if (err) {
      console.error("❌ DB ERROR (Delete Role):", err);
      return res
        .status(500)
        .json({
          error: "Database error",
          details: err.message,
          code: err.code,
        });
    }
    res.json({ message: "Role deleted successfully" });
  });
};
