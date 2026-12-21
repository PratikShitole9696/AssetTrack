import { Link } from "react-router-dom";
import {
  Boxes,
  PackageCheck,
  MonitorCheck,
  Wrench,
  Archive,
  Users,
  Clock3,
  Plus,
  ArrowUpRight,
  ArrowRightLeft,
} from "lucide-react";
import { PieChart, Pie } from "recharts";
import { useData } from "./api";
import { Badge, Empty, State } from "./records";
import { statuses } from "../../shared";
const colors = ["#12a579", "#4766c6", "#efac48", "#a4afb8"];
export function Dashboard({ revision, retry, open }) {
  const { data: d, error } = useData("/dashboard", revision);
  if (!d) return <State error={error} retry={retry} />;
  const cards = [
    ["Total assets", d.total, Boxes, "assets"],
    ["Available", d.status.Available, PackageCheck, "assets?status=Available"],
    ["Allocated", d.status.Allocated, MonitorCheck, "assets?status=Allocated"],
    ["Maintenance", d.status.Maintenance, Wrench, "maintenance?status=Open"],
  ];
  const chart = statuses.assets.map((name, i) => ({
    name,
    value: d.status[name] || 0,
    fill: colors[i],
  }));
  return (
    <>
      <div className="between">
        <h1>Overview</h1>
        <div className="actions">
          <button onClick={() => open({ kind: "allocations" })}>
            <ArrowRightLeft />
            Allocate asset
          </button>
          <button className="primary" onClick={() => open({ kind: "assets" })}>
            <Plus />
            Add asset
          </button>
        </div>
      </div>
      <div className="cards">
        {cards.map(([k, value, Icon, path]) => (
          <Link key={k} to={"/" + path}>
            <div className="between">
              <span className="tile">
                <Icon />
              </span>
              <ArrowUpRight />
            </div>
            <strong>{value || 0}</strong>
            {k}
          </Link>
        ))}
      </div>
      <section className="strip">
        <Link to="/employees?status=Active">
          <Users />
          Active employees <b>{d.employees}</b>
        </Link>
        <Link to="/allocations?overdue=true">
          <Clock3 />
          Overdue <b className="red">{d.late}</b>
        </Link>
        <Link to="/assets?status=Retired">
          <Archive />
          Retired <b>{d.status.Retired || 0}</b>
        </Link>
        <span>
          Purchase value <b>₹{d.value.toLocaleString("en-IN")}</b>
        </span>
      </section>
      <div className="charts">
        <section>
          <h2>Asset utilization</h2>
          {d.total ? (
            <div className="donut">
              <div className="relative">
                <PieChart width={176} height={176}>
                  <Pie
                    data={chart}
                    dataKey="value"
                    innerRadius={63}
                    outerRadius={81}
                    paddingAngle={2}
                    startAngle={90}
                    endAngle={-270}
                    isAnimationActive={false}
                  />
                </PieChart>
                <div className="center">
                  <strong>{d.utilization}%</strong>Utilized
                </div>
              </div>
              <div className="legend">
                {chart.map((c) => (
                  <Link key={c.name} to={"/assets?status=" + c.name}>
                    <i style={{ background: c.fill }} />
                    {c.name}
                    <b>{c.value}</b>
                  </Link>
                ))}
              </div>
            </div>
          ) : (
            <Empty />
          )}
          <small>Allocated share of non-retired equipment</small>
        </section>
        <section>
          <h2>Assets by category</h2>
          {d.total ? (
            Object.entries(d.category).map(([k, v]) => (
              <Link className="bar" key={k} to={"/assets?category=" + k}>
                {k}
                <span>
                  <i
                    style={{
                      width:
                        (100 * v) / Math.max(...Object.values(d.category)) +
                        "%",
                    }}
                  />
                </span>
                <b>{v}</b>
              </Link>
            ))
          ) : (
            <Empty />
          )}
        </section>
      </div>
      <div className="charts activity">
        {[
          ["Recent allocations", "allocations", d.recent],
          ["Open maintenance", "maintenance?status=Open", d.open],
        ].map(([title, path, rows]) => (
          <section key={title}>
            <div className="between">
              <h2>{title}</h2>
              <Link to={"/" + path}>View all →</Link>
            </div>
            {rows.length ? (
              rows.map((x) => (
                <Link
                  key={x._id}
                  className="activityRow"
                  to={"/" + path.split("?")[0] + "/" + x._id}
                >
                  <div>
                    {x.asset?.name}
                    <small>{x.employee?.fullName || x.issueDescription}</small>
                  </div>
                  <Badge value={x.status} />
                </Link>
              ))
            ) : (
              <Empty />
            )}
          </section>
        ))}
      </div>
    </>
  );
}
