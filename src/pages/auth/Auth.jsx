import logo from "../../assets/logo.svg";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../../api/client.js";
import { useAuth } from "../../auth.jsx";
import { Fields, Icon, validate } from "../../components/ui.jsx";

function Layout({ children }) {
  return (
    <div className="auth">
      <div className="auth-l"><div className="auth-box"><img className="auth-logo" src={logo} alt="Digital Infusive" />{children}</div></div>
      <div className="auth-r">
        <img className="auth-logo" src={logo} alt="Digital Infusive" />
        <div>
          <h2>Grow your pipeline and your people from one workspace.</h2>
          <p style={{ color: "#aeb3e0", maxWidth: 420, marginTop: 10 }}>CRM and HRMS built for fast-moving Indian teams: leads, deals and field sales alongside attendance, leave, payroll and hiring.</p>
        </div>
        <small style={{ color: "#7f86b3" }}>© {new Date().getFullYear()} Digital Infusive Pvt. Ltd.</small>
      </div>
    </div>
  );
}

/** Single-column form with server error handling. */
function AuthForm({ fields, initial = {}, submit, label, children }) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [failed, setFailed] = useState("");
  const [busy, setBusy] = useState(false);
  const onSubmit = async (e) => {
    e.preventDefault();
    const r = validate(fields, values);
    setErrors(r.errors); setFailed("");
    if (Object.keys(r.errors).length) return;
    setBusy(true);
    try { await submit(r.out); }
    catch (err) { setFailed(err.message); if (err.data?.field) setErrors({ [err.data.field]: err.message }); }
    finally { setBusy(false); }
  };
  return (
    <form onSubmit={onSubmit} noValidate>
      {failed ? <div className="banner" role="alert"><Icon n="alert" /><span>{failed}</span></div> : null}
      <Fields fields={fields} values={values} set={(k, v) => setValues((s) => ({ ...s, [k]: v }))} errors={errors} />
      {children}
      <button type="submit" className="btn p" disabled={busy} style={{ marginTop: 14 }}>{busy ? "Please wait…" : label}</button>
    </form>
  );
}

export function Login() {
  const { signIn } = useAuth();
  const nav = useNavigate();
  return (
    <Layout>
      <h1>Welcome back</h1><p>Sign in to your Digital Infusive workspace.</p>
      <AuthForm label="Sign in"
        fields={[{ k: "email", l: "Work email", t: "email", req: true, s2: true }, { k: "password", l: "Password", t: "password", req: true, s2: true }]}
        submit={async (v) => {
          try {
            const r = await api.post("/api/auth/login", v, { auth: false });
            const me = await signIn(r.token);
            nav(me?.accountType === "member" && (me.firstLogin || me.passwordChangeRequired) ? "/profile" : "/welcome");
          } catch (e) {
            if (e.data?.code === "EMAIL_NOT_VERIFIED") return nav("/register?verify=" + encodeURIComponent(e.data.email));
            throw e;
          }
        }}>
        <div className="row" style={{ marginTop: 8, fontSize: 12.5 }}><span className="sp" /><Link to="/forgot-password">Forgot password?</Link></div>
      </AuthForm>
      <p className="center muted" style={{ marginTop: 16 }}>New here? <Link to="/register">Create a workspace</Link></p>
    </Layout>
  );
}

const INDUSTRIES = ["Real Estate", "Field Sales / Pharma / FMCG", "Ecommerce / D2C", "Marketing Agencies", "IT / SaaS", "Education", "B2B Manufacturing", "Healthcare", "Telecom / Support-Heavy", "Finance & Insurance", "Automobile", "Travel & Hospitality", "Construction", "Legal Services", "HR & Recruitment", "Events & Entertainment", "Retail", "Logistics & Supply Chain", "Beauty & Wellness", "Home Services", "Professional Services", "NGO & Government", "Agriculture & AgriTech", "Others"];

