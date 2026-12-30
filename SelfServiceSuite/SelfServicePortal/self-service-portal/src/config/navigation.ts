import type { LucideIcon } from 'lucide-react'
import type { PortalRole } from '@/config/roles'
import { portalAdminRoles } from '@/config/roleAccess'
import {
  ArrowRightLeft,
  BadgeCheck,
  Banknote,
  BarChart3,
  Building2,
  CalendarDays,
  Car,
  CircleX,
  ClipboardCheck,
  ClipboardCopy,
  ClipboardList,
  CloudDownload,
  Crown,
  DoorOpen,
  FileBadge,
  FileText,
  Flag,
  Fuel,
  Gauge,
  Headphones,
  History,
  Home,
  KeyRound,
  Landmark,
  PackageCheck,
  Plane,
  ReceiptText,
  ShieldCheck,
  ShoppingCart,
  Store,
  Ticket,
  ToggleRight,
  UserRound,
  UsersRound,
  Wallet,
  Wrench,
} from 'lucide-react'

/**
 * Menu links switched off for now (pages and existing documents stay reachable by URL). 15 Nov 2026: Petty
 * Cash is an Advance Type ("Petty Cash Advance") on the Advance Request, so ABH hides the Petty Cash menus
 * until they confirm; to bring them back, remove the paths here.
 */
export const HIDDEN_NAV_PATHS: ReadonlySet<string> = new Set(['/finance/petty-cash', '/finance/petty-cash-replenishment'])

export function navPathHidden(path: string | undefined) {
  return Boolean(path) && HIDDEN_NAV_PATHS.has(String(path))
}

export interface NavItem {
  label: string
  path?: string
  icon: LucideIcon
  children?: NavItem[]
  /** When true, the link shows a "coming soon" notice instead of routing */
  underConstruction?: boolean
  /**
   * When set, only render this item if the user holds at least one of these
   * roles. Omit to make the item visible to every authenticated user.
   */
  roles?: PortalRole[]
}

/**
 * ESSP menu in the order ABH set on 14 Nov 2026: Dashboard, HR Services (with Resignation, Exit &
 * Transfer and Letter Request — both are HR services), Finance Services, Operation Services,
 * Procurement, Orders and Tickets, Gate Pass, HR Resources, ICT Helpdesk, My Approval, My Profile.
 * Pages stay on their existing routes; only grouping and labels change.
 */
