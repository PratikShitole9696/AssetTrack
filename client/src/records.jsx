import { Link, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Search, Plus, Inbox } from "lucide-react";
import { categories, conditions, statuses, today } from "../../shared";
import { titles, label } from "./forms";
import { useData } from "./api";
export const pages = {
  dashboard: "Overview",
  assets: "Asset inventory",
  employees: "Employees",
  allocations: "Allocations",
  maintenance: "Maintenance",
};
export function Badge({ value }) {
  return <span className={"badge " + value}>{value}</span>;
}
export function State({ error, retry }) {
  return error ? (
    <section role="alert">
      {error.message} <button onClick={retry}>Retry</button>
    </section>
  ) : (
    <section aria-label="Loading" className="animate-pulse h-44">
      Loading…
    </section>
  );
}
export function Empty() {
  return (
    <div className="empty">
      <Inbox />
      No records found
    </div>
  );
}
const date = (x) => x?.slice(0, 10) || "—";
const assetLink = (a) =>
  a ? (
    <Link to={"/assets/" + a._id}>
      {a.name}
      <small>{a.assetTag}</small>
    </Link>
  ) : (
    "Missing asset"
  );
const employeeLink = (e) =>
  e ? (
    <Link to={"/employees/" + e._id}>
      {e.fullName}
      <small>{e.department}</small>
    </Link>
  ) : (
    "Missing employee"
  );
const late = (x) =>
  x.status === "Active" &&
  x.expectedReturnDate &&
  date(x.expectedReturnDate) < today();