export function Register() {
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState(params.get("verify") || "");
  const [step, setStep] = useState(params.get("verify") ? 1 : 0);
  const steps = ["Account", "Verify email", "Company"];
  return (
    <Layout>
      <div className="steps" style={{ marginTop: 18 }}>
        {steps.map((n, i) => <div key={n} className={`stp ${i < step ? "done" : i === step ? "cur" : ""}`} style={{ minWidth: 0, padding: "6px 4px" }}><i>{i < step ? "✓" : i + 1}</i><span className="hide-m">{n}</span></div>)}
      </div>
      {step === 0 ? (
        <>
          <h1>Create your workspace</h1><p>Set up your owner account.</p>
          <AuthForm key="a" label="Continue" initial={{ countryIso: "IN" }}
            fields={[
              { k: "name", l: "Full name", req: true, s2: true }, { k: "jobTitle", l: "Job title", req: true, s2: true },
              { k: "email", l: "Work email", t: "email", req: true, s2: true }, { k: "phone", l: "Mobile number", t: "tel", req: true },
              { k: "countryIso", l: "Country code (ISO)", req: true, ph: "IN" },
              { k: "password", l: "Password", t: "password", req: true, s2: true, hint: "8+ characters with a letter and a number" },
              { k: "acceptedTerms", l: "I accept the Terms of Service and Privacy Policy", t: "check", s2: true },
            ]}
            submit={async (v) => { await api.post("/api/auth/register", v, { auth: false }); setEmail(v.email); setStep(1); }} />
        </>
      ) : null}
      {step === 1 ? (
        <>
          <h1>Verify your email</h1><p>Enter the 6-digit code sent to <b>{email}</b>.</p>
          <AuthForm key="b" label="Verify" fields={[{ k: "otp", l: "Verification code", req: true, s2: true }]}
            submit={async (v) => { const r = await api.post("/api/auth/verify-otp", { email, otp: v.otp }, { auth: false }); await signIn(r.token); setStep(2); }} />
          <p className="muted" style={{ fontSize: 12 }}>Didn't get it? <button type="button" className="lnk" onClick={() => api.post("/api/auth/resend-otp", { email }, { auth: false }).catch(() => {})}>Resend code</button></p>
        </>
      ) : null}
      {step === 2 ? (
        <>
          <h1>Tell us about your company</h1><p>This appears on payslips and offer letters.</p>
          <AuthForm key="c" label="Go to dashboard"
            fields={[
              { k: "companyName", l: "Company name", req: true, s2: true },
              { k: "industry", l: "Industry", t: "select", req: true, opts: INDUSTRIES },
              { k: "size", l: "Company size", t: "select", req: true, opts: ["1-10", "11-50", "51-200", "201+"] },
              { k: "website", l: "Website", s2: true },
            ]}
            submit={async (v) => { await api.post("/api/auth/profile/company", v); window.location.assign("/welcome"); }} />
          <p className="center" style={{ marginTop: 10 }}><button type="button" className="lnk" onClick={() => nav("/welcome")}>Skip for now</button></p>
        </>
      ) : null}
      {step === 0 ? <p className="center muted" style={{ marginTop: 14 }}>Already have an account? <Link to="/login">Sign in</Link></p> : null}
    </Layout>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const nav = useNavigate();
  return (
    <Layout>
      <h1>Reset your password</h1><p>{email ? `Enter the code sent to ${email} and choose a new password.` : "Enter your work email and we'll send you a code."}</p>
      {!email ? (
        <AuthForm key="a" label="Send code" fields={[{ k: "email", l: "Work email", t: "email", req: true, s2: true }]}
          submit={async (v) => { await api.post("/api/auth/forgot-password", v, { auth: false }); setEmail(v.email); }} />
      ) : (
        <AuthForm key="b" label="Update password"
          fields={[{ k: "otp", l: "Code", req: true, s2: true }, { k: "newPassword", l: "New password", t: "password", req: true, s2: true }]}
          submit={async (v) => { await api.post("/api/auth/reset-password", { email, ...v }, { auth: false }); nav("/login"); }} />
      )}
      <p className="center" style={{ marginTop: 14 }}><Link to="/login">Back to sign in</Link></p>
    </Layout>
  );
}

/** Target of the invite email: /employee-setup?member=<id>&token=<token> */
export function EmployeeSetup() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  return (
    <Layout>
      <h1>Set your password</h1><p>You've been invited to the workspace.</p>
      <AuthForm label="Activate account"
        fields={[{ k: "password", l: "Password", t: "password", req: true, s2: true }, { k: "confirm", l: "Confirm password", t: "password", req: true, s2: true }]}
        submit={async (v) => {
          if (v.password !== v.confirm) throw new Error("Passwords don't match");
          await api.post("/api/auth/employee-setup", { memberId: params.get("member"), token: params.get("token"), password: v.password }, { auth: false });
          nav("/login");
        }} />
    </Layout>
  );
}

