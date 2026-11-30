"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { guatemalaToday } from "@/lib/ventas/period";
import type { ValorPoint, ValorProject, ValorTower, ValorVista } from "@/lib/ventas/vista-types";
import band from "./landing-blocks.module.css";
import { MasterTowerDatesButton } from "./master-tower-dates";
import local from "./valor-proyecto.module.css";

const PLOT_TOP = 16;
const AXIS_HEIGHT = 32;
const AXIS_MARGIN = 8;
const SANTA_ELENA = "santa-elena";
const SANTA_ELENA_RATE = 7.8;
const BOSQUE = "bosque-las-tapias";
const STALE_BOSQUE = "2026-11-27";

const moneyFormat = new Intl.NumberFormat("es-GT", {
  style: "currency",
  currency: "GTQ",
  maximumFractionDigits: 0,
});
const dollarFormat = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const plainFormat = new Intl.NumberFormat("es-GT", { maximumFractionDigits: 0 });
const exactGtq = new Intl.NumberFormat("es-GT", {
  style: "currency",
  currency: "GTQ",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const exactUsd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

type ChartPoint = {
  key: string;
  label: string;
  date: string;
  gtq: number;
};

type BuiltSeries = {
  points: ChartPoint[];
  opening: number;
  ledger: number;
  list: number;
};

type Tip = {
  key: string;
  title: string;
  body: string;
  lines: string[];
};

function formatAmount(value: number, currency: string): string {
  if (currency === "USD") return dollarFormat.format(value);
  if (currency === "MIXED") return plainFormat.format(value);
  return moneyFormat.format(value);
}

function exactAmount(value: number | null, currency: string): string {
  if (value == null) return "sin dato";
  if (currency === "USD") return exactUsd.format(value);
  if (currency === "MIXED") return plainFormat.format(value);
  return exactGtq.format(value);
}

function domainOf(values: readonly number[]): [number, number] {
  let low = values[0] ?? 0;
  let high = low;
  for (const value of values) {
    if (value < low) low = value;
    if (value > high) high = value;
  }
  if (low === high) {
    const pad = Math.abs(low) > 0 ? Math.abs(low) * 0.08 : 1;
    return [low - pad, high + pad];
  }
  const pad = (high - low) * 0.08;
  return [low - pad, high + pad];
}

function reserve(text: string): number {
  return Math.ceil(text.length * 7.2) + 16;
}

function scopeSentence(projects: readonly ValorProject[]): string {
  const names = projects.map((project) => project.label).join(", ");
  return `Proyectos: ${names || "ninguno"}. Periodo, asesor y modelo no entran en este número.`;
}

function orderedHistory(history: readonly ValorPoint[]): ValorPoint[] {
  return [...history].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

function dottedDay(iso: string): string {
  const day = iso.slice(0, 10);
  const [year, month, date] = day.split("-");
  if (!year || !month || !date) return day;
  return `${date}.${month}.${year}`;
}

function axisDay(iso: string): string {
  const day = iso.slice(0, 10);
  const [year, month, date] = day.split("-");
  if (!year || !month || !date) return day;
  return `${date}.${month}.${year.slice(2)}`;
}

function currentValue(project: ValorProject): number {
  return project.currency === "USD" ? project.listUsd : project.listGtq;
}

function isLevel(point: ValorPoint): boolean {
  return point.increment === 0 && point.appreciation != null;
}

function stepAmount(point: ValorPoint): number {
  if (point.appreciation != null && point.appreciation !== point.increment) return point.appreciation;
  return point.increment;
}

function staleBosque(slug: string, point: ValorPoint): boolean {
  return slug === BOSQUE && point.date.slice(0, 10) === STALE_BOSQUE && point.notes.trim() === "Valor actual";
}

function usableHistory(slug: string, history: readonly ValorPoint[]): ValorPoint[] {
  return orderedHistory(history.filter((point) => !staleBosque(slug, point)));
}

function rowsFor(project: ValorProject, tower: ValorTower | null): ValorPoint[] {
  if (!tower) return usableHistory(project.slug, project.history);
  const own = usableHistory(project.slug, tower.history);
  if (own.length > 0) return own;
  if (project.towers.length <= 1) return usableHistory(project.slug, project.history);
  return [];
}

function buildSeries(input: {
  slug: string;
  history: readonly ValorPoint[];
  openingFha: number | null;
  list: number;
  today: string;
}): BuiltSeries {
  const history = usableHistory(input.slug, input.history);
  const firstLevel = history.find(isLevel);
  const opening = firstLevel ? (firstLevel.appreciation ?? 0) : (input.openingFha ?? 0);
  const byDate = new Map<string, { levels: ValorPoint[]; steps: ValorPoint[] }>();
  for (const point of history) {
    const bucket = byDate.get(point.date) ?? { levels: [], steps: [] };
    if (isLevel(point)) bucket.levels.push(point);
    else bucket.steps.push(point);
    byDate.set(point.date, bucket);
  }
  let running = 0;
  let started = false;
  const points: ChartPoint[] = [];
  for (const date of [...byDate.keys()].sort()) {
    const bucket = byDate.get(date);
    if (!bucket) continue;
    if (bucket.levels.length > 0) {
      running = bucket.levels[bucket.levels.length - 1]?.appreciation ?? 0;
    } else if (!started) {
      running = input.openingFha ?? 0;
    }
    for (const step of bucket.steps) running += stepAmount(step);
    started = true;
    points.push({
      key: `${input.slug}:${date}`,
      date,
      label: dottedDay(date),
      gtq: running,
    });
  }
  const ledger = points.length > 0 ? points[points.length - 1].gtq : opening;
  const last = points[points.length - 1];
  if (!last || last.date !== input.today) {
    points.push({
      key: `${input.slug}:hoy`,
      date: input.today,
      label: dottedDay(input.today),
      gtq: input.list,
    });
  } else {
    last.gtq = input.list;
    last.key = `${input.slug}:hoy`;
  }
  return { points, opening, ledger, list: input.list };
}

function projectSeries(project: ValorProject, tower: ValorTower | null, today: string): BuiltSeries {
  return buildSeries({
    slug: project.slug,
    history: rowsFor(project, tower),
    openingFha: tower ? tower.openingFha : project.openingFha,
    list: tower ? tower.listAmount : currentValue(project),
    today,
  });
}

function aggregateAmount(project: ValorProject, value: number): number {
  return project.slug === SANTA_ELENA ? value * SANTA_ELENA_RATE : value;
}

function carried(series: BuiltSeries, date: string, today: string): number {
  if (date >= today) return series.list;
  let value: number | null = null;
  for (const point of series.points) {
    if (point.date >= today) continue;
    if (point.date <= date) value = point.gtq;
  }
  if (value != null) return value;
  const hasHistory = series.points.some((point) => point.date < today);
  return hasHistory ? 0 : series.opening;
}

function aggregateSeries(projects: readonly ValorProject[], today: string): BuiltSeries {
  const built = projects.map((project) => ({
    project,
    series: projectSeries(project, null, today),
  }));
  const dates = new Set<string>([today]);
  for (const item of built) {
    for (const point of item.series.points) dates.add(point.date);
  }
  let opening = 0;
  let ledger = 0;
  let list = 0;
  for (const item of built) {
    opening += aggregateAmount(item.project, item.series.opening);
    ledger += aggregateAmount(item.project, item.series.ledger);
    list += aggregateAmount(item.project, item.series.list);
  }
  const points = [...dates].sort().map((date) => {
    let sum = 0;
    for (const item of built) sum += aggregateAmount(item.project, carried(item.series, date, today));
    return { key: `todos:${date}`, date, label: dottedDay(date), gtq: sum };
  });
  return { points, opening, ledger, list };
}

function aggregateCurrency(projects: readonly ValorProject[]): string {
  const codes = new Set(
    projects
      .filter((project) => project.history.length > 0 || currentValue(project) !== 0 || project.openingFha != null)
      .map((project) => (project.slug === SANTA_ELENA ? "GTQ" : project.currency)),
  );
  if (codes.size === 1) return [...codes][0] ?? "GTQ";
  if (codes.size === 0) return "GTQ";
  return "MIXED";
}

function recordLine(point: ValorPoint, project: string, currency: string): string {
  const appreciation = point.appreciation == null ? "sin dato" : exactAmount(point.appreciation, currency);
  const id = point.id ? ` · ${point.id}` : "";
  const role = isLevel(point) ? "nivel" : "paso";
  return `${point.label} · ${project} · ${role} · ${point.field} ${exactAmount(point.gtq, currency)} · appreciation_total ${appreciation} · increment_amount ${exactAmount(point.increment, currency)}${id}`;
}

function moneyLine(label: string, value: number, currency: string): string {
  return `${label}: ${exactAmount(value, currency)}.`;
}

function seriesTip(
  project: ValorProject,
  projects: readonly ValorProject[],
  built: BuiltSeries,
  tower: ValorTower | null,
  currency: string,
): Tip {
  const name = tower ? `${project.label} · ${tower.label}` : project.label;
  const stale = project.slug === BOSQUE
    ? " Las filas Valor actual del 27.11.2026 no entran: no coinciden con el libro de unidades."
    : "";
  const own = tower != null && project.towers.length > 1 && usableHistory(project.slug, tower.history).length === 0
    ? " Esta torre no tiene pasos propios. La línea usa su lista vigente."
    : "";
  const history = rowsFor(project, tower);
  return {
    key: `${project.slug}:${tower?.label ?? ""}`,
    title: name,
    body: `${moneyLine("Lista vigente", built.list, currency)} ${moneyLine("Historia al último ajuste", built.ledger, currency)} ${moneyLine("Diferencia", built.list - built.ledger, currency)} ${moneyLine("Apertura", built.opening, currency)} El último punto es la suma de price_list de hoy. En cada fecha anterior, el valor es la apertura más los pasos hasta esa fecha. Una fila con incremento 0 fija el valor de esa fecha.${stale}${own} Fuente: public.rv_price_history, v_rv_units_full.price_list, rv_units.aproximacion_fha. ${scopeSentence(projects)}`,
    lines: history.map((point) => recordLine(point, name, currency)),
  };
}

function aggregateTip(projects: readonly ValorProject[], built: BuiltSeries, currency: string): Tip {
  return {
    key: "todos",
    title: "Todos los Proyectos",
    body: `${moneyLine("Lista vigente", built.list, currency)} ${moneyLine("Historia al último ajuste", built.ledger, currency)} ${moneyLine("Diferencia", built.list - built.ledger, currency)} ${moneyLine("Apertura", built.opening, currency)} En cada fecha, la línea suma el último valor de cada proyecto hasta esa fecha. Un proyecto que todavía no tiene valor aporta 0. Santa Elena se multiplica por 7.8. Fuente: public.rv_price_history, v_rv_units_full.price_list, rv_units.aproximacion_fha. ${scopeSentence(projects)}`,
    lines: projects.flatMap((project) =>
      rowsFor(project, null).map((point) => recordLine(point, project.label, project.currency)),
    ),
  };
}

function niceStep(span: number): number {
  if (!(span > 0)) return 1;
  const raw = span / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const error = raw / power;
  const factor = error >= 7.5 ? 10 : error >= 3.5 ? 5 : error >= 1.5 ? 2 : 1;
  return factor * power;
}

function scaleTicks(low: number, high: number): number[] {
  if (low === high) return [low];
  const step = niceStep(high - low);
  const ticks: number[] = [];
  const start = Math.ceil(low / step - 1e-9) * step;
  for (let value = start; value <= high + step * 1e-6; value += step) {
    const rounded = Math.round(value * 100) / 100;
    if (rounded < low - step * 1e-6 || rounded > high + step * 1e-6) continue;
    ticks.push(rounded);
    if (ticks.length > 8) break;
  }
  if (low <= 0 && high >= 0 && !ticks.includes(0)) ticks.push(0);
  ticks.sort((a, b) => a - b);
  return ticks.length > 0 ? ticks : [low, high];
}

function axisAmount(value: number, currency: string): string {
  if (value === 0) return currency === "USD" ? "$0" : "Q0";
  const sign = value < 0 ? "−" : "";
  const abs = Math.abs(value);
  const prefix = currency === "USD" ? "$" : currency === "MIXED" ? "" : "Q";
  if (abs >= 1_000_000) {
    const body = (abs / 1_000_000).toLocaleString("es-GT", { maximumFractionDigits: 1 });
    return `${sign}${prefix}${body}\u00A0M`;
  }
  if (abs >= 10_000) {
    const body = (abs / 1_000).toLocaleString("es-GT", { maximumFractionDigits: 0 });
    return `${sign}${prefix}${body}\u00A0mil`;
  }
  return formatAmount(value, currency);
}

function appreciationLabel(opening: number, current: number): string | null {
  if (opening === 0) return null;
  const pct = ((current - opening) / opening) * 100;
  const rounded = Math.round(pct * 10) / 10;
  const body = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  return rounded > 0 ? `+${body}%` : `${body}%`;
}

function ValueChart({
  points,
  opening,
  currency,
  caption,
  onOpen,
}: {
  points: readonly ChartPoint[];
  opening: number;
  currency: string;
  caption: string;
  onOpen: () => void;
}) {
  const last = points.length > 0 ? points[points.length - 1] : null;
  const text = last ? formatAmount(last.gtq, currency) : "";
  const pct = last ? appreciationLabel(opening, last.gtq) : null;
  const endText = pct ? `${text} ${pct}` : text;
  const [low, high] = last ? domainOf(points.map((point) => point.gtq)) : [0, 1];
  const ticks = scaleTicks(low, high);
  const span = high - low || 1;
  const yOf = (value: number) => (high - value) / span;
  const marginRight = Math.max(reserve(text), pct ? reserve(pct) : 0, 8);
  const plotBottomInset = AXIS_HEIGHT + AXIS_MARGIN;

  return (
    <div
      className={local.chart}
      role="group"
      aria-label={last ? `${caption}: ${endText}` : caption}
    >
      {points.length > 0 ? (
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={[...points]} margin={{ top: PLOT_TOP, right: marginRight, bottom: AXIS_MARGIN, left: 0 }}>
            <CartesianGrid vertical={false} stroke="rgba(13, 32, 65, 0.16)" />
            <XAxis
              dataKey="date"
              type="category"
              interval={points.length <= 8 ? 0 : "preserveStartEnd"}
              minTickGap={32}
              height={AXIS_HEIGHT}
              tickMargin={8}
              tickFormatter={(value: string) => axisDay(value)}
              tick={{ fontSize: 11, fill: "#64748b" }}
              axisLine={{ stroke: "rgba(13, 32, 65, 0.28)" }}
              tickLine={false}
            />
            <YAxis
              width="auto"
              domain={[low, high]}
              ticks={ticks}
              tickFormatter={(value: number) => axisAmount(value, currency)}
              tick={{ fontSize: 11, fill: "rgba(13, 32, 65, 0.45)", style: { fontSize: 11 } }}
              axisLine={false}
              tickLine={false}
            />
            <Line
              type="linear"
              dataKey="gtq"
              stroke="#0d2041"
              strokeWidth={2}
              dot={{ r: 3, fill: "#0d2041", strokeWidth: 0 }}
              activeDot={false}
              isAnimationActive={false}
              legendType="none"
            />
          </LineChart>
        </ResponsiveContainer>
      ) : null}
      {last ? (
        <button
          type="button"
          className={local.endValue}
          style={{ top: `calc(${PLOT_TOP}px + (100% - ${PLOT_TOP + plotBottomInset}px) * ${yOf(last.gtq)})` }}
          aria-label={`Valor actual ${endText}`}
          onClick={onOpen}
        >
          <span className={local.amount}>{text}</span>
          {pct ? <span className={local.appreciation}>{pct}</span> : null}
        </button>
      ) : null}
    </div>
  );
}

export function ValorProyecto({
  vista,
  pending,
}: {
  vista: ValorVista | null;
  pending: ReactNode;
}) {
  const board = vista?.board ?? null;
  const projects = board?.projects ?? [];
  const [proof, setProof] = useState<Tip | null>(null);
  const [towerId, setTowerId] = useState("");
  const towerChoices = projects.flatMap((project) =>
    project.towers.map((tower, index) => ({
      id: `${project.slug}:${index}:${tower.label}`,
      slug: project.slug,
      towerLabel: tower.label,
      label: `${project.label} · ${tower.label}`,
    })),
  );
  const selectedTower = towerChoices.some((choice) => choice.id === towerId) ? towerId : "";
  const activeTower = towerChoices.find((choice) => choice.id === selectedTower) ?? null;
  const closeRef = useRef<HTMLButtonElement>(null);
  const today = guatemalaToday();
  const aggregate = aggregateSeries(projects, today);
  const currency = aggregateCurrency(projects);

  useEffect(() => {
    if (!proof) return;
    closeRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setProof(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [proof]);

  function toggle(next: Tip) {
    setProof((current) => (current?.key === next.key ? null : next));
  }

  return (
    <section id="valor-del-proyecto" className={band.block} aria-labelledby="vt-valor-title">
      <div className={local.titleRow}>
        <h2 id="vt-valor-title" className={local.title}>Valorización del proyecto</h2>
        <div className={local.titleTools}>
          <label className={local.filter}>
            <select value={selectedTower} onChange={(event) => setTowerId(event.target.value)}>
              <option value="">Torres</option>
              {towerChoices.map((choice) => (
                <option key={choice.id} value={choice.id}>{choice.label}</option>
              ))}
            </select>
          </label>
          <MasterTowerDatesButton />
        </div>
      </div>
      {vista?.notice ? <p className={local.notice}>{vista.notice}</p> : null}
      {!board ? pending : (
        <div className={local.stack}>
          <div className={`${local.card} ${local.heroCard}`}>
            <span className={band.kpiName}>Todos los Proyectos</span>
            <ValueChart
              points={aggregate.points}
              opening={aggregate.opening}
              currency={currency}
              caption="Todos los Proyectos"
              onOpen={() => toggle(aggregateTip(projects, aggregate, currency))}
            />
          </div>
          {projects.length > 0 ? (
            <div className={local.bands}>
              {projects.map((project) => {
                const tower = activeTower?.slug === project.slug
                  ? project.towers.find((item) => item.label === activeTower.towerLabel) ?? null
                  : null;
                const built = projectSeries(project, tower, today);
                return (
                  <section key={project.slug} className={`${local.card} ${local.projectCard}`} aria-label={project.label}>
                    <span className={band.kpiName}>{project.label}</span>
                    <ValueChart
                      points={built.points}
                      opening={built.opening}
                      currency={project.currency}
                      caption={tower ? `${project.label} · ${tower.label}` : project.label}
                      onOpen={() => toggle(seriesTip(project, projects, built, tower, project.currency))}
                    />
                  </section>
                );
              })}
            </div>
          ) : null}
        </div>
      )}
      {proof ? (
        <div className={local.proof} role="dialog" aria-label={proof.title}>
          <button ref={closeRef} type="button" onClick={() => setProof(null)}>Cerrar</button>
          <p>{proof.body}</p>
          {proof.lines.length > 0 ? (
            <ul>
              {proof.lines.map((line, index) => <li key={`${index}:${line}`}>{line}</li>)}
            </ul>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
