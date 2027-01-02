import { ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/ui/table";

export interface ChartTable {
  /** Names the table to a reader who arrives at it without the chart above. */
  caption: string;
  /** The first column heads each row; the rest are figures. */
  columns: string[];
  rows: TableRowData[];
  /** Rows kept behind a press of their own, and what to call them. */
  further?: { name: string; rows: TableRowData[] };
}

interface TableRowData {
  key: string;
  cells: string[];
}

export interface ChartFrameProps {
  /**
   * The chart in a sentence, where the drawing is all there is of it. A chart whose
   * names and figures are text has no need of one.
   */
  summary?: string;
  /** What the figures do and do not mean, for everybody. */
  caption?: React.ReactNode;
  table: ChartTable;
  children: React.ReactNode;
}

/**
 * A chart, and the same figures without it.
 *
 * A chart over time is one image to assistive technology, named by its summary. The
 * table holds every value. The table is server-rendered, so it is there whether
 * or not the code that draws ever arrives.
 */
export function ChartFrame({ summary, caption, table, children }: ChartFrameProps) {
  return (
    <figure className="@container flex flex-col gap-3">
      {summary === undefined ? (
        children
      ) : (
        <div role="img" aria-label={summary}>
          {children}
        </div>
      )}

      {caption !== undefined && (
        <figcaption className="max-w-prose text-sm text-muted-foreground">{caption}</figcaption>
      )}

      <FiguresTable {...table} />
    </figure>
  );
}

/** As many points as even the narrowest phone has room for. */
export const FITS_ANYWHERE = 8;

/**
 * Said where a chart over time may have left its older points out for want of room,
 * which depends on how wide it came out. From 36rem all of them fit.
 */
export function OnlyTheLatest({ what }: { what: "weeks" | "months" }) {
  return <span className="@xl:hidden"> On a narrow screen only the latest {what} are drawn.</span>;
}

const TOGGLE =
  "flex min-h-(--target-min) w-fit cursor-pointer list-none items-center gap-1 rounded-lg text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-focus-ring";

/** The figures of a chart, behind a press. */
export function FiguresTable({ caption, columns, rows, further }: ChartTable) {
  return (
    <details className="group/table">
      <summary className={TOGGLE}>
        <ChevronRight
          aria-hidden="true"
          className="size-4 transition-transform group-open/table:rotate-90"
        />
        <span className="group-open/table:hidden">Show as a table</span>
        <span className="hidden group-open/table:inline">Hide the table</span>
        {/* There is one of these under most charts, and a list of them has to tell them
            apart. */}
        <span className="sr-only">: {caption}</span>
      </summary>

      <Rows caption={caption} columns={columns} rows={rows} />

      {further !== undefined && further.rows.length > 0 && (
        <details className="group/further mt-2">
          <summary className={TOGGLE}>
            <ChevronRight
              aria-hidden="true"
              className="size-4 transition-transform group-open/further:rotate-90"
            />
            <span className="group-open/further:hidden">Show {further.name}</span>
            <span className="hidden group-open/further:inline">Hide {further.name}</span>
          </summary>
          <Rows caption={`${caption}, ${further.name}`} columns={columns} rows={further.rows} />
        </details>
      )}
    </details>
  );
}

function Rows({ caption, columns, rows }: Omit<ChartTable, "further">) {
  const [first, ...figures] = columns;

  return (
    // No wider than a name and its figure can be read across.
    <Table
      aria-label={caption}
      className={cn("tabular-nums", figures.length > 1 ? "max-w-xl" : "max-w-md")}
    >
      <TableHeader>
        <TableRow>
          <TableHead scope="col">{first}</TableHead>
          {figures.map((column) => (
            <TableHead key={column} scope="col" className="text-right">
              {column}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ key, cells: [label, ...values] }) => (
          <TableRow key={key}>
            <TableHead scope="row" className="font-normal whitespace-normal">
              {label}
            </TableHead>
            {values.map((value, index) => (
              <TableCell key={figures[index]} className="text-right">
                {value}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
