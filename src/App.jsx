import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./auth.jsx";
import Shell from "./components/Shell.jsx";
import { Card, Empty, Loading } from "./components/ui.jsx";
import { itemFor } from "./nav.js";
import { Login, Register, ForgotPassword, EmployeeSetup } from "./pages/auth/Auth.jsx";
import Home from "./pages/Home.jsx";
import PublicForm from "./pages/PublicForm.jsx";
import CrmOverview from "./pages/crm/Overview.jsx";
import { Leads, LeadDetail, Duplicates } from "./pages/crm/Leads.jsx";
import { Deals, DealDetail } from "./pages/crm/Deals.jsx";
import FollowUps from "./pages/crm/FollowUps.jsx";
import Targets from "./pages/crm/Targets.jsx";
import FieldSales from "./pages/crm/FieldSales.jsx";
import { WebsiteForms, Appointments } from "./pages/crm/Forms.jsx";
import Popups from "./pages/crm/Popups.jsx";
import HrmsOverview from "./pages/hrms/Overview.jsx";
import { Employees, EmployeeDetail } from "./pages/hrms/Employees.jsx";
import OnboardingQueue, { MyOnboarding } from "./pages/hrms/Onboarding.jsx";
import Recruitment from "./pages/hrms/Recruitment.jsx";
import Performance from "./pages/hrms/Performance.jsx";
import Attendance from "./pages/hrms/Attendance.jsx";
import { Leave, Wfh } from "./pages/hrms/Leave.jsx";
import { Holidays, Shifts, Policies } from "./pages/hrms/Calendar.jsx";
import * as P from "./pages/hrms/Payroll.jsx";
import { Team, Teams, Roles, Notifications, Settings, Profile } from "./pages/workspace/Workspace.jsx";

/** Signed-in area. Page access follows the flags in nav.js; the backend enforces the real rules. */
function Private() {
  const { user, loading, canSee } = useAuth();
  const { pathname } = useLocation();
  if (loading) return <div style={{ padding: 40 }}><Loading /></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.accountType === "member" && (user.firstLogin || user.passwordChangeRequired) && pathname !== "/profile") return <Navigate to="/profile" replace />;
  const item = itemFor(pathname);
  const flag = item?.flag;
  return <Shell denied={flag && !canSee(flag) ? <Card><Empty icon="lock" text="You don't have access to this page." /></Card> : null} />;
}

const Guest = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  return user ? <Navigate to="/welcome" replace /> : children;
};

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Guest><Login /></Guest>} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/employee-setup" element={<EmployeeSetup />} />
      <Route path="/f/:id" element={<PublicForm />} />
      <Route path="/book/:id" element={<PublicForm appointment />} />
      <Route element={<Private />}>
        <Route path="/welcome" element={<Home />} />
        <Route path="/crm" element={<CrmOverview />} />
        <Route path="/leads" element={<Leads />} />
        <Route path="/leads/:id" element={<LeadDetail />} />
        <Route path="/duplicates" element={<Duplicates />} />
        <Route path="/deals" element={<Deals />} />
        <Route path="/deals/:id" element={<DealDetail />} />
        <Route path="/follow-ups" element={<FollowUps />} />
        <Route path="/sales-targets" element={<Targets />} />
        <Route path="/field-sales" element={<FieldSales />} />
        <Route path="/forms" element={<WebsiteForms />} />
        <Route path="/appointments" element={<Appointments />} />
        <Route path="/popup-forms" element={<Popups />} />
        <Route path="/hrms" element={<HrmsOverview />} />
        <Route path="/employees" element={<Employees />} />
        <Route path="/employees/:id" element={<EmployeeDetail />} />
        <Route path="/onboarding" element={<OnboardingQueue />} />
        <Route path="/onboarding/me" element={<MyOnboarding />} />
        <Route path="/recruitment" element={<Recruitment />} />
        <Route path="/performance" element={<Performance />} />
        <Route path="/attendance" element={<Attendance />} />
        <Route path="/leave" element={<Leave />} />
        <Route path="/wfh" element={<Wfh />} />
        <Route path="/holidays" element={<Holidays />} />
        <Route path="/shifts" element={<Shifts />} />
        <Route path="/policies" element={<Policies />} />
        <Route path="/payroll" element={<P.PayrollHome />} />
        <Route path="/payroll/runs" element={<P.Runs />} />
        <Route path="/payroll/salaries" element={<P.Salaries />} />
        <Route path="/payroll/structures" element={<P.Structures />} />
        <Route path="/payroll/components" element={<P.Components />} />
        <Route path="/payroll/loans" element={<P.Loans />} />
        <Route path="/payroll/revisions" element={<P.Revisions />} />
        <Route path="/payroll/statutory" element={<P.Statutory />} />
        <Route path="/payroll/tax-declarations" element={<P.TaxDeclarations />} />
        <Route path="/payroll/form16" element={<P.Form16 />} />
        <Route path="/payroll/reports" element={<P.Reports />} />
        <Route path="/payroll/exports" element={<P.Exports />} />
        <Route path="/payroll/audit" element={<P.Audit />} />
        <Route path="/payroll/settings" element={<P.PayrollSettings />} />
        <Route path="/payslips" element={<P.Payslips />} />
        <Route path="/my-payslips" element={<P.MyPayslips />} />
        <Route path="/my-tax" element={<P.MyTax />} />
        <Route path="/team" element={<Team />} />
        <Route path="/teams" element={<Teams />} />
        <Route path="/roles" element={<Roles />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/profile" element={<Profile />} />
      </Route>
      <Route path="*" element={<Navigate to="/welcome" replace />} />
    </Routes>
  );
}
