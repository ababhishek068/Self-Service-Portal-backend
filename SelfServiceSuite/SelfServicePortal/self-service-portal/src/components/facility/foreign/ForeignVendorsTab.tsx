import { useState } from 'react'
import { Building2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { ForeignVendor } from '@/api/endpoints/foreignProcurement'

export function ForeignVendorsTab({
  vendors,
  bcVendors,
  busy,
  onSave,
}: {
  vendors: ForeignVendor[]
  bcVendors: Array<{ vendorNo: string; vendorName: string; countryCode: string; currencyCode: string }>
  busy: boolean
  onSave: (payload: Record<string, unknown>) => Promise<void>
}) {
  const [form, setForm] = useState({
    vendorNo: '',
    vendorName: '',
    vendorGroup: '0',
    countryCode: '',
    countryName: '',
    cityPort: '',
    contact: '',
    email: '',
    phone: '',
    currencyCode: 'USD',
    businessLicenseNo: '',
    licenseExpiryDate: '',
    bankName: '',
    bankAccountIban: '',
    swiftCode: '',
    correspondentBank: '',
    dueDiligenceVerified: true,
    performanceRating: '4.5',
    onTimeScore: '95',
    qualityScore: '98',
    status: '1',
    statusReason: '',
  })

  const pickBcVendor = (vNo: string) => {
    const match = bcVendors.find((v) => v.vendorNo === vNo)
    setForm((prev) => ({
      ...prev,
      vendorNo: vNo,
      vendorName: match?.vendorName || prev.vendorName,
      countryCode: match?.countryCode || prev.countryCode,
      currencyCode: match?.currencyCode || prev.currencyCode,
    }))
  }

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <Card className="p-4 lg:col-span-5 space-y-4">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-[var(--portal-navy)]" />
          <h3 className="text-sm font-semibold text-slate-900">
            Register / Govern Foreign Vendor Profile
          </h3>
        </div>
        {bcVendors.length > 0 ? (
          <div className="space-y-1.5">
            <Label>Copy from BC Vendor Master (optional)</Label>
            <Select
              value=""
              onChange={(e) => {
                if (e.target.value) pickBcVendor(e.target.value)
              }}
              options={[
                { value: '', label: 'Select BC Vendor…' },
                ...bcVendors.map((v) => ({ value: v.vendorNo, label: `${v.vendorNo} — ${v.vendorName}` })),
              ]}
            />
          </div>
        ) : null}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Vendor No. *</Label>
            <Input value={form.vendorNo} onChange={(e) => setForm({ ...form, vendorNo: e.target.value })} placeholder="FV-001" />
          </div>
          <div className="space-y-1.5">
            <Label>Vendor Name *</Label>
            <Input value={form.vendorName} onChange={(e) => setForm({ ...form, vendorName: e.target.value })} placeholder="Siemens Healthineers" />
          </div>
          <div className="space-y-1.5">
            <Label>Vendor Classification</Label>
            <Select
              value={form.vendorGroup}
              onChange={(e) => setForm({ ...form, vendorGroup: e.target.value })}
              options={[
                { value: '0', label: 'OEM / Manufacturer' },
                { value: '1', label: 'Authorized Distributor' },
                { value: '2', label: 'Medical / Pharma Supplier' },
                { value: '3', label: 'IT / Equipment Supplier' },
                { value: '4', label: 'Freight Forwarder' },
                { value: '5', label: 'Clearing Agent' },
                { value: '6', label: 'Service Provider' },
              ]}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Default Currency</Label>
            <Input value={form.currencyCode} onChange={(e) => setForm({ ...form, currencyCode: e.target.value.toUpperCase() })} placeholder="USD / EUR" />
          </div>
          <div className="space-y-1.5">
            <Label>Country</Label>
            <Input value={form.countryName} onChange={(e) => setForm({ ...form, countryName: e.target.value })} placeholder="Germany" />
          </div>
          <div className="space-y-1.5">
            <Label>City / Port</Label>
            <Input value={form.cityPort} onChange={(e) => setForm({ ...form, cityPort: e.target.value })} placeholder="Hamburg / Frankfurt" />
          </div>
          <div className="space-y-1.5">
            <Label>Business License No.</Label>
            <Input value={form.businessLicenseNo} onChange={(e) => setForm({ ...form, businessLicenseNo: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>License Expiry</Label>
            <Input type="date" value={form.licenseExpiryDate} onChange={(e) => setForm({ ...form, licenseExpiryDate: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Beneficiary Bank</Label>
            <Input value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>IBAN / Account</Label>
            <Input value={form.bankAccountIban} onChange={(e) => setForm({ ...form, bankAccountIban: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>SWIFT / BIC</Label>
            <Input value={form.swiftCode} onChange={(e) => setForm({ ...form, swiftCode: e.target.value.toUpperCase() })} />
          </div>
          <div className="space-y-1.5">
            <Label>Correspondent Bank</Label>
            <Input value={form.correspondentBank} onChange={(e) => setForm({ ...form, correspondentBank: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Rating (0–5)</Label>
            <Input type="number" step="0.1" min="0" max="5" value={form.performanceRating} onChange={(e) => setForm({ ...form, performanceRating: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Governance Status</Label>
            <Select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              options={[
                { value: '0', label: 'Pending Verification' },
                { value: '1', label: 'Approved / Active' },
                { value: '2', label: 'Suspended' },
                { value: '3', label: 'Blacklisted' },
              ]}
            />
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={form.dueDiligenceVerified}
            onChange={(e) => setForm({ ...form, dueDiligenceVerified: e.target.checked })}
          />
          <span>Due Diligence & Compliance Documents Verified</span>
        </label>
        <Button
          type="button"
          className="rounded-full"
          disabled={busy || !form.vendorNo.trim() || !form.vendorName.trim()}
          onClick={() =>
            void onSave({
              ...form,
              vendorGroup: Number(form.vendorGroup),
              performanceRating: Number(form.performanceRating || 0),
              onTimeScore: Number(form.onTimeScore || 0),
              qualityScore: Number(form.qualityScore || 0),
              status: Number(form.status),
            })
          }
        >
          Save Foreign Vendor Profile
        </Button>
      </Card>

      <Card className="p-4 lg:col-span-7 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">
          Approved & Registered Foreign Vendors ({vendors.length})
        </h3>
        {vendors.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">No foreign vendor profiles registered yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Vendor</TableHead>
                <TableHead>Class & Origin</TableHead>
                <TableHead>Bank / SWIFT</TableHead>
                <TableHead>Rating</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {vendors.map((v) => (
                <TableRow key={v.vendorNo}>
                  <TableCell>
                    <div className="font-semibold text-slate-900">{v.vendorName}</div>
                    <div className="text-xs text-slate-500">
                      {v.vendorNo} · {v.currencyCode}
                      {v.bcVendorNo ? ` · BC: ${v.bcVendorNo}` : ''}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div>{v.vendorGroup}</div>
                    <div className="text-xs text-slate-500">
                      {v.countryName || v.countryCode} {v.cityPort ? `· ${v.cityPort}` : ''}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div>{v.bankName || '—'}</div>
                    <div className="text-xs text-slate-500">{v.swiftCode || 'No SWIFT'}</div>
                  </TableCell>
                  <TableCell>
                    <span className="font-semibold">{v.performanceRating}/5</span>
                    <div className="text-xs text-slate-500">
                      {v.dueDiligenceVerified ? 'DD Verified' : 'DD Pending'}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        v.status.includes('Approved')
                          ? 'green'
                          : v.status.includes('Blacklisted') || v.status.includes('Suspended')
                            ? 'red'
                            : 'yellow'
                      }
                    >
                      {v.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  )
}
