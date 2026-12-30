import { useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { api } from "../api/client.js";
import { useApi } from "../hooks.js";
import { Card, Empty, Fields, Icon, Load, validate } from "../components/ui.jsx";
import { fdt } from "../lib.js";

const TYPE = { phone: "tel", dropdown: "select", radio: "select", checkbox: "check", textarea: "textarea", number: "number", date: "date", email: "email" };

/** Public page for a published website form (/f/:id) or appointment page (/book/:id). */
export default function PublicForm({ appointment }) {
  const { id } = useParams();
  const [params] = useSearchParams();
  const base = appointment ? "/api/public/appointment-forms" : "/api/public/forms";
  const q = useApi(async () => {
    const { form } = await api.get(`${base}/${id}`, null, { auth: false });
    const slots = appointment ? (await api.get(`${base}/${id}/slots`, null, { auth: false })).slots : [];
    return { form, slots };
  }, [id]);
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [slot, setSlot] = useState("");
  const [done, setDone] = useState("");
  const [failed, setFailed] = useState("");
  return (
    <div className="pub"><div className="sheet" style={{ maxWidth: 620, margin: "0 auto" }}>
      <Load q={q}>{({ form, slots }) => {
        const fields = [...form.fields].sort((a, b) => a.order - b.order).map((f) => ({ k: f.id, l: f.label, t: TYPE[f.type] || "text", req: f.required, opts: f.options, ph: f.placeholder, s2: true }));
        const submit = async (e) => {
          e.preventDefault();
          const r = validate(fields, values);
          setErrors(r.errors); setFailed("");
          if (Object.keys(r.errors).length) return;
          if (appointment && slot === "") return setFailed("Please choose a time slot");
          try {
            const res = await api.post(`${base}/${id}/submit`, {
              data: r.out, source: document.referrer || "direct", utmSource: params.get("utm_source") || "", utmMedium: params.get("utm_medium") || "", utmCampaign: params.get("utm_campaign") || "",
              ...(appointment ? { selectedSlot: slots[Number(slot)] } : {}),
            }, { auth: false });
            if (form.design?.onSubmitAction === "redirect" && /^https?:\/\//i.test(form.design.redirectUrl || "")) window.location.assign(form.design.redirectUrl);
            else setDone(res.successMessage || res.message || "Thank you!");
          } catch (err) { setFailed(err.message); }
        };
        if (done) return <Card><Empty icon="checkc" text={done} /></Card>;
        return (
          <Card title={form.title}>
            {form.description ? <p className="t2" style={{ marginTop: 0 }}>{form.description}</p> : null}
            {failed ? <div className="banner"><Icon n="alert" /><span>{failed}</span></div> : null}
            <form onSubmit={submit} noValidate>
              {appointment ? <div className="f" style={{ marginBottom: 14 }}><label>Choose a time</label><select className="in" value={slot} onChange={(e) => setSlot(e.target.value)}><option value="">{slots.length ? "—" : "No open slots"}</option>{slots.map((s, i) => <option key={s.startAt} value={i}>{fdt(s.startAt)}</option>)}</select></div> : null}
              <Fields fields={fields} values={values} set={(k, v) => setValues((s) => ({ ...s, [k]: v }))} errors={errors} />
              <button className="btn p" type="submit" style={{ marginTop: 16 }}>{form.design?.submitButtonText || "Submit"}</button>
            </form>
          </Card>
        );
      }}</Load>
    </div></div>
  );
}
