import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { RoleRoute } from '@/components/shared/RoleRoute'
import {
  erpConnectorRoles,
  gatePassReportRoles,
  leaveBalanceReportRoles,
  portalAdminRoles,
  storeUsageReportRoles,
} from '@/config/roleAccess'
import { MainContent } from '@/components/layout/MainContent'
import { MobileNav } from '@/components/layout/MobileNav'
import { Sidebar } from '@/components/layout/Sidebar'
import { Topbar } from '@/components/layout/Topbar'
import { LayoutProvider } from '@/context/LayoutContext'
import { useAuth } from '@/hooks/useAuth'
import { Login } from '@/pages/auth/Login'
import { ForgotPassword } from '@/pages/auth/ForgotPassword'
import { ResetPassword } from '@/pages/auth/ResetPassword'
import { ApprovalDetail } from '@/pages/approvals/ApprovalDetail'
import { ApprovedDocuments } from '@/pages/approvals/ApprovedDocuments'
import { PendingApprovals } from '@/pages/approvals/PendingApprovals'
import { RejectedDocuments } from '@/pages/approvals/RejectedDocuments'
import { ChangePassword } from '@/pages/auth/ChangePassword'
import { Profile } from '@/pages/auth/Profile'
import { Dashboard } from '@/pages/dashboard/Dashboard'
import { Documents } from '@/pages/downloads/Documents'
import { HodEmployeeDetail } from '@/pages/hod/HodEmployeeDetail'
import { HodTeamRequests } from '@/pages/hod/HodTeamRequests'
import { StaffOnLeave } from '@/pages/hod/StaffOnLeave'
import { PurchaseRequisition } from '@/pages/facility/PurchaseRequisition'
import { ForeignPurchaseRequest } from '@/pages/facility/ForeignPurchaseRequest'
import { StoreRequisition } from '@/pages/facility/StoreRequisition'
import { ServiceFacilityRequest } from '@/pages/facility/ServiceFacilityRequest'
import { ImprestRequest } from '@/pages/finance/ImprestRequest'
import { ImprestSurrender } from '@/pages/finance/ImprestSurrender'
import { PettyCash } from '@/pages/finance/PettyCash'
import { StaffClaim } from '@/pages/finance/StaffClaim'
import { PaymentVoucherPage } from '@/pages/finance/PaymentVoucher'
import { Attendance } from '@/pages/hr/Attendance'
import { LeaveRequest } from '@/pages/hr/LeaveRequest'
import { LeavePlanner } from '@/pages/hr/LeavePlanner'
import { LeaveStatement } from '@/pages/hr/LeaveStatement'
import { EmployeeExit } from '@/pages/hr/EmployeeExit'
import { HrServiceRequestLetters } from '@/pages/hr/HrServiceRequestLetters'
import { Payslip } from '@/pages/hr/Payslip'
import { ModuleAuditLog } from '@/pages/admin/ModuleAuditLog'
import { ModuleManagement } from '@/pages/admin/ModuleManagement'
import { ErpConnector } from '@/pages/reports/ErpConnector'
import { GatePassLog } from '@/pages/reports/GatePassLog'
import { LeaveBalanceReport } from '@/pages/reports/LeaveBalanceReport'
import { StoreUsageReport } from '@/pages/reports/StoreUsageReport'
import { ApiNetworkCheck } from '@/pages/dev/ApiNetworkCheck'
import { GatePass } from '@/pages/facility/GatePass'
import type { GatePassSource } from '@/api/endpoints/gatePass'
import { ComingSoon } from '@/pages/shared/ComingSoon'
import { OvertimeRequest } from '@/pages/hr/OvertimeRequest'
import { OvertimeWorkRequest } from '@/pages/hr/OvertimeWorkRequest'
import { SalaryAdvance } from '@/pages/hr/SalaryAdvance'
import { IctHelpdesk } from '@/pages/ict/IctHelpdesk'

const gatePassSources: GatePassSource[] = ['storeIssue', 'transferOrder', 'assetTransfer']

function GatePassRoute() {
  const { source = 'storeIssue' } = useParams()
  const resolved = gatePassSources.includes(source as GatePassSource)
    ? (source as GatePassSource)
    : 'storeIssue'
  return <GatePass source={resolved} />
}

