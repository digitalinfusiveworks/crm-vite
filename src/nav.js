/* Navigation: CRM and HRMS, same groups as the prototype. Flags: o owner/admin, m manager+, e team member. */
export const NAV = [
  { key: "crm", label: "CRM", ic: "users", home: ["/crm", "dash", "CRM Overview"], groups: [
    { n: "Sales", items: [["/leads", "users", "Leads"], ["/deals", "pipeline", "Deals & Pipeline"], ["/follow-ups", "cal", "Follow-ups"], ["/duplicates", "copy", "Duplicate Leads", "m"], ["/sales-targets", "target", "Sales Targets"], ["/field-sales", "map", "Field Sales Tracking"]] },
    { n: "Lead Capture", items: [["/forms", "note", "Website Forms", "m"], ["/appointments", "cal", "Appointments", "m"], ["/popup-forms", "zap", "Popup Forms", "m"]] },
  ] },
  { key: "hrms", label: "HRMS", ic: "brief", home: ["/hrms", "dash", "HRMS Overview"], groups: [
    { n: "People", items: [["/employees", "users", "Employee Directory"], ["/onboarding/me", "checkc", "My Onboarding", "e"], ["/onboarding", "shield", "Onboarding Review", "m"], ["/recruitment", "brief", "Recruitment / ATS", "m"], ["/performance", "award", "Performance & Appraisals"]] },
    { n: "Time & Attendance", items: [["/attendance", "clock", "Attendance"], ["/leave", "cal", "Leave"], ["/wfh", "globe", "Work From Home"], ["/holidays", "sun", "Holidays"], ["/shifts", "list", "Shifts", "o"]] },
    { n: "Payroll", items: [["/payroll", "rupee", "Payroll Dashboard", "o"], ["/payroll/runs", "cal", "Payroll Runs", "o"], ["/payroll/salaries", "users", "Employee Salaries", "o"], ["/payroll/structures", "brief", "Salary Structures", "o"], ["/payroll/components", "grid", "Salary Components", "o"], ["/payroll/loans", "receipt", "Loans & Advances", "o"], ["/payroll/revisions", "trend", "Salary Revisions", "o"], ["/payroll/statutory", "shield", "Statutory & TDS", "o"], ["/payroll/tax-declarations", "note", "Tax Declarations", "o"], ["/payroll/form16", "file", "Form 16", "o"], ["/payroll/reports", "deals", "Payroll Reports", "o"], ["/payroll/exports", "download", "Payroll Exports", "o"], ["/payroll/audit", "eye", "Payroll Audit Log", "o"], ["/payroll/settings", "gear", "Payroll Settings", "o"], ["/payslips", "list", "Payslips", "o"]] },
    { n: "Self Service", items: [["/my-payslips", "note", "My Payslips", "e"], ["/my-tax", "percent", "My Tax Declaration", "e"]] },
    { n: "Policies", items: [["/policies", "book", "Policies"]] },
  ] },
];
export const WS_NAV = [
  { n: "Workspace", items: [["/team", "users", "People & Access", "m"], ["/teams", "layers", "Teams", "m"], ["/roles", "shield", "Roles & Permissions", "o"], ["/notifications", "bell", "Notifications"], ["/settings", "gear", "Settings", "o"]] },
];
export const ALL_ITEMS = [
  ...NAV.flatMap((m) => [[...m.home, undefined, m.key], ...m.groups.flatMap((g) => g.items.map((i) => [i[0], i[1], i[2], i[3], m.key]))]),
  ...WS_NAV.flatMap((g) => g.items.map((i) => [i[0], i[1], i[2], i[3], "ws"])),
  ["/profile", "user", "My Profile", undefined, "ws"],
];
/** Longest nav entry that matches the current path. */
export const itemFor = (path) => ALL_ITEMS.filter((i) => path === i[0] || path.startsWith(i[0] + "/")).sort((a, b) => b[0].length - a[0].length)[0];
