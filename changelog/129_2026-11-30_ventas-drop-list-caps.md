# 129 — Ventas sends the full stage, sale, and blocker lists

**Date:** 2026-11-30
**Route:** `/ventas`. The reserva bars are the Ventas totales block. The stage tables are the funnel drill in `totales-view.tsx` and the commented stage detail in `command-center.tsx`. The sale lines are the drill in `glance-view.tsx`.
**Scope:** The three list slices in the Ventas payload. No SQL. No loader. No write to the database. No write to Odoo.

This file is the record of that work. It was written in the same chat as the edit. No commit was made from this chat.

`npx tsc --noEmit` was not run. `npm test`, `npm run build`, `next lint`, `next build`, `next dev`, and `next start` were not run. No port was bound. No browser was opened. No request was sent to localhost.

## What was asked

Remove the artificial caps of 200, 300, and 400, from the code and from the documentation, and write this entry. Those three numbers were `DEAL_CAP`, `LIST_CAP` on the Ventas sale lines, and `BLOCK_CAP`. Each one ran after the server had already read the rows, and each one dropped rows from the JSON.

## What changed

`src/lib/ventas/totales-bridge.ts`

`DEAL_CAP` was 200. `pack` kept the first 200 rows of a stage list and stored the uncut length as `listTotal`. The lists were already sorted newest first. `pack` is gone. Reservas, promesas, recibos, ventas netas, and each dropped and entered list go out in full. `listTotal`, `droppedTotal`, and `enteredTotal` are the lengths of those arrays.

`BLOCK_CAP` was 400. The blocker array was sliced and `blockerTotal` stayed the full length. The payload now sends every blocker. `blockerTotal` is that length.

`src/lib/ventas/vista.ts`

`LIST_CAP` was 300. `linesOf` returned the first 300 sale and desistimiento lines and kept the full length as `listTotal`. It now returns every line. `listShown` and `listTotal` are the same number.

`src/app/(panel)/ventas/glance-view.tsx`

The drill note said “La lista muestra las más recientes.” when `listShown` was below `listTotal`. That sentence existed for the 300-line slice. It is gone. The note still says how many lines are in the open list and how many are in the period.

The reserva bars in `landing-blocks.tsx` draw only when `stage.deals.length` equals `stage.listTotal` and the deals for that project add up to the project card. With the 200-row slice, a period of 213 reservas failed the first check on every project and the block printed “No conectado: reservas por asesor dentro del proyecto”. The full list makes those two lengths equal. The bars still stay hidden when the deal count for a project does not match the card.

## What the screens still say when a list is shorter

A table can still print “N de M”. That comparison is the browser dropping a project outside the four display projects, as changelog 109 describes. It is not a server slice. The stage headings in `totales-view.tsx` and `command-center.tsx`, and the blocker sentence in `totales-view.tsx`, still use it. The commented detalle block in `command-center.tsx` was not edited. It is not on the page.

## What was not in a living document

`docs/SDD-Department-Command-Centers.md`, `docs/General-Rules-and-Principles.md`, and `docs/Checklists-Authoritative.md` do not name these three caps. Nothing in them was rewritten. Older changelog entries were left as the record of the days they describe.

## What was not changed

The paged reads still stop. `vista.ts` stops at 5,000 rows and says the period read stopped. `totales-bridge.ts` stops at 8,000 rows and says the same. A `.in()` batch of 80, and a unit search `.limit(200)`, are query page sizes. They were not these caps.

These other list slices use the same sizes and were not the three caps above. They are still in the code:

| Place | Slice |
|---|---|
| `src/lib/cobros/vista.ts` | `LIST_CAP` of 300 on cobros lines and on reported drafts |
| `src/lib/creditos/pipedrive-vista.ts` | 400 credit deals, with “Se muestran 400 de N” |
| `src/lib/ventas/vista-operativo.ts` `buildUnitDetalle` | 400 units, with “La lista muestra 400 unidades.” |
| `src/lib/ventas/report.ts` | 400 inventory rows on the report list |
| `src/lib/mercadeo/inventario-presupuesto.ts` | 200 units on the price detail |