function Actions({ resource: r, row: x, open, detail = false }) {
  const editable = ["assets", "employees"].includes(r);
  const asset = r === "assets";
  const free = asset && x.status === "Available";
  const action = (kind) => open({ kind, resource: r, row: x });
  return (
    <div className="actions">
      {!detail && (
        <Link className="button" to={"/" + r + "/" + x._id}>
          View
        </Link>
      )}
      {editable && <button onClick={() => action(r)}>Edit</button>}
      {free && (
        <button onClick={() => open({ kind: "allocations", selected: x })}>
          Allocate
        </button>
      )}
      {free && detail && (
        <>
          <button onClick={() => open({ kind: "maintenance", selected: x })}>
            Start maintenance
          </button>
          <button onClick={() => action("retire")}>Retire</button>
        </>
      )}
      {r === "allocations" && x.status === "Active" && (
        <button onClick={() => action("return")}>Return</button>
      )}
      {r === "maintenance" && x.status === "Open" && (
        <button onClick={() => action("complete")}>Complete</button>
      )}
      {detail && editable && (!asset || free) && (
        <button className="red" onClick={() => action("delete")}>
          Delete
        </button>
      )}
    </div>
  );
}
const columns = {
  assets: {
    Asset: assetLink,
    Category: (x) => x.category,
    Manufacturer: (x) => (
      <>
        {x.manufacturer}
        <small>{x.model}</small>
      </>
    ),
    Condition: (x) => <Badge value={x.condition} />,
    Location: (x) => x.location,
    Status: (x) => (
      <>
        <Badge value={x.status} />
        <small>{x.holder}</small>
      </>
    ),
  },
  employees: {
    Employee: (x) => (
      <>
        {x.fullName}
        <small>{x.employeeId}</small>
      </>
    ),
    Email: (x) => x.email,
    Department: (x) => x.department,
    Designation: (x) => x.designation,
    Assets: (x) => x.assigned,
    Status: (x) => <Badge value={x.status} />,
  },
  allocations: {
    Asset: (x) => assetLink(x.asset),
    Employee: (x) => employeeLink(x.employee),
    Allocated: (x) => date(x.allocatedAt),
    Due: (x) => (
      <>
        {date(x.expectedReturnDate)}
        {late(x) && <small className="red">Overdue</small>}
      </>
    ),
    Returned: (x) => date(x.returnedAt),
    Status: (x) => <Badge value={x.status} />,
  },
  maintenance: {
    Asset: (x) => assetLink(x.asset),
    Issue: (x) => x.issueDescription,
    Started: (x) => date(x.startedAt),
    Completed: (x) => date(x.completedAt),
    "Cost (₹)": (x) => x.maintenanceCost,
    Status: (x) => <Badge value={x.status} />,
  },
};
function Table({ resource, items, open }) {
  const cells = columns[resource];
  return items.length ? (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {Object.keys(cells).map((k) => (
              <th key={k}>{k}</th>
            ))}
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.map((x) => (
            <tr key={x._id}>
              {Object.entries(cells).map(([k, render]) => (
                <td data-label={k} key={k}>
                  {render(x) ?? "—"}
                </td>
              ))}
              <td data-label="Actions">
                <Actions resource={resource} row={x} open={open} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty />
  );
}
export function Listing({ resource: r, open, revision, retry }) {
  const [params, set] = useSearchParams();
  const { data, error } = useData("/" + r + "?" + params, revision);
  function change(key, value) {
    const next = new URLSearchParams(params);
    if (key !== "page") next.delete("page");
    if (String(value).trim()) next.set(key, value);
    else next.delete(key);
    set(next, { replace: true });
  }
  const input = (k) => ({
    value: params.get(k) || "",
    onChange: (e) => change(k, e.target.value),
    "aria-label": label(k),
  });
  const filters = {
    status: statuses[r],
    ...(r === "assets" ? { category: categories, condition: conditions } : {}),
    ...(r === "allocations" ? { overdue: ["true", "false"] } : {}),
  };
  return (
    <>
      <div className="between">
        <h1>{pages[r]}</h1>
        <button className="primary" onClick={() => open({ kind: r })}>
          <Plus />
          {titles[r]}
        </button>
      </div>
      <section>
        <div className="filters">
          <label className="search">
            <Search />
            <input
              placeholder={"Search " + pages[r].toLowerCase()}
              {...input("search")}
            />
          </label>
          {Object.entries(filters).map(([k, values]) => (
            <select key={k} {...input(k)}>
              <option value="">{label(k)}</option>
              {values.map((v) => (
                <option key={v} value={v}>
                  {k === "overdue"
                    ? v === "true"
                      ? "Overdue only"
                      : "Exclude overdue"
                    : v}
                </option>
              ))}
            </select>
          ))}
          {r === "employees" && (
            <input placeholder="Exact department" {...input("department")} />
          )}
          {r === "assets" && (
            <select
              {...input("sort")}
              onChange={(e) => {
                const next = new URLSearchParams(params);
                next.set("sort", e.target.value);
                next.set(
                  "order",
                  e.target.value === "createdAt" ? "desc" : "asc",
                );
                next.delete("page");
                set(next);
              }}
            >
              <option value="createdAt">Newest first</option>
              <option value="name">Name A–Z</option>
              <option value="assetTag">Tag A–Z</option>
            </select>
          )}
          <button onClick={() => set({})}>Clear</button>
        </div>
        {data ? (
          <>
            <Table resource={r} items={data.items} open={open} />
            <div className="between pager">
              <span>{data.total} records</span>
              <div className="actions">
                <button
                  aria-label="Previous page"
                  disabled={data.page === 1}
                  onClick={() => change("page", data.page - 1)}
                >
                  <ChevronLeft />
                </button>
                {data.page} / {data.pages}
                <button
                  aria-label="Next page"
                  disabled={data.page === data.pages}
                  onClick={() => change("page", data.page + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
            </div>
          </>
        ) : (
          <State error={error} retry={retry} />
        )}
      </section>
    </>
  );
}
export function Details({ resource: r, id, revision, retry, open }) {
  const { data: x, error } = useData("/" + r + "/" + id, revision);
  if (!x) return <State error={error} retry={retry} />;
  const active = x.allocations?.find((a) => a.status === "Active");
  return (
    <>
      <Link to={"/" + r}>← {pages[r]}</Link>
      <div className="between">
        <h1>{x.name || x.fullName || x.asset?.name}</h1>
        <Actions resource={r} row={x} open={open} detail />
      </div>
      <section>
        <h2>Record details</h2>
        {r === "assets" && active && (
          <p>Assigned to {employeeLink(active.employee)}</p>
        )}
        {r === "assets" && x.status !== "Available" && (
          <p>
            {
              {
                Retired: "Retirement is permanent.",
                Allocated:
                  "Return this asset before retirement or reassignment.",
                Maintenance: "Complete maintenance to release this asset.",
              }[x.status]
            }
          </p>
        )}
        {x.allocations?.length > 0 && (
          <p>
            Allocation history prevents deletion.{" "}
            {r === "employees" && active
              ? "Return all equipment before deactivation."
              : ""}
          </p>
        )}
        <dl>
          {Object.entries(x)
            .filter(
              ([k]) =>
                !["_id", "version", "allocations", "maintenance"].includes(k),
            )
            .map(([k, v]) => (
              <div key={k}>
                <dt>{label(k)}</dt>
                <dd>
                  {k === "asset" ? (
                    assetLink(v)
                  ) : k === "employee" ? (
                    employeeLink(v)
                  ) : k === "status" ? (
                    <Badge value={v} />
                  ) : ["createdAt", "updatedAt"].includes(k) ? (
                    new Date(v).toLocaleString()
                  ) : /At$|Date$/.test(k) ? (
                    date(v)
                  ) : (
                    (v ?? "—")
                  )}
                </dd>
              </div>
            ))}
        </dl>
      </section>
      {["allocations", "maintenance"].map(
        (k) =>
          x[k] && (
            <section key={k}>
              <h2>
                {k === "allocations" ? "Allocation" : "Maintenance"} history
              </h2>
              <Table resource={k} items={x[k]} open={open} />
            </section>
          ),
      )}
    </>
  );
}
