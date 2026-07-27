import React, { useEffect, useState } from "react";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { API_BASE_URL, styles as sharedStyles } from "../config/constants";

const emptyForm = {
  SubmittedByName: "",
  ContactNo: "",
  Email: "",
  TokenCategory: "Complaint",
  Priority: "Normal",
  IssueTitle: "",
  IssueDescription: "",
  StateNGOName: "",
  DistrictNGOName: "",
  SupervisorName: "",
  AsthaDidiName: "",
};

const categoryOptions = [
  "Complaint",
  "Issue",
  "Grievance",
  "Query",
  "Conflict",
  "Escalation",
  "Other",
];

const priorityOptions = ["Low", "Normal", "High", "Urgent"];

const CreateToken = () => {
  const [formData, setFormData] = useState(emptyForm);
  const [tokens, setTokens] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const styles = {
    page: {
      display: "flex",
      flexDirection: "column",
      gap: "24px",
      width: "100%",
      minWidth: 0,
    },
    header: {
      ...sharedStyles.cardHeader,
      alignItems: "flex-start",
    },
    titleBlock: {
      display: "flex",
      flexDirection: "column",
      gap: "6px",
    },
    title: {
      margin: 0,
      color: "#566a7f",
      fontSize: "1.25rem",
      fontWeight: "600",
    },
    subtitle: {
      margin: 0,
      color: "#8b9aac",
      fontSize: "0.875rem",
      fontWeight: "400",
    },
    formGrid: {
      ...sharedStyles.formGrid,
      gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
    },
    wideField: {
      gridColumn: "1 / -1",
    },
    inputGroup: {
      ...sharedStyles.inputGroup,
    },
    label: {
      ...sharedStyles.label,
    },
    required: {
      color: "#ff3e1d",
      marginLeft: "3px",
    },
    input: {
      ...sharedStyles.input(false),
    },
    textarea: {
      ...sharedStyles.input(false),
      resize: "vertical",
      minHeight: "110px",
    },
    actions: {
      display: "flex",
      justifyContent: "flex-end",
      gap: "12px",
      marginTop: "8px",
      flexWrap: "wrap",
    },
    tableWrap: {
      width: "100%",
      overflowX: "auto",
    },
    table: {
      width: "100%",
      minWidth: "1100px",
      borderCollapse: "collapse",
      textAlign: "left",
    },
    th: {
      ...sharedStyles.th,
      whiteSpace: "nowrap",
    },
    td: {
      ...sharedStyles.td,
      verticalAlign: "top",
      maxWidth: "260px",
      overflowWrap: "anywhere",
    },
    statusBadge: {
      display: "inline-flex",
      alignItems: "center",
      padding: "4px 8px",
      borderRadius: "4px",
      backgroundColor: "#e8f3fc",
      color: "#2b84b8",
      fontSize: "0.75rem",
      fontWeight: "600",
      whiteSpace: "nowrap",
    },
    empty: {
      padding: "24px",
      color: "#8b9aac",
      textAlign: "center",
    },
    disabledButton: {
      opacity: 0.55,
      cursor: "not-allowed",
    },
  };

  const readLoggedInUser = () => {
    try {
      const userStr = localStorage.getItem("loggedInUser");
      return userStr ? JSON.parse(userStr) : null;
    } catch {
      return null;
    }
  };

  const fetchTokens = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/support-tokens`);
      if (!response.ok) throw new Error("Failed to load tokens.");
      const data = await response.json();
      setTokens(data);
    } catch (error) {
      toast.error(error.message || "Failed to load tokens.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const user = readLoggedInUser();
    if (user) {
      setFormData((current) => ({
        ...current,
        SubmittedByName:
          user.SignupUserName || user.username || user.name || current.SubmittedByName,
        Email: user.UserSignUpEmail || user.email || current.Email,
      }));
    }
    fetchTokens();
  }, []);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((current) => ({ ...current, [name]: value }));
  };

  const resetForm = () => {
    const user = readLoggedInUser();
    setFormData({
      ...emptyForm,
      SubmittedByName: user?.SignupUserName || user?.username || user?.name || "",
      Email: user?.UserSignUpEmail || user?.email || "",
    });
  };

  const validateForm = () => {
    if (!formData.SubmittedByName.trim()) return "Name is required.";
    if (!formData.ContactNo.trim()) return "Contact number is required.";
    if (!formData.IssueTitle.trim()) return "Issue title is required.";
    if (!formData.IssueDescription.trim()) return "Issue details are required.";
    return "";
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validationMessage = validateForm();
    if (validationMessage) {
      toast.error(validationMessage);
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(`${API_BASE_URL}/support-tokens`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Failed to create token.");

      toast.success(`Token created: ${result.TokenNo}`);
      resetForm();
      fetchTokens();
      window.dispatchEvent(new Event("support-token-created"));
    } catch (error) {
      toast.error(error.message || "Failed to create token.");
    } finally {
      setSaving(false);
    }
  };

  const formatDateTime = (token) => {
    const date = token.SubmittedDate || "-";
    const time = token.SubmittedTime ? String(token.SubmittedTime).slice(0, 8) : "";
    return `${date}${time ? ` ${time}` : ""}`;
  };

  const renderInput = ({
    name,
    label,
    required = false,
    type = "text",
    maxLength,
    placeholder,
  }) => (
    <div style={styles.inputGroup}>
      <label htmlFor={name} style={styles.label}>
        {label}
        {required && <span style={styles.required}>*</span>}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        value={formData[name]}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={handleChange}
        style={styles.input}
      />
    </div>
  );

  return (
    <div style={styles.page}>
      <ToastContainer autoClose={3000} position="top-right" />

      <div style={sharedStyles.card}>
        <div style={styles.header}>
          <div style={styles.titleBlock}>
            <h4 style={styles.title}>Create Token</h4>
            <p style={styles.subtitle}>Support, complaints, issues, grievances, queries, conflicts, and escalations</p>
          </div>
        </div>

        <div style={sharedStyles.cardBody}>
          <form onSubmit={handleSubmit}>
            <div style={styles.formGrid}>
              {renderInput({
                name: "SubmittedByName",
                label: "Name",
                required: true,
                maxLength: 120,
                placeholder: "Full name",
              })}
              {renderInput({
                name: "ContactNo",
                label: "Contact No",
                required: true,
                maxLength: 20,
                placeholder: "Contact number",
              })}
              {renderInput({
                name: "Email",
                label: "Email",
                type: "email",
                maxLength: 120,
                placeholder: "Email address",
              })}

              <div style={styles.inputGroup}>
                <label htmlFor="TokenCategory" style={styles.label}>
                  Category<span style={styles.required}>*</span>
                </label>
                <select
                  id="TokenCategory"
                  name="TokenCategory"
                  value={formData.TokenCategory}
                  onChange={handleChange}
                  style={styles.input}
                >
                  {categoryOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>

              <div style={styles.inputGroup}>
                <label htmlFor="Priority" style={styles.label}>
                  Priority
                </label>
                <select
                  id="Priority"
                  name="Priority"
                  value={formData.Priority}
                  onChange={handleChange}
                  style={styles.input}
                >
                  {priorityOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>

              {renderInput({
                name: "IssueTitle",
                label: "Issue Title",
                required: true,
                maxLength: 180,
                placeholder: "Short issue title",
              })}

              <div style={{ ...styles.inputGroup, ...styles.wideField }}>
                <label htmlFor="IssueDescription" style={styles.label}>
                  Issue Details<span style={styles.required}>*</span>
                </label>
                <textarea
                  id="IssueDescription"
                  name="IssueDescription"
                  value={formData.IssueDescription}
                  placeholder="Write the complaint, issue, grievance, query, conflict, or escalation details"
                  onChange={handleChange}
                  style={styles.textarea}
                />
              </div>

              {renderInput({
                name: "StateNGOName",
                label: "State NGO",
                maxLength: 180,
                placeholder: "Optional",
              })}
              {renderInput({
                name: "DistrictNGOName",
                label: "District NGO",
                maxLength: 180,
                placeholder: "Optional",
              })}
              {renderInput({
                name: "SupervisorName",
                label: "Supervisor",
                maxLength: 180,
                placeholder: "Optional",
              })}
              {renderInput({
                name: "AsthaDidiName",
                label: "Astha Didi",
                maxLength: 180,
                placeholder: "Optional",
              })}
            </div>

            <div style={styles.actions}>
              <button
                type="button"
                style={sharedStyles.btnOutline}
                onClick={resetForm}
              >
                Reset
              </button>
              <button
                type="submit"
                disabled={saving}
                style={{
                  ...sharedStyles.btnPrimary,
                  ...(saving ? styles.disabledButton : {}),
                }}
              >
                {saving ? "Saving..." : "Submit"}
              </button>
            </div>
          </form>
        </div>
      </div>

      <div style={sharedStyles.card}>
        <div style={styles.header}>
          <div style={styles.titleBlock}>
            <h4 style={styles.title}>Submitted Tokens</h4>
            <p style={styles.subtitle}>All support tokens submitted by users</p>
          </div>
        </div>

        <div style={sharedStyles.cardBody}>
          {loading ? (
            <div style={styles.empty}>Loading submitted tokens...</div>
          ) : tokens.length === 0 ? (
            <div style={styles.empty}>No tokens submitted yet.</div>
          ) : (
            <div style={styles.tableWrap}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Token No</th>
                    <th style={styles.th}>Date & Time</th>
                    <th style={styles.th}>Name</th>
                    <th style={styles.th}>Contact</th>
                    <th style={styles.th}>Category</th>
                    <th style={styles.th}>Priority</th>
                    <th style={styles.th}>Issue</th>
                    <th style={styles.th}>Details</th>
                    <th style={styles.th}>State NGO</th>
                    <th style={styles.th}>District NGO</th>
                    <th style={styles.th}>Supervisor</th>
                    <th style={styles.th}>Astha Didi</th>
                    <th style={styles.th}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {tokens.map((token) => (
                    <tr key={token.TokenId}>
                      <td style={styles.td}>{token.TokenNo}</td>
                      <td style={styles.td}>{formatDateTime(token)}</td>
                      <td style={styles.td}>{token.SubmittedByName}</td>
                      <td style={styles.td}>{token.ContactNo}</td>
                      <td style={styles.td}>{token.TokenCategory}</td>
                      <td style={styles.td}>{token.Priority}</td>
                      <td style={styles.td}>{token.IssueTitle}</td>
                      <td style={styles.td}>{token.IssueDescription}</td>
                      <td style={styles.td}>{token.StateNGOName || "-"}</td>
                      <td style={styles.td}>{token.DistrictNGOName || "-"}</td>
                      <td style={styles.td}>{token.SupervisorName || "-"}</td>
                      <td style={styles.td}>{token.AsthaDidiName || "-"}</td>
                      <td style={styles.td}>
                        <span style={styles.statusBadge}>{token.Status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CreateToken;
