import React, { useState, useEffect, useRef, useMemo } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import Select from "react-select";
import { toast } from "react-toastify";

import {
  API_BASE_URL,
  DUMMY_AVATAR,
  extractBase64,
  styles,
  FormInput,
} from "../config/constants";
import { asthaMaaSchema } from "./forms/AsthaMaaForm";
import {
  getSafeUser,
  PasswordInput,
  validateUniqueFields,
} from "./AccountSharedUtils";

const formatDisplayDate = (dbDateStr) => {
  if (!dbDateStr) return "-";
  return String(dbDateStr).substring(0, 10);
};

const missingAadhaarSuffix = "000000000000";
const digitsOnly = (value) => String(value ?? "").replace(/\D/g, "");

const generateRandom12DigitSuffix = () => {
  let suffix = "";
  do {
    if (globalThis.crypto?.getRandomValues) {
      const values = new Uint8Array(12);
      globalThis.crypto.getRandomValues(values);
      suffix = Array.from(values, (value) => String(value % 10)).join("");
    } else {
      suffix = Array.from({ length: 12 }, () =>
        String(Math.floor(Math.random() * 10)),
      ).join("");
    }
  } while (suffix === missingAadhaarSuffix);
  return suffix;
};

const getApprovalRegNoSuffix = (member) => {
  const storedRegNo = digitsOnly(member.AsthaMaRegNo);
  if (storedRegNo.length >= 16 && !storedRegNo.endsWith(missingAadhaarSuffix)) {
    return storedRegNo.slice(4);
  }

  const aadhaarNo = digitsOnly(member.AsthaMaAadharNo);
  if (aadhaarNo.length === 12 && aadhaarNo !== missingAadhaarSuffix) {
    return aadhaarNo;
  }

  return generateRandom12DigitSuffix();
};