function ProtectedLayout() {
  const { isAuthenticated, bootstrapped, employee } = useAuth()
  const location = useLocation()
  if (!bootstrapped) {
    return (
      <div className="portal-blocking-overlay fixed inset-0 z-[200] flex items-center justify-center bg-[var(--portal-content-bg)]">
        <div className="portal-blocking-card animate-toast-in relative w-full max-w-xs rounded-2xl border border-white/60 bg-white px-6 py-7 text-center shadow-xl ring-1 ring-[var(--portal-navy)]/10">
          <div className="relative mx-auto mb-4 flex h-14 w-14 items-center justify-center">
            <span
              className="absolute inset-0 rounded-full border-2 border-[var(--portal-navy)]/15"
              style={{ animation: 'portal-blocking-spin 2.4s linear infinite' }}
            />
            <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[var(--portal-navy)]/8 to-[var(--portal-orange)]/12 text-sm font-semibold text-[var(--portal-navy)]">
              SSP
            </span>
          </div>
          <p className="text-sm font-semibold text-[var(--portal-navy)]">Restoring your session…</p>
          <p className="mt-1 text-xs text-slate-500">Connecting to the portal</p>
        </div>
      </div>
    )
  }
  if (!isAuthenticated) return <Navigate to="/login" replace />
  if (employee?.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />
  }

  return (
    <LayoutProvider>
      <div className="flex h-screen flex-col overflow-hidden">
        {/* relative: the collapsed sidebar reveals itself over this row on hover */}
        <div className="relative flex min-h-0 flex-1">
          <Sidebar />
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <Topbar />
            <MainContent />
          </div>
        </div>
        <MobileNav />
      </div>
    </LayoutProvider>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password/:staffNo" element={<ResetPassword />} />
      <Route path="/register" element={<Navigate to="/forgot-password" replace />} />
      <Route element={<ProtectedLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="finance/advance-request" element={<ImprestRequest />} />
        <Route path="finance/advance-payment" element={<Navigate to="/finance/advance-request" replace />} />
        <Route path="finance/advance-settlement" element={<ImprestSurrender />} />
        <Route path="finance/advance-surrender" element={<Navigate to="/finance/advance-settlement" replace />} />
        <Route path="finance/imprest" element={<Navigate to="/finance/advance-request" replace />} />
        <Route path="finance/imprest-surrender" element={<Navigate to="/finance/advance-settlement" replace />} />
        <Route path="finance/staff-claim" element={<StaffClaim />} />
        <Route path="finance/medical-claim" element={<StaffClaim medicalOnly />} />
        <Route path="finance/payment-voucher" element={<PaymentVoucherPage />} />
        <Route path="finance/coo-payment-approvals" element={<PaymentVoucherPage initialTab="coo" />} />
        <Route path="finance/petty-cash" element={<PettyCash />} />
        <Route path="finance/petty-cash-replenishment" element={<ComingSoon title="Petty Cash Replenishment" />} />
        <Route path="facility/store-requisition" element={<StoreRequisition />} />
        <Route path="facility/service-facility-request" element={<ServiceFacilityRequest />} />
        <Route path="facility/service-request" element={<Navigate to="/facility/service-facility-request" replace />} />
        <Route path="facility/facility-request" element={<Navigate to="/facility/service-facility-request" replace />} />
        <Route path="facility/purchase-requisition" element={<Navigate to="/facility/local-purchase-request" replace />} />
        <Route path="facility/local-purchase-request" element={<PurchaseRequisition />} />
        <Route path="facility/foreign-purchase-request" element={<ForeignPurchaseRequest />} />
        <Route path="facility/fuel-request" element={<ComingSoon title="Fuel Requisition" />} />
        <Route path="facility/transport-request" element={<Navigate to="/facility/service-facility-request" replace />} />
        <Route path="facility/transfer-order" element={<ComingSoon title="Transfer Orders" />} />
        <Route path="facility/work-tickets" element={<ComingSoon title="Work Tickets" />} />
        <Route path="facility/maintenance-request" element={<ComingSoon title="Maintenance Request" />} />
        <Route path="facility/gate-pass" element={<Navigate to="/facility/gate-pass/storeIssue" replace />} />
        <Route
          path="facility/gate-pass/maintenance"
          element={
            <ComingSoon
              title="Maintained Asset Gate Pass"
              description="Maintained asset gate passes will be enabled in a later release."
            />
          }
        />
        <Route path="facility/gate-pass/:source" element={<GatePassRoute />} />
        <Route path="facility/vehicle-transfer" element={<ComingSoon title="Asset / Vehicle / Tool Transfer" />} />
        <Route path="hr/leave-request" element={<LeaveRequest />} />
        <Route path="hr/leave-statement" element={<LeaveStatement />} />
        <Route path="hr/leave-planner" element={<LeavePlanner />} />
        <Route path="hr/attendance" element={<Attendance />} />
        <Route path="hr/performance" element={<ComingSoon title="Performance" />} />
        <Route path="hr/training-request" element={<ComingSoon title="Training Request" />} />
        <Route path="hr/payslip" element={<Payslip />} />
        <Route path="hr/salary-advance" element={<SalaryAdvance />} />
        <Route path="hr/document-requisition" element={<Navigate to="/hr/request-letters" replace />} />
        <Route path="hr/overtime-work-request" element={<OvertimeWorkRequest />} />
        <Route path="hr/overtime-request" element={<OvertimeRequest />} />
        <Route path="hr/travel-request" element={<Navigate to="/facility/service-facility-request" replace />} />
        <Route path="hr/request-letters" element={<HrServiceRequestLetters />} />
        <Route path="hr/request-letters/:letterType" element={<HrServiceRequestLetters />} />
        <Route path="hr/employee-exit" element={<EmployeeExit />} />
        <Route path="hr/employee-exit/:requestType" element={<EmployeeExit />} />
        <Route path="ict/helpdesk" element={<IctHelpdesk />} />
        <Route path="approvals" element={<PendingApprovals />} />
        <Route path="approvals/approved" element={<ApprovedDocuments />} />
        <Route path="approvals/rejected" element={<RejectedDocuments />} />
        <Route path="approvals/:id" element={<ApprovalDetail />} />
        <Route path="ceo/master-roll" element={<RoleRoute roles={['ceo']}><ComingSoon title="Payroll Master Roll" /></RoleRoute>} />
        <Route path="hod/department-staff" element={<Navigate to="/hod/team-requests" replace />} />
        <Route path="hod/team-requests" element={<RoleRoute roles={['hod']}><HodTeamRequests /></RoleRoute>} />
        <Route path="hod/employee/:employeeNo" element={<RoleRoute roles={['hod']}><HodEmployeeDetail /></RoleRoute>} />
        <Route path="hod/staff-on-leave" element={<RoleRoute roles={['hod']}><StaffOnLeave /></RoleRoute>} />
        <Route path="downloads/documents" element={<Documents />} />
        <Route path="profile" element={<Profile />} />
        <Route path="change-password" element={<ChangePassword />} />
        <Route path="reports/store-usage" element={<RoleRoute roles={storeUsageReportRoles}><StoreUsageReport /></RoleRoute>} />
        <Route path="reports/leave-balance" element={<RoleRoute roles={leaveBalanceReportRoles}><LeaveBalanceReport /></RoleRoute>} />
        <Route path="reports/gate-pass-log" element={<RoleRoute roles={gatePassReportRoles}><GatePassLog /></RoleRoute>} />
        <Route path="reports/erp-connector" element={<RoleRoute roles={erpConnectorRoles}><ErpConnector /></RoleRoute>} />
        <Route path="admin" element={<Navigate to="/admin/modules" replace />} />
        <Route path="admin/modules" element={<RoleRoute roles={portalAdminRoles}><ModuleManagement /></RoleRoute>} />
        <Route path="admin/audit-log" element={<RoleRoute roles={portalAdminRoles}><ModuleAuditLog /></RoleRoute>} />
        {import.meta.env.DEV ? <Route path="dev/api-check" element={<ApiNetworkCheck />} /> : null}
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
