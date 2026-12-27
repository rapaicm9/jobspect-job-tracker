import { ChevronRight } from "lucide-react";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/ui/table";

export interface ChartTable {
  /** Names the table to a reader who arrives at it without the chart above. */
  caption: string;
  /** The first column heads each row; the rest are figures. */
  columns: string[];
  rows: { key: string; cells: string[] }[];
}

export interface ChartFrameProps {
  /** The chart in a sentence. What somebody who cannot see it is given instead. */
  summary: string;
  /** What the figures do and do not mean, for everybody. */
  caption?: React.ReactNode;
  table: ChartTable;
  children: React.ReactNode;
}

/**
 * A chart, and the same figures without it.
 *
 * The drawing is one image to assistive technology, named by its summary, and the
 * table holds every value. The table is server-rendered, so it is there whether
 * or not the code that draws ever arrives.
 */
export function ChartFrame({ summary, caption, table, children }: ChartFrameProps) {
  const [first, ...figures] = table.columns;

  return (
    <figure className="flex flex-col gap-3">
      <div role="img" aria-label={summary}>
        {children}
      </div>

      {caption !== undefined && (
        <figcaption className="max-w-prose text-sm text-muted-foreground">{caption}</figcaption>
      )}

      <details className="group">
        <summary className="flex list-none gap-1 min-h-(--target-min) w-fit cursor-pointer items-center rounded-lg text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-focus-ring">
          <ChevronRight
            aria-hidden="true"
            className="size-4 transition-transform group-open:rotate-90"
          />
          Show as a table
        </summary>
        <Table aria-label={table.caption} className="tabular-nums">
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
            {table.rows.map(({ key, cells: [label, ...values] }) => (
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
      </details>
    </figure>
  );
}
