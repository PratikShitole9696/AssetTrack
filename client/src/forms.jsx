import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { categories, conditions, statuses, today } from "../../shared";
import { api, useData } from "./api";
export const titles = {
  assets: "Add asset",
  employees: "Add employee",
  allocations: "Allocate asset",
  maintenance: "Start maintenance",
  return: "Return asset",
  complete: "Complete maintenance",
  retire: "Retire asset",
  delete: "Delete record",
};
export const label = (k) =>
  k
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (s) => s.toUpperCase())
    .replace(" Id", " ID")
    .replace("Allocated at", "Allocation date")
    .replace("Returned at", "Return date")
    .replace("Started at", "Start date")
    .replace("Completed at", "Completion date");
const schemas = {
  assets:
    "name assetTag category manufacturer model? serialNumber? purchaseDate? purchaseCost? location? condition notes?",
  employees: "fullName employeeId email department designation? status",
  allocations:
    "asset employee allocatedAt expectedReturnDate? allocationNotes?",
  maintenance: "asset startedAt issueDescription",
  return: "returnedAt returnCondition returnNotes?",
  complete: "completedAt condition? maintenanceCost? resolutionNotes",
};
const enums = {
  category: categories,
  condition: conditions,
  returnCondition: conditions,
  status: statuses.employees,
};
function Picker({ name }) {
  const asset = name === "asset";
  const [search, set] = useState(""),
    [page, go] = useState(1);
  const { data, error } = useData(
    "/" +
      name +
      "s?status=" +
      (asset ? "Available" : "Active") +
      "&page=" +
      page +
      (search.trim() ? "&search=" + encodeURIComponent(search.trim()) : ""),
  );
  return (
    <div className="wide">
      <label>
        Find {name}
        <input
          type="search"
          placeholder="Search by name or ID"
          value={search}
          onChange={(e) => {
            set(e.target.value);
            go(1);
          }}
        />
      </label>
      {error && <p role="alert">{error.message}</p>}
      {data && (
        <>
          <label>
            {label(name)} *
            <select name={name} defaultValue={""} required>
              <option value="">
                {data.total ? "Choose " + name : "No matches"}
              </option>
              {data.items.map((x) => (
                <option key={x._id} value={x._id}>
                  {asset
                    ? x.assetTag + " · " + x.name
                    : x.employeeId + " · " + x.fullName}
                </option>
              ))}
            </select>
          </label>
          {data.pages > 1 && (
            <div className="actions">
              <button
                type="button"
                disabled={page === 1}
                onClick={() => go(page - 1)}
              >
                Previous
              </button>
              {page}/{data.pages}
              <button
                type="button"
                disabled={page >= data.pages}
                onClick={() => go(page + 1)}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
      {!data && (
        <input aria-label="Waiting for options" readOnly value="Loading…" />
      )}
    </div>
  );
}
function Field({ field, row, error }) {
  const optional = field.endsWith("?"),
    name = field.replace("?", "");
  const type = /At$|Date$/.test(name)
    ? "date"
    : name.endsWith("Cost")
      ? "number"
      : name === "email"
        ? "email"
        : "text";
  const long = /notes|description/i.test(name);
  const props = {
    name,
    required: !optional,
    defaultValue:
      type === "date"
        ? (row[name]?.slice(0, 10) ?? (optional ? "" : today()))
        : (row[name] ?? (name === "status" ? "Active" : "")),
    "aria-invalid": !!error,
  };
  return (
    <label className={long ? "wide" : ""}>
      {label(name)}
      {type === "number" ? " (₹)" : ""}
      {!optional ? " *" : ""}
      {enums[name] ? (
        <select {...props}>
          <option value="">{optional ? "Keep current" : "Choose…"}</option>
          {enums[name].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      ) : long ? (
        <textarea
          {...props}
          minLength={name === "resolutionNotes" ? 3 : 1}
          maxLength={
            ["allocationNotes", "returnNotes"].includes(name) ? 1000 : 2000
          }
        />
      ) : (
        <input
          {...props}
          type={type}
          {...(type === "number"
            ? { min: 0, step: 0.01 }
            : {
                maxLength:
                  { assetTag: 50, employeeId: 50, location: 150, email: 254 }[
                    name
                  ] || 100,
              })}
        />
      )}
      {error && <small role="alert">{error}</small>}
    </label>
  );
}
export function Form({ spec, close, done }) {
  const { kind, resource = kind, row = {}, selected } = spec;
  const editing = !!row._id && ["assets", "employees"].includes(kind);
  const title = editing ? "Edit " + kind.slice(0, -1) : titles[kind];
  const dialog = useRef(null);
  const [repair, setRepair] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(null);
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const data = Object.fromEntries(new FormData(e.currentTarget));
    for (const name in data) {
      if (!String(data[name]).trim()) data[name] = null;
      else if (name.endsWith("Cost")) data[name] = Number(data[name]);
    }
    if (
      (kind === "allocations" && !data.employee) ||
      (["maintenance", "allocations"].includes(kind) && !data.asset)
    )
      return setError({ message: "Wait for selections to load." });
    if (repair && !data.issueDescription)
      return setError({
        message: "Describe the issue before sending to maintenance.",
      });
    if (kind === "complete" && !data.condition) delete data.condition;
    if (editing) data.version = row.version;
    setBusy(true);
    try {
      const path = "/" + resource + (row._id ? "/" + row._id : "");
      if (kind === "delete") await api.delete(path);
      else if (editing) await api.patch(path, data);
      else await api.post(path + (row._id ? "/" + kind : ""), data);
      done(kind === "delete");
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <div className="between">
          <h2 id="title">{title}</h2>
          <button
            type="button"
            aria-label="Close"
            disabled={busy}
            onClick={close}
          >
            <X />
          </button>
        </div>
        {row._id && !editing && (
          <p>
            {row.asset?.name || row.name || row.fullName} ·{" "}
            {row.asset?.assetTag || row.assetTag || row.employeeId}.{" "}
            {kind === "return"
              ? "Confirm receipt and inspect the equipment before saving."
              : kind === "delete" || kind === "retire"
                ? "This action is permanent."
                : ""}
          </p>
        )}
        <div className="fields">
          {schemas[kind]?.split(" ").map((field) =>
            ["asset", "employee"].includes(field) ? (
              field === "asset" && selected ? (
                <label key={field}>
                  Asset
                  <input
                    readOnly
                    value={selected.assetTag + " · " + selected.name}
                  />
                  <input type="hidden" name="asset" value={selected._id} />
                </label>
              ) : (
                <Picker key={field} name={field} />
              )
            ) : (
              <Field
                key={field}
                field={field}
                row={row}
                error={error?.fields?.[field.replace("?", "")]}
              />
            ),
          )}
          {kind === "return" && (
            <>
              <label className="wide flex gap-2">
                <input
                  type="checkbox"
                  checked={repair}
                  onChange={(e) => setRepair(e.target.checked)}
                />
                Send directly to maintenance
              </label>
              {repair && <Field field="issueDescription" row={{}} />}
            </>
          )}
        </div>
        {error && (
          <p role="alert">
            {error.message}{" "}
            {error.fields?.form ||
              error.fields?.asset ||
              error.fields?.employee}
          </p>
        )}
        <footer className="actions">
          <button type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button
            disabled={busy}
            className={
              ["retire", "delete"].includes(kind) ? "danger" : "primary"
            }
          >
            {busy
              ? "Saving…"
              : editing
                ? "Save changes"
                : kind === "return"
                  ? "Confirm return"
                  : title}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
