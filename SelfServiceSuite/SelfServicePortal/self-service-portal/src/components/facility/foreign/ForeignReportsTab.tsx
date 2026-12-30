import { Download, FileSpreadsheet, ShieldCheck } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { ForeignReportsResponse } from '@/api/endpoints/foreignProcurement'

function fmt(n: number) {
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n || 0)
}

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number | boolean>>) {
  const esc = (v: string | number | boolean) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\r\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function ForeignReportsTab({
  reports,
  onOpenFpr,
  onRefresh,
}: {
  reports: ForeignReportsResponse | undefined
  onOpenFpr: (fprNo: string) => void
  onRefresh: () => void
}) {
  if (!reports) {
    return <p className="py-8 text-center text-sm text-slate-500">Loading Foreign Procurement reports & reconciliation…</p>
  }
  const s = reports.summary
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="h-4 w-4 text-[var(--portal-navy)]" />
          <h3 className="text-sm font-semibold text-slate-900">
            Procurement Reporting, Landed Cost, FX & Period Closing Reconciliation
          </h3>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-full"
            onClick={() =>
              downloadCsv(
                `foreign-procurement-reconciliation-${new Date().toISOString().slice(0, 10)}.csv`,
                ['FPR No.', 'Description', 'Status', 'Currency', 'PO Amount FCY', 'Paid FCY', 'FX Gain/Loss ETB', '3-Way Match', 'Landed Allocated', 'Closed'],
                reports.reconciliationRows.map((row) => [
                  String(row.fprNo ?? ''),
                  String(row.description ?? ''),
                  String(row.status ?? ''),
                  String(row.currencyCode ?? ''),
                  Number(row.poAmountFcy ?? 0),
                  Number(row.paidFcy ?? 0),
                  Number(row.fxGainLossLcy ?? 0),
                  row.threeWayMatched ? 'Verified' : 'Pending',
                  row.landedCostAllocated ? 'Allocated' : 'Pending',
                  row.closed ? 'Closed' : 'Open',
                ]),
              )
            }
          >
            <Download className="mr-1.5 h-3.5 w-3.5" />
            Export Matrix CSV
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-full"
            onClick={() =>
              downloadCsv(
                `foreign-vendors-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Vendor No.', 'Vendor Name', 'Group', 'Country', 'Currency', 'SWIFT', 'Due Diligence', 'Rating', 'Status'],
                reports.vendors.map((v) => [
                  v.vendorNo,
                  v.vendorName,
                  v.vendorGroup,
                  v.countryName || v.countryCode,
                  v.currencyCode,
                  v.swiftCode,
                  v.dueDiligenceVerified ? 'Yes' : 'No',
                  v.performanceRating,
                  v.status,
                ]),
              )
            }
          >
            <Download className="mr-1.5 h-3.5 w-3.5" />
            Export Vendors CSV
          </Button>
          <Button type="button" size="sm" variant="outline" className="rounded-full" onClick={onRefresh}>
            Refresh Reports
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-slate-500">Total FPRs / Open POs</p>
          <p className="mt-1 text-lg font-bold text-slate-900">
            {s.totalRequests} <span className="text-xs font-normal text-slate-500">({s.openPosCount} open POs)</span>
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">FX Commitment (ETB)</p>
          <p className="mt-1 text-lg font-bold text-slate-900">ETB {fmt(s.totalCommittedLcy)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Customs Duty, Tax & Landed Cost</p>
          <p className="mt-1 text-lg font-bold text-slate-900">ETB {fmt(s.totalLandedCostLcy)}</p>
          <p className="text-xs text-slate-500">Customs Duty/VAT: ETB {fmt(s.totalCustomsDutyVatLcy)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Settled Payments & Net FX Gain/(Loss)</p>
          <p className="mt-1 text-lg font-bold text-slate-900">ETB {fmt(s.totalPaidLcy)}</p>
          <p className={`text-xs font-medium ${s.totalFxGainLossLcy < 0 ? 'text-rose-500' : 'text-emerald-600'}`}>
            FX Gain/(Loss): ETB {fmt(s.totalFxGainLossLcy)}
          </p>
        </Card>
      </div>

      <Card className="p-4 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[var(--portal-navy)]" />
          <h4 className="text-sm font-semibold text-slate-900">
            Period-End Reconciliation Matrix (PO · 3-Way Match · Landed Cost · FX Payment · Closed)
          </h4>
        </div>
        {reports.reconciliationRows.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">No Foreign Procurement transactions recorded yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>FPR No.</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>Stage</TableHead>
                <TableHead>PO (FCY)</TableHead>
                <TableHead>Paid (FCY)</TableHead>
                <TableHead>FX Gain/(Loss)</TableHead>
                <TableHead>3-Way Match</TableHead>
                <TableHead>Landed Alloc</TableHead>
                <TableHead>Closed</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reports.reconciliationRows.map((row) => {
                const fprNo = String(row.fprNo ?? '')
                return (
                  <TableRow key={fprNo}>
                    <TableCell>
                      <button
                        type="button"
                        className="font-semibold text-[var(--portal-navy)] hover:underline"
                        onClick={() => onOpenFpr(fprNo)}
                      >
                        {fprNo}
                      </button>
                    </TableCell>
                    <TableCell>{String(row.description ?? '')}</TableCell>
                    <TableCell>{String(row.status ?? '')}</TableCell>
                    <TableCell className="tabular-nums">
                      {String(row.currencyCode ?? '')} {fmt(Number(row.poAmountFcy ?? 0))}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {String(row.currencyCode ?? '')} {fmt(Number(row.paidFcy ?? 0))}
                    </TableCell>
                    <TableCell className="tabular-nums">ETB {fmt(Number(row.fxGainLossLcy ?? 0))}</TableCell>
                    <TableCell>{row.threeWayMatched ? 'Verified' : 'Pending'}</TableCell>
                    <TableCell>{row.landedCostAllocated ? 'Allocated' : 'Pending'}</TableCell>
                    <TableCell>
                      <Badge variant={row.closed ? 'green' : 'yellow'}>
                        {row.closed ? 'Closed' : 'Open'}
                      </Badge>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  )
}
