import React, { useEffect, useState } from "react";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { API_BASE_URL, styles as sharedStyles } from "../config/constants";

const ReportGeneration = () => {
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState("");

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
    actionGroup: {
      display: "flex",
      gap: "10px",
      flexWrap: "wrap",
    },
    tableWrap: {
      width: "100%",
      overflowX: "auto",
    },
    table: {
      width: "100%",
      minWidth: "720px",
      borderCollapse: "collapse",
      textAlign: "left",
    },
    th: {
      ...sharedStyles.th,
      whiteSpace: "nowrap",
    },
    td: {
      ...sharedStyles.td,
      verticalAlign: "middle",
    },
    tableName: {
      color: "#566a7f",
      fontWeight: "600",
    },
    tag: {
      display: "inline-flex",
      alignItems: "center",
      padding: "4px 8px",
      borderRadius: "4px",
      backgroundColor: "#e8f3fc",
      color: "#2b84b8",
      fontSize: "0.75rem",
      fontWeight: "600",
    },
    empty: {
      padding: "24px",
      color: "#8b9aac",
      textAlign: "center",
    },
    btnSecondary: {
      ...sharedStyles.btnOutline,
      color: "#2b84b8",
      borderColor: "#2b84b8",
    },
    disabledButton: {
      opacity: 0.55,
      cursor: "not-allowed",
    },
  };

  const fetchTables = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/reports/tables`);
      if (!response.ok) throw new Error("Failed to load report tables.");
      const data = await response.json();
      setTables(data);
    } catch (error) {
      toast.error(error.message || "Failed to load report tables.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTables();
  }, []);

  const extractFileName = (disposition, fallback) => {
    const match = /filename="?([^"]+)"?/i.exec(disposition || "");
    return match?.[1] || fallback;
  };

  const downloadReport = async (tableName, format) => {
    const downloadKey = `${tableName}-${format}`;
    setDownloading(downloadKey);

    try {
      const response = await fetch(
        `${API_BASE_URL}/reports/${format}/${encodeURIComponent(tableName)}`,
      );
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Report download failed.");
      }

      const blob = await response.blob();
      const fileName = extractFileName(
        response.headers.get("Content-Disposition"),
        `${tableName}-${format}.${format === "excel" ? "xlsx" : "pdf"}`,
      );
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success("Report downloaded successfully.");
    } catch (error) {
      toast.error(error.message || "Report download failed.");
    } finally {
      setDownloading("");
    }
  };

  const renderDownloadButton = (tableName, format, label, primary = false) => {
    const downloadKey = `${tableName}-${format}`;
    const isBusy = downloading === downloadKey;
    return (
      <button
        type="button"
        style={{
          ...(primary ? sharedStyles.btnPrimary : styles.btnSecondary),
          ...(isBusy ? styles.disabledButton : {}),
        }}
        disabled={isBusy}
        onClick={() => downloadReport(tableName, format)}
      >
        {isBusy ? "Downloading..." : label}
      </button>
    );
  };

  return (
    <div style={styles.page}>
      <ToastContainer autoClose={3000} position="top-right" />
      <div style={sharedStyles.card}>
        <div style={styles.header}>
          <div style={styles.titleBlock}>
            <h4 style={styles.title}>Report Generation</h4>
            <p style={styles.subtitle}>Database table exports</p>
          </div>
          <div style={styles.actionGroup}>
            {renderDownloadButton("all", "excel", "All Tables Excel", true)}
            {renderDownloadButton("all", "pdf", "All Tables PDF")}
          </div>
        </div>

        <div style={sharedStyles.cardBody}>
          {loading ? (
            <div style={styles.empty}>Loading report tables...</div>
          ) : tables.length === 0 ? (
            <div style={styles.empty}>No report tables are available.</div>
          ) : (
            <div style={styles.tableWrap}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Table</th>
                    <th style={styles.th}>Database Name</th>
                    <th style={styles.th}>Excel</th>
                    <th style={styles.th}>PDF</th>
                  </tr>
                </thead>
                <tbody>
                  {tables.map((table) => (
                    <tr key={table.name}>
                      <td style={styles.td}>
                        <span style={styles.tableName}>{table.label}</span>
                      </td>
                      <td style={styles.td}>
                        <span style={styles.tag}>{table.name}</span>
                      </td>
                      <td style={styles.td}>
                        {renderDownloadButton(
                          table.name,
                          "excel",
                          "Excel",
                        )}
                      </td>
                      <td style={styles.td}>
                        {renderDownloadButton(table.name, "pdf", "PDF")}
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

export default ReportGeneration;