export const navigationMenu: NavItem[] = [
  { label: 'Dashboard', path: '/', icon: Gauge },
  {
    label: 'HR Services',
    icon: FileText,
    children: [
      { label: 'Leave Requisition', path: '/hr/leave-request', icon: Home },
      { label: 'Leave Statement', path: '/hr/leave-statement', icon: ReceiptText },
      { label: 'Leave Planner', path: '/hr/leave-planner', icon: CalendarDays },
      { label: 'Attendance', path: '/hr/attendance', icon: UsersRound },
      { label: 'Payslip', path: '/hr/payslip', icon: Wallet },
      { label: 'Performance', path: '/hr/performance', icon: BarChart3 },
      { label: 'Training Request', path: '/hr/training-request', icon: FileText },
      { label: 'Salary Advance Request', path: '/hr/salary-advance', icon: Banknote },
      { label: 'Overtime Request', path: '/hr/overtime-work-request', icon: ClipboardList },
      { label: 'Overtime Payment Request', path: '/hr/overtime-request', icon: ClipboardCopy },
      {
        label: 'Resignation, Exit & Transfer',
        icon: DoorOpen,
        children: [
          { label: 'Resignation', path: '/hr/employee-exit/resignation', icon: ClipboardList },
          { label: 'Exit', path: '/hr/employee-exit/exit-interview', icon: DoorOpen },
          { label: 'Transfer', path: '/hr/employee-exit/transfer', icon: ArrowRightLeft },
        ],
      },
      {
        label: 'Letter Request',
        icon: FileBadge,
        children: [
          { label: 'Guarantee Letter', path: '/hr/request-letters/guarantee', icon: ShieldCheck },
          { label: 'Experience Letter', path: '/hr/request-letters/experience', icon: FileBadge },
          { label: 'Mortgage Letter', path: '/hr/request-letters/mortgage', icon: Home },
          { label: 'Embassy Letter', path: '/hr/request-letters/embassy', icon: Flag },
        ],
      },
    ],
  },
  {
    label: 'Finance Services',
    icon: Landmark,
    children: [
      { label: 'Advance Request', path: '/finance/advance-request', icon: Banknote },
      { label: 'Advance Settlement', path: '/finance/advance-settlement', icon: ReceiptText },
      { label: 'Staff Claims', path: '/finance/staff-claim', icon: BadgeCheck },
      { label: 'Medical Claim', path: '/finance/medical-claim', icon: BadgeCheck },
      { label: 'Payment Vouchers', path: '/finance/payment-voucher', icon: ReceiptText },
      { label: 'Executive Payment Desk (COO / CEO)', path: '/finance/coo-payment-approvals', icon: ShieldCheck },
      { label: 'Petty Cash Request', path: '/finance/petty-cash', icon: Banknote },
      { label: 'Petty Cash Replenishment', path: '/finance/petty-cash-replenishment', icon: ReceiptText },
    ],
  },
  {
    label: 'Operation Services',
    icon: Building2,
    children: [
      { label: 'Service & Facility Request', path: '/facility/service-facility-request', icon: Wrench },
      { label: 'Store Requisition', path: '/facility/store-requisition', icon: Store },
      { label: 'Fuel Requisition', path: '/facility/fuel-request', icon: Fuel },
      { label: 'Maintenance Request', path: '/facility/maintenance-request', icon: Wrench },
    ],
  },
  {
    label: 'Procurement',
    icon: ShoppingCart,
    children: [
      { label: 'Local Purchase', path: '/facility/local-purchase-request', icon: ShoppingCart },
      {
        label: 'Foreign Purchase',
        path: '/facility/foreign-purchase-request',
        icon: ShoppingCart,
      },
    ],
  },
  {
    label: 'Orders and Tickets',
    icon: Ticket,
    children: [
      { label: 'Work Tickets', path: '/facility/work-tickets', icon: Ticket },
      { label: 'Transfer Orders', path: '/facility/transfer-order', icon: PackageCheck },
      { label: 'Asset / Vehicle / Tool Transfer', path: '/facility/vehicle-transfer', icon: Car },
    ],
  },
  {
    label: 'Gate Pass',
    icon: DoorOpen,
    children: [
      { label: 'Store Issue Gate Pass', path: '/facility/gate-pass/storeIssue', icon: Store },
      { label: 'Transfer Order Gate Pass', path: '/facility/gate-pass/transferOrder', icon: PackageCheck },
      { label: 'Asset Transfer Gate Pass', path: '/facility/gate-pass/assetTransfer', icon: PackageCheck },
      {
        label: 'Maintained Asset Gate Pass',
        path: '/facility/gate-pass/maintenance',
        icon: Wrench,
        underConstruction: true,
      },
      {
        label: 'Gate Pass Log',
        path: '/reports/gate-pass-log',
        icon: ClipboardList,
        roles: ['hod', 'procurement', 'audit', 'ceo'],
      },
    ],
  },
  {
    label: 'HR Resources',
    icon: CloudDownload,
    children: [
      { label: 'HR Policies & Forms', path: '/downloads/documents', icon: FileText },
    ],
  },
  { label: 'ICT Helpdesk', path: '/ict/helpdesk', icon: Headphones },
  {
    label: 'My Approval',
    icon: ClipboardCheck,
    children: [
      { label: 'Pending Approval', path: '/approvals', icon: ClipboardCopy },
      { label: 'Approved Documents', path: '/approvals/approved', icon: ClipboardCheck },
      { label: 'Rejected Documents', path: '/approvals/rejected', icon: CircleX },
    ],
  },
  {
    label: 'CEO Function',
    icon: Crown,
    roles: ['ceo'],
    children: [{ label: 'Payroll Master Roll', path: '/ceo/master-roll', icon: UsersRound }],
  },
  {
    label: 'HOD Function',
    icon: UsersRound,
    roles: ['hod'],
    children: [
      { label: 'Department Staff', path: '/hod/team-requests', icon: UsersRound },
      { label: 'Staff on Leave', path: '/hod/staff-on-leave', icon: Plane },
    ],
  },
  {
    label: 'Administration',
    icon: ShieldCheck,
    roles: portalAdminRoles,
    children: [
      { label: 'Module Management', path: '/admin/modules', icon: ToggleRight },
      { label: 'Audit Log', path: '/admin/audit-log', icon: History },
    ],
  },
  {
    label: 'My Profile',
    icon: UserRound,
    children: [
      { label: 'My Profile', path: '/profile', icon: UserRound },
      { label: 'Change Password', path: '/change-password', icon: KeyRound },
    ],
  },
]