const AsthaMaaModal = ({ member, mode, onClose, onSuccess }) => {
  const isView = mode === "view";
  const cleanInitialImage =
    extractBase64(member.AsthaMaProfileImage) || DUMMY_AVATAR;
  const [profileImage, setProfileImage] = useState(cleanInitialImage);
  const fileInputRef = useRef(null);
  const [dbStates, setDbStates] = useState([]);
  const [dbDistricts, setDbDistricts] = useState([]);

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(asthaMaaSchema),
    mode: "onChange",
    defaultValues: {
      joiningAmount: String(member.AsthaMaJoiningAmt || "105"),
      walletBalance: String(member.AsthaMaWalletBalance || "0"),
      fullName: member.AsthaMaUserName || "",
      sdwOf: member.AsthaMaGuardianName || "",
      dob: member.AsthaMaDOB ? String(member.AsthaMaDOB).substring(0, 10) : "",
      guardianContactNo: member.AsthaMaGuardianContactNo || "",
      state: null,
      district: null,
      city: member.AsthaMaCity || "",
      block: member.AsthaMaBlockName || "",
      postOffice: member.AsthaMaPO || "",
      policeStation: member.AsthaMaPS || "",
      gramPanchayet: member.AsthaMaGramPanchayet || "",
      village: member.AsthaMaVillage || "",
      pinCode: String(member.AsthaMaPincode || ""),
      mobileNo: member.AsthaMaContactNo || "",
      email: member.AsthaMaMailId || "",
      userName: member.AsthaMaSignupUserName || "",
      password: member.AsthaMaSignupPassword || "",
      bankName: member.AsthaMaBankName || "",
      branchName: member.AsthaMaBranchName || "",
      accountNo: member.AsthaMaBankAcctNo || "",
      ifsCode: member.AsthaMaIFSCode || "",
      panNo: member.AsthaMaPanNo || "",
      aadharNo: member.AsthaMaAadharNo || "",
      deactivateConfirm: false,
    },
  });

  const selectedState = watch("state");

  useEffect(() => {
    fetch(`${API_BASE_URL}/states`)
      .then((res) => res.json())
      .then((data) => {
        const formattedStates = data.map((s) => ({
          value: s.StateId,
          label: s.StateName,
        }));
        setDbStates(formattedStates);
        if (member.AsthaMaStateName) {
          const matchedState = formattedStates.find(
            (s) => s.label === member.AsthaMaStateName,
          );
          if (matchedState) setValue("state", matchedState);
        }
      });
  }, [member.AsthaMaStateName, setValue]);

  useEffect(() => {
    if (selectedState && selectedState.value) {
      fetch(`${API_BASE_URL}/districts/${selectedState.value}`)
        .then((res) => res.json())
        .then((data) => {
          const formattedDistricts = data.map((d) => ({
            value: d.DistId,
            label: d.DistName,
          }));
          setDbDistricts(formattedDistricts);
          if (member.AsthaMaDistName) {
            const matchedDist = formattedDistricts.find(
              (d) => d.label === member.AsthaMaDistName,
            );
            if (matchedDist) setValue("district", matchedDist);
          }
        });
    } else {
      setDbDistricts([]);
    }
  }, [selectedState, member.AsthaMaDistName, setValue]);

  const handleUploadClick = () => {
    if (!isView && fileInputRef.current) fileInputRef.current.click();
  };

  const handleFileChange = (event) => {
    if (isView) return;
    const file = event.target.files[0];
    if (file) {
      if (file.size > 800000) return toast.warning("Image size exceeds 800KB.");
      const reader = new FileReader();
      reader.onloadend = () => setProfileImage(reader.result);
      reader.readAsDataURL(file);
    }
  };

  const handleResetImage = () => {
    if (isView) return;
    setProfileImage(DUMMY_AVATAR);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const onSubmit = async (data) => {
    // ✅ FIXED: Checks Email ID and optional Contact Number for duplicates
    const checks = [
      {
        table: "asthama_reg",
        column: "AsthaMaMailId",
        value: data.email,
        idColumn: "AsthaMaRegId",
        idValue: member.AsthaMaRegId,
        label: "Email ID",
      },
      ...(data.mobileNo?.trim()
        ? [
            {
              table: "asthama_reg",
              column: "AsthaMaContactNo",
              value: data.mobileNo.trim(),
              idColumn: "AsthaMaRegId",
              idValue: member.AsthaMaRegId,
              label: "Contact Number",
            },
          ]
        : []),
    ];

    if (!(await validateUniqueFields(checks))) return;

    const stateName = data.state ? data.state.label : "";
    const districtName = data.district ? data.district.label : "";

    const dbPayload = {
      ...member,
      AsthaMaProfileImage: profileImage === DUMMY_AVATAR ? null : profileImage,
      AsthaMaUserName: data.fullName,
      AsthaMaGuardianName: data.sdwOf || "",
      AsthaMaDOB: data.dob,
      AsthaMaGuardianContactNo: data.guardianContactNo || "",
      AsthaMaStateName: stateName,
      AsthaMaDistName: districtName,
      AsthaMaCity: data.city || "",
      AsthaMaBlockName: data.block || "",
      AsthaMaPO: data.postOffice || "",
      AsthaMaPS: data.policeStation || "",
      AsthaMaGramPanchayet: data.gramPanchayet || "",
      AsthaMaVillage: data.village || "",
      AsthaMaPincode: parseInt(data.pinCode),
      AsthaMaContactNo: data.mobileNo?.trim() || "",
      AsthaMaMailId: data.email,
      AsthaMaSignupUserName: data.userName,
      AsthaMaSignupEmail: data.email,
      AsthaMaSignupPassword: data.password,
      AsthaMaBankName: data.bankName || "",
      AsthaMaBranchName: data.branchName || "",
      AsthaMaBankAcctNo: data.accountNo || "0",
      AsthaMaIFSCode: data.ifsCode || "",
      AsthaMaPanNo: data.panNo || "",
      AsthaMaAadharNo: data.aadharNo?.trim() || "",
      AsthaMaJoiningAmt: parseInt(data.joiningAmount) || 105,
      AsthaMaWalletBalance: parseInt(data.walletBalance) || 0,
    };

    if (dbPayload.AsthaMaDOB)
      dbPayload.AsthaMaDOB = String(dbPayload.AsthaMaDOB).substring(0, 10);

    try {
      toast.loading("Updating Astha Maa...", { toastId: "update" });
      const res = await fetch(
        `${API_BASE_URL}/asthamaa/${member.AsthaMaRegId}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(dbPayload),
        },
      );
      toast.dismiss("update");
      if (res.ok) {
        toast.success("Astha Maa updated successfully!", {
          position: "top-right",
        });
        onSuccess();
      } else {
        toast.error("Failed to update. Check backend logs.", {
          position: "top-right",
        });
      }
    } catch (error) {
      toast.dismiss("update");
      toast.error("Network error.", { position: "top-right" });
    }
  };

  return (
    <div style={styles.modalOverlay}>
      <div style={{ ...styles.modalContent, maxWidth: "1000px", padding: "0" }}>
        <div style={styles.cardHeader}>
          <h5 style={{ margin: 0 }}>
            {isView ? "View" : "Edit"} Astha Maa Details
          </h5>
          <button style={styles.closeBtn} onClick={onClose}>
            ×
          </button>
        </div>
        <div style={styles.cardBody}>
          <div style={styles.profileSection}>
            <img
              src={profileImage}
              alt="Profile Avatar"
              style={styles.avatar}
            />
            <div>
              <p style={styles.hintText}>
                <strong>Status:</strong>{" "}
                {Number(member.AsthaMaIsActive) === 2 ? "Approved" : "Pending"}
              </p>
              {Number(member.AsthaMaIsActive) === 2 &&
                member.AsthaMaAprovedBy && (
                  <>
                    <p style={styles.hintText}>
                      <strong>Approved By:</strong>{" "}
                      {member.ApproverDisplayName || member.AsthaMaAprovedBy}
                    </p>
                    <p style={styles.hintText}>
                      <strong>Approval Date:</strong>{" "}
                      {formatDisplayDate(member.AsthaMaAprovalDate)}
                    </p>
                  </>
                )}
              {!isView && (
                <div style={styles.buttonGroup}>
                  <button
                    type="button"
                    style={styles.btnOutline}
                    onClick={handleUploadClick}
                  >
                    Change photo
                  </button>
                  <button
                    type="button"
                    style={styles.btnOutline}
                    onClick={handleResetImage}
                  >
                    Reset
                  </button>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    accept="image/png, image/jpeg, image/gif"
                    style={{ display: "none" }}
                  />
                </div>
              )}
            </div>
          </div>
          <form
            onSubmit={handleSubmit(
              onSubmit,
              () => !isView && toast.error("Check red fields!"),
            )}
          >
            <h6 style={styles.sectionHeader}>Astha Maa Information</h6>
            <div style={styles.formGrid}>
              <Controller
                name="joiningAmount"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label="Joining Amount *"
                    id="edit_joiningAmount"
                    error={errors.joiningAmount}
                    disabled={true}
                    {...field}
                  />
                )}
              />
              <Controller
                name="walletBalance"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label="Wallet Balance *"
                    id="edit_walletBalance"
                    error={errors.walletBalance}
                    disabled={true}
                    {...field}
                  />
                )}
              />
            </div>

            <h6 style={styles.sectionHeader}>Personal Details</h6>
            <div style={styles.formGrid}>
              <Controller
                name="fullName"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label="Full Name *"
                    id="edit_fullName"
                    error={errors.fullName}
                    disabled={isView}
                    {...field}
                  />
                )}
              />
              <Controller
                name="sdwOf"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label="S/D/W of"
                    id="edit_sdwOf"
                    error={errors.sdwOf}
                    disabled={isView}
                    {...field}
                  />
                )}
              />
              <Controller
                name="dob"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label="Date of Birth *"
                    id="edit_dob"
                    error={errors.dob}
                    type="date"
                    disabled={isView}
                    {...field}
                  />
                )}
              />
              <Controller
                name="guardianContactNo"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label="Guardian Contact no *"
                    id="edit_guardianContactNo"
                    error={errors.guardianContactNo}
                    disabled={isView}
                    {...field}
                  />
                )}
              />
            </div>

            <h6 style={styles.sectionHeader}>Postal Address Information</h6>
            <div style={styles.formGrid}>
              <div style={styles.inputGroup}>
                <label style={styles.label}>Select State *</label>
                <Controller
                  name="state"
                  control={control}
                  render={({ field }) => (
                    <Select
                      {...field}
                      options={dbStates}
                      placeholder={member.AsthaMaStateName || "Select..."}
                      styles={{
                        ...styles.selectStyles(!!errors.state),
                        menuPortal: (base) => ({ ...base, zIndex: 99999 }),
                        menu: (base) => ({ ...base, zIndex: 99999 }),
                      }}
                      isDisabled={isView}
                      menuPortalTarget={document.body}
                      menuPosition="fixed"
                    />
                  )}
                />
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.label}>District *</label>
                <Controller
                  name="district"
                  control={control}
                  render={({ field }) => (
                    <Select
                      {...field}
                      options={dbDistricts}
                      placeholder={member.AsthaMaDistName || "Select..."}
                      styles={{
                        ...styles.selectStyles(!!errors.district),
                        menuPortal: (base) => ({ ...base, zIndex: 99999 }),
                        menu: (base) => ({ ...base, zIndex: 99999 }),
                      }}
                      isDisabled={isView || !selectedState}
                      menuPortalTarget={document.body}
                      menuPosition="fixed"
                    />
                  )}
                />
              </div>
              <Controller
                name="city"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label="City"
                    id="edit_city"
                    error={errors.city}
                    disabled={isView}
                    {...field}
                  />
                )}
              />
              <Controller
                name="block"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label="Block *"
                    id="edit_block"
                    error={errors.block}
                    disabled={isView}
                    {...field}
                  />
                )}
              />
              <Controller
                name="postOffice"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label="Post Office"
                    id="edit_postOffice"
                    error={errors.postOffice}
                    disabled={isView}
                    {...field}
                  />
                )}
              />
              <Controller
                name="policeStation"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label="Police Station"
                    id="edit_policeStation"
                    error={errors.policeStation}
                    disabled={isView}
                    {...field}
                  />
                )}
              />
              <Controller
                name="gramPanchayet"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label="Gram Panchayet *"
                    id="edit_gramPanchayet"
                    error={errors.gramPanchayet}
                    disabled={isView}
                    {...field}
                  />
                )}
              />
              <Controller
                name="village"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label="Village *"
                    id="edit_village"
                    error={errors.village}
                    disabled={isView}
                    {...field}
                  />
                )}
              />
              <Controller
                name="pinCode"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label="Pin Code *"
                    id="edit_pinCode"
                    error={errors.pinCode}
                    disabled={isView}
                    {...field}
                  />
                )}
              />
              <Controller
                name="mobileNo"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label="Contact Number"
                    id="edit_mobileNo"
                    error={errors.mobileNo}
                    placeholder="Mobile No."
                    type="tel"
                    maxLength={15}
                    disabled={isView}
                    {...field}
                  />
                )}
              />
              <Controller
                name="aadharNo"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label="Aadhar No"
                    id="edit_aadharNo"
                    error={errors.aadharNo}
                    placeholder="Aadhar No"
                    type="text"
                    maxLength={12}
                    disabled={isView}
                    {...field}
                  />
                )}
              />
            </div>

            <h6 style={styles.sectionHeader}>Login & Account Setup</h6>
            <div style={styles.formGrid}>
              <Controller
                name="userName"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label={
                      <>
                        User Name <span style={{ color: "#ff3e1d" }}>*</span>
                      </>
                    }
                    id="edit_userName"
                    error={errors.userName}
                    disabled={isView}
                    type="text"
                    readOnly
                    {...field}
                  />
                )}
              />
              <Controller
                name="email"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label={
                      <>
                        Email ID (For Login){" "}
                        <span style={{ color: "#ff3e1d" }}>*</span>
                      </>
                    }
                    id="edit_email"
                    error={errors.email}
                    disabled
                    readOnly
                    type="email"
                    maxLength={100}
                    {...field}
                  />
                )}
              />
              <Controller
                name="password"
                control={control}
                render={({ field }) => (
                  <PasswordInput
                    label={
                      <>
                        Set New Password{" "}
                        <span style={{ color: "#ff3e1d" }}>*</span>
                      </>
                    }
                    id="edit_password"
                    error={errors.password}
                    disabled={isView}
                    {...field}
                  />
                )}
              />
            </div>

            {/* ✅ SECURELY COMMENTED OUT: Banking & Payment Details Section inside Modal */}
            {/* <h6 style={styles.sectionHeader}>Banking & Payment Details</h6>
            <div style={styles.formGrid}>
              <Controller
                name="bankName"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label="Bank Name"
                    id="edit_bankName"
                    error={errors.bankName}
                    disabled
                    readOnly
                    {...field}
                  />
                )}
              />
              <Controller
                name="branchName"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label="Branch Name"
                    id="edit_branchName"
                    error={errors.branchName}
                    disabled
                    readOnly
                    {...field}
                  />
                )}
              />
              <Controller
                name="accountNo"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label="Account No"
                    id="edit_accountNo"
                    error={errors.accountNo}
                    disabled
                    readOnly
                    {...field}
                  />
                )}
              />
              <Controller
                name="ifsCode"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label="IFS Code"
                    id="edit_ifsCode"
                    error={errors.ifsCode}
                    disabled
                    readOnly
                    {...field}
                  />
                )}
              />
              <Controller
                name="panNo"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label="PAN No"
                    id="edit_panNo"
                    error={errors.panNo}
                    disabled
                    readOnly
                    {...field}
                  />
                )}
              />
              <Controller
                name="aadharNo"
                control={control}
                render={({ field }) => (
                  <FormInput
                    label="Aadhar No *"
                    id="edit_aadharNo"
                    error={errors.aadharNo}
                    disabled
                    readOnly
                    {...field}
                  />
                )}
              />
            </div> */}

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                marginTop: "32px",
                gap: "10px",
              }}
            >
              <button type="button" style={styles.btnOutline} onClick={onClose}>
                {isView ? "Close" : "Cancel"}
              </button>
              {!isView && (
                <button type="submit" style={styles.btnPrimary}>
                  Save Changes
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

const AsthaMaaTable = ({ refreshTrigger, externalFilters }) => {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [userRole, setUserRole] = useState("");
  const [userName, setUserName] = useState("");
  const [userId, setUserId] = useState("");

  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(5);
  const [sortConfig, setSortConfig] = useState(null);

  const [globalSearch, setGlobalSearch] = useState("");
  const [filters, setFilters] = useState({
    state: "",
    district: "",
    status: "",
  });

  const [viewModal, setViewModal] = useState(false);
  const [editModal, setEditModal] = useState(false);
  const [deleteModal, setDeleteModal] = useState(false);
  const [approveModal, setApproveModal] = useState(false);
  const [selectedRow, setSelectedRow] = useState(null);

  const [approvalData, setApprovalData] = useState({ id: "", dbDate: "" });

  useEffect(() => {
    const user = getSafeUser();
    if (user) {
      setUserRole(user.role || user.UserSignUpRole || "");
      setUserName(user.username || "");
      setUserId(user.UserSignUpId || user.id || "");
    }
  }, []);

  const fetchMembers = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/asthamaa`);
      if (!res.ok) throw new Error("Failed to fetch table data");
      let data = await res.json();

      data = data.filter((member) => String(member.AsthaMaIsActive) !== "0");

      const user = getSafeUser();
      if (user) {
        if (user.role === "Astha Didi") {
          data = data.filter(
            (member) =>
              String(member.AsthaMaCreatedByAuthRegId) ===
              String(user.id || user.UserSignUpId),
          );
        } else if (user.role === "Astha Maa") {
          data = data.filter(
            (member) =>
              String(member.AsthaMaRegId) === String(user.ProfileRegId),
          );
        }
      }
      setMembers(data);
    } catch (error) {
      toast.error("Failed to load table data.", { position: "top-right" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMembers();
  }, [refreshTrigger]);

  const filteredMembers = useMemo(() => {
    const isNationalNgo = (userRole || "").toLowerCase() === "national ngo";
    if (
      userRole === "National NGO" ||
      userRole === "State Super Administrator" ||
      userRole === "District Administrator"
    ) {
      if (
        (isNationalNgo && !externalFilters?.filterStateNgo) ||
        !externalFilters?.filterMotherNgo ||
        !externalFilters?.filterState ||
        !externalFilters?.filterDistrict ||
        !externalFilters?.filterSupervisor ||
        !externalFilters?.filterAsthaDidi
      ) {
        return [];
      }
    } else if (userRole === "Supervisor") {
      if (
        !externalFilters?.filterMotherNgo ||
        !externalFilters?.filterState ||
        !externalFilters?.filterDistrict ||
        !externalFilters?.filterAsthaDidi
      ) {
        return [];
      }
    }

    return members.filter((member) => {
      let matchesSearch = true;
      if (globalSearch) {
        const searchLower = globalSearch.toLowerCase();
        matchesSearch = Object.values(member).some(
          (val) => val && String(val).toLowerCase().includes(searchLower),
        );
      }

      let matchesState = true;
      if (externalFilters?.filterState) {
        const dbState = member.AsthaMaStateName
          ? String(member.AsthaMaStateName).trim().toLowerCase()
          : "";
        const filterState = String(externalFilters.filterState.label)
          .trim()
          .toLowerCase();
        matchesState = dbState === filterState;
      }

      let matchesDistrict = true;
      if (externalFilters?.filterDistrict) {
        const dbDist = member.AsthaMaDistName
          ? String(member.AsthaMaDistName).trim().toLowerCase()
          : "";
        const filterDist = String(externalFilters.filterDistrict.label)
          .trim()
          .toLowerCase();
        matchesDistrict = dbDist === filterDist;
      }

      let matchesMotherNgo = true;
      if (externalFilters?.filterMotherNgo) {
        const dbDist = member.AsthaMaDistName
          ? String(member.AsthaMaDistName).trim().toLowerCase()
          : "";
        const ngoDist = externalFilters.filterMotherNgo.districtName
          ? String(externalFilters.filterMotherNgo.districtName)
              .trim()
              .toLowerCase()
          : "";
        matchesMotherNgo =
          member.DistNGORegId != null
            ? String(member.DistNGORegId) ===
              String(externalFilters.filterMotherNgo.value)
            : dbDist === ngoDist;
      }

      let matchesStateNgo = true;
      if (externalFilters?.filterStateNgo) {
        const rowStateNgoId =
          member.StateNGORegId || member.ResolvedStateNGORegId;
        matchesStateNgo =
          String(rowStateNgoId) ===
          String(externalFilters.filterStateNgo.value);
      }

      let matchesSupervisor = true;
      if (userRole === "Supervisor") {
        matchesSupervisor = true;
      } else if (externalFilters?.filterSupervisor) {
        matchesSupervisor =
          String(member.AsthaMaCreatedByAuthRegId) ===
            String(externalFilters.filterSupervisor.userSignUpId) ||
          String(member.SupRegId) ===
            String(externalFilters.filterSupervisor.value);
      }

      let matchesAsthaDidi = true;
      if (externalFilters?.filterAsthaDidi) {
        matchesAsthaDidi =
          String(member.AsthaDidiRegId) ===
          String(externalFilters.filterAsthaDidi.value);
      }

      const statusStr =
        Number(member.AsthaMaIsActive) === 2 ? "Approved" : "Pending";
      const matchesStatus = filters.status
        ? statusStr === filters.status
        : true;

      return (
        matchesSearch &&
        matchesStateNgo &&
        matchesState &&
        matchesDistrict &&
        matchesMotherNgo &&
        matchesSupervisor &&
        matchesAsthaDidi &&
        matchesStatus
      );
    });
  }, [members, globalSearch, filters, externalFilters, userRole]);

  const sortedMembers = useMemo(() => {
    let sortableItems = [...filteredMembers];
    if (sortConfig !== null) {
      sortableItems.sort((a, b) => {
        let aVal = a[sortConfig.key] || "";
        let bVal = b[sortConfig.key] || "";
        if (typeof aVal === "string") aVal = aVal.toLowerCase();
        if (typeof bVal === "string") bVal = bVal.toLowerCase();
        if (aVal < bVal) return sortConfig.direction === "ascending" ? -1 : 1;
        if (aVal > bVal) return sortConfig.direction === "ascending" ? 1 : -1;
        return 0;
      });
    }
    return sortableItems;
  }, [filteredMembers, sortConfig]);

  const requestSort = (key) => {
    let direction = "ascending";
    if (
      sortConfig &&
      sortConfig.key === key &&
      sortConfig.direction === "ascending"
    )
      direction = "descending";
    setSortConfig({ key, direction });
  };

  const getSortIcon = (columnName) => {
    if (!sortConfig || sortConfig.key !== columnName)
      return <span style={{ opacity: 0.3, marginLeft: "4px" }}>↕</span>;
    return sortConfig.direction === "ascending" ? (
      <span style={{ marginLeft: "4px" }}>▲</span>
    ) : (
      <span style={{ marginLeft: "4px" }}>▼</span>
    );
  };

  const totalPages = Math.max(1, Math.ceil(sortedMembers.length / rowsPerPage));
  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(1);
  }, [sortedMembers.length, totalPages, currentPage]);

  const indexOfLastMember = currentPage * rowsPerPage;
  const indexOfFirstMember = indexOfLastMember - rowsPerPage;
  const currentMembers = sortedMembers.slice(
    indexOfFirstMember,
    indexOfLastMember,
  );
  const handleNextPage = () =>
    setCurrentPage((prev) => Math.min(prev + 1, totalPages));
  const handlePrevPage = () => setCurrentPage((prev) => Math.max(prev - 1, 1));
  const handleRowsChange = (e) => {
    setRowsPerPage(Number(e.target.value));
    setCurrentPage(1);
  };

  const openModal = async (type, member) => {
    setSelectedRow({ ...member });
    if (type === "view") setViewModal(true);
    if (type === "edit") setEditModal(true);
    if (type === "delete") setDeleteModal(true);
    if (type === "approve") {
      setApproveModal(true);
      setApprovalData({ id: "Generating...", dbDate: "" });

      const d = new Date();
      const utc = d.getTime() + d.getTimezoneOffset() * 60000;
      const istDate = new Date(utc + 3600000 * 5.5);
      const dbDate = istDate.toISOString().split("T")[0];

      let stateId = "00";
      let distId = "00";

      try {
        const stateRes = await fetch(`${API_BASE_URL}/states`);
        const states = await stateRes.json();
        const stateObj = states.find(
          (s) => s.StateName === member.AsthaMaStateName,
        );

        if (stateObj) {
          stateId = String(stateObj.StateId).padStart(2, "0");
          const distRes = await fetch(
            `${API_BASE_URL}/districts/${stateObj.StateId}`,
          );
          const dists = await distRes.json();
          const distObj = dists.find(
            (d) => d.DistName === member.AsthaMaDistName,
          );

          if (distObj) {
            distId = String(distObj.DistId).padStart(2, "0");
          }
        }
      } catch (e) {
        console.error(
          "Error fetching state/dist IDs for approval generation:",
          e,
        );
      }

      const storedRegNo = digitsOnly(member.AsthaMaRegNo);
      const finalApprovalId =
        storedRegNo.length >= 16 &&
        !storedRegNo.endsWith(missingAadhaarSuffix)
          ? storedRegNo
          : `${stateId}${distId}${getApprovalRegNoSuffix(member)}`;

      setApprovalData({ id: finalApprovalId, dbDate });
    }
  };

  const closeModal = () => {
    setViewModal(false);
    setEditModal(false);
    setDeleteModal(false);
    setApproveModal(false);
    setSelectedRow(null);
  };

  const confirmDelete = async () => {
    try {
      toast.loading("Deleting...", { toastId: "delete" });

      const payload = { ...selectedRow, AsthaMaIsActive: "0" };
      Object.keys(payload).forEach((key) => {
        if (
          key !== "AsthaMaAprovalDate" &&
          typeof payload[key] === "string" &&
          /^\d{4}-\d{2}-\d{2}T/.test(payload[key])
        ) {
          payload[key] = payload[key].substring(0, 10);
        }
      });

      const res = await fetch(
        `${API_BASE_URL}/asthamaa/${selectedRow.AsthaMaRegId}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );

      toast.dismiss("delete");
      if (res.ok) {
        toast.success("Astha Maa deleted.");
        setMembers((prev) =>
          prev.filter((m) => m.AsthaMaRegId !== selectedRow.AsthaMaRegId),
        );
        closeModal();
      } else {
        toast.error("Failed to delete.");
      }
    } catch (error) {
      toast.dismiss("delete");
      toast.error("Network error.");
    }
  };

  const confirmApprove = async () => {
    try {
      toast.loading("Approving...", { toastId: "approve" });

      const payload = {
        ...selectedRow,
        AsthaMaIsActive: 2,
        AsthaMaRegNo: approvalData.id,
        AsthaMaAprovalDate: approvalData.dbDate,
        AsthaMaAprovedBy: String(userId),
      };

      Object.keys(payload).forEach((key) => {
        if (
          key !== "AsthaMaAprovalDate" &&
          typeof payload[key] === "string" &&
          /^\d{4}-\d{2}-\d{2}T/.test(payload[key])
        ) {
          payload[key] = payload[key].substring(0, 10);
        }
      });

      const res = await fetch(
        `${API_BASE_URL}/asthamaa/${selectedRow.AsthaMaRegId}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      toast.dismiss("approve");
      if (res.ok) {
        const result = await res.json().catch(() => ({}));
        const approvedRegNo = result.AsthaMaRegNo || approvalData.id;
        toast.success(`Astha Maa Approved! ID: ${approvedRegNo}`);
        closeModal();
        fetchMembers();
      } else {
        toast.error("Failed to approve.");
      }
    } catch (error) {
      toast.dismiss("approve");
      toast.error("Network error.");
    }
  };

  const renderTh = (
    label,
    key,
    isStickyLeft = false,
    isStickyRight = false,
  ) => {
    let thStyle = { ...styles.th };
    if (isStickyLeft) thStyle = { ...styles.stickyLeftTh };
    if (isStickyRight) thStyle = { ...styles.stickyRightTh };
    return (
      <th style={thStyle} onClick={() => requestSort(key)}>
        {label} {getSortIcon(key)}
      </th>
    );
  };

  return (
    <div style={{ ...styles.card, overflow: "hidden" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "24px 24px 0 24px",
        }}
      >
        <h5 style={styles.cardHeader}>Astha Maa Details & Activity:</h5>
        <button onClick={fetchMembers} style={styles.btnOutline}>
          Refresh Data
        </button>
      </div>
      <div style={styles.cardBody}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "16px",
            marginBottom: "20px",
            paddingBottom: "20px",
            borderBottom: "1px solid #e0e0e0",
          }}
        >
          <div style={{ display: "flex", gap: "16px", alignItems: "center" }}>
            <input
              type="text"
              placeholder="🔍 Search entire table..."
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              style={{ ...styles.input(false), flex: 1, padding: "8px 12px" }}
            />
          </div>
        </div>

        {loading ? (
          <p>Loading data...</p>
        ) : (
          <>
            <div style={styles.tableContainer}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    {renderTh("Profile", "AsthaMaProfileImage", true)}
                    {renderTh("Full Name", "AsthaMaUserName")}
                    {renderTh("S/D/W Of", "AsthaMaGuardianName")}
                    {renderTh("DOB", "AsthaMaDOB")}
                    {renderTh("Guardian Contact", "AsthaMaGuardianContactNo")}
                    {renderTh("Mobile No", "AsthaMaContactNo")}
                    {renderTh("Email ID", "AsthaMaMailId")}
                    {renderTh("User Name", "AsthaMaSignupUserName")}
                    {renderTh("State", "AsthaMaStateName")}
                    {renderTh("District", "AsthaMaDistName")}
                    {renderTh("City", "AsthaMaCity")}
                    {renderTh("Block", "AsthaMaBlockName")}
                    {renderTh("Post Office", "AsthaMaPO")}
                    {renderTh("Police Station", "AsthaMaPS")}
                    {renderTh("Gram Panchayet", "AsthaMaGramPanchayet")}
                    {renderTh("Village", "AsthaMaVillage")}
                    {renderTh("Pin Code", "AsthaMaPincode")}

                    {/* ✅ SECURELY COMMENTED OUT: Banking Columns in Main Table */}
                    {/* {renderTh("Bank Name", "AsthaMaBankName")}
                    {renderTh("Branch Name", "AsthaMaBranchName")}
                    {renderTh("Account No", "AsthaMaBankAcctNo")}
                    {renderTh("IFS Code", "AsthaMaIFSCode")}
                    {renderTh("PAN No", "AsthaMaPanNo")}
                    {renderTh("Aadhar No", "AsthaMaAadharNo")} */}

                    {renderTh("Joining Amt", "AsthaMaJoiningAmt")}
                    {renderTh("Wallet Bal", "AsthaMaWalletBalance")}
                    {renderTh("Status", "AsthaMaIsActive")}
                    {renderTh("Approved By", "ApproverDisplayName")}
                    {renderTh("Approval Date", "AsthaMaAprovalDate")}
                    {renderTh("Approval Reg No", "AsthaMaRegNo")}
                    <th style={styles.stickyRightTh}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {currentMembers.map((row) => (
                    <tr key={row.AsthaMaRegId}>
                      <td style={styles.stickyLeftTd}>
                        <img
                          src={
                            extractBase64(row.AsthaMaProfileImage) ||
                            DUMMY_AVATAR
                          }
                          alt="User"
                          style={{
                            width: "40px",
                            height: "40px",
                            borderRadius: "50%",
                            objectFit: "cover",
                          }}
                        />
                      </td>
                      <td style={styles.td}>{row.AsthaMaUserName}</td>
                      <td style={styles.td}>{row.AsthaMaGuardianName}</td>
                      <td style={styles.td}>
                        {formatDisplayDate(row.AsthaMaDOB)}
                      </td>
                      <td style={styles.td}>{row.AsthaMaGuardianContactNo}</td>
                      <td style={styles.td}>{row.AsthaMaContactNo}</td>
                      <td style={styles.td}>{row.AsthaMaMailId}</td>
                      <td style={styles.td}>
                        {row.AsthaMaSignupUserName || "-"}
                      </td>
                      <td style={styles.td}>{row.AsthaMaStateName}</td>
                      <td style={styles.td}>{row.AsthaMaDistName}</td>
                      <td style={styles.td}>{row.AsthaMaCity}</td>
                      <td style={styles.td}>{row.AsthaMaBlockName}</td>
                      <td style={styles.td}>{row.AsthaMaPO}</td>
                      <td style={styles.td}>{row.AsthaMaPS}</td>
                      <td style={styles.td}>{row.AsthaMaGramPanchayet}</td>
                      <td style={styles.td}>{row.AsthaMaVillage}</td>
                      <td style={styles.td}>{row.AsthaMaPincode}</td>

                      {/* ✅ SECURELY COMMENTED OUT: Banking Data in Main Table */}
                      {/* <td style={styles.td}>{row.AsthaMaBankName}</td>
                      <td style={styles.td}>{row.AsthaMaBranchName}</td>
                      <td style={styles.td}>{row.AsthaMaBankAcctNo}</td>
                      <td style={styles.td}>{row.AsthaMaIFSCode}</td>
                      <td style={styles.td}>{row.AsthaMaPanNo}</td>
                      <td style={styles.td}>{row.AsthaMaAadharNo}</td> */}

                      <td style={styles.td}>₹{row.AsthaMaJoiningAmt}</td>
                      <td style={styles.td}>₹{row.AsthaMaWalletBalance}</td>
                      <td
                        style={{
                          ...styles.td,
                          color:
                            Number(row.AsthaMaIsActive) === 2
                              ? "green"
                              : "orange",
                          fontWeight: "bold",
                        }}
                      >
                        {Number(row.AsthaMaIsActive) === 2
                          ? "Approved"
                          : "Pending"}
                      </td>
                      <td style={styles.td}>
                        {row.ApproverDisplayName || row.AsthaMaAprovedBy || "-"}
                      </td>
                      <td style={styles.td}>
                        {formatDisplayDate(row.AsthaMaAprovalDate)}
                      </td>
                      <td style={styles.td}>{row.AsthaMaRegNo || "-"}</td>
                      <td style={styles.stickyRightTd}>
                        <button
                          onClick={() => openModal("view", row)}
                          style={styles.actionBtn}
                        >
                          👁️
                        </button>

                        {/* ✅ FIXED: Allowed District Administrator to edit Astha Maa */}
                        {userRole &&
                          [
                            "national ngo",
                            "state super administrator",
                            "district administrator",
                            "astha didi",
                          ].includes((userRole || "").toLowerCase()) && (
                            <button
                              onClick={() => openModal("edit", row)}
                              style={styles.actionBtn}
                            >
                              ✏️
                            </button>
                          )}

                        {/* ✅ FIXED: Allowed District Administrator and Supervisor to approve Astha Maa */}
                        {Number(row.AsthaMaIsActive) !== 2 &&
                          userRole &&
                          [
                            "national ngo",
                            "state super administrator",
                            "district administrator",
                            "supervisor",
                            "astha didi",
                          ].includes((userRole || "").toLowerCase()) && (
                            <button
                              onClick={() => openModal("approve", row)}
                              style={styles.actionBtn}
                            >
                              ✅
                            </button>
                          )}

                        {["national ngo", "state super administrator"].includes(
                          (userRole || "").toLowerCase(),
                        ) && (
                          <button
                            onClick={() => openModal("delete", row)}
                            style={styles.actionBtn}
                          >
                            🗑️
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {currentMembers.length === 0 && (
                    <tr>
                      <td
                        colSpan="30"
                        style={{ ...styles.td, textAlign: "center" }}
                      >
                        {(userRole === "National NGO" ||
                          userRole === "State Super Administrator" ||
                          userRole === "District Administrator") &&
                        (((userRole || "").toLowerCase() === "national ngo" &&
                          !externalFilters?.filterStateNgo) ||
                          !externalFilters?.filterMotherNgo ||
                          !externalFilters?.filterState ||
                          !externalFilters?.filterDistrict ||
                          !externalFilters?.filterSupervisor ||
                          !externalFilters?.filterAsthaDidi)
                          ? "Please select all filters above (State Super Administrator, DISTRICT NGO, State, District, Supervisor, and Astha Didi) to view data."
                          : userRole === "Supervisor" &&
                              (!externalFilters?.filterMotherNgo ||
                                !externalFilters?.filterState ||
                                !externalFilters?.filterDistrict ||
                                !externalFilters?.filterAsthaDidi)
                            ? "Please select all filters above (DISTRICT NGO, State, District, and Astha Didi) to view data."
                            : "No members found. Try clearing your search filters!"}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div style={styles.paginationContainer}>
              <div>
                <span>Rows per page: </span>
                <select
                  value={rowsPerPage}
                  onChange={handleRowsChange}
                  style={styles.pageSelect}
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                </select>
              </div>
              <div>
                <span style={{ marginRight: "16px" }}>
                  Showing{" "}
                  {sortedMembers.length === 0 ? 0 : indexOfFirstMember + 1} to{" "}
                  {Math.min(indexOfLastMember, sortedMembers.length)} of{" "}
                  {sortedMembers.length}
                </span>
                <button
                  onClick={handlePrevPage}
                  disabled={currentPage === 1}
                  style={
                    currentPage === 1 ? styles.pageBtnDisabled : styles.pageBtn
                  }
                >
                  Prev
                </button>
                <span style={{ margin: "0 12px" }}>
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  onClick={handleNextPage}
                  disabled={currentPage === totalPages || totalPages === 0}
                  style={
                    currentPage === totalPages || totalPages === 0
                      ? styles.pageBtnDisabled
                      : styles.pageBtn
                  }
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {viewModal && selectedRow && (
        <AsthaMaaModal
          member={selectedRow}
          mode="view"
          onClose={closeModal}
          onSuccess={closeModal}
        />
      )}
      {editModal && selectedRow && (
        <AsthaMaaModal
          member={selectedRow}
          mode="edit"
          onClose={closeModal}
          onSuccess={() => {
            closeModal();
            fetchMembers();
          }}
        />
      )}

      {deleteModal && selectedRow && (
        <div style={styles.modalOverlay}>
          <div
            style={{
              ...styles.modalContent,
              maxWidth: "400px",
              textAlign: "center",
            }}
          >
            <h4 style={{ color: "#ff3e1d" }}>Confirm Delete</h4>
            <p>
              Delete <strong>{selectedRow.AsthaMaUserName}</strong>?
            </p>
            <div
              style={{ display: "flex", justifyContent: "center", gap: "10px" }}
            >
              <button onClick={closeModal} style={styles.btnOutline}>
                Cancel
              </button>
              <button onClick={confirmDelete} style={styles.btnDanger}>
                Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {approveModal && selectedRow && (
        <div style={styles.modalOverlay}>
          <div
            style={{
              ...styles.modalContent,
              maxWidth: "450px",
              textAlign: "center",
            }}
          >
            <h4 style={{ color: "#71dd37", marginBottom: "16px" }}>
              Approve Astha Maa
            </h4>

            <div
              style={{
                textAlign: "left",
                background: "#f8f9fa",
                padding: "16px",
                borderRadius: "8px",
                marginBottom: "20px",
                fontSize: "0.9rem",
                color: "#566a7f",
                lineHeight: "1.6",
              }}
            >
              <p style={{ margin: "6px 0" }}>
                <strong>Candidate Name:</strong> {selectedRow.AsthaMaUserName}
              </p>
              <p style={{ margin: "6px 0" }}>
                <strong>Approval ID:</strong>{" "}
                <span style={{ color: "#696cff", fontWeight: "bold" }}>
                  {approvalData.id}
                </span>
              </p>
              <p style={{ margin: "6px 0" }}>
                <strong>Approval Date:</strong>{" "}
                {approvalData.dbDate || "Loading..."}
              </p>
              <p style={{ margin: "6px 0" }}>
                <strong>Authorized Approver:</strong> {userName}
              </p>
            </div>

            <p style={{ marginBottom: "20px", color: "#697a8d" }}>
              Do you want to confirm this approval and store this data?
            </p>

            <div
              style={{ display: "flex", justifyContent: "center", gap: "10px" }}
            >
              <button onClick={closeModal} style={styles.btnOutline}>
                Cancel
              </button>
              <button
                onClick={confirmApprove}
                style={styles.btnSuccess}
                disabled={approvalData.id === "Generating..."}
              >
                Confirm Approval
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AsthaMaaTable;
