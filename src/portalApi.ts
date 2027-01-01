import { Router, type Request } from 'express'
import {
  macFromAttendanceLocation,
  normalizeMacAddress,
  persistEmployeeMac,
  persistedEmployeeMac,
  persistDeviceMac,
  persistedDeviceMac,
  resolveAttendanceIdentifier,
  resolveAttendanceMacAddress,
} from './attendanceClient.js'
import {
  callSoapMethod,
  codeunitSoapNamespace,
  deriveCodeunitSoapUrl,
  fetchOData,
  fetchODataCount,
  odataString,
  type ODataRecord,
} from './bcClient.js'
import {
  fetchAllUserSetupCached,
  requireAuth,
  resolveEmployeeJobTitle,
  type AuthUser,
} from './auth.js'
import { config } from './config.js'
import {
  fetchEmployeeRecordFast,
  fetchEmployeeSalaryBaseFast,
  fetchMergedEmployeeRecord,
  isHeadOfficeEmployee,
  isHeadOfficeFromEmployeeRecord,
  probeEmployeeSalarySources,
  resolveEmployeeJobTitleByNo,
  resolveEmployeeMonthlySalaryBase,
  resolveEmployeeOrgDisplayFields,
} from './employeeProfile.js'
import {
  APPROVAL_TABLE_IDS,
  approvalModuleFromEntry,
  approvalTableFilter,
  approvalTableIdsFor,
  isSupportedFrontendModule,
  resolveApprovalModuleFromEntry,
  resolveFuelMaintenanceModules,
  type SupportedFrontendModule,
} from './approvalTableIds.js'
import {
  enrichLeaveApprovalEntries,
  enrichApprovalStepsWithCommentLines,
  enrichMappedApprovalSteps,
  fallbackApprovalStepsFromHeader,
  leaveDocumentNoCandidates,
  mapApprovalSteps,
  mapApprovalStepsWithSequence,
  resolveLeaveApprovalSteps,
  resolveLeaveApprovalStepsAsync,
} from './leaveApprovalSteps.js'
import { enrichSalaryAdvanceLines, salaryAdvanceLinesTotal } from './salaryAdvanceAmount.js'
import {
  enrichFinanceHeaderFromEmployee,
  enrichFinanceHeaderRow,
  enrichImprestRemainingSettlement,
  enrichImprestSurrenderFromSourceImprest,
  buildImprestSurrenderPreview,
  financeSessionHints,
  isFinanceDetailModule,
} from './financeRequestEnrichment.js'
import {
  documentStatusFromBc,
  injectSalaryAdvanceSalaryHint,
  mapItem,
  mapRequest,
  mapSalaryAdvanceLine,
  resolveLeaveStatus,
  resolveModuleRequestStatus,
  resolveSalaryAdvanceAmount,
  statusFromBc,
  type PortalModuleKey,
} from './erpMappings.js'
import {
  imprestSurrenderLineNo,
  imprestSurrenderAccountNo,
  imprestSurrenderLineActualSpent,
  imprestSurrenderLineCashReceiptAmount,
  imprestSurrenderLineOutstanding,
} from './imprestSurrenderLines.js'
import {
  employeeAnnualLeaveBalance,
  employeeLeaveMetrics,
  resolveBcLeaveBalance,
} from './leaveBalance.js'
import {
  leaveTypeIsAnnual,
  leaveTypeMatchesGender,
  normalizeEmployeeGender,
} from './staff.js'
import {
  assertNoDuplicateAssetHandover,
  cancelPortalModuleRequest,
  createPortalModuleRequest,
  deletePortalModuleLine,
  findFrontendModuleSpec,
  findModuleSpec,
  gatePassLineBinding,
  gatePassSourceFromQuery,
  gatePassSourceFromRow,
  GATE_PASS_SOURCE_SPECS,
  storeIssueGatePassFromRows,
  getPortalModuleDocument,
  listPortalModuleRows,
  listPortalModuleLines,
  portalApprovalEntryFilter,
  postPortalAssetTransfer,
  getPortalPettyCashDepartmentLimit,
  fetchPortalApprovalEntries,
  savePortalModuleLine,
  setPortalModuleLines,
  submitPortalModuleRequest,
  updatePortalModuleHeader,
  uploadPortalAttachment,
  uploadPortalModuleAttachment,
  moduleSpecSupportsAttachments,
  hospitalCategoryCode,
  resolveAttachmentDocNo,
} from './staffModules.js'
import {
  createEmployeeExitRequest,
  listEmployeeExitRequests,
  requestEmployeeExitCancellation,
  withdrawEmployeeExitRequest,
  EMPLOYEE_EXIT_REQUEST_TYPES,
  type EmployeeExitRequestType,
} from './employeeExit.js'
import {
  cancelHrServiceLetterRequest,
  createHrServiceLetterRequest,
  getEmployeeWorkExperienceLetterPdf,
  listEmployeeWorkExperienceLetters,
  listHrServiceLetterRequests,
  REQUESTABLE_HR_SERVICE_LETTER_TYPES,
  type RequestableHrServiceLetterType,
} from './hrServiceLetters.js'
import {
  trainingCourseCodeForBc,
  trainingCourseLookupOption,
  trainingCourseOptionForBc,
} from './trainingCourses.js'

function safe(handler: (req: Request, res: import('express').Response) => Promise<unknown>) {
  return async (
    req: Request,
    res: import('express').Response,
    next: import('express').NextFunction,
  ) => {
    try {
      await handler(req, res)
    } catch (error) {
      next(error)
    }
  }
}

function user(req: Request) {
  if (!req.session.authUser) {
    throw Object.assign(new Error('Unauthenticated'), { status: 401 })
  }
  return req.session.authUser
}

function filterBcDate(value: string) {
  const trimmed = String(value ?? '').trim()
  if (!trimmed || trimmed.startsWith('0001-')) return ''
  return trimmed
}

function yearsOfServiceFromJoin(joinDate: string) {
  if (!joinDate) return ''
  const start = new Date(joinDate)
  if (Number.isNaN(start.getTime())) return ''
  const now = new Date()
  let years = now.getFullYear() - start.getFullYear()
  const monthDiff = now.getMonth() - start.getMonth()
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < start.getDate())) years -= 1
  return years >= 0 ? String(years) : ''
}

/** BC query Option fields often arrive as numeric indices; map to readable text. */
function employmentTypeLabel(value: unknown) {
  const raw = String(value ?? '').trim()
  if (!raw || raw === '0') return ''
  if (/^\d+$/.test(raw)) {
    const asNum = Number(raw)
    const labels: Record<number, string> = {
      1: 'Permanent',
      2: 'Contract',
      3: 'Casual',
      4: 'Intern',
      5: 'Temporary',
      6: 'Probation',
      7: 'Fixed Term',
    }
    if (labels[asNum]) return labels[asNum]
    if (asNum === 0) return ''
  }
  const normalized = raw.toLowerCase().replace(/[_\s-]/g, '')
  const textLabels: Record<string, string> = {
    permanent: 'Permanent',
    contract: 'Contract',
    casual: 'Casual',
    intern: 'Intern',
    internship: 'Intern',
    temporary: 'Temporary',
    temp: 'Temporary',
    probation: 'Probation',
    fixedterm: 'Fixed Term',
    fulltime: 'Permanent',
    parttime: 'Part Time',
  }
  if (textLabels[normalized]) return textLabels[normalized]
  return raw
}

function text(row: ODataRecord, keys: string[], fallback = '') {
  for (const key of keys) {
    const value = row[key]
    if (value !== undefined && value !== null && String(value) !== '') return String(value)
  }
  return fallback
}

function number(row: ODataRecord, keys: string[], fallback = 0) {
  const parsed = Number(text(row, keys))
  return Number.isFinite(parsed) ? parsed : fallback
}

/** Human-readable label for Asset Accessories rows (QyVehicleAccessories). */
export function vehicleToolLookupLabel(row: ODataRecord, entryNo = '') {
  const name = text(row, [
    'AccessoryName',
    'Accessory_Name',
    'Accessory Name',
  ])
  const code = text(row, [
    'AccessoryCode',
    'Accessory_Code',
    'Accessory Code',
  ])
  const serial = text(row, ['SerialNo', 'Serial_No', 'Serial No'])
  const qty = text(row, ['Quantity'])
  const condition = text(row, ['Condition'])
  const primary = name || code || (entryNo ? `Accessory #${entryNo}` : 'Vehicle accessory')
  return [
    primary,
    name && code ? code : '',
    serial ? `Serial ${serial}` : '',
    qty ? `Qty ${qty}` : '',
    condition || '',
  ]
    .filter(Boolean)
    .join(' · ')
}

function portalError(message: string, status = 400, code?: string) {
  return Object.assign(new Error(message), { status, ...(code ? { code } : {}) })
}

const FACILITY_SERVICE_NAME = 'CuPortalFacility'
const facilitySoapEndpoint = {
  url: deriveCodeunitSoapUrl(config.BC_SOAP_CODEUNIT_URL, FACILITY_SERVICE_NAME),
  namespace: codeunitSoapNamespace(FACILITY_SERVICE_NAME),
}

const TRAINING_SERVICE_NAME = 'CuPortalTraining'
const trainingSoapEndpoint = {
  url: deriveCodeunitSoapUrl(config.BC_SOAP_CODEUNIT_URL, TRAINING_SERVICE_NAME),
  namespace: codeunitSoapNamespace(TRAINING_SERVICE_NAME),
}

async function mapInBatches<T, R>(
  rows: T[],
  batchSize: number,
  mapper: (row: T) => Promise<R>,
) {
  const mapped: R[] = []
  for (let index = 0; index < rows.length; index += batchSize) {
    mapped.push(...(await Promise.all(rows.slice(index, index + batchSize).map(mapper))))
  }
  return mapped
}

async function fetchTrainingAssessment(applicationNo: string) {
  if (!applicationNo.trim()) return null
  const result = await callSoapMethod(
    'GetTrainingAssessment',
    { applicationNo },
    trainingSoapEndpoint,
  )
  const raw = String(result.returnValue ?? '').trim()
  if (!raw) return null
  const assessment = JSON.parse(raw) as ODataRecord
  return assessment && typeof assessment === 'object' && Object.keys(assessment).length > 0
    ? assessment
    : null
}

function enrichTrainingRow(
  row: ODataRecord,
  assessment: ODataRecord | null,
  authUser: AuthUser,
) {
  const saved = assessment ?? {}
  const trainingNeed =
    text(saved, ['otherTrainingName']) ||
    text(saved, ['trainingNeed']) ||
    text(row, ['CourseTitle', 'Course_Title', 'IndividualCourseDescription', 'Description'])
  const department =
    text(saved, ['department']) ||
    text(row, [
      'DepartmentName',
      'Department_Name',
      'Department',
      'DepartmentCode',
      'GlobalDimension1',
      'GlobalDimension1Code',
      'Dim1Name',
    ]) ||
    authUser.departmentName ||
    authUser.department

  return {
    ...row,
    ...saved,
    trainingNeed,
    department,
    periodStart:
      text(saved, ['periodStart']) || text(row, ['FromDate', 'From_Date', 'StartDate']),
    periodEnd:
      text(saved, ['periodEnd']) || text(row, ['ToDate', 'To_Date', 'EndDate']),
    vendor:
      text(saved, ['vendor']) ||
      text(row, ['TrainingInstitution', 'Training_Institution', 'Trainer', 'Provider']),
    estimatedBudget:
      text(saved, ['estimatedBudget']) ||
      text(row, ['CostOfTraining', 'Cost_Of_Training', 'EstimatedBudget', 'EstimatedCost']),
  }
}

function workTicketFlight(row: ODataRecord | undefined) {
  return {
    bookingType: text(row ?? {}, ['BookingType'], 'Flight'),
    travelerEmployeeNo: text(row ?? {}, ['TravelerEmployeeNo']),
    travelerName: text(row ?? {}, ['TravelerName']),
    flightFrom: text(row ?? {}, ['FlightFrom']),
    flightTo: text(row ?? {}, ['FlightTo']),
    departureDate: text(row ?? {}, ['DepartureDate']),
    returnDate: text(row ?? {}, ['ReturnDate']),
    ticketClass: text(row ?? {}, ['TicketClass']),
    airlinePreference: text(row ?? {}, ['AirlinePreference']),
    justification: text(row ?? {}, ['BookingJustification']),
    bookingConfirmationNo: text(row ?? {}, ['BookingConfirmationNo']),
    bookingConfirmed: ['true', 'yes', '1'].includes(
      text(row ?? {}, ['BookingConfirmed']).trim().toLowerCase(),
    ),
    bookingConfirmedDate: text(row ?? {}, ['BookingConfirmedDate']),
  }
}

/**
 * Deploy-tracking stamp. Bumped on every build of this file so the running
 * version is visible in the portal (Profile page) and via GET /api/portal-build.
 * If the Profile page shows an older stamp than expected, the deployed
 * dist/portalApi.js is stale.
 */
export const PORTAL_API_BUILD =
  'v1.0.3.338 — 2027-01-01 (Major speed fix: shared QyUserSetup & team caches, fast Dashboard/Attendance/me queries; User Setup login fallback)'

interface LookupSpec {
  service: string
  valueKeys: string[]
  labelKeys: string[]
  filter?: string
  meta?: Record<string, string[]>
  match?: { keys: string[]; value: string }
  plainLabel?: boolean
  /** Used when the primary service is not published/available in BC. */
  fallback?: LookupSpec
}

const LOOKUP_SPECS: Record<string, LookupSpec> = {
  'imprest-types': {
    service: 'QyReceiptsPayments',
    valueKeys: ['Code'],
    labelKeys: ['Description', 'Code'],
    filter: `Description ne '' and Type eq 'Imprest'`,
    meta: {
      rateSource: ['RateSource', 'Rate_Source'],
      manualAmount: ['ManualAmount', 'Manual_Amount'],
    },
  },
  'travel-destinations': {
    service: 'QyTravelDestinations',
    valueKeys: ['DestinationCode', 'Code'],
    labelKeys: ['DestinationName', 'Description', 'DestinationCode'],
  },
  'claim-types': {
    service: 'QyReceiptsPayments',
    valueKeys: ['Code'],
    labelKeys: ['Description', 'Code'],
    filter: `Description ne '' and Type eq 'Claim'`,
    meta: {
      accountNo: [
        'GLAccount',
        'GL_Account',
        'G_L_Account',
        'GLAccountNo',
        'GL_Account_No',
        'G_L_Account_No',
        'AccountNo',
        'Account_No',
      ],
      accountName: ['GLAccountName', 'GL_Account_Name', 'G_L_Account_Name'],
    },
  },
  'petty-cash-types': {
    service: 'QyReceiptsPayments',
    valueKeys: ['Code'],
    labelKeys: ['Description', 'Code'],
    // Settlement lines Validate(Type) → G/L Account from Receipts & Payment Types.
    // Exclude types whose linked account is missing/blocked (e.g. LOCAL CHARGE → 101006).
    filter: `AccountType eq 'G/L Account' and Type eq 'Payment'`,
    meta: {
      accountNo: [
        'GLAccount',
        'GL_Account',
        'G_L_Account',
        'GLAccountNo',
        'GL_Account_No',
        'G_L_Account_No',
        'AccountNo',
        'Account_No',
      ],
      accountName: ['GLAccountName', 'GL_Account_Name', 'G_L_Account_Name'],
    },
  },
  'gl-accounts': {
    service: 'QyGlAccounts',
    valueKeys: ['No'],
    labelKeys: ['Name', 'No'],
    filter: 'DirectPosting eq true',
  },
  locations: {
    service: 'QyLocation',
    valueKeys: ['Code'],
    labelKeys: ['Name', 'Code'],
  },
  'regular-locations': {
    service: 'QyLocation',
    valueKeys: ['Code'],
    labelKeys: ['Name', 'Code'],
    filter: 'UseAsInTransit eq false',
  },
  'in-transit-locations': {
    service: 'QyLocation',
    valueKeys: ['Code'],
    labelKeys: ['Name', 'Code'],
    filter: 'UseAsInTransit eq true',
  },
  items: {
    service: 'QyItem',
    valueKeys: ['No'],
    labelKeys: ['Description', 'No'],
  },
  assets: {
    service: 'QyFixedAssets',
    // Submit the stable Fixed Asset No. so assets that do not have a physical
    // tag yet remain selectable. Business Central resolves legacy tag values
    // too, and assigns the next configured Asset Tag when the selected asset
    // is still untagged.
    valueKeys: ['No', 'No_'],
    labelKeys: ['Description', 'Name', 'No', 'No_'],
    meta: {
      assetNo: ['No', 'No_'],
      assetTag: ['AssetTag', 'Asset_Tag'],
      oldTagNo: ['OldTagNo', 'Old_Tag_No'],
    },
  },
  'purchase-assets': {
    service: 'QyFixedAssets',
    // Purchase Line.Type = Fixed Asset relates to the internal Fixed Asset
    // "No.", not to its physical Asset Tag. The maintenance lookup now also
    // submits this stable No. so Business Central can generate a missing tag.
    valueKeys: ['No', 'No_'],
    labelKeys: ['Description', 'Name', 'No', 'No_'],
    meta: {
      assetTag: ['AssetTag', 'Asset_Tag'],
    },
  },
  services: {
    service: 'QyGlAccounts',
    valueKeys: ['No'],
    labelKeys: ['Name', 'No'],
    filter: 'DirectPosting eq true',
  },
  'shipping-agents': {
    service: 'QyShippingAgents',
    valueKeys: ['Code'],
    labelKeys: ['Name', 'Code'],
  },
  'responsibility-centers': {
    service: 'QyResponsibilityCenters',
    valueKeys: ['Code'],
    labelKeys: ['Name', 'Code'],
  },
  employees: {
    service: 'QyHREmployee',
    valueKeys: ['No'],
    labelKeys: ['FullName', 'Name', 'No'],
    meta: { jobTitle: ['JobTitle', 'Job_Title'] },
  },
  vehicles: {
    service: 'QyVehicleHeader',
    // Registration stays the dropdown value (fuel TableRelation uses Registration No.).
    // meta.assetNo is FLT-Vehicle Header."No." (Fixed Asset No.) — transport assign needs that.
    valueKeys: ['RegistrationNo', 'Registration_No'],
    labelKeys: ['Description', 'RegistrationNo', 'Registration_No'],
    meta: {
      assetNo: ['No', 'No_'],
      currentReading: ['CurrentReading', 'Current_Reading', 'CurrentMiliege'],
      fuelRating: ['FuelRating', 'Fuel_Rating'],
      nextServiceKm: ['NextServiceKilometers', 'Next_Service_Kilometers'],
    },
    fallback: {
      service: 'QyFleetVehicles',
      valueKeys: ['RegistrationNo', 'Registration_No'],
      labelKeys: ['Description', 'RegistrationNo', 'Registration_No'],
      meta: {
        assetNo: ['No', 'No_'],
        currentReading: ['CurrentReading', 'Current_Reading'],
        fuelRating: ['FuelRating', 'Fuel_Rating'],
        nextServiceKm: ['NextServiceKilometers', 'Next_Service_Kilometers'],
      },
    },
  },
  'vehicle-tools': {
    service: 'QyVehicleAccessories',
    valueKeys: ['EntryNo'],
    labelKeys: ['AccessoryName', 'AccessoryCode'],
    plainLabel: true,
    meta: {
      assetNo: ['AssetNo', 'Asset_No', 'Asset No'],
      tagNo: ['TagNo', 'Tag_No', 'Tag No'],
      accessoryCode: ['AccessoryCode', 'Accessory_Code'],
      quantity: ['Quantity'],
      condition: ['Condition'],
      serialNo: ['SerialNo', 'Serial_No', 'Serial No'],
    },
  },
  'fuel-cards': {
    service: 'QyFuelCardSetups',
    valueKeys: ['CardNo', 'Card_No'],
    labelKeys: ['CardNo', 'Card_No'],
    meta: {
      vehicleNo: ['VehicleAssigned', 'Vehicle_Assigned'],
      vendorNo: ['Vendor', 'VendorNo', 'Vendor_No'],
      vendorName: ['VendorName', 'Vendor_Name'],
      monthlyLimit: ['MonthlyLimit', 'Monthly_Limit', 'MonthlyFuelLimit', 'Monthly_Fuel_Limit'],
      fuelRating: ['FuelRating', 'Fuel_Rating'],
      currentReading: ['CurrentReading', 'Current_Reading', 'OdometerReading', 'Odometer_Reading'],
    },
  },
  vendors: {
    service: 'QyVendorsList',
    valueKeys: ['No'],
    labelKeys: ['Name', 'No'],
  },
  'training-courses': {
    service: 'QyTrainingCourses',
    // Despite its name, HR Training Applications."Course Title" relates to
    // HR Training Courses."Course Code". CourseTittle is display text only.
    valueKeys: ['CourseCode', 'Course_Code'],
    labelKeys: ['CourseTittle', 'CourseTitle', 'Course_Title', 'CourseName'],
    filter: 'Closed eq false and IndividualCourse eq false',
    plainLabel: true,
  },
  'payroll-posting-groups': {
    service: 'QyPREmployeePostingGroups',
    valueKeys: ['Code'],
    labelKeys: ['Description', 'Code'],
  },
  'bank-accounts': {
    service: 'PgBankAccounts',
    valueKeys: ['No', 'No_'],
    labelKeys: ['Search_Name', 'SearchName', 'Name', 'No', 'No_'],
    plainLabel: true,
  },
  sectors: {
    service: 'QyDimensionValues',
    valueKeys: ['Code'],
    labelKeys: ['Name', 'Code'],
    match: { keys: ['AuxiliaryIndex1', 'Auxiliary_Index_1'], value: 'SECTOR' },
    plainLabel: true,
  },
  divisions: {
    service: 'QyDimensionValues',
    valueKeys: ['Code'],
    labelKeys: ['Name', 'Code'],
    match: { keys: ['AuxiliaryIndex1', 'Auxiliary_Index_1'], value: 'DIV/BRANCH' },
    plainLabel: true,
  },
  // Complete live organogram lists (used by Transfer Request "From" & "To" selectors).
  'organogram-departments': {
    service: 'PgDepartmentsList',
    valueKeys: ['Department_Code', 'DepartmentCode', 'Code'],
    labelKeys: ['Department_Name', 'DepartmentName', 'Name', 'Department_Code'],
    meta: { level: ['Level', 'level'], sectorCode: ['Sector_Code', 'SectorCode'] },
    plainLabel: true,
    fallback: {
      service: 'QyDimensionValues',
      valueKeys: ['Code'],
      labelKeys: ['Name', 'Code'],
      match: { keys: ['AuxiliaryIndex1', 'Auxiliary_Index_1'], value: 'DEPART/DIST' },
      plainLabel: true,
    },
  },
  'organogram-branches': {
    service: 'PgBranchesList',
    valueKeys: ['Division_Branch_Code', 'DivisionBranchCode', 'Code'],
    labelKeys: ['Division_Branch_Name', 'DivisionBranchName', 'Name', 'Division_Branch_Code'],
    meta: {
      level: ['Level', 'level'],
      sectorCode: ['Sector_Code', 'SectorCode'],
      departmentCode: ['Department_District_Code', 'DepartmentDistrictCode'],
    },
    plainLabel: true,
    fallback: {
      service: 'QyDimensionValues',
      valueKeys: ['Code'],
      labelKeys: ['Name', 'Code'],
      match: { keys: ['AuxiliaryIndex1', 'Auxiliary_Index_1'], value: 'DIV/BRANCH' },
      plainLabel: true,
    },
  },
  departments: {
    // ERP parity: the Requesting Department field relates to the custom
    // "Departments/Districts" table (50935) filtered to level = Department —
    // NOT the raw dimension values. Requires page 51479 "Departments List"
    // published as web service "PgDepartmentsList" in BC.
    service: 'PgDepartmentsList',
    valueKeys: ['Department_Code', 'DepartmentCode', 'Code'],
    labelKeys: ['Department_Name', 'DepartmentName', 'Name', 'Department_Code'],
    filter: `level eq 'Department'`,
    plainLabel: true,
    fallback: {
      service: 'QyDimensionValues',
      valueKeys: ['Code'],
      labelKeys: ['Name', 'Code'],
      match: { keys: ['AuxiliaryIndex1', 'Auxiliary_Index_1'], value: 'DEPART/DIST' },
      plainLabel: true,
    },
  },
  'posted-receipts': {
    service: 'PgPostedReceipts',
    valueKeys: ['No'],
    labelKeys: ['ReceivedFrom', 'No'],
  },
  // Gate Pass source-document dropdowns: only offer documents BC will actually
  // accept (the table's own TableRelation restricts "Transfer No" the same way).
  'gate-pass-store-issue': {
    service: 'QyStoreRequisitionHeader',
    valueKeys: ['No'],
    labelKeys: ['RequestDescription'],
    filter: `Status eq 'Posted'`,
  },
  'gate-pass-transfer-order': {
    // Requires query 50126 "Gate Pass Transfer Shipments" published as web
    // service "QyGatePassTransferShipments" (v1.0.2.372).
    service: 'QyGatePassTransferShipments',
    valueKeys: ['No'],
    labelKeys: ['TransferfromCode'],
    filter: `GatePassNo eq ''`,
  },
  'gate-pass-asset-transfer': {
    // Requires query 50127 "Gate Pass Asset Transfers" published as web
    // service "QyGatePassAssetTransfers" (v1.0.2.372).
    service: 'QyGatePassAssetTransfers',
    valueKeys: ['No'],
    labelKeys: ['AssetDescription'],
    filter: `Status eq 'Approved'`,
  },
  'gate-pass-maintenance': {
    service: 'QyFuelMaintenanceRequests',
    valueKeys: ['RequisitionNo', 'Requisition_No'],
    labelKeys: ['Description', 'VehicleRegNo', 'Vehicle_Reg_No'],
    filter: `Status eq 'Approved' and Type eq 'Maintenance'`,
  },
}

function lookupLabel(row: ODataRecord, spec: LookupSpec, value: string) {
  const description = text(row, spec.labelKeys, value)
  if (spec.plainLabel) return description
  return description === value ? value : `${value} - ${description}`
}

/** Fixed Asset list labels include the physical tag when BC has assigned one. */
export function fixedAssetLookupOption(row: ODataRecord, value: string) {
  const tag = text(row, ['AssetTag', 'Asset_Tag'])
  const description = text(row, ['Description', 'Name'], value)
  const label = tag
    ? `${tag} · ${value} · ${description}`
    : description && description !== value
      ? `${value} · ${description} · (tag pending)`
      : `${value} · (tag pending)`
  return {
    value,
    label,
    meta: {
      assetNo: text(row, ['No', 'No_'], value),
      assetTag: tag,
      oldTagNo: text(row, ['OldTagNo', 'Old_Tag_No']),
    },
  }
}

async function fixedAssetTagIndex() {
  const rows = (await fetchOData('QyFixedAssets', {}).catch(() => [])) as ODataRecord[] | null
  const index = new Map<string, string>()
  for (const row of Array.isArray(rows) ? rows : []) {
    const no = text(row, ['No', 'No_']).trim().toUpperCase()
    const tag = text(row, ['AssetTag', 'Asset_Tag'])
    if (no) index.set(no, tag)
  }
  return index
}

const VEHICLE_HEADER_SERVICES = ['QyVehicleHeader', 'QyFleetVehicles'] as const

function vehicleRowMatches(row: ODataRecord, wantUpper: string) {
  const no = text(row, ['No', 'No_']).trim().toUpperCase()
  const reg = text(row, ['RegistrationNo', 'Registration_No']).trim().toUpperCase()
  return Boolean(wantUpper) && (no === wantUpper || reg === wantUpper)
}

function vehiclePrimaryNoFromRow(row: ODataRecord) {
  return text(row, ['No', 'No_']).trim()
}

async function lookupVehicleHeaderRow(vehicleNo: string) {
  const trimmed = vehicleNo.trim()
  if (!trimmed) return undefined
  const wantUpper = trimmed.toUpperCase()
  const filter =
    `(No eq '${odataString(trimmed)}' or No_ eq '${odataString(trimmed)}'` +
    ` or RegistrationNo eq '${odataString(trimmed)}' or Registration_No eq '${odataString(trimmed)}')`

  for (const service of VEHICLE_HEADER_SERVICES) {
    const rows = (await fetchOData(service, {
      $filter: filter,
      $top: 10,
    }).catch(() => [])) as ODataRecord[] | null
    const match = (Array.isArray(rows) ? rows : []).find((row) => vehicleRowMatches(row, wantUpper))
    if (match) return match
  }

  // Filter-by-field can fail on older query publications — scan the list instead.
  for (const service of VEHICLE_HEADER_SERVICES) {
    const rows = (await fetchOData(service, { $top: 5000 }).catch(() => [])) as ODataRecord[] | null
    const match = (Array.isArray(rows) ? rows : []).find((row) => vehicleRowMatches(row, wantUpper))
    if (match) return match
  }
  return undefined
}

/** Vehicle service can omit the tag in the portal — BC resolves it from registration. */
async function lookupVehicleRegistrationNo(vehicleNo: string) {
  const vehicle = await lookupVehicleHeaderRow(vehicleNo)
  return vehicle ? text(vehicle, ['RegistrationNo', 'Registration_No']) : ''
}

/**
 * Transport "Vehicle Allocated" TableRelation is FLT-Vehicle Header."No." —
 * the portal dropdown value is Registration No. Resolve before SOAP assign.
 */
async function lookupVehiclePrimaryNo(vehicleNo: string) {
  const vehicle = await lookupVehicleHeaderRow(vehicleNo)
  if (!vehicle) return ''
  const primary = vehiclePrimaryNoFromRow(vehicle)
  if (primary) return primary
  return ''
}

/** Approvers need the vehicle registration and tool snapshot even when OData is sparse. */
export async function enrichAssetTransferDetail(
  payloadRow: ODataRecord,
  lines: Array<Record<string, unknown>>,
) {
  let resolvedAssetNo = text(payloadRow, [
    'AssetToTransfer',
    'Asset_to_Transfer',
    'AssetNo',
    'Asset_No',
  ])
  let vehicleRegistrationNo = text(payloadRow, [
    'VehicleRegistrationNo',
    'Vehicle_Registration_No',
    'RegistrationNo',
    'Registration_No',
  ])
  let tagNo = text(payloadRow, ['TagNo', 'Tag_No', 'AssetTag', 'Asset_Tag'])

  if (resolvedAssetNo) {
    if (!vehicleRegistrationNo) {
      vehicleRegistrationNo = await lookupVehicleRegistrationNo(resolvedAssetNo)
    }
    if (!tagNo) {
      const assets = (await fetchOData('QyFixedAssets', {
        $filter: `(No eq '${odataString(resolvedAssetNo)}' or No_ eq '${odataString(resolvedAssetNo)}')`,
        $top: 1,
      }).catch(() => [])) as ODataRecord[] | null
      const asset = Array.isArray(assets) ? assets[0] : undefined
      tagNo = asset ? text(asset, ['AssetTag', 'Asset_Tag']) : ''
    }
  } else if (tagNo) {
    const assets = (await fetchOData('QyFixedAssets', {
      $filter: `(AssetTag eq '${odataString(tagNo)}' or Asset_Tag eq '${odataString(tagNo)}')`,
      $top: 1,
    }).catch(() => [])) as ODataRecord[] | null
    const asset = Array.isArray(assets) ? assets[0] : undefined
    resolvedAssetNo = asset ? text(asset, ['No', 'No_']) : resolvedAssetNo
  }

  const normalizedAssetNo = resolvedAssetNo

  const enrichedLines: Array<Record<string, unknown>> = []
  for (const line of lines) {
    const vehicleNo = String(line.vehicleNo ?? normalizedAssetNo ?? '').trim()
    let registration = String(line.vehicleRegistrationNo ?? '').trim()
    if (!registration && vehicleNo) {
      registration = await lookupVehicleRegistrationNo(vehicleNo)
    }
    enrichedLines.push({
      ...line,
      vehicleNo: vehicleNo || line.vehicleNo,
      vehicleRegistrationNo: registration || line.vehicleRegistrationNo,
    })
  }

  if (!vehicleRegistrationNo) {
    vehicleRegistrationNo = String(
      enrichedLines.find((line) => String(line.vehicleRegistrationNo ?? '').trim())
        ?.vehicleRegistrationNo ?? '',
    ).trim()
  }

  return {
    payloadRow: {
      ...payloadRow,
      ...(normalizedAssetNo ? { AssetToTransfer: normalizedAssetNo } : {}),
      ...(vehicleRegistrationNo ? { VehicleRegistrationNo: vehicleRegistrationNo } : {}),
      ...(tagNo ? { TagNo: tagNo } : {}),
    },
    lines: enrichedLines,
  }
}

export function normalizeLookupCode(value: unknown) {
  return String(value ?? '').trim().toUpperCase()
}

/** Read the asset/vehicle code from an Asset Transfer header row or portal payload. */
export function resolveAssetTransferAssetNo(source: ODataRecord | Record<string, unknown>) {
  return text(source, [
    'AssetToTransfer',
    'Asset_to_Transfer',
    'AssetNo',
    'Asset_No',
    'assetNo',
  ])
}

export type VehicleToolLookupOption = {
  value: string
  label: string
  meta?: Record<string, unknown>
}

/** Match BC vehicle accessories to the selected transfer asset (UAT asset-transfer tools). */
export function filterVehicleToolsForAsset(
  options: VehicleToolLookupOption[],
  source: ODataRecord | Record<string, unknown>,
) {
  const assetNo = normalizeLookupCode(resolveAssetTransferAssetNo(source))
  const tagNo = normalizeLookupCode(
    text(source, ['TagNo', 'Tag_No', 'AssetTag', 'Asset_Tag']),
  )
  const vehicleReg = normalizeLookupCode(
    text(source, [
      'VehicleRegistrationNo',
      'Vehicle_Registration_No',
      'RegistrationNo',
      'Registration_No',
    ]),
  )
  const matchKeys = new Set([assetNo, tagNo, vehicleReg].filter(Boolean))
  if (matchKeys.size === 0) {
    return { options: [] as VehicleToolLookupOption[], reason: 'missing-asset' as const }
  }
  const filtered = options.filter((option) => {
    const keys = [option.meta?.assetNo, option.meta?.tagNo]
      .map(normalizeLookupCode)
      .filter(Boolean)
    return keys.some((key) => matchKeys.has(key))
  })
  return {
    options: filtered,
    reason: filtered.length ? ('ok' as const) : ('no-tools' as const),
  }
}

/** Store-issue gate passes for fixed assets must show each line's physical tag. */
export async function enrichGatePassStoreIssueLines(
  lines: Array<Record<string, unknown>>,
): Promise<Array<Record<string, unknown>>> {
  const needsTag = lines.some(
    (line) =>
      !String(line.tagNo ?? line.TagNo ?? '').trim() &&
      (String(line.type ?? '') === '2' ||
        String(line.type ?? '').toLowerCase() === 'asset'),
  )
  if (!needsTag) return lines

  const tagIndex = await fixedAssetTagIndex()
  return lines.map((line) => {
    const type = String(line.type ?? '')
    const isAsset = type === '2' || type.toLowerCase() === 'asset'
    const itemNo = String(line.itemNo ?? '').trim().toUpperCase()
    let tagNo = String(line.tagNo ?? line.TagNo ?? '').trim()
    if (!tagNo && isAsset && itemNo) {
      tagNo = tagIndex.get(itemNo) ?? ''
    }
    if (!tagNo) return line
    return { ...line, tagNo, TagNo: tagNo }
  })
}

/** Vehicle service can omit the tag in the portal — BC resolves it from registration. */
async function resolveMaintenanceFaReference(
  requestType: number,
  faTagNumber: string,
  vehicleNo: string,
) {
  const trimmed = faTagNumber.trim()
  if (trimmed || requestType !== 2 || !vehicleNo.trim()) return trimmed
  const rows = (await fetchOData('QyVehicleHeader', {
    $filter: `(RegistrationNo eq '${odataString(vehicleNo)}' or Registration_No eq '${odataString(vehicleNo)}')`,
    $top: 1,
  }).catch(() => [])) as ODataRecord[] | null
  const vehicle = Array.isArray(rows) ? rows[0] : undefined
  return vehicle ? text(vehicle, ['No', 'No_']) : ''
}

function lookupMatches(row: ODataRecord, spec: LookupSpec) {
  if (!spec.match) return true
  return text(row, spec.match.keys).trim().toUpperCase() === spec.match.value.toUpperCase()
}

async function resolveTrainingCourseCodeForBc(candidate: unknown) {
  const submittedValue = trainingCourseCodeForBc(candidate)
  if (!submittedValue) return ''

  const rows = await fetchOData('QyTrainingCourses')
  const option = trainingCourseOptionForBc(
    submittedValue,
    Array.isArray(rows) ? rows : [],
  )
  if (!option) {
    throw portalError(
      'The selected training course is not available in Business Central. Refresh the page and select an active course from the ERP list.',
      422,
      'TRAINING_COURSE_NOT_FOUND',
    )
  }
  return option.value
}

function gatePassRecordIndex(rows: ODataRecord[], keys: string[]) {
  const records = new Map<string, ODataRecord>()
  for (const row of rows) {
    for (const key of keys) {
      const value = text(row, [key]).trim().toUpperCase()
      if (value && !records.has(value)) records.set(value, row)
    }
  }
  return records
}

function gatePassOptionLabel(value: unknown, labels: Record<number, string>, fallback = '-') {
  if (typeof value === 'boolean') return value ? labels[1] ?? 'Yes' : labels[0] ?? 'No'
  const raw = String(value ?? '').trim()
  if (!raw) return fallback
  if (/^\d+$/.test(raw)) return labels[Number(raw)] ?? fallback
  if (['true', 'yes'].includes(raw.toLowerCase())) return 'Yes'
  if (['false', 'no'].includes(raw.toLowerCase())) return 'No'
  return raw
}

export function mapGatePassLogRow(
  row: ODataRecord,
  sourceRecord: ODataRecord = {},
  returnRecord: ODataRecord = {},
) {
  const sourceDocumentNo = text(row, [
    'TransferNo',
    'Transfer_No',
    'SourceDocumentNo',
    'Source_Document_No',
    'ExternalDocumentNo',
    'External_Document_No',
  ])
  const assetTag = text(
    row,
    [
      'AssetNo',
      'Asset_No',
      'AssetTag',
      'Asset_Tag',
      'AssetTagNumber',
      'Asset_Tag_Number',
      'TagNo',
      'Tag_No',
      'SerialNo',
      'Serial_No',
      'ItemNo',
      'Item_No',
    ],
    text(sourceRecord, [
      'TagNo',
      'Tag_No',
      'AssetNo',
      'Asset_No',
      'AssetToTransfer',
      'Asset_To_Transfer',
      'VehicleRegNo',
      'Vehicle_Reg_No',
      'ItemNo',
      'Item_No',
    ]),
  )
  const returnDate =
    filterBcDate(text(returnRecord, ['DateIn', 'Date_In', 'ReturnDate', 'Return_Date'])) ||
    filterBcDate(text(row, ['ReturnDate', 'Return_Date', 'DateIn', 'Date_In']))
  const returned = gatePassOptionLabel(
    returnRecord.ReturnedStatus ??
      returnRecord.Returned_Status ??
      row.ReturnedStatus ??
      row.Returned_Status,
    { 0: 'No', 1: 'Yes' },
  )

  return {
    gatePassNo: text(row, ['GatePassNo', 'Gate_Pass_No', 'No']),
    sourceDocumentNo,
    type: text(row, ['Linkto', 'LinkTo', 'Link_To'], 'Store Issue'),
    assetTag: assetTag || '-',
    description: text(
      row,
      ['Description', 'AssetDescription', 'Asset_Description'],
      text(sourceRecord, [
        'AssetDescription',
        'Asset_Description',
        'RequestDescription',
        'Request_Description',
        'Description',
      ]),
    ) || '-',
    fromLocation: text(
      row,
      ['FromLocation', 'From_Location', 'AssetFromLocation', 'Asset_From_Location'],
      text(sourceRecord, [
        'FromLocation',
        'From_Location',
        'TransferfromCode',
        'Transfer_from_Code',
        'Location',
      ]),
    ) || '-',
    destination: text(
      row,
      ['ToLocation', 'To_Location', 'AssetToLocation', 'Asset_To_Location'],
      text(sourceRecord, [
        'ToLocation',
        'To_Location',
        'DestinationLocation',
        'Destination_Location',
        'TransfertoCode',
        'Transfer_to_Code',
        'Destination',
        'Location',
      ]),
    ) || '-',
    dateOut: filterBcDate(text(row, ['DateOut', 'Date_Out'])) || '-',
    timeOut: text(row, ['TimeOut', 'Time_Out'], '-'),
    returnable: gatePassOptionLabel(
      row.ToBeReturned ?? row.To_Be_Returned,
      { 1: 'Yes', 2: 'No' },
    ),
    returned: returned === '-' && returnDate ? 'Yes' : returned,
    returnDate: returnDate || '-',
    employee: text(
      row,
      ['EmployeeName', 'Employee_Name', 'EmployeeNo', 'Employee_No', 'CreatedBy', 'Created_By'],
      '-',
    ),
    status: text(row, ['Status'], '-'),
  }
}

const frontendModules = [
  'imprest',
  'imprestSurrender',
  'staffClaim',
  'pettyCash',
  'pettyCashReplenishment',
  'storeRequisition',
  'purchaseRequisition',
  'fuelRequest',
  'transport',
  'maintenance',
  'transferOrder',
  'workTickets',
  'training',
  'salaryAdvance',
  'gatePass',
  'assetTransfer',
  'leave',
] as const satisfies readonly SupportedFrontendModule[]

type SupportedFrontendModuleAlias = (typeof frontendModules)[number]

function isSupportedModule(value: string): value is SupportedFrontendModuleAlias {
  return isSupportedFrontendModule(value)
}

function parseRequestId(id: string) {
  const trimmed = id.trim()
  const lower = trimmed.toLowerCase()
  const module = [...frontendModules]
    .sort((left, right) => right.length - left.length)
    .find((candidate) => lower.startsWith(`${candidate.toLowerCase()}-`))
  if (!module) throw portalError(`Unsupported request id: ${id}`, 400, 'UNSUPPORTED_MODULE')
  return { module, no: trimmed.slice(module.length + 1) }
}

/**
 * BC approval workflows do not always stamp `Approver ID` with the same User ID
 * the portal logs in with — a user can have more than one User Setup record, or
 * the workflow recorded the approver under an alternate id. That mismatch is why
 * an Open entry can fail to appear in the approver's queue even though the
 * document detail shows them as the pending approver. Resolve every identity that
 * belongs to this employee so the same person matches their entries across ALL
 * modules (list, count, dashboard, open and decide).
 */
export function userSetupIdentityCandidates(rows: ODataRecord[]): string[] {
  const ids = new Set<string>()
  for (const row of Array.isArray(rows) ? rows : []) {
    const userId = text(row, ['UserID', 'User_ID']).trim()
    const salesperson = text(row, ['SalespersonCode', 'Salespers_Purch_Code', 'SalespersPurchCode']).trim()
    if (userId) ids.add(userId)
    if (salesperson) ids.add(salesperson)
  }
  return [...ids]
}

const approverIdCandidateCache = new Map<string, { ids: string[]; at: number }>()

async function approverIdCandidates(authUser: AuthUser): Promise<string[]> {
  const ids = new Set<string>()
  const add = (value: unknown) => {
    const trimmed = String(value ?? '').trim()
    if (trimmed) ids.add(trimmed)
  }
  add(authUser.userID)
  add(authUser.employeeNo)

  const cacheKey = `${authUser.userID}|${authUser.employeeNo}`
  const cached = approverIdCandidateCache.get(cacheKey)
  if (cached && Date.now() - cached.at < 5 * 60_000) {
    for (const id of cached.ids) add(id)
    return [...ids]
  }

  if (authUser.employeeNo) {
    const rows = (await fetchOData('QyUserSetup', {
      $filter: `EmployeeNo eq '${odataString(authUser.employeeNo)}'`,
      $top: 50,
    }).catch(() => [])) as ODataRecord[] | null
    for (const candidate of userSetupIdentityCandidates(Array.isArray(rows) ? rows : [])) {
      add(candidate)
    }
  }

  // Fallback when User Setup omits EmployeeNo or stores DOMAIN\UserID:
  // also include stripped userID/employeeNo variants and scan QyUserSetup for matching accounts.
  const stripDomain = (v: string) => (v.includes('\\') ? v.split('\\').pop() ?? v : v).trim().toUpperCase()
  const baseTokens = new Set([...ids].map(stripDomain).filter(Boolean))
  for (const token of baseTokens) add(token)
  if (baseTokens.size > 0) {
    const setupRows = await fetchAllUserSetupCached()
    for (const row of setupRows) {
      const uid = text(row, ['UserID', 'User_ID']).trim()
      const emp = text(row, ['EmployeeNo', 'Employee_No']).trim()
      const sp = text(row, ['SalespersonCode', 'Salespers_Purch_Code', 'SalespersPurchCode']).trim()
      const matchesUser =
        (emp && authUser.employeeNo && emp.toUpperCase() === authUser.employeeNo.trim().toUpperCase()) ||
        (uid && baseTokens.has(stripDomain(uid))) ||
        (sp && baseTokens.has(stripDomain(sp)))
      if (matchesUser) {
        if (uid) add(uid)
        if (sp) add(sp)
      }
    }
  }

  const resolved = [...ids]
  approverIdCandidateCache.set(cacheKey, { ids: resolved, at: Date.now() })
  return resolved
}

/** OData `(ApproverID eq 'a' or ApproverID eq 'b' ...)` clause for every identity. */
function approverIdFilterClause(ids: string[]): string {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))]
  if (!unique.length) return `ApproverID eq ''`
  if (unique.length === 1) return `ApproverID eq '${odataString(unique[0]!)}'`
  return `(${unique.map((id) => `ApproverID eq '${odataString(id)}'`).join(' or ')})`
}

async function fetchApproverEntriesForDocument(no: string, authUser: AuthUser) {
  const clause = approverIdFilterClause(await approverIdCandidates(authUser))
  const rows = (await fetchOData('QyApprovalEntry', {
    $filter: `DocumentNo eq '${odataString(no)}' and ${clause}`,
  })) as ODataRecord[] | null
  return Array.isArray(rows) ? rows : []
}

/** ESS uses plain document numbers (e.g. LV00077); the portal also accepts module-prefixed ids. */
async function resolveApprovalReference(
  id: string,
  authUser: AuthUser,
): Promise<{
  requestId: string
  module: SupportedFrontendModule
  no: string
  entryRows: ODataRecord[]
}> {
  const trimmed = id.trim()
  try {
    const parsed = parseRequestId(trimmed)
    const entryRows = await fetchApproverEntriesForDocument(parsed.no, authUser)
    const module =
      entryRows.length > 0
        ? ((await resolveApprovalModuleFromEntry(
            entryRows[0]!,
            parsed.no,
            approvalModuleFromEntry,
            parsed.module,
          )) as SupportedFrontendModule)
        : parsed.module
    if (!isSupportedModule(module)) {
      throw portalError('Unsupported approval module', 400, 'UNSUPPORTED_MODULE')
    }
    return { requestId: `${module}-${parsed.no}`, module, no: parsed.no, entryRows }
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error) throw error
    const entryRows = await fetchApproverEntriesForDocument(trimmed, authUser)
    if (!entryRows.length) throw portalError('Approval entry not found', 404)
    const module = (await resolveApprovalModuleFromEntry(
      entryRows[0]!,
      trimmed,
      approvalModuleFromEntry,
    )) as SupportedFrontendModule
    if (!isSupportedModule(module)) {
      throw portalError('Unsupported approval module', 400, 'UNSUPPORTED_MODULE')
    }
    return { requestId: `${module}-${trimmed}`, module, no: trimmed, entryRows }
  }
}

const approvalModule = approvalModuleFromEntry
export { approvalModule }

function approvalQueueItem(row: ODataRecord, resolvedModule?: SupportedFrontendModule) {
  const module = resolvedModule ?? approvalModule(row)
  const documentNo = text(row, ['DocumentNo', 'Document_No'])
  const status = text(row, ['Status'], 'Open')
  const rawType = text(row, ['DocumentType', 'Description'])
  const titleByModule: Partial<Record<SupportedFrontendModule, string>> = {
    pettyCash: 'Petty Cash Settlement',
    pettyCashReplenishment: 'Petty Cash Request',
    purchaseRequisition: 'Purchase Requisition',
    storeRequisition: 'Store Requisition',
    imprest: 'Imprest Requisition',
    imprestSurrender: 'Imprest Surrender',
    staffClaim: 'Staff Claim',
    maintenance: 'Maintenance Request',
    fuelRequest: 'Fuel Requisition',
  }
  return {
    id: `${module}-${documentNo}`,
    requestNo: documentNo,
    module,
    title: titleByModule[module] ?? rawType ?? `${module} approval`,
    makerEmployeeNo: text(row, ['SenderID', 'UserID', 'EmployeeNo']),
    makerName: text(row, ['SenderName', 'EmployeeName', 'UserID'], text(row, ['SenderID', 'EmployeeNo'])),
    amount: number(row, ['Amount', 'TotalAmount']),
    status:
      status === 'Open'
        ? 'Pending Approval'
        : status === 'Approved'
          ? 'Approved'
          : status === 'Rejected'
            ? 'Rejected'
            : status,
    submittedAt: text(row, ['DateTimeSentforApproval', 'DueDate', 'Date'], new Date().toISOString()),
    approverEmployeeNo: text(row, ['ApproverID']),
    sourceDocumentNo: documentNo,
  }
}

async function approvalQueueItems(rows: ODataRecord[]) {
  const sharedDocuments = rows
    .filter((row) => Number(row.TableID ?? row.TableId ?? 0) === APPROVAL_TABLE_IDS.fuel)
    .map((row) => text(row, ['DocumentNo', 'Document_No']))
    .filter(Boolean)
  const sharedModules = await resolveFuelMaintenanceModules(sharedDocuments)

  // Any approval that would otherwise show as Purchase Requisition must be
  // probed against Payments Header — BC often stamps TableID 38 / 52121800 /
  // Document Type "Purchase Requisition" on petty cash settlements.
  const ambiguousRows = rows.filter((row) => {
    const tableId = Number(row.TableID ?? row.TableId ?? 0)
    const documentType = text(row, ['DocumentType', 'Document_Type'])
    const syncModule = approvalModuleFromEntry(row)
    return (
      syncModule === 'purchaseRequisition' ||
      syncModule === 'pettyCash' ||
      syncModule === 'pettyCashReplenishment' ||
      tableId === APPROVAL_TABLE_IDS.purchaseOrder ||
      tableId === APPROVAL_TABLE_IDS.purchaseRequisition ||
      tableId === APPROVAL_TABLE_IDS.pettyCash ||
      tableId === APPROVAL_TABLE_IDS.pettyCashReplenishment ||
      tableId === 0 ||
      documentType === 'Order' ||
      documentType === 'Quote' ||
      /petty|payment|purchase/i.test(documentType)
    )
  })
  const ambiguousModules = new Map<string, SupportedFrontendModule>()
  await Promise.all(
    ambiguousRows.map(async (row) => {
      const documentNo = text(row, ['DocumentNo', 'Document_No'])
      if (!documentNo) return
      const key = normalizedApprovalDocKey(documentNo)
      if (sharedModules.has(key) || ambiguousModules.has(key)) return
      const module = (await resolveApprovalModuleFromEntry(
        row,
        documentNo,
        approvalModuleFromEntry,
      )) as SupportedFrontendModule
      if (isSupportedModule(module)) ambiguousModules.set(key, module)
    }),
  )

  return rows.map((row) => {
    const documentNo = text(row, ['DocumentNo', 'Document_No'])
    const key = normalizedApprovalDocKey(documentNo)
    const resolved = sharedModules.get(key) ?? ambiguousModules.get(key)
    return approvalQueueItem(row, resolved)
  })
}

async function enrichApprovalQueueAmounts(
  items: ReturnType<typeof approvalQueueItem>[],
): Promise<ReturnType<typeof approvalQueueItem>[]> {
  return Promise.all(
    items.map(async (item) => {
      if (item.amount > 0) return item
      if (item.module !== 'pettyCash' && item.module !== 'pettyCashReplenishment') return item
      try {
        if (item.module === 'pettyCash') {
          const rows = (await fetchOData('QyPaymentsHeader', {
            $filter: `No eq '${odataString(item.requestNo)}'`,
            $top: 1,
          })) as ODataRecord[] | null
          const header = Array.isArray(rows) ? rows[0] : null
          if (!header) return item
          const amount = number(header, [
            'TotalNetAmount',
            'Total_Net_Amount',
            'TotalPaymentAmount',
            'Total_Payment_Amount',
            'Amount',
          ])
          return amount > 0 ? { ...item, amount } : item
        }
        const rows = (await fetchOData('PgInterBankTransfers', {
          $filter: `No eq '${odataString(item.requestNo)}'`,
          $top: 1,
        })) as ODataRecord[] | null
        const header = Array.isArray(rows) ? rows[0] : null
        if (!header) return item
        const amount = number(header, [
          'Amount_2',
          'Source_Amount',
          'SourceAmount',
          'Receiving_Amount',
          'ReceivingAmount',
          'Amount',
        ])
        return amount > 0 ? { ...item, amount } : item
      } catch {
        return item
      }
    }),
  )
}

function normalizedApprovalDocKey(value: string) {
  return String(value ?? '').trim().toUpperCase()
}

/** Collect every document number BC still has for a batch of leave applications. */
async function fetchExistingLeaveApplicationNos(documentNos: string[]) {
  const existing = new Set<string>()
  const unique = [
    ...new Set(
      documentNos.flatMap((no) => leaveDocumentNoCandidates(no)).map((no) => no.trim()).filter(Boolean),
    ),
  ]
  if (!unique.length) return existing

  for (let offset = 0; offset < unique.length; offset += 10) {
    const chunk = unique.slice(offset, offset + 10)
    for (const key of ['ApplicationCode', 'Application_Code', 'No']) {
      const docFilter = chunk.map((no) => `${key} eq '${odataString(no)}'`).join(' or ')
      const rows = (await fetchOData('QyHRLeaveApplications', {
        $filter: `(${docFilter})`,
        $top: 500,
      }).catch(() => [])) as ODataRecord[] | null
      for (const row of Array.isArray(rows) ? rows : []) {
        for (const field of ['ApplicationCode', 'Application_Code', 'No']) {
          const code = text(row, [field])
          if (code) existing.add(normalizedApprovalDocKey(code))
        }
      }
    }
  }
  return existing
}

/** Collect document numbers that still exist for a non-leave module header table. */
async function fetchExistingModuleDocumentNos(
  module: SupportedFrontendModuleAlias,
  documentNos: string[],
) {
  const existing = new Set<string>()
  const spec = findFrontendModuleSpec(module)
  if (!spec) return null

  const unique = [...new Set(documentNos.map((no) => no.trim()).filter(Boolean))]
  if (!unique.length) return existing

  const headerKeys =
    spec.module === 'gate-pass'
      ? ['GatePassNo', 'Gate_Pass_No']
      : spec.module === 'transport'
        ? [
            'Transport_Requisition_No',
            'TransportRequisitionNo',
            'RequisitionNo',
            'Requisition_No',
          ]
        : spec.module === 'fuel' || spec.module === 'maintenance'
          ? ['RequisitionNo', 'Requisition_No', 'No']
          : [spec.headerKey ?? 'No', 'No', 'ApplicationNo', 'Application_No']

  for (let offset = 0; offset < unique.length; offset += 10) {
    const chunk = unique.slice(offset, offset + 10)
    for (const key of headerKeys) {
      const docFilter = chunk.map((no) => `${key} eq '${odataString(no)}'`).join(' or ')
      const rows = (await fetchOData(spec.headerService, {
        $filter: `(${docFilter})`,
        $top: 500,
      }).catch(() => [])) as ODataRecord[] | null
      for (const row of Array.isArray(rows) ? rows : []) {
        for (const field of headerKeys) {
          const code = text(row, [field])
          if (code) existing.add(normalizedApprovalDocKey(code))
        }
      }
    }
  }
  return existing
}

function approvalSourceDocumentExists(
  module: string,
  documentNo: string,
  existingByModule: Map<string, Set<string>>,
) {
  const existing = existingByModule.get(module)
  // Fail open: no set, or an all-empty set (a lookup miss for the whole module,
  // not proof every source was deleted) must not hide a live pending entry.
  if (!existing || existing.size === 0) return true

  const candidates =
    module === 'leave' ? leaveDocumentNoCandidates(documentNo) : [documentNo.trim()].filter(Boolean)
  const found = candidates.some((candidate) => existing.has(normalizedApprovalDocKey(candidate)))
  if (found) return true

  // Only LEAVE has a reliable 1:1 header lookup, so only leave may hide a "source
  // deleted" entry. For every other module the header service / table-38
  // purchase-vs-store classification is not reliable enough to *hide* a live
  // pending approval — dropping them silently removes real work from the queue
  // (this is what hid Purchase/Store requisitions from approvers). Keep them.
  return module !== 'leave'
}

/**
 * Approval entries in BC often outlive deleted source documents. Hide rows whose
 * underlying ERP document no longer exists so lists reflect live data only.
 */
async function filterApprovalEntriesWithExistingSource(rows: ODataRecord[]) {
  if (!rows.length) return rows

  const grouped = new Map<string, string[]>()
  for (const row of rows) {
    const item = approvalQueueItem(row)
    if (!item.requestNo) continue
    const bucket = grouped.get(item.module) ?? []
    bucket.push(item.requestNo)
    grouped.set(item.module, bucket)
  }

  const existingByModule = new Map<string, Set<string>>()
  const leaveNos = grouped.get('leave')
  if (leaveNos && leaveNos.length > 0) {
    // Only LEAVE has a reliable 1:1 source header check in approvalSourceDocumentExists().
    // Skipping non-leave modules eliminates dozens of wasted NTLM OData calls whose
    // result was always discarded by failing open.
    existingByModule.set('leave', await fetchExistingLeaveApplicationNos(leaveNos))
  }

  return rows.filter((row) => {
    const item = approvalQueueItem(row)
    if (!item.requestNo) return false
    return approvalSourceDocumentExists(item.module, item.requestNo, existingByModule)
  })
}

function optionCode(value: string, labels: Record<string, string>) {
  const normalized = value.trim().toLowerCase()
  return /^\d+$/.test(normalized) ? normalized : labels[normalized] ?? value
}

function mapStoreLine(row: ODataRecord, index: number) {
  const lineNo = text(row, ['lineNo', 'LineNo', 'Line_No'], String((index + 1) * 10000))
  const quantityRequested = number(row, ['quantityRequested', 'QuantityRequested', 'Quantity_Requested', 'Quantity', 'Qty'])
  const quantityIssued = number(row, ['quantityIssued', 'QuantityIssued', 'Quantity_Issued'])
  const quantityReceived = number(row, [
    'quantityReceived',
    'QuantityReceived',
    'Quantity_Received',
  ])
  const quantityToIssue = number(row, [
    'quantityToIssue',
    'QuantityToIssue',
    'Quantity_To_Issue',
  ])
  const quantityOutstanding =
    number(row, ['quantityOutstanding', 'QuantityOutstanding', 'Quantity_Outstanding', 'OutstandingQuantity']) ||
    Math.max(0, quantityRequested - quantityIssued)
  const quantityPendingReceipt = Math.max(0, quantityIssued - quantityReceived)
  const fulfillmentStatus =
    quantityIssued > 0 && quantityReceived < quantityIssued
      ? 'Awaiting receipt confirmation'
      : quantityRequested > 0 && quantityIssued >= quantityRequested && quantityReceived >= quantityIssued
        ? 'Received'
        : quantityIssued > 0
          ? 'Partially issued'
          : quantityToIssue > 0
            ? 'Ready to issue'
            : 'Awaiting store issue'
  return {
    id: lineNo,
    lineNo,
    type: optionCode(text(row, ['type', 'Type']), { item: '1', asset: '2' }),
    issuingStore: text(row, ['issuingStore', 'IssuingStore', 'Issuing_Store', 'LocationCode', 'Location']),
    itemNo: text(row, ['itemNo', 'ItemNo', 'Item_No', 'No', 'LineNo']),
    description: text(row, ['description', 'Description']),
    tagNo: text(row, ['tagNo', 'TagNo', 'Tag_No', 'Tag No']),
    quantity: quantityRequested,
    quantityRequested,
    availableStock: number(row, [
      'availableStock',
      'AvailableStock',
      'Qtyinstore',
      'QtyInStore',
      'QuantityInStore',
    ]),
    quantityToIssue,
    currentIssueQuantity: number(row, [
      'currentIssueQuantity',
      'IssueQuantity',
      'Issue_Quantity',
    ]),
    quantityIssued,
    quantityOutstanding,
    quantityToReceive: number(row, ['quantityToReceive', 'QuantityToReceive', 'Quantity_to_Receive', 'Qtytoreceive']),
    quantityReceived,
    quantityPendingReceipt,
    lastQuantityIssued: number(row, [
      'lastQuantityIssued',
      'LastQuantityIssued',
      'Last_Quantity_Issued',
    ]),
    lastIssueDate: text(row, ['lastIssueDate', 'LastDateofIssue', 'Last_Date_of_Issue']),
    reason: text(row, ['reason', 'Reason', 'ReasonforlessQtyReceived']),
    reasonForLessIssued: text(row, [
      'reasonForLessIssued',
      'Reasonforissuinglesss',
      'Reason_for_issuing_less',
    ]),
    remarks: text(row, ['remarks', 'Remarks']),
    requestStatus: text(row, ['requestStatus', 'RequestStatus', 'Request_Status']),
    fulfillmentStatus,
    unitOfMeasure: text(row, ['unitOfMeasure', 'UnitofMeasure', 'UnitOfMeasure', 'Unit_of_Measure']),
    unitCost: number(row, ['unitCost', 'UnitCost', 'Unit_Cost']),
    lineAmount: number(row, ['lineAmount', 'LineAmount', 'Line_Amount']),
    budgetBalance: number(row, ['budgetBalance', 'BudgetBalance', 'Budget_Balance']),
    budgetName: text(row, ['budgetName', 'BudgetName', 'Budget_Name']),
    currentMonthBudget: number(row, [
      'currentMonthBudget',
      'CurrentMonthBudget',
      'Current_Month_Budget',
    ]),
    totalBudget: number(row, ['totalBudget', 'TotalBudget', 'Total_Budget']),
    voteAccount: text(row, ['voteAccount', 'VoteAccount', 'Vote_Account']),
  }
}

function mapTransferLine(row: ODataRecord, index: number) {
  const lineNo = text(row, ['lineNo', 'LineNo', 'Line_No'], String((index + 1) * 10000))
  return {
    id: lineNo,
    lineNo,
    itemNo: text(row, ['itemNo', 'ItemNo', 'Item_No', 'No']),
    description: text(row, ['description', 'Description']),
    quantity: number(row, ['quantity', 'Quantity']),
    unitOfMeasure: text(row, ['unitOfMeasure', 'UnitofMeasure', 'Unit_of_Measure', 'UnitOfMeasure']),
    quantityShipped: number(row, ['quantityShipped', 'QuantityShipped', 'Quantity_Shipped']),
    quantityReceived: number(row, ['quantityReceived', 'QuantityReceived', 'Quantity_Received']),
    shipmentDate: text(row, ['shipmentDate', 'ShipmentDate', 'Shipment_Date']),
    receiptDate: text(row, ['receiptDate', 'ReceiptDate', 'Receipt_Date']),
  }
}

function lineIdentity(row: ODataRecord, index: number) {
  return text(
    row,
    ['lineNo', 'LineNo', 'Line_No', 'Line_No_', 'EntryNo', 'Entry_No', 'RecId', 'SystemId', 'SystemID'],
    String((index + 1) * 10000),
  )
}

function mapImprestLine(row: ODataRecord, index: number) {
  const lineNo = lineIdentity(row, index)
  const amount = number(row, ['amount', 'Amount'])
  const noOfDays = number(row, [
    'noOfDays',
    'NoOfDays',
    'NoofDays',
    'No_of_Days',
    'NumberOfDays',
    'Number_of_Days',
  ])
  const bcDailyRate = number(row, [
    'dailyRate',
    'DailyRate',
    'DailyRateAmount',
    'Daily_Rate_Amount',
    'Daily_Rate_Amount_',
    'Daily_Rate',
    'Daily Rate(Amount)',
  ])
  return {
    id: lineNo,
    lineNo,
    advanceType: text(row, ['advanceType', 'AdvanceType', 'Advance_Type']),
    destination: text(row, ['destination', 'Destination', 'DestinationCode', 'Destination_Code']),
    dutyArea: text(row, ['dutyArea', 'DutyArea', 'Duty_Area']),
    accountNo: text(row, ['accountNo', 'AccountNo', 'Account_No']),
    accountName: text(row, ['accountName', 'AccountName', 'Account_Name']),
    dailyRate: bcDailyRate > 0 ? bcDailyRate : noOfDays > 0 ? amount / noOfDays : 0,
    amount,
    noOfDays,
  }
}

function mapSurrenderLine(row: ODataRecord, index: number) {
  const lineNo = imprestSurrenderLineNo(row, index)
  const amount = number(row, ['amount', 'Amount'])
  const cashReceiptAmount = imprestSurrenderLineCashReceiptAmount(row)
  const actualSpent = imprestSurrenderLineActualSpent(row)
  const bcOutstanding = imprestSurrenderLineOutstanding(row)
  const calculatedRemaining = Math.max(0, amount - actualSpent - cashReceiptAmount)
  const displayRemaining =
    bcOutstanding !== undefined ? Math.max(0, bcOutstanding) : calculatedRemaining
  return {
    id: String(lineNo),
    lineNo,
    accountNo: imprestSurrenderAccountNo(row),
    surrenderDocNo: text(row, ['surrenderDocNo', 'SurrenderDocNo', 'Surrender_Doc_No']),
    accountName: text(row, ['accountName', 'AccountName', 'Account_Name']),
    amount,
    actualSpent,
    cashReceiptNo: text(row, [
      'cashReceiptNo',
      'CashReceiptNo',
      'Cash_Receipt_No',
      'Cash Receipt No',
    ]),
    cashReceiptAmount,
    outstandingAmount: displayRemaining,
    bcOutstandingAmount:
      bcOutstanding ??
      number(row, [
        'OutstandingAmount',
        'Outstanding_Amount',
        'Outstanding Amount',
      ]),
    approvedDailyRate: number(row, [
      'ApprovedDailyRate',
      'Approved_Daily_Rate',
    ]),
    refundAmount: number(row, ['RefundAmount', 'Refund_Amount']),
    additionalPayment: number(row, [
      'AdditionalPayment',
      'Additional_Payment',
    ]),
  }
}

function medicalClaimCoveragePercent(
  medicalAmount: number,
  amountToRefund: number,
  stored: number,
) {
  if (stored > 0) return stored
  if (medicalAmount <= 0 || amountToRefund < 0) return 0
  return Math.round((amountToRefund / medicalAmount) * 10000) / 100
}

function mapClaimLine(row: ODataRecord, index: number) {
  const lineNo = lineIdentity(row, index)
  const medicalAmount = number(row, ['medicalAmount', 'MedicalAmount', 'Medical_Amount'])
  const amountToRefund = number(row, [
    'amountToRefund',
    'AmountToRefund',
    'Amount_to_refund',
    'Amount to refund',
  ])
  const amount = number(row, ['amount', 'Amount'])
  const coveragePercent = medicalClaimCoveragePercent(
    medicalAmount,
    amountToRefund,
    number(row, [
      'coveragePercent',
      'CoveragePercent',
      'Coverage_Percent',
      'CoveragePercentValue',
    ]),
  )
  const isMedical = medicalAmount > 0 || amountToRefund > 0
  const netClaimAmount =
    isMedical && amountToRefund > 0 ? amountToRefund : isMedical ? amount : amount
  return {
    id: lineNo,
    lineNo,
    claimType: text(row, ['claimType', 'ClaimType', 'AdvanceType', 'Advance_Type']),
    accountNo: text(row, ['accountNo', 'AccountNo', 'Account_No']),
    accountName: text(row, ['accountName', 'AccountName', 'Account_Name']),
    hospitalCategory: optionCode(
      text(row, ['hospitalCategory', 'HospitalCategory', 'Hospital_Category']),
      { government: '1', private: '2', online: '3' },
    ),
    medicalAmount,
    coveragePercent,
    amount: netClaimAmount,
    amountToRefund,
    netClaimAmount,
    claimReceiptNo: text(row, ['claimReceiptNo', 'ClaimReceiptNo', 'Claim_ReceiptNo']),
    expenditureDate: text(row, ['expenditureDate', 'ExpenditureDate', 'Expenditure_Date']),
    expenditureDescription: text(row, ['expenditureDescription', 'ExpenditureDescription', 'Purpose']),
  }
}

function mapPettyCashLine(row: ODataRecord, index: number) {
  const lineNo = lineIdentity(row, index)
  const type = text(row, ['type', 'Type'])
  const name = text(row, [
    'name',
    'Name',
    'AccountName',
    'Account_Name',
    'TransactionName',
    'Transaction_Name',
    'Description',
  ])
  return {
    id: lineNo,
    lineNo,
    recId: lineNo,
    type,
    name: name || type,
    accountNo: text(row, ['AccountNo', 'Account_No', 'Account No.']),
    amount: number(row, ['amount', 'Amount', 'NetAmount', 'Net_Amount']),
  }
}

function purchaseLineTypeLabel(value: string) {
  const normalized = value.trim().toLowerCase()
  if (/^\d+$/.test(normalized)) {
    const labels: Record<string, string> = { '1': 'Service', '2': 'Item', '4': 'Asset' }
    return labels[normalized] ?? value
  }
  const labels: Record<string, string> = { service: 'Service', item: 'Item', asset: 'Asset' }
  return labels[normalized] ?? value
}

function purchaseLineTypeCode(value: string) {
  const normalized = value.trim().toLowerCase()
  if (/^\d+$/.test(normalized)) return normalized
  return optionCode(normalized, { service: '1', item: '2', asset: '4' })
}

function purchaseLineDescription(row: ODataRecord) {
  const primary = text(row, ['Description', 'description'])
  const master = text(row, ['Description2', 'Description_2', 'description2'])
  const summary = text(row, [
    'RequestSummary',
    'Request_Summary',
    'Reason_for_Request',
    'ReasonForRequest',
    'reasonForRequest',
  ])
  if (primary && master && primary.trim().toLowerCase() !== master.trim().toLowerCase()) {
    return primary
  }
  return summary || primary
}

function mapPurchaseLine(row: ODataRecord, index: number) {
  const lineNo = lineIdentity(row, index)
  const rawType = text(row, ['Type', 'type'])
  const quantity = number(row, ['Quantity', 'quantity'])
  const directUnitCost = number(row, [
    'DirectUnitCost',
    'Direct_Unit_Cost',
    'UnitCost',
    'Unit_Cost',
    'unitCost',
  ])
  const amountIncludingVat = number(row, [
    'AmountIncludingVAT',
    'Amount_Including_VAT',
    'amountIncludingVat',
  ])
  const lineAmount = number(row, ['LineAmount', 'Line_Amount', 'Amount', 'amount'])
  const amount = amountIncludingVat || lineAmount || directUnitCost * quantity
  return {
    id: lineNo,
    lineNo,
    type: purchaseLineTypeLabel(rawType),
    typeCode: purchaseLineTypeCode(rawType),
    itemNo: text(row, ['No', 'No_', 'itemNo', 'ItemNo', 'Item_No', 'Item_No_']),
    description: purchaseLineDescription(row),
    masterDescription: text(row, ['Description2', 'Description_2', 'description2']),
    location: text(row, ['Location_Code', 'LocationCode', 'Location', 'location']),
    quantity,
    reasonForRequest: text(row, ['RequestSummary', 'Reason_for_Request', 'ReasonForRequest', 'reasonForRequest']),
    procurementPlan: text(row, ['Procurement_Plan', 'ProcurementPlan', 'procurementPlan']),
    unitOfMeasure: text(row, ['Unit_of_Measure', 'UnitofMeasure', 'UnitOfMeasure', 'unitOfMeasure']),
    directUnitCost,
    lineAmount,
    amountIncludingVat,
    amount,
  }
}

export function transportRequestTypeLabel(value: unknown) {
  const normalized = String(value ?? '').trim().toLowerCase()
  if (normalized === '') return ''
  // The transport request contract uses 0=City and 1=Field Trip. OData may
  // serialise the option as its member name or ordinal.
  if (normalized === '0' || normalized === 'city' || normalized === 'city transport') return 'City'
  if (
    normalized === '1' ||
    normalized === '2' ||
    normalized === 'trip' ||
    normalized === 'field' ||
    normalized === 'field trip' ||
    normalized === 'field transport'
  ) {
    return 'Field Trip'
  }
  return String(value ?? '').trim()
}

/** Translate the portal/BC maintenance option value into a readable label. */
export function maintenanceRequestTypeLabel(row: ODataRecord) {
  const headerType = text(row, ['Type', 'Type_Field', 'DocumentType', 'Document_Type'])
    .trim()
    .toLowerCase()
  const raw = text(row, [
    'RequestType',
    'Request_Type',
    'MaintenanceType',
  ])
  const normalized = raw.trim().toLowerCase()
  if (
    normalized === '1' ||
    normalized === 'fixed asset' ||
    normalized === 'fixed asset maintenance'
  ) {
    return 'Fixed Asset Maintenance'
  }
  if (
    normalized === '2' ||
    normalized === 'vehicle' ||
    normalized === 'vehicle service' ||
    normalized === 'vehicle service maintenance'
  ) {
    return 'Vehicle Service Maintenance'
  }
  const maintenanceType = text(row, [
    'TypeofMaintenance',
    'Type_of_Maintenance',
    'MaintenanceDescription',
  ])
  if (maintenanceType) return maintenanceType
  if (
    (headerType === 'maintenance' || headerType === '1') &&
    text(row, ['VehicleRegNo', 'Vehicle_Reg_No', 'VehicleNo', 'Vehicle_No'])
  ) {
    return 'Vehicle Service Maintenance'
  }
  if (headerType === 'maintenance' || headerType === '1') {
    return 'Fixed Asset Maintenance'
  }
  return raw || 'Maintenance'
}

function mapTransportPassenger(row: ODataRecord, index: number) {
  const recId = text(row, ['RecId', 'recId', 'SystemId', 'SystemID'], lineIdentity(row, index))
  const passengerType = text(row, ['PassengerType', 'passengerType', 'Type'])
  const passengerName = text(row, ['PassengerName', 'Passenger_Names', 'Name'])
  const passengerOrganization = text(row, [
    'PassengerOrganization',
    'Passenger_Organization',
    'Position',
  ])
  return {
    id: recId,
    lineNo: recId,
    recId,
    passengerType,
    employeeNo: text(row, ['EmployeeNo', 'employeeNo', 'No']),
    passengerName,
    passengerOrganization,
    externalPassName: passengerType.toLowerCase() === 'external'
      ? passengerName
      : '',
    externalPassOrganization: passengerOrganization,
  }
}

export function mapModuleLines(
  module: SupportedFrontendModule,
  header: ODataRecord,
  rows: ODataRecord[],
) {
  if (module === 'storeRequisition') {
    return rows.map(mapStoreLine)
  }
  if (module === 'imprest') return rows.map(mapImprestLine)
  if (module === 'imprestSurrender') return rows.map(mapSurrenderLine)
  if (module === 'staffClaim') return rows.map(mapClaimLine)
  if (module === 'pettyCash') return rows.map(mapPettyCashLine)
  if (module === 'purchaseRequisition') return rows.map(mapPurchaseLine)
  if (module === 'transport') return rows.map(mapTransportPassenger)
  if (module === 'transferOrder') {
    return rows.map(mapTransferLine)
  }
  if (module === 'assetTransfer') {
    return rows.map((row, index) => ({
      vehicleRegistrationNo: text(row, [
        'VehicleRegistrationNo',
        'Vehicle_Registration_No',
        'RegistrationNo',
        'Registration_No',
      ]),
      toolDescription: text(row, ['ToolDescription', 'Tool_Description', 'AccessoryName']),
      toolCode: text(row, ['ToolCode', 'Tool_Code', 'AccessoryCode']),
      accessoryEntryNo: number(row, ['AccessoryEntryNo', 'Accessory_Entry_No', 'EntryNo'], 0),
      vehicleNo: text(row, ['VehicleNo', 'Vehicle_No']),
      quantity: number(row, ['Quantity'], 0),
      serialNo: text(row, ['SerialNo', 'Serial_No']),
      condition: text(row, ['Condition']),
      remarks: text(row, ['Remarks']),
      id: text(row, ['LineNo', 'Line_No'], String(index + 1)),
      lineNo: number(row, ['LineNo', 'Line_No'], (index + 1) * 10000),
    }))
  }
  if (module === 'gatePass') {
    const source = gatePassSourceFromRow(header)
    if (source === 'maintenance') {
      return rows.map((row, index) => ({
        id: lineIdentity(row, index),
        lineNo: lineIdentity(row, index),
        itemNo: text(row, [
          'VehicleRegNo',
          'Vehicle_Reg_No',
          'VehicleNo',
          'FixedAssetNo',
          'Fixed_Asset_No',
        ]),
        description: text(row, ['Description', 'Purpose', 'MaintenanceDescription']),
        quantity: number(row, ['Quantity', 'QuantityofFuelLitres'], 1),
        unitOfMeasure: 'Request',
      }))
    }
    return source === 'storeIssue'
      ? rows.map(mapStoreLine)
      : rows.map(mapTransferLine)
  }
  if (module === 'salaryAdvance') {
    return rows.map((row) => mapSalaryAdvanceLine(row, header))
  }
  return rows
}

export interface FacilityListSummary {
  amount?: number
  totalQuantity?: number
  passengerCount?: number
}

function firstNonZeroNumber(row: ODataRecord, keys: string[]) {
  for (const key of keys) {
    const parsed = Number(row[key])
    if (Number.isFinite(parsed) && parsed !== 0) return parsed
  }
  return 0
}

/**
 * Facility headers do not consistently calculate their FlowField totals for
 * OData. Derive the list value from the saved lines when the header is zero,
 * while keeping quantity/passenger workflows out of the currency column.
 */
export function facilityListSummary(
  module: SupportedFrontendModule,
  header: ODataRecord,
  rawLines: ODataRecord[] = [],
): FacilityListSummary {
  if (module === 'storeRequisition') {
    const lines = mapModuleLines(module, header, rawLines) as Array<Record<string, unknown>>
    const amountFromHeader = firstNonZeroNumber(header, [
      'TotalAmount',
      'Total_Amount',
      'Amount',
      'ActualExpenditure',
      'CommittedAmount',
    ])
    const amountFromLines = lines.reduce((total, line) => {
      const value =
        Number(line.lineAmount ?? 0) ||
        Number(line.unitCost ?? 0) * Number(line.quantityRequested ?? line.quantity ?? 0)
      return total + (Number.isFinite(value) ? value : 0)
    }, 0)
    return {
      amount: amountFromHeader || amountFromLines,
      totalQuantity: lines.reduce(
        (total, line) => total + Number(line.quantityRequested ?? line.quantity ?? 0),
        0,
      ),
    }
  }

  if (module === 'purchaseRequisition') {
    const lines = mapModuleLines(module, header, rawLines) as Array<Record<string, unknown>>
    const amountFromHeader = firstNonZeroNumber(header, [
      'AmountIncludingVAT',
      'Amount_Including_VAT',
      'TotalAmount',
      'Total_Amount',
      'Amount',
      'CommittedAmount',
      'ActualExpenditure',
    ])
    const amountFromLines = lines.reduce((total, line) => {
      const value =
        Number(line.amount ?? 0) ||
        Number(line.directUnitCost ?? 0) * Number(line.quantity ?? 0)
      return total + (Number.isFinite(value) ? value : 0)
    }, 0)
    return {
      amount: amountFromHeader || amountFromLines,
      totalQuantity: lines.reduce(
        (total, line) => total + Number(line.quantity ?? 0),
        0,
      ),
    }
  }

  if (module === 'fuelRequest') {
    const quantity = firstNonZeroNumber(header, [
      'QuantityofFuelLitres',
      'Quantity_of_Fuel_Litres',
      'Quantity',
    ])
    const price = firstNonZeroNumber(header, ['PriceLitre', 'Price_Litre', 'Price'])
    return {
      amount:
        firstNonZeroNumber(header, [
          'TotalPriceofFuel',
          'Total_Price_of_Fuel',
          'TotalCost',
          'Total_Cost',
          'Amount',
        ]) ||
        quantity * price,
      totalQuantity: quantity,
    }
  }

  if (module === 'transferOrder') {
    const lines = mapModuleLines(module, header, rawLines) as Array<Record<string, unknown>>
    return {
      totalQuantity: lines.reduce(
        (total, line) => total + Number(line.quantity ?? 0),
        0,
      ),
    }
  }

  if (module === 'transport') {
    return {
      passengerCount: firstNonZeroNumber(header, [
        'No_Of_Passangers',
        'NoOfPassengers',
        'No_of_Passengers',
      ]),
    }
  }

  return {}
}

const GATE_PASS_EMPLOYEE_NO_FIELDS = [
  'EmployeeNo',
  'Employee_No',
  'StaffNo',
  'Staff_No',
  'RequesterID',
  'Requested_By',
]
const GATE_PASS_DEPARTMENT_CODE_FIELDS = [
  'Department',
  'DepartmentCode',
  'Department_Code',
  'GlobalDimension1Code',
  'Global_Dimension_1_Code',
  'DistrictDepartmentCode',
  'District_Department_Code',
]
const GATE_PASS_DEPARTMENT_NAME_FIELDS = [
  'DistrictDepartmentName',
  'District_Department_Name',
  'DepartmentName',
  'Department_Name',
]
const GATE_PASS_SECTOR_CODE_FIELDS = [
  'Sector',
  'SectorCode',
  'Sector_Code',
  'Branch',
  'BranchCode',
  'Branch_Code',
  'GlobalDimension2Code',
  'Global_Dimension_2_Code',
]
const GATE_PASS_SECTOR_NAME_FIELDS = [
  'SectorName',
  'Sector_Name',
  'BranchName',
  'Branch_Name',
]

/**
 * QyGatePass does not consistently expose the Department/Sector FlowFields.
 * Populate the display aliases from the row first, then the gate-pass owner's
 * employee card. This keeps unscoped Transfer/Asset lists accurate per row.
 */
export function enrichGatePassRowDimensions(
  row: ODataRecord,
  employeeRecord: ODataRecord | null = null,
  currentUser?: AuthUser,
) {
  const employeeNo = text(row, GATE_PASS_EMPLOYEE_NO_FIELDS)
  const employeeName = text(row, ['EmployeeName', 'Employee_Name', 'StaffName'])
  const belongsToCurrentUser =
    Boolean(currentUser) &&
    (
      employeeNo.toLowerCase() === currentUser!.employeeNo.toLowerCase() ||
      (!employeeNo &&
        employeeName.trim().toLowerCase() ===
          (currentUser!.displayName || currentUser!.name).trim().toLowerCase())
    )
  const userFallback: ODataRecord | null = belongsToCurrentUser
    ? {
        Department: currentUser!.department,
        DepartmentName: currentUser!.departmentName,
        BranchCode: currentUser!.branchCode,
        BranchName: currentUser!.branchName,
      }
    : null
  const employee = employeeRecord ?? userFallback

  const departmentCode = text(
    row,
    GATE_PASS_DEPARTMENT_CODE_FIELDS,
    employee ? text(employee, GATE_PASS_DEPARTMENT_CODE_FIELDS) : '',
  )
  const departmentName = text(
    row,
    GATE_PASS_DEPARTMENT_NAME_FIELDS,
    employee
      ? text(employee, GATE_PASS_DEPARTMENT_NAME_FIELDS, departmentCode)
      : departmentCode,
  )
  const sectorCode = text(
    row,
    GATE_PASS_SECTOR_CODE_FIELDS,
    employee ? text(employee, GATE_PASS_SECTOR_CODE_FIELDS) : '',
  )
  const sectorName = text(
    row,
    GATE_PASS_SECTOR_NAME_FIELDS,
    employee ? text(employee, GATE_PASS_SECTOR_NAME_FIELDS, sectorCode) : sectorCode,
  )

  return {
    ...row,
    ...(departmentCode ? { Department: departmentCode, DepartmentCode: departmentCode } : {}),
    ...(departmentName
      ? {
          DepartmentName: departmentName,
          DistrictDepartmentName: departmentName,
        }
      : {}),
    ...(sectorCode ? { Sector: sectorCode, BranchCode: sectorCode } : {}),
    ...(sectorName ? { SectorName: sectorName, BranchName: sectorName } : {}),
  }
}

async function enrichGatePassRowsWithReturns(rows: ODataRecord[]) {
  const returns = (await fetchOData('QyGatePassReturns').catch(() => [])) as ODataRecord[]
  const byGatePass = new Map<string, ODataRecord>()
  for (const row of Array.isArray(returns) ? returns : []) {
    const gatePassNo = text(row, ['GatePassNo', 'Gate_Pass_No']).trim().toUpperCase()
    if (gatePassNo) byGatePass.set(gatePassNo, row)
  }
  return rows.map((row) => {
    const gatePassNo = text(row, ['GatePassNo', 'Gate_Pass_No', 'No']).trim().toUpperCase()
    const returnRecord = byGatePass.get(gatePassNo)
    if (!returnRecord) return row
    const returnedStatus =
      returnRecord.ReturnedStatus ??
      returnRecord.Returned_Status ??
      returnRecord.Returned
    const dateIn = filterBcDate(
      text(returnRecord, ['DateIn', 'Date_In', 'ReturnDate', 'Return_Date']),
    )
    return {
      ...row,
      ReturnedStatus: returnedStatus ?? row.ReturnedStatus,
      Returned: returnedStatus ?? row.Returned,
      DateIn: dateIn || row.DateIn,
      ReturnDate: dateIn || row.ReturnDate,
      GatePassClosed: ['true', 'yes', '1'].includes(String(returnedStatus ?? '').toLowerCase()),
    }
  })
}
async function enrichGatePassRowsWithEmployeeDimensions(
  rows: ODataRecord[],
  currentUser: AuthUser,
) {
  const recordsByEmployeeNo = new Map<string, Promise<ODataRecord | null>>()
  const recordFor = (employeeNo: string) => {
    const key = employeeNo.trim().toLowerCase()
    if (!key || key === currentUser.employeeNo.trim().toLowerCase()) {
      return Promise.resolve(null)
    }
    const existing = recordsByEmployeeNo.get(key)
    if (existing) return existing
    const pending = fetchEmployeeRecordFast(employeeNo).catch(() => null)
    recordsByEmployeeNo.set(key, pending)
    return pending
  }

  return Promise.all(
    rows.map(async (row) => {
      const hasDepartment = Boolean(
        text(row, [...GATE_PASS_DEPARTMENT_NAME_FIELDS, ...GATE_PASS_DEPARTMENT_CODE_FIELDS]),
      )
      const hasSector = Boolean(
        text(row, [...GATE_PASS_SECTOR_NAME_FIELDS, ...GATE_PASS_SECTOR_CODE_FIELDS]),
      )
      const employeeNo = text(row, GATE_PASS_EMPLOYEE_NO_FIELDS)
      const employeeRecord =
        hasDepartment && hasSector ? null : await recordFor(employeeNo)
      return enrichGatePassRowDimensions(row, employeeRecord, currentUser)
    }),
  )
}

async function mappedModuleRows(
  module: SupportedFrontendModule,
  authUser: AuthUser,
  options: { gatePassSource?: ReturnType<typeof gatePassSourceFromQuery>; summaryOnly?: boolean } = {},
) {
  const spec = findFrontendModuleSpec(module)
  if (!spec) throw portalError(`${module} is not implemented in the Business Central codeunit`, 501)
  const rows = await listPortalModuleRows(spec, authUser, {
    gatePassSource: options.gatePassSource,
  })
  if (module === 'salaryAdvance') {
    const salaryBase =
      authUser.monthlySalaryBase && authUser.monthlySalaryBase > 0
        ? authUser.monthlySalaryBase
        : await fetchEmployeeSalaryBaseFast(authUser.employeeNo, {
            customerNo: authUser.imprestNo || authUser.accountNumber,
          })
    return mapInBatches(rows, 6, async (row) => {
      const no = text(row, ['No', 'DocumentNo', 'Document_No', 'ApplicationNo'])
      const rawLines = no
        ? await listPortalModuleLines(spec, row, no).catch(() => [] as ODataRecord[])
        : []
      const customerNo =
        text(row, ['CustomerNo', 'Customer_No']) ||
        authUser.imprestNo ||
        authUser.accountNumber ||
        ''
      const enriched = await enrichSalaryAdvanceLines(row, rawLines, {
        employeeNo:
          text(row, ['StaffID', 'Staff_ID', 'StaffNo', 'Staff_No', 'EmployeeNo', 'Employee_No']) ||
          authUser.employeeNo,
        customerNo,
        docNo: no,
        monthlySalaryBase: salaryBase,
        fast: true,
        skipSoap: true,
      })
      const mapped = mapRequest(enriched.header, module as PortalModuleKey)
      const amount = salaryAdvanceLinesTotal(enriched.lines, enriched.header)
      return {
        ...mapped,
        ...(amount > 0 ? { amount } : {}),
        payload: {
          ...enriched.header,
          ...(enriched.salaryBase > 0
            ? { monthlySalaryBase: enriched.salaryBase }
            : {}),
          lines: enriched.lines,
        },
      }
    })
  }
  if (module === 'training') {
    const enrichedRows = await mapInBatches(rows, 6, async (row) => {
      const no = text(row, ['ApplicationNo', 'Application_No', 'No'])
      const assessment = no
        ? await fetchTrainingAssessment(no).catch(() => null)
        : null
      return enrichTrainingRow(row, assessment, authUser)
    })
    return enrichedRows.map((row) => {
      const mapped = mapRequest(row, module as PortalModuleKey)
      return {
        ...mapped,
        title:
          text(row, ['trainingNeed', 'CourseTitle', 'Course_Title', 'Description']) ||
          mapped.title,
        status: resolveModuleRequestStatus(row, module as PortalModuleKey),
      }
    })
  }
  if (isFinanceDetailModule(module)) {
    const mappedRows = await mapInBatches(rows, 6, async (row) => {
        const enriched = await enrichFinanceHeaderFromEmployee(
          module as PortalModuleKey,
          row,
          authUser,
        )
        const mapped = mapRequest(enriched, module as PortalModuleKey)
        let status = resolveModuleRequestStatus(row, module as PortalModuleKey)
        // BC turns some rejected Finance headers into Cancelled. Only fetch
        // approval history for those ambiguous rows so large requester lists
        // stay fast while genuine requester cancellations remain Cancelled.
        if (!options.summaryOnly && status === 'Cancelled' && mapped.requestNo) {
          const approvalEntries = await fetchPortalApprovalEntries(
            spec,
            mapped.requestNo,
            row,
          ).catch(() => [] as ODataRecord[])
          status = resolveModuleRequestStatus(
            row,
            module as PortalModuleKey,
            approvalEntries,
          )
        }
        return {
          ...mapped,
          status,
        }
      })
    return mappedRows.filter((row) => true)
  }

  if (
    module === 'storeRequisition' ||
    module === 'purchaseRequisition' ||
    module === 'transferOrder'
  ) {
    if (options.summaryOnly) {
      return rows.map((row) => {
        const mapped = mapRequest(row, module as PortalModuleKey)
        const summary = facilityListSummary(module, row, [])
        return {
          ...mapped,
          ...(summary.amount !== undefined ? { amount: summary.amount } : {}),
          status: resolveModuleRequestStatus(row, module as PortalModuleKey),
          payload: { ...row, ...summary },
        }
      })
    }
    return mapInBatches(rows, 6, async (row) => {
      const mapped = mapRequest(row, module as PortalModuleKey)
      const rawLines = mapped.requestNo
        ? await listPortalModuleLines(spec, row, mapped.requestNo).catch(
            () => [] as ODataRecord[],
          )
        : []
      const summary = facilityListSummary(
        module,
        row,
        Array.isArray(rawLines) ? rawLines : [],
      )
      return {
        ...mapped,
        ...(summary.amount !== undefined ? { amount: summary.amount } : {}),
        status: resolveModuleRequestStatus(row, module as PortalModuleKey),
        payload: { ...row, ...summary },
      }
    })
  }

  const displayRows =
    module === 'gatePass'
      ? await enrichGatePassRowsWithReturns(
          await enrichGatePassRowsWithEmployeeDimensions(rows, authUser),
        )
      : rows
  return displayRows
    .map((row) => {
      const mapped = mapRequest(row, module as PortalModuleKey)
      const summary = facilityListSummary(module, row)
      return {
        ...mapped,
        ...(summary.amount !== undefined ? { amount: summary.amount } : {}),
        status: resolveModuleRequestStatus(row, module as PortalModuleKey),
        payload:
          Object.keys(summary).length > 0
            ? { ...row, ...summary }
            : mapped.payload,
      }
    })
    .filter((row) => (module === 'gatePass' ? Boolean(row.requestNo) : true))
}

interface LeaveLookupHints {
  employeeNo?: string
  userId?: string
}


async function fetchLeaveApplication(
  no: string,
  hints: LeaveLookupHints = {},
  approvalEntry?: ODataRecord,
) {
  const candidates = leaveDocumentNoCandidates(no)
  const keys = ['ApplicationCode', 'Application_Code', 'No', 'ApplicationNo']

  const query = async (filter: string) => {
    const rows = (await fetchOData('QyHRLeaveApplications', {
      $filter: filter,
      $top: 1,
    })) as ODataRecord[] | null
    return Array.isArray(rows) && rows.length > 0 ? rows[0]! : null
  }

  for (const candidate of candidates) {
    for (const key of keys) {
      const row = await query(`${key} eq '${odataString(candidate)}'`)
      if (row) return row
    }
  }

  const recordId = approvalEntry
    ? text(approvalEntry, ['RecordIDtoApprove', 'Record_ID_to_Approve', 'RecordId', 'RecordID'])
    : ''
  if (recordId) {
    const numericId = Number(recordId)
    const recordFilters = Number.isFinite(numericId)
      ? [`RecordID eq ${numericId}`, `RecId eq ${numericId}`]
      : [`SystemId eq guid'${odataString(recordId)}'`]
    for (const filter of recordFilters) {
      const row = await query(filter).catch(() => null)
      if (row) return row
    }
  }

  const scopedFilters = [
    hints.employeeNo ? `EmployeeNo eq '${odataString(hints.employeeNo)}'` : '',
    hints.userId ? `UserID eq '${odataString(hints.userId)}'` : '',
  ].filter(Boolean)

  for (const candidate of candidates) {
    for (const key of keys) {
      for (const scope of scopedFilters) {
        const row = await query(`${key} eq '${odataString(candidate)}' and ${scope}`)
        if (row) return row
      }
    }
  }

  return null
}

async function fetchLeaveApprovalEntries(no: string) {
  for (const candidate of leaveDocumentNoCandidates(no)) {
    const withTable = (await fetchOData('QyApprovalEntry', {
      $filter: `DocumentNo eq '${odataString(candidate)}' and ${approvalTableFilter('leave')}`,
    }).catch(() => [])) as ODataRecord[] | null
    if (Array.isArray(withTable) && withTable.length > 0) return withTable

    const anyTable = (await fetchOData('QyApprovalEntry', {
      $filter: `DocumentNo eq '${odataString(candidate)}'`,
      $top: 20,
    }).catch(() => [])) as ODataRecord[] | null
    const leaveRows = filterLikelyLeaveApprovalEntries(Array.isArray(anyTable) ? anyTable : [])
    if (leaveRows.length > 0) return leaveRows
  }
  return []
}

function filterLikelyLeaveApprovalEntries(rows: ODataRecord[]) {
  const leaveTableIds = new Set(approvalTableIdsFor('leave'))
  return rows.filter((row) => {
    const tableId = Number(row.TableID ?? row.TableId ?? 0)
    if (leaveTableIds.has(tableId)) return true
    const documentType = text(row, ['DocumentType', 'Document_Type']).toLowerCase()
    return documentType.includes('leave')
  })
}

function resolveLeaveDocumentStatus(
  row: ODataRecord,
  approvalSteps: ReturnType<typeof mapApprovalSteps>,
  entry?: ODataRecord,
  approvalEntries: ODataRecord[] = entry ? [entry] : [],
) {
  const resolved = resolveLeaveStatus(row, approvalEntries)
  if (resolved !== 'Open' && resolved !== 'Draft') return resolved
  if (
    approvalSteps.some((step) =>
      ['Pending Approval', 'Submitted', 'Approved', 'Rejected'].includes(step.status),
    )
  ) {
    return 'Pending Approval'
  }
  return resolved
}

function leaveHintsFromApprovalEntry(entry?: ODataRecord): LeaveLookupHints {
  if (!entry) return {}
  return {
    employeeNo: text(entry, ['EmployeeNo', 'StaffNo']),
    userId: text(entry, ['SenderID', 'UserID']),
  }
}

export function leaveTypeDescriptionForDisplay(
  row: ODataRecord,
  resolvedDescription = '',
) {
  const explicit = text(row, [
    'LeaveTypeDescription',
    'Leave_Type_Description',
    'LeaveDescription',
  ])
  if (explicit) return explicit
  if (resolvedDescription.trim()) return resolvedDescription.trim()

  const raw = text(row, ['LeaveType', 'Leave_Type'])
  return raw && !/^\d+$/.test(raw) ? raw : ''
}

async function fetchLeaveTypeDescription(leaveTypeCode: string) {
  const code = leaveTypeCode.trim()
  if (!code) return ''
  const rows = (await fetchOData('QyHRLeaveType', {
    $filter: `Code eq '${odataString(code)}'`,
    $top: 1,
  }).catch(() => [])) as ODataRecord[] | null
  const row = Array.isArray(rows) ? rows[0] : undefined
  return row ? text(row, ['Description', 'Name']) : ''
}

function leavePayloadFromRow(
  row: ODataRecord,
  no: string,
  entry?: ODataRecord,
  resolvedLeaveTypeDescription = '',
) {
  const leaveTypeCode = text(row, ['LeaveTypeCode', 'Leave_Type_Code', 'LeaveType', 'Leave_Type'])
  return {
    ...row,
    sourceDocumentAvailable: true,
    ApplicationCode: text(row, ['ApplicationCode', 'Application_Code'], no),
    EmployeeNo: text(row, ['EmployeeNo', 'Employee_No']),
    LeaveType: text(row, ['LeaveType', 'Leave_Type']),
    LeaveTypeCode: leaveTypeCode,
    LeaveTypeDescription: leaveTypeDescriptionForDisplay(
      row,
      resolvedLeaveTypeDescription,
    ),
    DaysApplied: text(row, ['DaysApplied', 'Days_Applied']),
    StartDate: text(row, ['StartDate', 'Start_Date']),
    EndDate: text(row, ['EndDate', 'End_Date']),
    ReturnDate: text(row, ['ReturnDate', 'Return_Date']),
    ApplicationDate: text(row, ['ApplicationDate', 'Application_Date']),
    Reliever: text(row, ['Reliever', 'RelieverNo', 'Reliever_No']),
    RelieverName: text(row, ['RelieverName', 'Reliever_Name']),
    reason: text(row, ['Reasonforleave', 'Reason_for_leave', 'Reason', 'reason', 'Purpose', 'Description']),
    DateTimeSentforApproval: entry
      ? text(entry, ['DateTimeSentforApproval', 'Date_Time_Sent_for_Approval'])
      : text(row, ['DateTimeSentforApproval']),
    DueDate: entry ? text(entry, ['DueDate', 'Due_Date']) : text(row, ['DueDate']),
    LastDateTimeModified: entry
      ? text(entry, ['LastDateTimeModified', 'Last_Date_Time_Modified'])
      : text(row, ['LastDateTimeModified']),
    LastModifiedByUserID: entry
      ? text(entry, ['LastModifiedByUserID', 'Last_Modified_By_User_ID'])
      : text(row, ['LastModifiedByUserID']),
  }
}

function buildLeaveRequestDetail(
  row: ODataRecord,
  no: string,
  approvalSteps: unknown,
  attachments: unknown,
  entry?: ODataRecord,
  resolvedLeaveTypeDescription = '',
) {
  const mapped = mapRequest(row, 'leave')
  const steps = mapApprovalSteps(approvalSteps)
  const approvalEntryRows = Array.isArray(approvalSteps)
    ? (approvalSteps as ODataRecord[])
    : entry
      ? [entry]
      : []
  const resolvedStatus = resolveLeaveDocumentStatus(row, steps, entry, approvalEntryRows)
  return {
    ...mapped,
    status: resolvedStatus,
    payload: leavePayloadFromRow(row, no, entry, resolvedLeaveTypeDescription),
    approvalSteps: steps,
    attachments: mapAttachments(attachments),
  }
}

function buildLeaveApprovalFallback(
  requestId: string,
  no: string,
  entryRows: ODataRecord[],
  queueItem: ReturnType<typeof approvalQueueItem>,
) {
  const approvalSteps = mapApprovalSteps(entryRows)
  const entry = entryRows[0]!
  return {
    id: requestId,
    requestNo: no,
    requestType: 'leave' as const,
    title: queueItem.title || `Leave application ${no}`,
    status: queueItem.status,
    makerEmployeeNo: queueItem.makerEmployeeNo,
    makerName: queueItem.makerName,
    departmentCode: '',
    departmentName: '',
    responsibleCenter: '',
    amount: queueItem.amount,
    sourceDocument: { documentNo: no, erpEntity: 'Leave Requisition' },
    createdAt: queueItem.submittedAt,
    submittedAt: queueItem.submittedAt,
    approverEmployeeNo: queueItem.approverEmployeeNo,
    approverName: queueItem.approverEmployeeNo,
    auditTrail: [],
    approvalSteps,
    attachments: [],
    payload: {
      sourceDocumentAvailable: false,
      ApplicationCode: no,
      EmployeeNo: text(entry, ['EmployeeNo', 'StaffNo', 'SenderID']),
      reason: text(entry, ['Comment', 'Comments', 'Description']),
      documentType: text(entry, ['DocumentType', 'Document_Type']),
      senderId: text(entry, ['SenderID', 'UserID']),
      approverId: text(entry, ['ApproverID']),
      approvalEntryNo: text(entry, ['EntryNo', 'Entry_No']),
      sequenceNo: text(entry, ['SequenceNo', 'Sequence_No']),
      dueDate: text(entry, ['DueDate', 'Due_Date']),
      DateTimeSentforApproval: text(entry, ['DateTimeSentforApproval', 'Date_Time_Sent_for_Approval']),
      LastDateTimeModified: text(entry, ['LastDateTimeModified', 'Last_Date_Time_Modified']),
      LastModifiedByUserID: text(entry, ['LastModifiedByUserID', 'Last_Modified_By_User_ID']),
      lines: [],
    },
  }
}

async function resolveLeaveRequestDetail(
  requestId: string,
  authUser: AuthUser,
  options: { allowMissingSource?: boolean; approvalEntries?: ODataRecord[] } = {},
) {
  const { no } = parseRequestId(requestId)
  const approvalEntries =
    options.approvalEntries ?? (await fetchLeaveApprovalEntries(no))
  const entry = approvalEntries[0]
  const hints = leaveHintsFromApprovalEntry(entry)
  const row = await fetchLeaveApplication(no, hints, entry)
  const leaveTypeCode = row
    ? text(row, ['LeaveTypeCode', 'Leave_Type_Code', 'LeaveType', 'Leave_Type'])
    : ''
  const [approvers, attachments, leaveTypeDescription] = await Promise.all([
    approvalEntries.length
      ? enrichLeaveApprovalEntries(approvalEntries)
      : enrichLeaveApprovalEntries(await fetchLeaveApprovalEntries(no)),
    fetchDocumentAttachments(no, 50532).catch(() => [] as ODataRecord[]),
    fetchLeaveTypeDescription(leaveTypeCode),
  ])

  if (row) {
    const approvalEntryRows = approvers.length
      ? (approvers as ODataRecord[])
      : entry
        ? [entry]
        : []
    const detail = buildLeaveRequestDetail(
      row,
      no,
      approvers,
      attachments,
      entry,
      leaveTypeDescription,
    )
    const approvalStepsResolved = await resolveLeaveApprovalStepsAsync(row, approvalEntryRows, no, {
      employeeNo: text(row, ['EmployeeNo', 'Employee_No'], authUser.employeeNo),
      userID: authUser.userID,
      department: authUser.department,
    })
    return {
      ...detail,
      approvalSteps: approvalStepsResolved,
    }
  }

  if (options.allowMissingSource && approvalEntries.length) {
    return buildLeaveApprovalFallback(
      requestId,
      no,
      approvalEntries,
      approvalQueueItem(approvalEntries[0]!),
    )
  }

  return null
}

async function requestDetail(
  id: string,
  authUser: AuthUser,
  options: { allowMissingLeaveSource?: boolean; forApproval?: boolean; fast?: boolean } = {},
) {
  const { module, no } = parseRequestId(id)
  if (module === 'leave') {
    const detail = await resolveLeaveRequestDetail(id, authUser, {
      allowMissingSource: options.allowMissingLeaveSource ?? options.forApproval,
    })
    if (!detail) {
      throw portalError('Leave request not found', 404, 'REQUEST_NOT_FOUND')
    }
    return detail
  }
  const spec = findFrontendModuleSpec(module)
  if (!spec) throw portalError(`${module} is not supported`, 501)

  // ESS showHeader / approval viewDocument load by document number only (no owner filter).
  const sourceRow = await getPortalModuleDocument(spec, authUser, no, false)
  if (!sourceRow) throw portalError('Request not found', 404, 'REQUEST_NOT_FOUND')
  const row =
    module === 'gatePass'
      ? (await enrichGatePassRowsWithEmployeeDimensions([sourceRow], authUser))[0]!
      : sourceRow
  const attachmentDocNo = resolveAttachmentDocNo(spec, row, no)
  const gatePassBinding = module === 'gatePass' ? gatePassLineBinding(row, no) : null
  const [lines, approvers, attachments, maintenanceExtras] = await Promise.all([
    listPortalModuleLines(spec, row, no),
    fetchPortalApprovalEntries(spec, no, row),
    spec.headerTableId > 0
      ? fetchDocumentAttachments(attachmentDocNo, spec.headerTableId).catch(() => [] as ODataRecord[])
      : Promise.resolve([] as ODataRecord[]),
    module === 'maintenance' || module === 'fuelRequest'
      ? fetchOData('QyPortalFuelMaintExtra', {
          $filter: `RequisitionNo eq '${odataString(no)}'`,
          $top: 1,
        }).catch(() => [] as ODataRecord[])
      : Promise.resolve([] as ODataRecord[]),
  ])
  let headerForMapping: ODataRecord = row
  let mappedLines = mapModuleLines(module, row, Array.isArray(lines) ? lines : [])
  let enrichedSalaryBase = 0
  let payloadRow: ODataRecord = row
  if (module === 'workTickets') {
    const flights = (await fetchOData('QyWorkTicketFlight', {
      $filter: `TicketNo eq '${odataString(no)}'`,
      $top: 1,
    }).catch(() => [])) as ODataRecord[] | null
    payloadRow = {
      ...payloadRow,
      ...workTicketFlight(Array.isArray(flights) ? flights[0] : undefined),
    }
  }
  if (module === 'training') {
    try {
      const assessment = await fetchTrainingAssessment(no)
      payloadRow = enrichTrainingRow(payloadRow, assessment, authUser)
    } catch {
      // A legacy training header must remain readable even before the companion
      // assessment web service is installed.
      payloadRow = enrichTrainingRow(payloadRow, null, authUser)
    }
  }
  if (
    (module === 'maintenance' || module === 'fuelRequest') &&
    Array.isArray(maintenanceExtras) &&
    maintenanceExtras[0]
  ) {
    payloadRow = { ...payloadRow, ...maintenanceExtras[0] }
  }
  if (module === 'maintenance') {
    payloadRow = {
      ...payloadRow,
      maintenanceRequestTypeLabel: maintenanceRequestTypeLabel(payloadRow),
    }
  }
  if (module === 'assetTransfer') {
    const enrichedTransfer = await enrichAssetTransferDetail(
      payloadRow,
      mappedLines as Array<Record<string, unknown>>,
    )
    payloadRow = enrichedTransfer.payloadRow
    mappedLines = enrichedTransfer.lines
  }
  if (module === 'gatePass' && gatePassSourceFromRow(row) === 'storeIssue') {
    mappedLines = await enrichGatePassStoreIssueLines(mappedLines as Array<Record<string, unknown>>)
  }
  if (isFinanceDetailModule(module)) {
    let financeRow = row
    if (module === 'imprest') {
      financeRow = await enrichImprestRemainingSettlement(row)
    } else if (module === 'imprestSurrender') {
      financeRow = await enrichImprestSurrenderFromSourceImprest(
        row,
        Array.isArray(lines) ? (lines as Record<string, unknown>[]) : [],
      )
    }
    headerForMapping = await enrichFinanceHeaderFromEmployee(
      module as PortalModuleKey,
      financeRow,
      authUser,
      mappedLines,
      Array.isArray(lines) ? (lines as Record<string, unknown>[]) : [],
    )
    payloadRow = headerForMapping
    // Inactive until 'pettyCashReplenishment' is added to FINANCE_DETAIL_MODULES
    // (the suite copy already has it; this root copy does not yet).
    if ((module as string) === 'pettyCashReplenishment') {
      const departmentLimit = await getPortalPettyCashDepartmentLimit(authUser)
      payloadRow = {
        ...payloadRow,
        PettyCashDepartmentLimit: departmentLimit.limit,
        PettyCashLimitConfigured: departmentLimit.configured,
        PettyCashLimitDepartment: departmentLimit.departmentName,
      }
    }
  }
  if (module === 'salaryAdvance') {
    const rawStaffNo = text(row, ['StaffID', 'Staff_ID', 'StaffNo', 'Staff_No', 'EmployeeNo', 'Employee_No'])
    const staffNo = rawStaffNo || (options.forApproval ? '' : authUser.employeeNo)
    const isSelf =
      Boolean(staffNo) &&
      staffNo.trim().toUpperCase() === String(authUser.employeeNo ?? '').trim().toUpperCase()
    const customerNo =
      text(row, ['CustomerNo', 'Customer_No', 'AccountNo', 'Account_No']) ||
      (isSelf ? authUser.imprestNo || authUser.accountNumber || '' : '')

    // Look up the requester's HR-Employee card so approvers see full identity & org info
    // (not just a raw User ID like SEMIRA.ALI).
    let requesterEmp: ODataRecord | null = null
    if (staffNo) {
      const empRows = (await fetchOData('QyHREmployee', {
        $filter: `No eq '${odataString(staffNo)}'`,
        $top: 1,
      }).catch(() => [])) as ODataRecord[] | null
      requesterEmp = Array.isArray(empRows) && empRows.length > 0 ? empRows[0]! : null
    }
    if (!requesterEmp && customerNo) {
      const byCust = (await fetchOData('QyHREmployee', {
        $filter: `CustomerNo eq '${odataString(customerNo)}'`,
        $top: 1,
      }).catch(() => [])) as ODataRecord[] | null
      requesterEmp = Array.isArray(byCust) && byCust.length > 0 ? byCust[0]! : null
    }
    const resolvedStaffNo =
      staffNo || (requesterEmp ? text(requesterEmp, ['No', 'EmployeeNo', 'Employee_No']) : '')
    const rawLines = Array.isArray(lines) ? lines : []
    const enriched = await enrichSalaryAdvanceLines(row, rawLines, {
      employeeNo: resolvedStaffNo,
      customerNo,
      docNo: no,
      monthlySalaryBase: isSelf ? authUser.monthlySalaryBase : undefined,
      fast: true,
      skipSoap: true,
    })
    headerForMapping = enriched.header
    mappedLines = enriched.lines
    enrichedSalaryBase = enriched.salaryBase

    if (requesterEmp) {
      const empName =
        text(requesterEmp, ['FullName', 'Full_Name']) ||
        employeeDisplayName(requesterEmp) ||
        resolvedStaffNo
      const empOrg = await resolveEmployeeOrgDisplayFields(requesterEmp, {
        departmentName: text(requesterEmp, ['DepartmentName', 'Department_Name', 'GlobalDimension2Name']),
        branchCode: text(requesterEmp, ['GlobalDimension3Code']),
        branchName: text(requesterEmp, ['Branch_Name', 'BranchName', 'GlobalDimension3Name']),
        placeOfDuty: text(requesterEmp, ['PlaceOfDuty', 'Place_Of_Duty']),
        responsibleCenter: text(requesterEmp, ['ResponsibilityCenter', 'Responsibility_Center']),
      }).catch(() => ({
        departmentCode: text(requesterEmp!, ['GlobalDimension2Code', 'GlobalDimension1Code']),
        departmentName: text(requesterEmp!, ['DepartmentName', 'GlobalDimension2Name']),
        district: text(requesterEmp!, ['District']),
        branchCode: text(requesterEmp!, ['GlobalDimension3Code']),
        branchName: text(requesterEmp!, ['Branch_Name', 'BranchName']),
        division: text(requesterEmp!, ['DivisionName', 'Division']),
      }))
      const jobTitle = text(requesterEmp, ['JobTitle', 'Job_Title', 'CurrentJobTitle'])
      const jobGrade = text(requesterEmp, ['JobGrade', 'Job_Group', 'Job_Grade'])
      const deptName =
        empOrg.departmentName ||
        empOrg.district ||
        text(requesterEmp, ['DepartmentName', 'GlobalDimension2Name', 'GlobalDimension2Code'])
      const respCenter = text(requesterEmp, ['ResponsibilityCenter', 'Responsibility_Center'])
      const branchName =
        empOrg.branchName || text(requesterEmp, ['Branch_Name', 'BranchName', 'GlobalDimension3Name', 'GlobalDimension3Code'])
      const divisionName =
        text(requesterEmp, ['DivisionName', 'Division_Name', 'Division']) || ''
      const email = text(requesterEmp, ['EMail', 'E_Mail', 'Email'])
      const phone = text(requesterEmp, ['CellPhoneNumber', 'WorkPhoneNumber', 'PhoneNo'])
      const placeOfDuty = text(requesterEmp, ['PlaceOfDuty', 'Place_Of_Duty'])

      headerForMapping = {
        ...headerForMapping,
        StaffID: resolvedStaffNo,
        EmployeeNo: resolvedStaffNo,
        EmployeeName: empName,
        DepartmentName: deptName,
        ResponsibilityCenter: respCenter,
      }
      payloadRow = {
        ...payloadRow,
        StaffID: resolvedStaffNo,
        EmployeeNo: resolvedStaffNo,
        EmployeeName: empName,
        EmployeeUserID: text(requesterEmp, ['UserID', 'User_ID']),
        JobTitle: jobTitle,
        JobGrade: jobGrade,
        DepartmentName: deptName,
        DepartmentCode: empOrg.departmentCode || text(requesterEmp, ['GlobalDimension2Code', 'GlobalDimension1Code']),
        DivisionName: divisionName,
        BranchName: branchName,
        District: empOrg.district || text(requesterEmp, ['District']),
        ResponsibilityCenter: respCenter,
        PlaceOfDuty: placeOfDuty,
        Email: email,
        PhoneNumber: phone,
        CustomerNo: customerNo || text(requesterEmp, ['CustomerNo', 'Customer_No']),
      }
    } else if (resolvedStaffNo) {
      payloadRow = { ...payloadRow, StaffID: resolvedStaffNo, EmployeeNo: resolvedStaffNo }
    }
    const firstLine = (Array.isArray(mappedLines) ? mappedLines[0] : null) as ODataRecord | null
    const pct = firstLine
      ? number(firstLine, ['PercentageofSalary', 'PercentageOfSalary', 'Percentage_of_Salary'])
      : 0
    if (pct > 0) payloadRow = { ...payloadRow, PercentageOfSalary: pct }
    if (enriched.salaryBase > 0) {
      payloadRow = { ...payloadRow, monthlySalaryBase: enriched.salaryBase }
    }
  }
  const mapped = mapRequest(headerForMapping, module as PortalModuleKey)
  const resolvedStatus = resolveModuleRequestStatus(headerForMapping, module as PortalModuleKey, approvers)
  const approvalSteps = await resolveRequestApprovalSteps(
    approvers,
    row,
    resolvedStatus,
    no,
    spec.headerTableId,
  )
  const rejectionReason =
    approvalSteps.find((step) => /reject|declin/i.test(String(step.status ?? '')))?.note?.trim() ||
    (resolvedStatus === 'Rejected'
      ? [...approvalSteps]
          .reverse()
          .map((step) => String(step.note ?? '').trim())
          .find((note) => note.length >= 3) ||
        text(headerForMapping, ['Comment', 'Comments', 'RejectionReason', 'Rejection_Reason'])
      : '') ||
    ''
  const salaryAdvanceAmount =
    module === 'salaryAdvance' ? salaryAdvanceLinesTotal(mappedLines as ODataRecord[], headerForMapping) : 0
  const displayAmount =
    module === 'salaryAdvance'
      ? salaryAdvanceAmount > 0
        ? salaryAdvanceAmount
        : mapped.amount
      : salaryAdvanceAmount
  const rawTransportRequestType =
    module === 'transport'
      ? text(payloadRow, ['RequestType', 'Request_Type', 'VehicleType', 'Vehicle_Type'])
      : ''
  const storeRequestOwnedByCurrentUser =
    module === 'storeRequisition' &&
    (mapped.makerEmployeeNo.trim().toLowerCase() === authUser.employeeNo.trim().toLowerCase() ||
      text(payloadRow, ['UserID', 'RequesterID']).trim().toLowerCase() ===
        authUser.userID.trim().toLowerCase())
  const storeRequesterName = storeRequestOwnedByCurrentUser
    ? authUser.displayName || authUser.name || mapped.makerName
    : ''
  return {
    ...mapped,
    ...(storeRequesterName ? { makerName: storeRequesterName } : {}),
    status: resolvedStatus,
    ...(displayAmount > 0 ? { amount: displayAmount } : {}),
    ...(module === 'salaryAdvance' && text(payloadRow, ['EmployeeName'])
      ? {
          makerName: text(payloadRow, ['EmployeeName']),
          makerEmployeeNo: text(payloadRow, ['EmployeeNo', 'StaffID']) || mapped.makerEmployeeNo,
          departmentName: text(payloadRow, ['DepartmentName']) || mapped.departmentName,
          responsibleCenter: text(payloadRow, ['ResponsibilityCenter']) || mapped.responsibleCenter,
        }
      : {}),
    payload: {
      ...payloadRow,
      ...(module === 'salaryAdvance' && enrichedSalaryBase > 0
        ? { monthlySalaryBase: enrichedSalaryBase }
        : {}),
      ...(module === 'gatePass' && gatePassBinding
        ? {
            gatePassSource: gatePassBinding.source,
            gatePassSourceLabel: GATE_PASS_SOURCE_SPECS[gatePassBinding.source].label,
            gatePassLinkTo: GATE_PASS_SOURCE_SPECS[gatePassBinding.source].linkTo,
          }
        : {}),
      ...(rejectionReason ? { RejectionReason: rejectionReason, rejectionReason } : {}),
      ...(module === 'transport' && rawTransportRequestType !== ''
        ? {
            transportRequestType: rawTransportRequestType,
            transportRequestTypeLabel: transportRequestTypeLabel(rawTransportRequestType),
          }
        : {}),
      ...(storeRequesterName
        ? {
            RequesterName: storeRequesterName,
            RequesterJobTitle: authUser.jobTitle,
            RequesterBranch: authUser.branchName || authUser.branchCode,
            RequesterPlaceOfDuty: authUser.placeOfDuty,
          }
        : {}),
      lines: mappedLines,
    },
    approvalSteps,
    attachments: mapAttachments(attachments),
  }
}

async function resolveRequestApprovalSteps(
  approvers: ODataRecord[],
  row: ODataRecord,
  mappedStatus: string,
  documentNo = '',
  tableId = 0,
) {
  if (
    mappedStatus !== 'Pending Approval' &&
    mappedStatus !== 'Approved' &&
    mappedStatus !== 'Rejected'
  ) {
    return []
  }
  // Sequential clamp: a later step (e.g. ADMIN auto-approving its own future
  // step) must not show "Approved" while an earlier step is still pending.
  const steps = mapApprovalStepsWithSequence(approvers)
  const resolved =
    steps.length > 0 ? steps : fallbackApprovalStepsFromHeader(row, mappedStatus)
  const docNo =
    documentNo ||
    text(row, ['No', 'ApplicationNo', 'Application_No', 'DocumentNo', 'Document_No'])
  const withComments = await enrichApprovalStepsWithCommentLines(
    resolved,
    docNo,
    tableId > 0 ? tableId : undefined,
  )
  return enrichMappedApprovalSteps(withComments)
}

export { mapApprovalSteps } from './leaveApprovalSteps.js'

function mapAttachments(value: unknown) {
  const rows = Array.isArray(value) ? (value as ODataRecord[]) : []
  return rows.map((row, index) => {
    const baseName = text(row, ['FileName', 'File_Name', 'Name'], `attachment-${index + 1}`)
    const extension = text(row, ['FileExtension', 'File_Extension', 'Extension'])
    const fileName =
      extension && !baseName.toLowerCase().endsWith(`.${extension.toLowerCase()}`)
        ? `${baseName}.${extension}`
        : baseName
    return {
      id: text(row, ['ID', 'Id', 'AttachmentID', 'Attachment_ID', 'EntryNo', 'Entry_No'], String(index + 1)),
      fileName,
      fileType: text(row, ['MimeType', 'ContentType', 'FileType', 'File_Type'], 'application/octet-stream'),
      size: number(row, ['FileSize', 'Size']),
      description: text(row, ['Description', 'DocumentDescription', 'Document_Description'], baseName),
      progress: 100,
      uploadedAt: text(row, ['CreatedAt', 'AttachedDate', 'Date']),
    }
  })
}

async function fetchDocumentAttachmentsForTable(docNo: string, tableId: number): Promise<ODataRecord[]> {
  const escapedDocNo = odataString(docNo)
  const filters = [
    `No eq '${escapedDocNo}' and TableID eq ${tableId}`,
    `No eq '${escapedDocNo}' and Table_ID eq ${tableId}`,
    `No_ eq '${escapedDocNo}' and Table_ID eq ${tableId}`,
    `No_ eq '${escapedDocNo}' and TableID eq ${tableId}`,
  ]
  for (const filter of filters) {
    try {
      const rows = (await fetchOData('QyDocumentAttachments', { $filter: filter })) as ODataRecord[] | null
      if (Array.isArray(rows) && rows.length > 0) return rows
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error)
      if (!/could not find a property/i.test(msg)) {
        console.warn(`[attachments] QyDocumentAttachments filter "${filter}" failed:`, msg)
      }
    }
  }
  for (const noField of ['No', 'No_']) {
    try {
      const loose = (await fetchOData('QyDocumentAttachments', {
        $filter: `${noField} eq '${escapedDocNo}'`,
      })) as ODataRecord[] | null
      if (Array.isArray(loose) && loose.length > 0) {
        const matched = loose.filter((row) => {
          const id = Number(row.TableID ?? row.Table_ID ?? 0)
          return id === tableId
        })
        if (matched.length > 0) return matched
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error)
      if (!/could not find a property/i.test(msg)) {
        console.warn(`[attachments] QyDocumentAttachments loose ${noField} failed:`, msg)
      }
    }
  }
  return []
}

async function fetchDocumentAttachments(docNo: string, tableId: number) {
  const primary = await fetchDocumentAttachmentsForTable(docNo, tableId)
  if (primary.length > 0) return primary
  // Medical Claims share doc series/UI with Staff Claims (50885) but table 51011 also exists in BC.
  if (tableId === 50885) {
    const medical = await fetchDocumentAttachmentsForTable(docNo, 51011)
    if (medical.length > 0) return medical
  }
  return []
}

async function requestDetailWithAttachments(
  requestId: string,
  authUser: AuthUser,
  options: { allowMissingLeaveSource?: boolean; forApproval?: boolean } = {},
) {
  let detail = await requestDetail(requestId, authUser, options)
  if (detail.attachments.length === 0) {
    await new Promise((resolve) => setTimeout(resolve, 400))
    detail = await requestDetail(requestId, authUser, options)
  }
  return detail
}

function attendanceClockValue(row: ODataRecord, keys: string[]) {
  const raw = text(row, keys)
  if (!raw) return ''
  const normalized = raw.replace(/\.\d+$/, '')
  const parts = normalized.split(':').map((part) => Number(part))
  if (parts.length >= 2 && parts.every((part) => Number.isFinite(part) && part === 0)) return ''
  const isoMatch = /^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2}(?::\d{2})?)/.exec(normalized)
  if (isoMatch) return isoMatch[2]
  return raw
}

function employeeDisplayName(row: ODataRecord) {
  return [
    text(row, ['FirstName', 'First_Name']),
    text(row, ['MiddleName', 'Middle_Name']),
    text(row, ['LastName', 'Last_Name']),
  ].filter(Boolean).join(' ')
}

async function fetchHodDepartmentCodes(authUser: AuthUser): Promise<string[]> {
  const codes = new Set<string>()
  const add = (value: unknown) => {
    const trimmed = String(value ?? '').trim()
    if (trimmed) codes.add(trimmed)
  }
  add(authUser.department)
  add(authUser.district)
  add(authUser.responsibleCenter)
  for (const dept of authUser.permissionDepartments ?? []) add(dept)

  if (authUser.employeeNo) {
    const dimFilters = [
      `Staff_No eq '${odataString(authUser.employeeNo)}'`,
      `StaffNo eq '${odataString(authUser.employeeNo)}'`,
    ]
    const dimResults = await Promise.all(
      dimFilters.map((filter) =>
        fetchOData('QyDimensionValues', { $filter: filter, $top: 50 }).catch(() => [] as ODataRecord[]),
      ),
    )
    for (const rows of dimResults) {
      for (const row of Array.isArray(rows) ? rows : []) {
        add(text(row, ['Code']))
      }
    }
  }
  return [...codes]
}

async function fetchHodDepartmentStaff(authUser: AuthUser) {
  const codes = await fetchHodDepartmentCodes(authUser)
  const nameCandidates = [
    ...new Set(
      [authUser.departmentName, authUser.district]
        .map((v) => String(v ?? '').trim())
        .filter(Boolean),
    ),
  ]
  if (codes.length === 0 && nameCandidates.length === 0) return [] as ODataRecord[]

  const selfFilter = `No ne '${odataString(authUser.employeeNo)}' and Status ne 'InActive'`
  const dimFields = [
    'GlobalDimension2Code',
    'GlobalDimension1Code',
    'GlobalDimension3Code',
    'DepartmentCode',
    'Division',
    'District',
    'ResponsibilityCenter',
  ]
  const filters: string[] = []
  for (const code of codes) {
    const escaped = odataString(code)
    const orFields = dimFields.map((field) => `${field} eq '${escaped}'`).join(' or ')
    filters.push(`${selfFilter} and (${orFields})`)
  }

  const merged = new Map<string, ODataRecord>()
  const results = await Promise.all(
    filters.map((filter) =>
      fetchOData('QyHREmployee', { $filter: filter }).catch(() => [] as ODataRecord[]),
    ),
  )
  for (const rows of results) {
    for (const row of Array.isArray(rows) ? rows : []) {
      const no = text(row, ['No', 'EmployeeNo', 'Employee_No'])
      if (no && no !== authUser.employeeNo) merged.set(no, row)
    }
  }

  // Fallback: match by DepartmentName / GlobalDimension2Name / DistrictName or Supervisor/HOD User ID
  // when org codes on the employee cards differ or are blank.
  if (merged.size === 0 && nameCandidates.length > 0) {
    const allEmployees = (await fetchOData('QyHREmployee', {
      $filter: selfFilter,
      $top: 1000,
    }).catch(() => [])) as ODataRecord[]
    const normalizedNames = new Set(nameCandidates.map((n) => n.toLowerCase()))
    const normalizedCodes = new Set(codes.map((c) => c.toLowerCase()))
    for (const row of Array.isArray(allEmployees) ? allEmployees : []) {
      const no = text(row, ['No', 'EmployeeNo', 'Employee_No'])
      if (!no || no === authUser.employeeNo) continue
      const empCodes = [
        text(row, ['GlobalDimension2Code']),
        text(row, ['GlobalDimension1Code']),
        text(row, ['GlobalDimension3Code']),
        text(row, ['DepartmentCode']),
        text(row, ['Division']),
        text(row, ['District']),
        text(row, ['ResponsibilityCenter']),
      ].map((v) => v.trim().toLowerCase())
      const empNames = [
        text(row, ['DepartmentName', 'Department_Name']),
        text(row, ['GlobalDimension2Name']),
        text(row, ['DistrictName']),
        text(row, ['DivisionName']),
      ].map((v) => v.trim().toLowerCase())
      if (
        empCodes.some((c) => c && normalizedCodes.has(c)) ||
        empNames.some((n) => n && normalizedNames.has(n))
      ) {
        merged.set(no, row)
      }
    }
  }

  return [...merged.values()]
}

function stripDomainForMatch(value: string) {
  const upper = value.trim().toUpperCase()
  const idx = upper.lastIndexOf('\\')
  return idx >= 0 ? upper.slice(idx + 1) : upper
}

function allowHodDepartmentFallback(): boolean {
  return String(process.env.ALLOW_HOD_DEPT_FALLBACK ?? '').trim().toLowerCase() === 'true'
}

async function fetchHodAssignedStaff(authUser: AuthUser): Promise<ODataRecord[]> {
  const hodIds = await approverIdCandidates(authUser)
  if (hodIds.length === 0) return []
  const merged = new Map<string, ODataRecord>()
  const hodFilter = hodIds.map((id) => `HODUserID eq '${odataString(id)}'`).join(' or ')
  try {
    const rows = (await fetchOData('QyHREmployee', {
      $filter: `Status ne 'InActive' and (${hodFilter})`,
      $top: 200,
    })) as ODataRecord[] | null
    for (const row of Array.isArray(rows) ? rows : []) {
      const no = text(row, ['No', 'EmployeeNo', 'Employee_No'])
      if (no && no !== authUser.employeeNo) merged.set(no, row)
    }
  } catch (error) {
    console.warn(
      `[team-filter] QyHREmployee HODUserID filter failed:`,
      error instanceof Error ? error.message : String(error),
    )
  }
  return [...merged.values()]
}

async function fetchHodTeamOrDepartmentStaff(authUser: AuthUser): Promise<ODataRecord[]> {
  const assigned = await fetchHodAssignedStaff(authUser)
  if (assigned.length > 0) return assigned
  if (allowHodDepartmentFallback()) return fetchHodDepartmentStaff(authUser)
  console.warn(
    `[team-filter] HOD user=${authUser.employeeNo} userID=${authUser.userID} has 0 employees with HODUserID assigned (department sweep disabled).`,
  )
  return []
}

async function fetchSupervisorDirectReportStaff(authUser: AuthUser): Promise<ODataRecord[]> {
  const merged = new Map<string, ODataRecord>()

  // Priority 1 (exact BC Active Staff filter): HR-Employee."Supervisor No." = current employeeNo.
  if (authUser.employeeNo.trim()) {
    try {
      const bySupervisorNo = (await fetchOData('QyHREmployee', {
        $filter: `Status ne 'InActive' and SupervisorNo eq '${odataString(authUser.employeeNo.trim())}'`,
        $top: 200,
      })) as ODataRecord[] | null
      for (const row of Array.isArray(bySupervisorNo) ? bySupervisorNo : []) {
        const no = text(row, ['No', 'EmployeeNo', 'Employee_No'])
        if (no && no !== authUser.employeeNo) merged.set(no, row)
      }
      if (merged.size > 0) {
        console.info(
          `[team-filter] user=${authUser.employeeNo} source=SupervisorNo count=${merged.size}`,
        )
        return [...merged.values()]
      }
    } catch (error) {
      console.warn(
        `[team-filter] QyHREmployee SupervisorNo filter failed for "${authUser.employeeNo}" (is AL 1.0.5.743 published?):`,
        error instanceof Error ? error.message : String(error),
      )
    }
  }

  const supervisorIds = await approverIdCandidates(authUser)
  if (supervisorIds.length === 0) return []

  // Priority 2: HR-Employee."Supervisor User ID" = current user's ID/candidates (single OR query).
  const supervisorFilter = supervisorIds
    .map((id) => `SupervisorUserID eq '${odataString(id)}'`)
    .join(' or ')
  try {
    const empCardReports = (await fetchOData('QyHREmployee', {
      $filter: `Status ne 'InActive' and (${supervisorFilter})`,
      $top: 200,
    })) as ODataRecord[] | null
    for (const row of Array.isArray(empCardReports) ? empCardReports : []) {
      const no = text(row, ['No', 'EmployeeNo', 'Employee_No'])
      if (no && no !== authUser.employeeNo) merged.set(no, row)
    }
  } catch (error) {
    console.warn(
      `[team-filter] QyHREmployee SupervisorUserID filter failed:`,
      error instanceof Error ? error.message : String(error),
    )
  }
  if (merged.size > 0) {
    console.info(
      `[team-filter] user=${authUser.employeeNo} source=SupervisorUserID count=${merged.size}`,
    )
    return [...merged.values()]
  }

  // Priority 3 fallback: cached User Setup.ApproverID only when both HR-Employee supervisor fields are empty.
  const normalizedIds = new Set(supervisorIds.map(stripDomainForMatch).filter(Boolean))
  const allSetup = await fetchAllUserSetupCached()
  const setupRows = allSetup.filter((row) => {
    const approver = stripDomainForMatch(text(row, ['ApproverID', 'Approver_ID']))
    return Boolean(approver && normalizedIds.has(approver))
  })

  const empNos = new Set<string>()
  const userIds = new Set<string>()
  for (const row of Array.isArray(setupRows) ? setupRows : []) {
    const empNo = text(row, ['EmployeeNo', 'Employee_No']).trim()
    const userId = text(row, ['UserID', 'User_ID']).trim()
    if (empNo && empNo !== authUser.employeeNo) empNos.add(empNo)
    else if (userId && userId !== authUser.userID) userIds.add(userId)
  }

  const empList = [...empNos]
  for (let offset = 0; offset < empList.length; offset += 15) {
    const chunk = empList.slice(offset, offset + 15)
    const empFilter = chunk.map((no) => `No eq '${odataString(no)}'`).join(' or ')
    const rows = (await fetchOData('QyHREmployee', {
      $filter: `Status ne 'InActive' and (${empFilter})`,
      $top: 100,
    }).catch(() => [])) as ODataRecord[] | null
    for (const row of Array.isArray(rows) ? rows : []) {
      const no = text(row, ['No', 'EmployeeNo', 'Employee_No'])
      if (no && no !== authUser.employeeNo) merged.set(no, row)
    }
  }

  const userIdList = [...userIds]
  for (let offset = 0; offset < userIdList.length; offset += 15) {
    const chunk = userIdList.slice(offset, offset + 15)
    const userFilter = chunk.map((id) => `UserID eq '${odataString(id)}'`).join(' or ')
    const rows = (await fetchOData('QyHREmployee', {
      $filter: `Status ne 'InActive' and (${userFilter})`,
      $top: 100,
    }).catch(() => [])) as ODataRecord[] | null
    for (const row of Array.isArray(rows) ? rows : []) {
      const no = text(row, ['No', 'EmployeeNo', 'Employee_No'])
      if (no && no !== authUser.employeeNo) merged.set(no, row)
    }
  }

  if (merged.size > 0) {
    console.info(
      `[team-filter] user=${authUser.employeeNo} source=UserSetupApproverID count=${merged.size}`,
    )
  }
  return [...merged.values()]
}

async function resolveAuthorizedTeamMember(
  authUser: AuthUser,
  requestedEmployeeNo: string,
): Promise<{ employeeNo: string; record: ODataRecord | null }> {
  const target = requestedEmployeeNo.trim()
  if (!target || target.toUpperCase() === authUser.employeeNo.trim().toUpperCase()) {
    return { employeeNo: authUser.employeeNo, record: null }
  }
  const bankWide = Boolean(authUser.CEO || authUser.roles?.includes('hr'))
  if (bankWide) {
    const rows = (await fetchOData('QyHREmployee', {
      $filter: `No eq '${odataString(target)}' and Status ne 'InActive'`,
      $top: 1,
    }).catch(() => [])) as ODataRecord[]
    const rec = Array.isArray(rows) && rows.length > 0 ? rows[0]! : null
    if (!rec) throw portalError('Employee not found', 404)
    return { employeeNo: text(rec, ['No', 'EmployeeNo'], target), record: rec }
  }
  const isSupervisorOrHod = Boolean(
    authUser.HOD ||
    authUser.isSupervisor ||
    authUser.roles?.includes('hod') ||
    authUser.roles?.includes('lineManager'),
  )
  if (!isSupervisorOrHod) {
    throw portalError('You can only view your own records.', 403)
  }
  const team = await fetchSupervisorTeamStaff(authUser)
  const match = team.find(
    (emp) => text(emp, ['No', 'EmployeeNo', 'Employee_No']).trim().toUpperCase() === target.toUpperCase(),
  )
  if (!match) {
    throw portalError('You are not authorized to view records for this employee.', 403)
  }
  return { employeeNo: text(match, ['No', 'EmployeeNo', 'Employee_No'], target), record: match }
}

const TEAM_STAFF_CACHE_TTL_MS = 60_000
const teamStaffCache = new Map<string, { rows: ODataRecord[]; at: number }>()
const teamStaffInFlight = new Map<string, Promise<ODataRecord[]>>()

async function fetchSupervisorTeamStaff(authUser: AuthUser): Promise<ODataRecord[]> {
  const isHod = Boolean(authUser.HOD || authUser.roles?.includes('hod'))
  const cacheKey = `${authUser.employeeNo}|${authUser.userID}|${isHod ? '1' : '0'}`
  const cached = teamStaffCache.get(cacheKey)
  if (cached && Date.now() - cached.at < TEAM_STAFF_CACHE_TTL_MS) return cached.rows
  const existingInFlight = teamStaffInFlight.get(cacheKey)
  if (existingInFlight) return existingInFlight

  const task = (async () => {
    const [directReports, hodAssigned] = await Promise.all([
      fetchSupervisorDirectReportStaff(authUser),
      isHod ? fetchHodAssignedStaff(authUser) : Promise.resolve([] as ODataRecord[]),
    ])
    const merged = new Map<string, ODataRecord>()
    for (const row of [...directReports, ...hodAssigned]) {
      const no = text(row, ['No', 'EmployeeNo', 'Employee_No'])
      if (no && no !== authUser.employeeNo) merged.set(no, row)
    }
    // Never dump unrelated department employees unless explicitly opted in via ALLOW_HOD_DEPT_FALLBACK=true.
    if (merged.size === 0 && isHod && allowHodDepartmentFallback()) {
      const hodDeptStaff = await fetchHodDepartmentStaff(authUser)
      for (const row of hodDeptStaff) {
        const no = text(row, ['No', 'EmployeeNo', 'Employee_No'])
        if (no && no !== authUser.employeeNo) merged.set(no, row)
      }
    }
    const result = [...merged.values()]
    teamStaffCache.set(cacheKey, { rows: result, at: Date.now() })
    console.info(
      `[team-filter] user=${authUser.employeeNo} userID=${authUser.userID} isHod=${isHod} isSupervisor=${Boolean(authUser.isSupervisor)} direct=${directReports.length} hodAssigned=${hodAssigned.length} total=${result.length}`,
    )
    return result
  })().finally(() => {
    teamStaffInFlight.delete(cacheKey)
  })
  teamStaffInFlight.set(cacheKey, task)
  return task
}

async function fetchTodayAttendanceLedger(today: string, teamEmpNos: string[]): Promise<ODataRecord[]> {
  const isTodayRow = (row: ODataRecord) =>
    text(row, ['Date', 'AttendanceDate', 'PostingDate']).slice(0, 10) === today

  for (const filter of [`Date eq ${today}`, `Date eq '${today}'`]) {
    try {
      const rows = (await fetchOData('QyAttendanceLedger', {
        $filter: filter,
        $top: 1000,
      })) as ODataRecord[] | null
      // A successful OData response (even empty) means the filter syntax is valid;
      // do not waste another NTLM roundtrip on the incompatible date literal format.
      if (Array.isArray(rows)) {
        return rows.filter(isTodayRow)
      }
    } catch (error) {
      console.warn(
        `[attendance/team] QyAttendanceLedger bulk filter "${filter}" failed:`,
        error instanceof Error ? error.message : String(error),
      )
    }
  }

  // Fallback: query per team employee only when bulk date filtering throws.
  const collected: ODataRecord[] = []
  const uniqueEmpNos = [...new Set(teamEmpNos.map((no) => no.trim()).filter(Boolean))]
  if (uniqueEmpNos.length === 0) return collected
  for (let offset = 0; offset < uniqueEmpNos.length; offset += 10) {
    const chunk = uniqueEmpNos.slice(offset, offset + 10)
    const filter = chunk.map((no) => `StaffNo eq '${odataString(no)}'`).join(' or ')
    try {
      const rows = (await fetchOData('QyAttendanceLedger', {
        $filter: filter,
        $top: 500,
      })) as ODataRecord[] | null
      for (const row of Array.isArray(rows) ? rows : []) {
        if (isTodayRow(row)) collected.push(row)
      }
    } catch (error) {
      console.warn(
        '[attendance/team] QyAttendanceLedger team fallback failed:',
        error instanceof Error ? error.message : String(error),
      )
    }
  }
  return collected
}

async function activeLeaveForEmployee(employeeNo: string) {
  const today = new Date().toISOString().slice(0, 10)
  const rows = (await fetchOData('QyHRLeaveApplications', {
    $filter:
      `EmployeeNo eq '${odataString(employeeNo)}'` +
      ` and Status eq 'Posted'`,
  }).catch(() => [])) as ODataRecord[]
  for (const row of Array.isArray(rows) ? rows : []) {
    const endDate = text(row, ['End_Date', 'EndDate']).slice(0, 10)
    if (endDate && endDate > today) return row
  }
  return null
}

const attendanceMacCache = new Map<string, string>()

function attendanceMacCacheKey(employeeNo: string, date: string) {
  return `${employeeNo}:${date.slice(0, 10)}`
}

function rememberAttendanceMac(employeeNo: string, date: string, macAddress: string) {
  const mac = normalizeMacAddress(macAddress)
  if (!mac || !employeeNo || !date) return
  attendanceMacCache.set(attendanceMacCacheKey(employeeNo, date), mac)
}

function cachedAttendanceMac(employeeNo: string, date: string) {
  return attendanceMacCache.get(attendanceMacCacheKey(employeeNo, date)) ?? ''
}

function attendanceMacValue(row: ODataRecord) {
  const directMac = normalizeMacAddress(
    text(row, [
      'MacAddress',
      'MAC_Address',
      'MACAddress',
      'ComputerMAC',
      'PCMACAddress',
      'PC_MAC_Address',
      'Computer_MAC',
    ]),
  )
  if (directMac) return directMac

  for (const key of [
    'LocationCoordinates',
    'Location',
    'CheckinLocation',
    'CheckInLocation',
    'Check_In_Location',
    'SigninLocation',
    'SignInLocation',
    'Sign_In_Location',
    'CheckoutLocation',
    'CheckOutLocation',
    'SignoutLocation',
    'Coordinates',
  ]) {
    const mac = macFromAttendanceLocation(text(row, [key]))
    if (mac) return mac
  }
  return ''
}

async function employeeRegisteredMac(employeeNo: string) {
  const rows = (await fetchOData('QyHREmployee', {
    $filter: `No eq '${odataString(employeeNo)}'`,
    $top: 1,
  }).catch(() => [])) as ODataRecord[]
  const row = Array.isArray(rows) ? rows[0] : null
  if (!row) return ''
  return attendanceMacValue(row)
}

async function resolveAttendanceMacForAction(
  req: Request,
  authUser: AuthUser,
  body: Record<string, unknown> = {},
) {
  const clientIps = Array.isArray(body.clientIps)
    ? body.clientIps.map((value) => String(value))
    : []
  const deviceId = String(body.deviceId ?? '')
  const resolved = await resolveAttendanceMacAddress(req, {
    bodyMac: String(body.macAddress ?? ''),
    clientIps,
    employeeNo: authUser.employeeNo,
  })
  if (resolved) return resolved
  const fromDevice = persistedDeviceMac(deviceId)
  if (fromDevice) return fromDevice
  const fromEmployee = await employeeRegisteredMac(authUser.employeeNo)
  if (fromEmployee) return fromEmployee
  return resolveAttendanceIdentifier({ deviceId })
}

function attendanceMinutesFromComment(comment: string, pattern: RegExp) {
  const match = pattern.exec(comment)
  if (!match) return 0
  const parsed = Math.abs(Number(match[1]))
  return Number.isFinite(parsed) ? Math.round(parsed) : 0
}

function attendanceDateIsSaturday(isoDate: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim())
  if (!match) return false
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  return date.getUTCDay() === 6
}

export function attendanceRow(
  row: ODataRecord,
  authUser: AuthUser,
  extras?: {
    staffName?: string
    jobTitle?: string
    department?: string
    employeeNo?: string
    isHeadOffice?: boolean
  },
) {
  const date = text(row, ['Date', 'AttendanceDate', 'PostingDate'])
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Addis_Ababa' })
  const employeeNo =
    extras?.employeeNo || text(row, ['StaffNo', 'EmployeeNo'], authUser.employeeNo)
  const macAddress =
    attendanceMacValue(row) ||
    cachedAttendanceMac(employeeNo, date) ||
    persistedEmployeeMac(employeeNo)
  const timeIn = attendanceClockValue(row, ['TimeIn', 'CheckInTime', 'SignInTime'])
  const timeOut = attendanceClockValue(row, ['Timeout', 'TimeOut', 'CheckOutTime', 'SignOutTime'])
  const status = timeOut
    ? 'Signed Out'
    : timeIn
      ? 'Signed In'
      : 'Not Signed In'
  const signInComment = text(row, ['SigninComments', 'SignInComments'])
  const signOutComment = text(row, ['SignoutComments', 'SignOutComments'])
  const rawComments = [signInComment, signOutComment, text(row, ['Comments', 'Comment'])]
    .filter(Boolean)
    .map((c) => c.replace(/early by -(\d+) minutes/gi, 'early by $1 minutes'))
    .join(' · ')

  const rawMinLate = Math.round(number(row, ['MinLate', 'Min_Late']))
  const minLate =
    rawMinLate > 0
      ? rawMinLate
      : attendanceMinutesFromComment(signInComment, /late\s+by\s+(-?\d+)\s+min/i)
  const lateArrival =
    row.LateArrival === true ||
    row.Late_Arrival === true ||
    String(row.LateArrival ?? '').toLowerCase() === 'true' ||
    minLate > 0

  const rawEarlyMin = Math.round(number(row, ['EarlyDepartureMin', 'Early_Departure_Min']))
  const earlyDepartureMin =
    rawEarlyMin > 0
      ? rawEarlyMin
      : attendanceMinutesFromComment(signOutComment, /early\s+by\s+(-?\d+)\s+min/i)
  const earlyDeparture =
    row.EarlyDeparture === true ||
    row.Early_Departure === true ||
    String(row.EarlyDeparture ?? '').toLowerCase() === 'true' ||
    earlyDepartureMin > 0

  const rawLateDepMin = Math.round(number(row, ['LateDepartureMin', 'Late_Departure_Min']))
  const lateDepartureMin =
    rawLateDepMin > 0
      ? rawLateDepMin
      : attendanceMinutesFromComment(
          signOutComment || text(row, ['Comments', 'Comment']),
          /(?:signed\s+out\s+)?late\s+by\s+(-?\d+)\s+min/i,
        )
  const lateDeparture =
    row.LateDeparture === true ||
    row.Late_Departure === true ||
    String(row.LateDeparture ?? '').toLowerCase() === 'true' ||
    lateDepartureMin > 0
  const checkOutDate = text(row, ['CheckOutDate', 'Check_Out_Date'])

  const isHo =
    extras?.isHeadOffice ??
    (row.IsHQItem === true ||
    String(row.IsHQItem ?? '').toLowerCase() === 'true'
      ? true
      : employeeNo.toUpperCase() === authUser.employeeNo.toUpperCase()
        ? isHeadOfficeEmployee({
            branchCode: authUser.branchCode,
            branchName: authUser.branchName,
          })
        : false)
  const effectiveDate = date || today
  const isSaturdayHalfDay = attendanceDateIsSaturday(effectiveDate) && isHo

  return {
    id: text(row, ['EntryNo', 'Entry_No', 'SystemId'], `${employeeNo}-${effectiveDate}`),
    date: effectiveDate,
    staffName:
      extras?.staffName ||
      text(row, ['StaffName', 'EmployeeName']) ||
      employeeNo,
    employeeNo,
    jobTitle: extras?.jobTitle || text(row, ['JobTitle', 'Job_Title']) || '',
    department:
      extras?.department ||
      text(row, ['GlobalDimension2Code', 'GlobalDimension1Code', 'Department']) ||
      '',
    status,
    timeIn,
    timeOut,
    hoursWorked: text(row, ['HoursWorked', 'Hours']),
    lateArrival,
    minLate,
    earlyDeparture,
    earlyDepartureMin,
    lateDeparture,
    lateDepartureMin,
    checkOutDate,
    source: text(row, ['Source']),
    isSaturdayHalfDay,
    macAddress,
    location: macAddress,
    comments: rawComments,
    highlight: effectiveDate.slice(0, 10) === today,
  }
}

export function buildPortalApiRouter() {
  const router = Router()

  // Version stamp for deploy tracking — before auth so it can be checked
  // from a browser/curl without logging in.
  router.get('/portal-build', (_req, res) => {
    res.json({ portalApiBuild: PORTAL_API_BUILD, time: new Date().toISOString() })
  })

  router.use(requireAuth)

  router.get(
    '/lookups/:catalog',
    safe(async (req, res) => {
      const catalog = String(req.params.catalog)
      const assetNoFilter = String(req.query.assetNo ?? req.query.asset ?? '').trim()
      let spec = LOOKUP_SPECS[catalog]
      if (!spec) throw portalError(`Unsupported lookup catalog: ${catalog}`, 404)
      let rows: unknown
      try {
        const odataFilter =
          catalog === 'vehicle-tools' && assetNoFilter
            ? `AssetNo eq '${odataString(assetNoFilter)}'`
            : spec.filter
        rows = await fetchOData(spec.service, {
          ...(odataFilter ? { $filter: odataFilter } : {}),
        })
        if (catalog === 'vehicle-tools' && assetNoFilter) {
          // Accessories may be keyed by FA No, Tag No, or Registration No.
          const merged = new Map<string, ODataRecord>()
          const addRows = (list: unknown) => {
            for (const row of Array.isArray(list) ? list : []) {
              const key = text(row as ODataRecord, ['EntryNo', 'Entry_No']) || JSON.stringify(row)
              merged.set(key, row as ODataRecord)
            }
          }
          addRows(rows)
          if (merged.size === 0 || Array.isArray(rows)) {
            const tagRows = (await fetchOData('QyFixedAssets', {
              $filter: `(No eq '${odataString(assetNoFilter)}' or No_ eq '${odataString(assetNoFilter)}')`,
              $top: 1,
            }).catch(() => [])) as ODataRecord[] | null
            const tagNo = tagRows?.[0] ? text(tagRows[0], ['AssetTag', 'Asset_Tag']) : ''
            if (tagNo) {
              addRows(
                await fetchOData(spec.service, {
                  $filter: `TagNo eq '${odataString(tagNo)}'`,
                }).catch(() => []),
              )
            }
            const vehicleRows = (await fetchOData('QyVehicleHeader', {
              $filter: `(No eq '${odataString(assetNoFilter)}' or No_ eq '${odataString(assetNoFilter)}')`,
              $top: 1,
            }).catch(() => [])) as ODataRecord[] | null
            const registration = vehicleRows?.[0]
              ? text(vehicleRows[0], ['RegistrationNo', 'Registration_No'])
              : ''
            if (registration) {
              addRows(
                await fetchOData(spec.service, {
                  $filter: `AssetNo eq '${odataString(registration)}'`,
                }).catch(() => []),
              )
              addRows(
                await fetchOData(spec.service, {
                  $filter: `TagNo eq '${odataString(registration)}'`,
                }).catch(() => []),
              )
            }
          }
          rows = [...merged.values()]
        }
        if (spec.fallback && (!Array.isArray(rows) || rows.length === 0) && !assetNoFilter) {
          throw new Error('empty primary lookup')
        }
      } catch (error) {
        // Primary service missing/unpublished in this BC tenant — use the fallback.
        if (!spec.fallback) throw error
        spec = spec.fallback
        rows = await fetchOData(spec.service, {
          ...(spec.filter ? { $filter: spec.filter } : {}),
        })
      }
      let gatePassRowsForStoreIssue: ODataRecord[] | null = null
      if (catalog === 'gate-pass-store-issue') {
        gatePassRowsForStoreIssue = (await fetchOData('QyGatePass', { $top: 5000 }).catch(
          () => [],
        )) as ODataRecord[]
      }
      const vehicleAssetTags = catalog === 'vehicles' ? await fixedAssetTagIndex() : null
      let lookupRows = (Array.isArray(rows) ? rows : []) as ODataRecord[]
      if (catalog === 'petty-cash-types') {
        const glRows = (await fetchOData('QyGlAccounts', {
          $filter: 'DirectPosting eq true',
          $top: 5000,
        }).catch(() => null)) as ODataRecord[] | null
        if (Array.isArray(glRows) && glRows.length > 0) {
          const usableGl = new Set(
            glRows
              .filter((row) => {
                const blocked = row.Blocked ?? row.blocked
                return !(
                  blocked === true ||
                  blocked === 1 ||
                  String(blocked).toLowerCase() === 'true'
                )
              })
              .map((row) => text(row, ['No', 'No_']).trim())
              .filter(Boolean),
          )
          lookupRows = lookupRows.filter((row) => {
            const accountNo = text(row, [
              'GLAccount',
              'GL_Account',
              'G_L_Account',
              'GLAccountNo',
              'GL_Account_No',
              'G_L_Account_No',
              'AccountNo',
              'Account_No',
            ]).trim()
            // Keep types with a live Direct Posting G/L only (drops LOCAL CHARGE → 101006 etc.).
            return Boolean(accountNo) && usableGl.has(accountNo)
          })
        }
      }
      res.json({
        rows: lookupRows
          .filter((row) => lookupMatches(row, spec))
          .filter((row) => {
            if (catalog !== 'gate-pass-store-issue') return true
            const storeNo = text(row, spec.valueKeys)
            const existing = storeIssueGatePassFromRows(
              storeNo,
              row,
              gatePassRowsForStoreIssue ?? [],
            )
            return !existing
          })
          .map((row) => {
            if (catalog === 'training-courses') {
              return trainingCourseLookupOption(row)
            }
            const value = text(row, spec.valueKeys)
            if (!value) return null
            if (catalog === 'assets' || catalog === 'purchase-assets') {
              return fixedAssetLookupOption(row, value)
            }
            const meta = Object.fromEntries(
              Object.entries(spec.meta ?? {}).map(([key, keys]) => [key, text(row, keys)]),
            )
            if (catalog === 'vehicles' && vehicleAssetTags) {
              const assetNo = text(row, ['No', 'No_']).trim().toUpperCase()
              if (assetNo) meta.assetTag = vehicleAssetTags.get(assetNo) ?? ''
            }
            return {
              value,
              label:
                catalog === 'vehicle-tools'
                  ? vehicleToolLookupLabel(row, value)
                  : lookupLabel(row, spec, value),
              ...(Object.keys(meta).length ? { meta } : {}),
            }
          })
          .filter(Boolean),
      })
    }),
  )

  router.get(
    '/requests',
    safe(async (req, res) => {
      const module = typeof req.query.module === 'string' ? req.query.module : ''
      if (!isSupportedModule(module)) {
        throw portalError(
          `${module || 'This module'} is not implemented in the Business Central codeunit`,
          501,
          'UNSUPPORTED_MODULE',
        )
      }
      res.json(
        await mappedModuleRows(module, user(req), {
          gatePassSource: module === 'gatePass'
            ? gatePassSourceFromQuery(req.query.source)
            : undefined,
        }),
      )
    }),
  )

  router.post(
    '/requests',
    safe(async (req, res) => {
      const module = typeof req.body?.module === 'string' ? req.body.module : ''
      if (!isSupportedModule(module)) {
        throw portalError(
          `${module || 'This module'} is not implemented in the Business Central codeunit`,
          501,
          'UNSUPPORTED_MODULE',
        )
      }
      const spec = findFrontendModuleSpec(module)
      if (!spec) {
        throw portalError(
          `${module} uses a dedicated Business Central endpoint`,
          501,
          'DEDICATED_MODULE_ENDPOINT',
        )
      }
      const authUser = user(req)
      if (module === 'transport') {
        // Excel: prevent duplicate request from same user for same route (origin→destination on same trip date).
        const tripDate = String(req.body?.dateOfTrip ?? req.body?.tripDate ?? '').slice(0, 10)
        const tripTime = String(
          req.body?.timeOfTrip ?? req.body?.tripTime ?? req.body?.departureTime ?? '',
        )
          .trim()
          .toLowerCase()
        const origin = String(
          req.body?.commencement ?? req.body?.commenceFrom ?? req.body?.startingFrom ?? '',
        )
          .trim()
          .toLocaleLowerCase()
        const destination = String(req.body?.destination ?? '').trim().toLocaleLowerCase()
        if (!origin || !destination) {
          throw portalError(
            'Trip origin and destination are required so the system can prevent duplicate route requests.',
            422,
            'TRANSPORT_ROUTE_REQUIRED',
          )
        }
        const existing = await listPortalModuleRows(spec, authUser)
        const duplicate = existing.find((row) => {
          const status = resolveModuleRequestStatus(row, 'transport')
          if (['Cancelled', 'Rejected'].includes(status)) return false
          const existingDate = text(row, ['Date_of_Trip', 'DateOfTrip', 'TripDate']).slice(0, 10)
          const existingTime = text(row, [
            'Time_of_Trip',
            'TimeOfTrip',
            'DepartureTime',
            'TripTime',
          ])
            .trim()
            .toLowerCase()
          const existingOrigin = text(row, [
            'Commencement',
            'CommenceFrom',
            'StartingFrom',
          ])
            .trim()
            .toLocaleLowerCase()
          const existingDestination = text(row, ['Destination']).trim().toLocaleLowerCase()
          if (!existingOrigin || !existingDestination) return false
          const sameRoute =
            existingOrigin === origin &&
            existingDestination === destination &&
            (!tripDate || !existingDate || existingDate === tripDate)
          const sameTime = !tripTime || !existingTime || existingTime === tripTime
          return sameRoute && sameTime
        })
        if (duplicate) {
          const docNo = text(duplicate, ['TransportRequisitionNo', 'No', 'Document_No', 'DocumentNo'])
          throw portalError(
            `Duplicate transport request for the same route (${origin} → ${destination}` +
              `${tripDate ? ` on ${tripDate}` : ''}). ` +
              `Cancel or update your existing request${docNo ? ` ${docNo}` : ''} before creating another.`,
            409,
            'DUPLICATE_TRANSPORT_REQUEST',
          )
        }
      }
      if (module === 'assetTransfer') {
        // Excel VTH_08: same asset + same receiving employee on an active transfer.
        const assetNo = String(
          req.body?.assetNo ?? req.body?.fixedAssetNo ?? req.body?.assetToTransfer ?? '',
        ).trim()
        const toEmployee = String(
          req.body?.toEmployeeNo ??
            req.body?.toResponsibleEmployee ??
            req.body?.employeeNo ??
            req.body?.newResponsibleEmployee ??
            req.body?.responsibleEmployee ??
            '',
        ).trim()
        await assertNoDuplicateAssetHandover(assetNo, toEmployee)
      }
      const trainingCourseCode =
        module === 'training'
          ? await resolveTrainingCourseCodeForBc(
              req.body?.trainingCourseCode ??
                req.body?.trainingNeed ??
                req.body?.trainingTitle ??
                '',
            )
          : ''
      const no =
        module === 'training'
          ? String(
              (
                await callSoapMethod(
                  'SaveTrainingHeader',
                  {
                    requesterUserId: authUser.userID,
                    myAction: 'create',
                    docNo: '',
                    trainingCourseCode,
                    purpose:
                      req.body?.purpose ??
                      req.body?.comments ??
                      req.body?.justification ??
                      '',
                    employeeNo: authUser.employeeNo,
                  },
                  trainingSoapEndpoint,
                )
              ).returnValue ?? '',
            ).trim()
          : await createPortalModuleRequest(spec, authUser, req.body ?? {})
      if (!no) {
        if (module === 'training') {
          console.warn(
            `[training] SaveTrainingHeader returned empty for user=${authUser.userID} emp=${authUser.employeeNo} course=${trainingCourseCode}`,
          )
        }
        throw portalError(`Business Central did not create the ${module} request`, 502)
      }
      if (module === 'maintenance') {
        const maintenanceRequestType = Number(req.body?.requestType ?? 1)
        const resolvedFaReference = await resolveMaintenanceFaReference(
          maintenanceRequestType,
          String(req.body?.faTagNumber ?? ''),
          String(req.body?.vehicleNo ?? ''),
        )
        const result = await callSoapMethod(
          'MarkAsMaintenanceRequest',
          {
            requisitionNo: no,
            employeeNo: authUser.employeeNo,
            requestType: maintenanceRequestType,
            faTagNumber: resolvedFaReference,
            vehicleNo: req.body?.vehicleNo ?? '',
            item: req.body?.item ?? '',
            quantity: Number(req.body?.quantity ?? 0),
            priority: req.body?.priority ?? '',
            location: req.body?.location ?? '',
            issueDescription: req.body?.issueDescription ?? req.body?.purpose ?? '',
            currentOdometer: Number(req.body?.odometer ?? 0),
            lastServiceOdometer: Number(req.body?.lastServiceOdometer ?? 0),
          },
          facilitySoapEndpoint,
        )
        if (String(result.returnValue).toLowerCase() !== 'true') {
          throw portalError('Business Central did not save the maintenance details', 502)
        }
      }
      if (module === 'fuelRequest') {
        const result = await callSoapMethod(
          'SaveFuelRequestStandard',
          {
            requisitionNo: no,
            employeeNo: authUser.employeeNo,
            vehicleNo: req.body?.vehicleNo ?? '',
            currentOdometer: Number(req.body?.odometer ?? 0),
            requestedLitres: Number(req.body?.quantity ?? 0),
          },
          facilitySoapEndpoint,
        )
        if (String(result.returnValue).toLowerCase() !== 'true') {
          throw portalError('Business Central did not save the fuel standard/odometer details', 502)
        }
      }
      if (module === 'training') {
        const result = await callSoapMethod(
          'SaveTrainingAssessment',
          {
            applicationNo: no,
            employeeNo: authUser.employeeNo,
            requesterUserId: authUser.userID,
            detailsJson: JSON.stringify({
              trainingNeed: trainingCourseCode,
              trainingCourseTitle: req.body?.trainingCourseTitle ?? req.body?.title ?? '',
              purpose: req.body?.purpose ?? req.body?.comments ?? req.body?.justification ?? '',
              otherTrainingName:
                req.body?.otherTrainingName ?? req.body?.additionalTrainingNeeds ?? '',
              trainingType: req.body?.trainingType ?? '',
              durationDays: Number(req.body?.durationDays ?? 0),
              targetGroup: req.body?.targetGroup ?? '',
              participants: Number(req.body?.participants ?? 0),
              quarter: req.body?.quarter ?? '',
              priority: req.body?.priority ?? '',
              vendor: req.body?.vendor ?? req.body?.provider ?? '',
              estimatedBudget:
                req.body?.estimatedBudget ?? req.body?.estimatedCost ?? '',
              remark: req.body?.remark ?? '',
              department: req.body?.department ?? authUser.department ?? '',
              periodStart: req.body?.periodStart ?? '',
              periodEnd: req.body?.periodEnd ?? '',
            }),
          },
          trainingSoapEndpoint,
        )
        if (String(result.returnValue).toLowerCase() !== 'true') {
          throw portalError('Business Central did not save the complete training assessment', 502)
        }
      }
      res.status(201).json(await requestDetail(`${module}-${no}`, authUser, { fast: true }))
    }),
  )

  router.post(
    '/requests/:id/submit',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const { module, no } = parseRequestId(requestId)
      if (module === 'leave') {
        throw portalError('Leave requests are submitted when they are created', 422)
      }
      const spec = findFrontendModuleSpec(module)
      if (!spec) throw portalError(`${module} is not supported`, 501)
      const authUser = user(req)
      if (module === 'training') {
        const result = await callSoapMethod(
          'RequestTrainingApproval',
          { applicationNo: no, requesterUserId: authUser.userID },
          trainingSoapEndpoint,
        )
        if (String(result.returnValue).toLowerCase() !== 'true') {
          throw portalError('Business Central did not submit the training request for approval', 502)
        }
      } else {
        await submitPortalModuleRequest(spec, authUser, no)
      }
      res.json(
        await requestDetail(requestId, authUser).catch(() => ({
          id: requestId,
          status: 'Pending Approval',
        })),
      )
    }),
  )

  router.get(
    '/requests/:id',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { module } = parseRequestId(requestId)
      if (module === 'leave') {
        const detail = await resolveLeaveRequestDetail(requestId, authUser, {
          allowMissingSource: true,
        })
        if (detail) {
          res.json(detail)
          return
        }
        throw portalError('Leave request not found', 404, 'REQUEST_NOT_FOUND')
      }
      res.json(await requestDetail(requestId, authUser))
    }),
  )

  router.post(
    '/requests/:id/cancel',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const { module, no } = parseRequestId(requestId)
      const spec = findFrontendModuleSpec(module)
      if (!spec) {
        throw portalError(
          `${module} uses a dedicated Business Central endpoint`,
          501,
          'DEDICATED_MODULE_ENDPOINT',
        )
      }
      await cancelPortalModuleRequest(spec, user(req), no)
      res.json(await requestDetail(requestId, user(req)).catch(() => ({ id: requestId, status: 'Cancelled' })))
    }),
  )

  router.delete('/requests/:id', (_req, res) => {
    res.status(501).json({
      message: 'Documents cannot be deleted from the portal. Cancel the document in Business Central instead.',
      code: 'DELETE_NOT_SUPPORTED',
    })
  })

  // --- ESS multi-step flow: edit header, line CRUD, post-create attachments ---
  // These mirror the `/api/staff/:module/...` SOAP routes but follow the React
  // `/api/requests/:id/...` JSON contract used by MultiStepRequestPage.

  function requireMutableModule(id: string) {
    const { module, no } = parseRequestId(id)
    if (module === 'leave') {
      throw portalError('Leave requests cannot be edited line-by-line', 422)
    }
    const spec = findFrontendModuleSpec(module)
    if (!spec) {
      throw portalError(`${module} uses a dedicated Business Central endpoint`, 501)
    }
    return { module, no, spec }
  }

  async function requireUploadableRequest(requestId: string, authUser: AuthUser) {
    const detail = await requestDetail(requestId, authUser)
    if (detail.status !== 'Draft' && detail.status !== 'Open') {
      throw portalError(
        'Attachments cannot be added after the request has been submitted for approval.',
        422,
        'ATTACHMENT_LOCKED',
      )
    }
    return detail
  }

  router.patch(
    '/requests/:id',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const { no, spec } = requireMutableModule(requestId)
      await updatePortalModuleHeader(spec, user(req), no, req.body ?? {})
      res.json(await requestDetail(requestId, user(req)))
    }),
  )

  router.post(
    '/requests/:id/lines',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const { no, spec } = requireMutableModule(requestId)
      await savePortalModuleLine(spec, user(req), no, { ...(req.body ?? {}), action: 'create' })
      res.status(201).json(await requestDetail(requestId, user(req)))
    }),
  )

  router.put(
    '/requests/:id/lines',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const { no, spec } = requireMutableModule(requestId)
      const lines = Array.isArray(req.body?.lines)
        ? (req.body.lines as Record<string, unknown>[])
        : []
      await setPortalModuleLines(spec, user(req), no, lines)
      res.json(await requestDetail(requestId, user(req)))
    }),
  )

  router.patch(
    '/requests/:id/lines/:lineId',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const { no, spec } = requireMutableModule(requestId)
      await savePortalModuleLine(spec, user(req), no, {
        ...(req.body ?? {}),
        action: 'edit',
        lineNo: req.params.lineId,
      })
      res.json(await requestDetail(requestId, user(req)))
    }),
  )

  router.delete(
    '/requests/:id/lines/:lineId',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const { no, spec } = requireMutableModule(requestId)
      await deletePortalModuleLine(spec, user(req), no, String(req.params.lineId))
      res.json(await requestDetail(requestId, user(req)))
    }),
  )

  router.patch(
    '/requests/:id/lines/:lineId/receive',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const { module, no } = parseRequestId(requestId)
      if (module !== 'storeRequisition') {
        throw portalError('Line receiving is only supported for Store Requisition', 422)
      }
      const result = await callSoapMethod('ReceiveStoreLineItems', {
        lineNo: req.params.lineId,
        requisitionNo: no,
        quantityToReceive: Number(req.body?.quantityToReceive ?? 0),
        reason: String(req.body?.reason ?? ''),
      })
      if (!result.returnValue || String(result.returnValue).toLowerCase() === 'false') {
        throw portalError('Business Central did not receive the store requisition line', 502)
      }
      res.json(await requestDetail(requestId, user(req)))
    }),
  )

  router.post(
    '/requests/:id/post-receipt',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { module, no } = parseRequestId(requestId)
      if (module !== 'storeRequisition') {
        throw portalError('Posting receipts is only supported for Store Requisition', 422)
      }
      const detail = await requestDetail(requestId, authUser)
      const lines = Array.isArray((detail.payload as Record<string, unknown> | undefined)?.lines)
        ? (((detail.payload as Record<string, unknown>).lines) as Record<string, unknown>[])
        : []
      for (const line of lines) {
        const lineNo = String(line.lineNo ?? line.id ?? '').trim()
        const received = Number(line.quantityReceived ?? 0)
        const issued = Number(line.quantityIssued ?? 0)
        const staged = Number(line.quantityToReceive ?? 0)
        // Only stage against store-issued quantity — never fall back to requested.
        if (issued <= 0) continue
        const quantityToReceive = staged > 0 ? staged : Math.max(0, issued - received)
        if (!lineNo || quantityToReceive <= 0) continue
        const stagedResult = await callSoapMethod('ReceiveStoreLineItems', {
          lineNo,
          requisitionNo: no,
          quantityToReceive,
          reason: String(req.body?.reason ?? ''),
        })
        if (!stagedResult.returnValue || String(stagedResult.returnValue).toLowerCase() === 'false') {
          throw portalError(
            `Could not receive line ${lineNo}. Confirm store issue first, or enter quantity on Receive Items.`,
            502,
          )
        }
      }
      const result = await callSoapMethod('PostToReceiveStoreRequisition', {
        requisitionNo: no,
      })
      if (!result.returnValue || String(result.returnValue).toLowerCase() === 'false') {
        throw portalError('Business Central did not post the store requisition receipt', 502)
      }
      res.json(await requestDetail(requestId, authUser))
    }),
  )

  router.post(
    '/requests/:id/post-asset-transfer',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const { module, no } = parseRequestId(requestId)
      if (module !== 'assetTransfer') {
        throw portalError('Posting asset transfers is only supported for Asset Transfer', 422)
      }
      await postPortalAssetTransfer(user(req), no)
      res.json(await requestDetail(requestId, user(req)))
    }),
  )

  router.post(
    '/requests/:id/assign-technician',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const { module, no } = parseRequestId(requestId)
      if (module !== 'maintenance') {
        throw portalError('Technician assignment is only supported for Maintenance Request', 422)
      }
      const authUser = user(req)
      if (!authUser.canApprove) {
        throw portalError(
          'Only an authorized maintenance approver or technical manager can assign a technician',
          403,
          'MAINTENANCE_ASSIGN_FORBIDDEN',
        )
      }
      const technicianNo = String(req.body?.technicianNo ?? '').trim()
      if (!technicianNo) {
        throw portalError('Select an internal technician', 422, 'TECHNICIAN_REQUIRED')
      }
      const detail = await requestDetail(requestId, authUser)
      if (['Draft', 'Open', 'Pending Approval', 'Rejected', 'Cancelled'].includes(detail.status)) {
        throw portalError(
          `Maintenance ${no} must be approved before a technician can be assigned`,
          422,
          'MAINTENANCE_NOT_APPROVED',
        )
      }
      const result = await callSoapMethod(
        'AssignMaintenanceTechnician',
        {
          requisitionNo: no,
          technicianNo,
          myUserID: authUser.userID,
        },
        facilitySoapEndpoint,
      )
      if (String(result.returnValue ?? '').trim().toLowerCase() !== 'true') {
        throw portalError('Business Central did not assign the maintenance technician', 502)
      }
      res.json(await requestDetail(requestId, authUser))
    }),
  )

  router.post(
    '/requests/:id/confirm-maintenance-receipt',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const { module, no } = parseRequestId(requestId)
      if (module !== 'maintenance') {
        throw portalError('Receipt confirmation is only supported for Maintenance Request', 422)
      }
      const authUser = user(req)
      const detail = await requestDetail(requestId, authUser)
      const payload = (detail.payload ?? {}) as Record<string, unknown>
      const requesterNo = String(
        detail.makerEmployeeNo ??
          payload.EmployeeNo ??
          payload.Employee_No ??
          payload.employeeNo ??
          '',
      ).trim()
      if (!requesterNo || requesterNo.toLocaleLowerCase() !== authUser.employeeNo.toLocaleLowerCase()) {
        throw portalError(
          'Only the employee who submitted this maintenance request can confirm receipt',
          403,
          'MAINTENANCE_RECEIPT_FORBIDDEN',
        )
      }
      const assignedTechnician = String(
        payload.AssignedTechnician ??
          payload.Assigned_Technician ??
          payload.assignedTechnician ??
          '',
      ).trim()
      if (!assignedTechnician) {
        throw portalError(
          'A technician must be assigned before the requestor can confirm receipt',
          422,
          'MAINTENANCE_TECHNICIAN_REQUIRED',
        )
      }
      const receivedDate = String(
        payload.FAReceivedDate ??
          payload.FA_Received_Date ??
          payload.faReceivedDate ??
          '',
      ).trim()
      if (receivedDate && !receivedDate.startsWith('0001-01-01')) {
        throw portalError('Receipt has already been confirmed for this maintenance request', 409)
      }
      const remarks = String(req.body?.remarks ?? '').trim().slice(0, 100)
      const result = await callSoapMethod(
        'ConfirmMaintenanceReceipt',
        {
          requisitionNo: no,
          remarks,
          myUserID: authUser.userID,
        },
        facilitySoapEndpoint,
      )
      if (String(result.returnValue ?? '').trim().toLowerCase() !== 'true') {
        throw portalError('Business Central did not save the maintenance receipt confirmation', 502)
      }
      res.json(await requestDetail(requestId, authUser))
    }),
  )

  router.post(
    '/requests/:id/attachments',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      await requireUploadableRequest(requestId, authUser)
      const description = String(req.body?.description ?? '').trim()
      if (!description) {
        throw portalError('Attachment description is required', 422, 'ATTACHMENT_DESCRIPTION_REQUIRED')
      }
      const parsed = parseRequestId(requestId)
      if (parsed.module === 'leave') {
        await uploadPortalAttachment(50532, parsed.no, req.body ?? {})
      } else {
        const { no, spec } = requireMutableModule(requestId)
        if (!moduleSpecSupportsAttachments(spec)) {
          throw portalError(
            'Attachments are not supported for this document type in Business Central',
            501,
          )
        }
        await uploadPortalModuleAttachment(spec, user(req), no, req.body ?? {})
      }
      res.status(201).json(await requestDetailWithAttachments(requestId, authUser))
    }),
  )

  router.get(
    '/requests/:id/attachments/:attachmentId/download',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { module, no } = parseRequestId(requestId)
      const spec = module === 'leave' ? undefined : findFrontendModuleSpec(module)
      const tableID = module === 'leave' ? 50532 : spec?.headerTableId
      if (!tableID) throw portalError('Attachment table is not configured', 501)
      await requestDetail(requestId, authUser)
      let docNo = no
      if (spec) {
        const row = await getPortalModuleDocument(spec, authUser, no, false)
        if (row) docNo = resolveAttachmentDocNo(spec, row, no)
      }
      let result = await callSoapMethod('GetDocumentAttachment', {
        docNo,
        attachmentID: req.params.attachmentId,
        tableID,
      })
      if (!result.returnValue && tableID === 50885) {
        result = await callSoapMethod('GetDocumentAttachment', {
          docNo,
          attachmentID: req.params.attachmentId,
          tableID: 51011,
        }).catch(() => result)
      }
      if (!result.returnValue) throw portalError('Attachment was not found', 404)
      const fileName = String(req.query.fileName ?? 'attachment').replaceAll('"', '')
      res.setHeader('Content-Type', String(req.query.fileType ?? 'application/octet-stream'))
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`)
      res.send(Buffer.from(result.returnValue, 'base64'))
    }),
  )

  router.delete(
    '/requests/:id/attachments/:attachmentId',
    safe(async (req, res) => {
      const requestId = String(req.params.id)
      const authUser = user(req)
      const { module, no } = parseRequestId(requestId)
      await requestDetail(requestId, authUser)
      let docNo = no
      if (module !== 'leave') {
        const spec = findFrontendModuleSpec(module)
        if (spec) {
          const row = await getPortalModuleDocument(spec, authUser, no, false)
          if (row) docNo = resolveAttachmentDocNo(spec, row, no)
        }
      }
      const result = await callSoapMethod('DeleteDocumentAttachment', {
        docNo,
        docID: req.params.attachmentId,
      })
      if (!result.returnValue || String(result.returnValue).toLowerCase() === 'false') {
        throw portalError('Business Central did not delete the attachment', 502)
      }
      res.json(await requestDetailWithAttachments(requestId, authUser))
    }),
  )

  router.get(
    '/approvals',
    safe(async (req, res) => {
      const authUser = user(req)
      const type = typeof req.query.type === 'string' ? req.query.type.toLowerCase() : 'pending'
      const status = type === 'approved' ? 'Approved' : type === 'rejected' ? 'Rejected' : 'Open'
      const clause = approverIdFilterClause(await approverIdCandidates(authUser))
      const rows = (await fetchOData('QyApprovalEntry', {
        $filter: `Status eq '${status}' and ${clause}`,
        $top: 1000,
      })) as ODataRecord[] | null
      const liveRows = await filterApprovalEntriesWithExistingSource(Array.isArray(rows) ? rows : [])
      res.json({
        rows: (await enrichApprovalQueueAmounts(await approvalQueueItems(liveRows))).filter(
          (item) => item.requestNo,
        ),
      })
    }),
  )

  router.get(
    '/approvals/:id',
    safe(async (req, res) => {
      const authUser = user(req)
      const rawId = String(req.params.id)
      const { requestId, module, no, entryRows } = await resolveApprovalReference(rawId, authUser)
      const entry = entryRows[0]
      if (!entry) throw portalError('Approval entry not found', 404)

      const queueItem = approvalQueueItem(entry, module)
      const moduleSpec = findFrontendModuleSpec(module)
      // Load ALL approval entries for this document across every step and approver
      // (not just the signed-in approver's own entryRows) so subsequent approvers
      // can review complete prior approval history, decisions, timestamps, and comments.
      const allApprovalEntries: ODataRecord[] = moduleSpec
        ? await fetchPortalApprovalEntries(moduleSpec, no).catch(() => [] as ODataRecord[])
        : module === 'leave'
          ? await (async () => {
              const leaveDocNos = leaveDocumentNoCandidates(no)
              const collected: ODataRecord[] = []
              for (const docNo of leaveDocNos) {
                const rows = (await fetchOData('QyApprovalEntry', {
                  $filter: `DocumentNo eq '${odataString(docNo)}'`,
                  $top: 200,
                }).catch(() => [])) as ODataRecord[] | null
                if (Array.isArray(rows)) collected.push(...rows)
              }
              return collected
            })()
          : []
      const mergedEntriesByNo = new Map<string, ODataRecord>()
      for (const row of [...allApprovalEntries, ...entryRows]) {
        const key =
          text(row, ['EntryNo', 'Entry_No', 'SystemId']) ||
          `${text(row, ['SequenceNo', 'Sequence_No'])}-${text(row, ['ApproverID', 'Approver_ID'])}`
        mergedEntriesByNo.set(key, row)
      }
      const timelineEntries = mergedEntriesByNo.size > 0 ? [...mergedEntriesByNo.values()] : entryRows
      const rawApprovalSteps = await enrichApprovalStepsWithCommentLines(
        mapApprovalStepsWithSequence(timelineEntries),
        no,
        moduleSpec?.headerTableId,
      )
      const approvalSteps = await enrichMappedApprovalSteps(rawApprovalSteps)
      const source =
        module === 'leave'
          ? await resolveLeaveRequestDetail(requestId, authUser, {
              allowMissingSource: true,
              approvalEntries: timelineEntries,
            })
          : await requestDetail(requestId, authUser, { forApproval: true }).catch(() => null)
      if (source) {
        const sourceSteps = Array.isArray(source.approvalSteps) ? source.approvalSteps : []
        const fullSteps =
          approvalSteps.length >= sourceSteps.length ? approvalSteps : sourceSteps
        res.json({
          ...source,
          status: queueItem.status,
          makerEmployeeNo:
            module === 'salaryAdvance'
              ? source.makerEmployeeNo || queueItem.makerEmployeeNo
              : queueItem.makerEmployeeNo || source.makerEmployeeNo,
          makerName:
            module === 'salaryAdvance'
              ? source.makerName || queueItem.makerName
              : queueItem.makerName || source.makerName,
          submittedAt: queueItem.submittedAt || source.submittedAt,
          approvalSteps: fullSteps,
        })
        return
      }

      // Approval entries outlive some source documents in BC. The checker must
      // still be able to review the audit record and action an open entry.
      res.json({
        id: requestId,
        requestNo: no,
        requestType: module,
        title: queueItem.title || `${module} approval`,
        status: queueItem.status,
        makerEmployeeNo: queueItem.makerEmployeeNo,
        makerName: queueItem.makerName,
        departmentCode: '',
        departmentName: '',
        responsibleCenter: '',
        amount: queueItem.amount,
        sourceDocument: { documentNo: no, erpEntity: queueItem.title },
        createdAt: queueItem.submittedAt,
        submittedAt: queueItem.submittedAt,
        approverEmployeeNo: queueItem.approverEmployeeNo,
        approverName: queueItem.approverEmployeeNo,
        auditTrail: [],
        approvalSteps,
        attachments: [],
        payload: {
          sourceDocumentAvailable: false,
          documentType: text(entry, ['DocumentType', 'Document_Type']),
          senderId: text(entry, ['SenderID', 'UserID']),
          approverId: text(entry, ['ApproverID']),
          approvalEntryNo: text(entry, ['EntryNo', 'Entry_No']),
          sequenceNo: text(entry, ['SequenceNo', 'Sequence_No']),
          dueDate: text(entry, ['DueDate']),
          currencyCode: text(entry, ['CurrencyCode', 'Currency_Code']),
          lines: [],
        },
      })
    }),
  )

  router.post(
    '/approvals/:id/decide',
    safe(async (req, res) => {
      const authUser = user(req)
      const rawId = String(req.params.id)
      const { requestId, no } = await resolveApprovalReference(rawId, authUser)
      const candidates = await approverIdCandidates(authUser)
      const clause = approverIdFilterClause(candidates)
      let entries = (await fetchOData('QyApprovalEntry', {
        $filter:
          `DocumentNo eq '${odataString(no)}'` +
          ` and ${clause}` +
          ` and Status eq 'Open'`,
        $top: 1,
      })) as ODataRecord[] | null
      let entry = Array.isArray(entries) ? entries[0] : undefined
      if (!entry) {
        const allOpen = (await fetchOData('QyApprovalEntry', {
          $filter: `DocumentNo eq '${odataString(no)}' and Status eq 'Open'`,
          $top: 50,
        }).catch(() => [])) as ODataRecord[] | null
        const stripDomain = (v: string) => (v.includes('\\') ? v.split('\\').pop() ?? v : v).trim().toUpperCase()
        const candSet = new Set(candidates.map(stripDomain).filter(Boolean))
        entry = (Array.isArray(allOpen) ? allOpen : []).find((row) =>
          candSet.has(stripDomain(text(row, ['ApproverID']))),
        )
      }
      if (!entry) throw portalError('Open approval entry not found', 404)

      const decision = req.body?.decision === 'Rejected' ? 'Rejected' : 'Approved'
      const comment = String(req.body?.comment ?? '').trim()
      if (decision === 'Rejected' && comment.length < 3) {
        throw portalError('A rejection reason of at least 3 characters is required', 422)
      }
      // Approve/reject as the identity BC actually recorded on the entry — it can
      // differ from the login User ID (see approverIdCandidates), and BC rejects
      // the action if the userID does not own the open entry.
      const entryApproverId = text(entry, ['ApproverID']) || authUser.userID
      const result = await callSoapMethod('DocumentApproval', {
        entryNo: text(entry, ['EntryNo', 'Entry_No']),
        docNo: no,
        userID: entryApproverId,
        isApprove: decision === 'Approved',
        comments: comment,
      })
      if (!result.returnValue || String(result.returnValue).toLowerCase() === 'false') {
        throw portalError(`Business Central did not mark ${no} as ${decision.toLowerCase()}`, 502)
      }
      res.json({ ...(await requestDetail(requestId, authUser, { forApproval: true }).catch(() => ({ id: requestId }))), status: decision })
    }),
  )

  router.post(
    '/approvals/:id/assign-vehicle',
    safe(async (req, res) => {
      const authUser = user(req)
      const rawId = String(req.params.id)
      const { requestId, module, no } = await resolveApprovalReference(rawId, authUser)
      if (module !== 'transport') {
        throw portalError('Vehicle assignment is only available for transport requisitions', 422)
      }
      const vehicleNo = String(req.body?.vehicleNo ?? req.body?.vehiclePrimaryNo ?? '').trim()
      const hintedPrimary = String(req.body?.vehiclePrimaryNo ?? req.body?.assetNo ?? '').trim()
      if (!vehicleNo && !hintedPrimary) throw portalError('Select a vehicle to assign', 422)
      // Dropdown value is Registration No.; Vehicle Allocated TableRelation is FA "No.".
      const resolvedPrimary =
        hintedPrimary ||
        (await lookupVehiclePrimaryNo(vehicleNo || hintedPrimary)) ||
        (await lookupVehiclePrimaryNo(hintedPrimary || vehicleNo))
      const vehiclePrimaryNo = resolvedPrimary.trim()
      if (!vehiclePrimaryNo) {
        throw portalError(
          `Could not resolve vehicle ${vehicleNo || hintedPrimary} to a Fixed Asset No. Refresh the page and try again.`,
          422,
        )
      }
      if (vehiclePrimaryNo.toUpperCase() === (vehicleNo || '').toUpperCase() && vehicleNo.includes('-')) {
        // Registration-looking value with no separate FA No. — BC will reject TableRelation.
        const again = await lookupVehiclePrimaryNo(vehicleNo)
        if (!again || again.toUpperCase() === vehicleNo.toUpperCase()) {
          throw portalError(
            `Vehicle ${vehicleNo} has no Fixed Asset No. in Business Central vehicle master. Open FLT Vehicle Card and confirm No. is set, then refresh.`,
            422,
          )
        }
      }
      const result = await callSoapMethod(
        'AssignTransportVehicle',
        { reqNo: no, vehicleNo: vehiclePrimaryNo, myUserID: authUser.userID },
        facilitySoapEndpoint,
      )
      if (!result.returnValue || String(result.returnValue).toLowerCase() === 'false') {
        throw portalError(
          `Business Central did not assign vehicle ${vehicleNo || vehiclePrimaryNo} (${vehiclePrimaryNo}) to ${no}`,
          502,
        )
      }
      res.json(await requestDetail(requestId, authUser, { forApproval: true }).catch(() => ({ id: requestId })))
    }),
  )

  router.get(
    '/approvals/count/:type/:status',
    safe(async (req, res) => {
      const authUser = user(req)
      const clause = approverIdFilterClause(await approverIdCandidates(authUser))
      const rows = (await fetchOData('QyApprovalEntry', {
        $filter: `Status eq '${odataString(String(req.params.status))}' and ${clause}`,
        $top: 1000,
      })) as ODataRecord[] | null
      const liveRows = await filterApprovalEntriesWithExistingSource(Array.isArray(rows) ? rows : [])
      res.json({ totalAll: liveRows.length, isNotified: authUser.isNotified })
    }),
  )

  router.get(
    '/dashboard/summary',
    safe(async (req, res) => {
      const authUser = user(req)
      const approverClause = approverIdFilterClause(await approverIdCandidates(authUser))
      const approvalFilter = (status: string) => `Status eq '${status}' and ${approverClause}`
      const countLiveApprovalEntries = async (status: string) => {
        const rows = (await fetchOData('QyApprovalEntry', {
          $filter: approvalFilter(status),
          $top: 1000,
        })) as ODataRecord[] | null
        const list = Array.isArray(rows) ? rows : []
        if (status !== 'Open') {
          return list.filter((row) => Boolean(approvalQueueItem(row).requestNo)).length
        }
        const liveRows = await filterApprovalEntriesWithExistingSource(list)
        return liveRows.length
      }
      const listModules: SupportedFrontendModule[] = [
        'imprest',
        'imprestSurrender',
        'staffClaim',
        'purchaseRequisition',
        'storeRequisition',
      ]
      const [
        pendingApprovals,
        approvedDocuments,
        rejectedDocuments,
        leaveApplications,
        moduleRows,
      ] = await Promise.all([
        countLiveApprovalEntries('Open'),
        countLiveApprovalEntries('Approved'),
        countLiveApprovalEntries('Rejected'),
        fetchODataCount('QyHRLeaveApplications', {
          $filter: `UserID eq '${odataString(authUser.userID)}'`,
        }),
        Promise.all(
          listModules.map((module) =>
            mappedModuleRows(module, authUser, { summaryOnly: true }),
          ),
        ),
      ])
      const [imprest, surrender, claims, purchase, store] = moduleRows
      const recentActivity = moduleRows
        .flat()
        .toSorted((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .slice(0, 8)
      const openRequests = recentActivity.filter((row) =>
        ['Draft', 'Pending Approval'].includes(row.status),
      ).length
      res.json({
        pendingApprovals,
        approvedDocuments,
        rejectedDocuments,
        leaveApplications,
        staffClaims: claims.length,
        imprestRequisitions: imprest.length,
        imprestSurrenders: surrender.length,
        purchaseRequisitions: purchase.length,
        storeRequisitions: store.length,
        leaveBalance: authUser.leaveBalance,
        openRequests,
        unresolved: openRequests,
        recentActivity,
      })
    }),
  )

  router.post(
    '/claims/validate-hospital-category',
    safe(async (req, res) => {
      const medicalAmount = Number(req.body?.medicalAmount ?? 0)
      const result = await callSoapMethod('FetchMedicalClaimAmount', {
        medicalAmount,
        hospitalCategory: hospitalCategoryCode(req.body?.hospitalCategory),
      })
      const raw = String(result.returnValue ?? '{}').trim()
      let parsed: Record<string, unknown> = {}
      try {
        parsed = JSON.parse(raw) as Record<string, unknown>
      } catch {
        parsed = { Amount: Number(raw) || 0, AmountToRefund: 0 }
      }
      const amount = Number(parsed.Amount ?? parsed.amount ?? 0)
      const amountToRefund = Number(
        parsed.AmountToRefund ?? parsed.amountToRefund ?? parsed.Amount ?? parsed.amount ?? 0,
      )
      const coveragePercent = medicalClaimCoveragePercent(
        medicalAmount,
        amountToRefund,
        Number(parsed.CoveragePercent ?? parsed.coveragePercent ?? 0),
      )
      const netAmount = amountToRefund > 0 ? amountToRefund : amount
      res.json({
        ...parsed,
        Amount: netAmount,
        amount: netAmount,
        AmountToRefund: amountToRefund,
        amountToRefund,
        coveragePercent,
        CoveragePercent: coveragePercent,
      })
    }),
  )

  router.post(
    '/imprest/fetch-line-amount',
    safe(async (req, res) => {
      let result
      try {
        result = await callSoapMethod('FetchImprestLineAmount', {
          headerNo: String(req.body?.headerNo ?? ''),
          noOfDays: Number(req.body?.noOfDays ?? 0),
          advanceType: String(req.body?.advanceType ?? ''),
          destinationCode: String(req.body?.destinationCode ?? req.body?.destination ?? ''),
        })
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        if (/please enter daily rate/i.test(message)) {
          res.json({ amount: 0, dailyRate: 0, requiresManualRate: true })
          return
        }
        throw error
      }
      const noOfDays = Number(req.body?.noOfDays ?? 0)
      const amount = Number(result.returnValue ?? 0)
      if (!Number.isFinite(amount) || amount <= 0) {
        // Business Central has no usable Job-Grade rate for this advance type + the
        // requester's grade (or the advance type is a manual-rate type). Fall back to
        // manual entry gracefully — the requester types the daily rate and BC stamps it
        // on save — instead of surfacing a blocking error on the form.
        res.json({ amount: 0, dailyRate: 0, requiresManualRate: true })
        return
      }
      const dailyRate =
        amount > 0 && noOfDays > 0 ? Math.round((amount / noOfDays) * 100) / 100 : 0
      res.json({ amount, dailyRate })
    }),
  )

  router.get(
    '/imprest/surrender-preview',
    safe(async (req, res) => {
      const imprestNo = String(req.query.imprestNo ?? '').trim()
      if (!imprestNo) throw portalError('imprestNo is required', 400)
      const enriched = await buildImprestSurrenderPreview(imprestNo, user(req))
      res.json(enriched)
    }),
  )

  router.get(
    '/petty-cash/department-limit',
    safe(async (req, res) => {
      res.json(await getPortalPettyCashDepartmentLimit(user(req)))
    }),
  )

  router.get(
    '/attendance',
    safe(async (req, res) => {
      const authUser = user(req)
      const scope = String(req.query.scope ?? '').trim().toLowerCase()
      const requestedEmpNo = String(req.query.employeeNo ?? '').trim()

      if (scope === 'team') {
        const bankWide = Boolean(authUser.CEO || authUser.roles?.includes('hr'))
        const isSupervisorOrHod = Boolean(
          bankWide ||
          authUser.HOD ||
          authUser.isSupervisor ||
          authUser.roles?.includes('hod') ||
          authUser.roles?.includes('lineManager'),
        )
        if (!isSupervisorOrHod) throw portalError('Supervisor or HOD access required', 403)
        const team = bankWide
          ? ((await fetchOData('QyHREmployee', {
              $filter: `Status eq 'Active'`,
              $top: 500,
            }).catch(() => [])) as ODataRecord[])
          : await fetchSupervisorTeamStaff(authUser)
        const empList = [
          authUser.employeeNo,
          ...team.map((emp) => text(emp, ['No', 'EmployeeNo', 'Employee_No'])),
        ].filter(Boolean)
        const uniqueEmpNos = [...new Set(empList.map((no) => no.trim()).filter(Boolean))]
        const allRows: ODataRecord[] = []
        for (let offset = 0; offset < uniqueEmpNos.length; offset += 10) {
          const chunk = uniqueEmpNos.slice(offset, offset + 10)
          const filter = chunk.map((no) => `StaffNo eq '${odataString(no)}'`).join(' or ')
          const rows = (await fetchOData('QyAttendanceLedger', {
            $filter: filter,
            $top: 500,
          }).catch(() => [])) as ODataRecord[] | null
          for (const row of Array.isArray(rows) ? rows : []) allRows.push(row)
        }
        const empByNo = new Map<string, ODataRecord>()
        for (const emp of team) {
          const no = text(emp, ['No', 'EmployeeNo', 'Employee_No']).trim().toUpperCase()
          if (no) empByNo.set(no, emp)
        }
        const mapped = allRows
          .map((row) => {
            const empNo = text(row, ['StaffNo', 'EmployeeNo']).trim()
            const emp = empByNo.get(empNo.toUpperCase())
            return attendanceRow(row, authUser, {
              employeeNo: empNo,
              staffName: emp ? employeeDisplayName(emp) || empNo : undefined,
              jobTitle: emp ? text(emp, ['JobTitle', 'Job_Title']) : undefined,
              department: emp
                ? text(emp, ['GlobalDimension2Name', 'GlobalDimension2Code', 'GlobalDimension1Code'])
                : undefined,
            })
          })
          .sort((a, b) => String(b.date).localeCompare(String(a.date)))
        res.json({ rows: mapped })
        return
      }

      const target = await resolveAuthorizedTeamMember(authUser, requestedEmpNo)
      const rows = (await fetchOData('QyAttendanceLedger', {
        $filter: `StaffNo eq '${odataString(target.employeeNo)}'`,
      })) as ODataRecord[] | null
      const mapped = (Array.isArray(rows) ? rows : [])
        .map((row) =>
          attendanceRow(row, authUser, {
            employeeNo: target.employeeNo,
            staffName: target.record ? employeeDisplayName(target.record) || target.employeeNo : undefined,
            jobTitle: target.record ? text(target.record, ['JobTitle', 'Job_Title']) : undefined,
            department: target.record
              ? text(target.record, ['GlobalDimension2Name', 'GlobalDimension2Code', 'GlobalDimension1Code'])
              : undefined,
          }),
        )
        .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      res.json({ rows: mapped })
    }),
  )

  router.get(
    '/attendance/team',
    safe(async (req, res) => {
      const authUser = user(req)
      const isHod = Boolean(authUser.HOD || authUser.roles?.includes('hod'))
      const isSupervisorOrHod = Boolean(
        isHod ||
        authUser.isSupervisor ||
        authUser.CEO ||
        authUser.roles?.includes('lineManager'),
      )
      if (!isSupervisorOrHod) throw portalError('Supervisor or HOD access required', 403)
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Addis_Ababa' })
      // Merge active team/department staff (even if not signed in) with today's ledger.
      const staffRows = await fetchSupervisorTeamStaff(authUser)
      const staffEmpNos = (Array.isArray(staffRows) ? staffRows : [])
        .map((staff) => text(staff, ['No', 'EmployeeNo', 'Employee_No']))
        .filter(Boolean)
      const todayLedger = await fetchTodayAttendanceLedger(today, staffEmpNos)

      const ledgerByEmployee = new Map<string, ODataRecord>()
      for (const row of Array.isArray(todayLedger) ? todayLedger : []) {
        const empNo = text(row, ['StaffNo', 'EmployeeNo']).trim().toUpperCase()
        if (!empNo) continue
        const existing = ledgerByEmployee.get(empNo)
        if (!existing) {
          ledgerByEmployee.set(empNo, row)
          continue
        }
        const existingOut = attendanceClockValue(existing, ['Timeout', 'TimeOut', 'CheckOutTime', 'SignOutTime'])
        const nextOut = attendanceClockValue(row, ['Timeout', 'TimeOut', 'CheckOutTime', 'SignOutTime'])
        const existingIn = attendanceClockValue(existing, ['TimeIn', 'CheckInTime', 'SignInTime'])
        const nextIn = attendanceClockValue(row, ['TimeIn', 'CheckInTime', 'SignInTime'])
        if ((!existingOut && nextOut) || (!existingIn && nextIn)) {
          ledgerByEmployee.set(empNo, row)
        }
      }

      const team = (Array.isArray(staffRows) ? staffRows : []).map((staff) => {
        const empNo = text(staff, ['No', 'EmployeeNo', 'Employee_No'])
        const ledger = ledgerByEmployee.get(empNo.trim().toUpperCase())
        const staffName = employeeDisplayName(staff) || empNo
        const jobTitle = text(staff, ['JobTitle', 'Job_Title', 'CurrentJobTitle'])
        const dept =
          text(staff, ['GlobalDimension2Name', 'GlobalDimension2Code', 'GlobalDimension1Code']) ||
          authUser.departmentName ||
          authUser.department
        const isHeadOffice = isHeadOfficeFromEmployeeRecord(staff)
        if (ledger) {
          ledgerByEmployee.delete(empNo.trim().toUpperCase())
          return attendanceRow(ledger, authUser, {
            staffName,
            jobTitle,
            department: dept,
            employeeNo: empNo,
            isHeadOffice,
          })
        }
        return attendanceRow({}, authUser, {
          staffName,
          jobTitle,
          department: dept,
          employeeNo: empNo,
          isHeadOffice,
        })
      })

      // Only pull unrostered department ledger rows when explicitly opted in via ALLOW_HOD_DEPT_FALLBACK=true.
      if (staffRows.length === 0 && isHod && allowHodDepartmentFallback()) {
        const deptCodes = new Set(
          (await fetchHodDepartmentCodes(authUser)).map((c) => c.trim().toUpperCase()),
        )
        for (const [, ledger] of ledgerByEmployee) {
          const empNo = text(ledger, ['StaffNo', 'EmployeeNo'])
          if (empNo.trim().toUpperCase() === authUser.employeeNo.trim().toUpperCase()) continue
          const rowGd1 = text(ledger, ['GlobalDimension1Code']).trim().toUpperCase()
          const rowGd2 = text(ledger, ['GlobalDimension2Code']).trim().toUpperCase()
          if (!deptCodes.has(rowGd1) && !deptCodes.has(rowGd2)) continue
          team.push(attendanceRow(ledger, authUser, { employeeNo: empNo }))
        }
      }

      team.sort((left, right) =>
        String(left.staffName || left.employeeNo).localeCompare(String(right.staffName || right.employeeNo)),
      )
      res.json({ rows: team })
    }),
  )

  const attendanceAction = (type: 'checkin' | 'checkout') =>
    safe(async (req, res) => {
      const authUser = user(req)
      const now = new Date()
      // Hijra Bank operates in East Africa Time (Africa/Addis_Ababa, UTC+3, no DST)
      const eatDate = now.toLocaleDateString('en-CA', { timeZone: 'Africa/Addis_Ababa' })
      const eatTime = now.toLocaleTimeString('en-GB', { timeZone: 'Africa/Addis_Ababa', hour12: false })
      const macAddress = await resolveAttendanceMacForAction(req, authUser, req.body ?? {})
      const deviceId = String(req.body?.deviceId ?? '')
      if (macAddress) {
        rememberAttendanceMac(authUser.employeeNo, eatDate, macAddress)
        persistEmployeeMac(authUser.employeeNo, macAddress)
        if (deviceId) persistDeviceMac(deviceId, macAddress)
      }
      // BC User Setup User ID is often longer than Code[10] on older CuStaffPortal
      // signatures — pass a truncated safe token so SOAP binding does not fail before
      // the attendance ledger validate runs.
      const soapUserId = String(authUser.userID ?? '').slice(0, 10)
      const locationPayload = `${macAddress ? `MAC: ${macAddress}` : ''}|TIME:${eatTime}|DATE:${eatDate}`
      let result
      try {
        result = await callSoapMethod('FnCheckinCheckout', {
          employeeNo: authUser.employeeNo,
          myUserID: soapUserId,
          type,
          location: locationPayload,
        })
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        if (/too long for Business Central|must be less than or equal to \d+/i.test(message)) {
          throw portalError(
            `${message} For attendance, publish AL hotfix that copies Global Dimension codes (not Sector) onto HR Attendance Ledger, then retry Sign-In.`,
            422,
          )
        }
        throw error
      }
      const message = String(result.returnValue ?? '').trim()
      if (!message || message.toLowerCase() === 'false') {
        throw portalError(`Business Central ${type} failed`, 502)
      }
      const cleanComments = message.replace(/early by -(\d+) minutes/gi, 'early by $1 minutes')
      const earlyDepartureMin =
        type === 'checkout'
          ? attendanceMinutesFromComment(cleanComments, /early\s+by\s+(-?\d+)\s+min/i)
          : 0
      const lateDepartureMin =
        type === 'checkout'
          ? attendanceMinutesFromComment(
              cleanComments,
              /(?:signed\s+out\s+)?late\s+by\s+(-?\d+)\s+min/i,
            )
          : 0
      const minLate =
        type === 'checkin'
          ? attendanceMinutesFromComment(cleanComments, /late\s+by\s+(-?\d+)\s+min/i)
          : 0
      res.json({
        id: `${authUser.employeeNo}-${Date.now()}`,
        date: eatDate,
        checkOutDate: type === 'checkout' ? eatDate : '',
        staffName: authUser.displayName,
        employeeNo: authUser.employeeNo,
        timeIn: type === 'checkin' ? eatTime : '',
        timeOut: type === 'checkout' ? eatTime : '',
        hoursWorked: '',
        lateArrival: minLate > 0,
        minLate,
        earlyDeparture: earlyDepartureMin > 0,
        earlyDepartureMin,
        lateDeparture: lateDepartureMin > 0,
        lateDepartureMin,
        macAddress,
        location: macAddress,
        comments: cleanComments,
      })
    })
  router.post('/attendance/sign-in', attendanceAction('checkin'))
  router.post('/attendance/sign-out', attendanceAction('checkout'))

  router.get(
    '/profile/details',
    safe(async (req, res) => {
      const authUser = user(req)
      const empNo = odataString(authUser.employeeNo)
      const employmentHistoryFilter =
        `(Employee_No eq '${empNo}' or EmployeeNo eq '${empNo}' or No eq '${empNo}')`
      const employmentHistoryServices = [
        'QyEmploymentHistory',
        'QyHREmploymentHistory',
        'HREmploymentHistory',
        'EmploymentHistory',
        'QyInternalEmploymentHistory',
        'InternalEmploymentHistory',
        'Internal_Employment_History',
      ]
      const employeeDataSoapEndpoint = {
        url:
          config.BC_SOAP_EMPLOYEE_DATA_CODEUNIT_URL ??
          deriveCodeunitSoapUrl(config.BC_SOAP_CODEUNIT_URL, 'CuPortalEmployeeData'),
        namespace:
          config.BC_SOAP_EMPLOYEE_DATA_NAMESPACE ??
          codeunitSoapNamespace('CuPortalEmployeeData'),
      }
      const [employeeMerged, kin, historyRaw, qualifications, assets, jobRespSoap, empHistorySoap] = await Promise.all([
        fetchMergedEmployeeRecord(authUser.employeeNo).catch(() => null),
        fetchOData('QyHREmployeeKin', {
          $filter: `EmployeeCode eq '${odataString(authUser.employeeNo)}'`,
        }).catch(() => [] as ODataRecord[]),
        (async () => {
          for (const service of employmentHistoryServices) {
            const rows = (await fetchOData(service, {
              $filter: employmentHistoryFilter,
            }).catch(() => null)) as ODataRecord[] | null
            if (Array.isArray(rows) && rows.length > 0) return rows
          }
          return [] as ODataRecord[]
        })(),
        fetchOData('QyEmployeeQualifications', {
          $filter: `EmployeeNo eq '${odataString(authUser.employeeNo)}'`,
        }).catch(() => [] as ODataRecord[]),
        fetchOData('QyFixedAssets', {
          $filter: `ResponsibleEmployee eq '${odataString(authUser.employeeNo)}'`,
        }).catch(() => [] as ODataRecord[]),
        callSoapMethod(
          'GetEmployeeJobResponsibilities',
          { employeeNo: authUser.employeeNo },
          employeeDataSoapEndpoint,
        ).catch(() => null),
        callSoapMethod(
          'GetEmployeeEmploymentHistory',
          { employeeNo: authUser.employeeNo },
          employeeDataSoapEndpoint,
        ).catch(() => null),
      ])
      let employee = employeeMerged ?? {}
      if (!employeeMerged || Object.keys(employeeMerged).length === 0) {
        const employees = (await fetchOData('QyHREmployee', {
          $filter: `No eq '${odataString(authUser.employeeNo)}'`,
          $top: 1,
        }).catch(() => [])) as ODataRecord[] | null
        employee = Array.isArray(employees) ? employees[0] ?? {} : {}
      }
      const jobTitle =
        text(employee, ['JobTitle', 'Job_Title', 'CurrentJobTitle', 'JobTitleDescription'], authUser.jobTitle) ||
        (await resolveEmployeeJobTitleByNo(authUser.employeeNo))
      const dateOfJoin = filterBcDate(
        text(employee, [
          'EmploymentDate',
          'Employment_Date',
          'DateOfJoin',
          'DateOfJoiningtheCompany',
          'DateOfJoiningTheCompany',
          'Date_Of_Joining_the_Company',
          'HireDate',
          'DateEmployed',
          'StartEmploymentDate',
          'EmploymentStartDate',
          'JoiningDate',
          'Joining_Date',
          'DateJoined',
          'Date_Joined',
        ]),
      )
      const dateOfBirth = filterBcDate(
        text(employee, [
          'BirthDate',
          'Birth_Date',
          'DateOfBirth',
          'Date_Of_Birth',
          'DOB',
          'DateofBirth',
        ]),
      )
      const yearsOfService = yearsOfServiceFromJoin(dateOfJoin)
      const jobGrade = text(
        employee,
        [
          'JobGrade',
          'Job_Grade',
          'JobGradeCode',
          'Job_Grade_Code',
          'Grade',
          'GradeCode',
          'Grade_Code',
          'SalaryGrade',
          'Salary_Grade',
          'CurrentSalaryGrade',
          'Current_Salary_Grade',
          'PositionGrade',
          'Position_Grade',
          'JobGradeDescription',
          'Job_Grade_Description',
          'GradeDescription',
          'Grade_Description',
        ],
        authUser.jobGrade,
      )
      const phoneNumber = text(
        employee,
        ['CellPhoneNumber', 'Cell_Phone_Number', 'PhoneNo', 'Phone_No', 'PhoneNumber', 'MobilePhoneNo'],
        authUser.phoneNumber,
      )
      const gender = text(employee, ['Gender', 'Sex'], authUser.gender)
      const fullName =
        text(employee, ['FullName', 'Full_Name', 'Name']) ||
        [
          text(employee, ['FirstName', 'First_Name']),
          text(employee, ['MiddleName', 'Middle_Name']),
          text(employee, ['LastName', 'Last_Name']),
        ]
          .filter(Boolean)
          .join(' ') ||
        authUser.displayName
      const email = text(
        employee,
        ['EMail', 'Email', 'E_Mail', 'CompanyEMail', 'Company_E_Mail'],
        authUser.email,
      )
      const placeOfDuty = text(
        employee,
        ['PlaceOfDuty', 'Place_of_Duty', 'PlaceofDuty'],
        authUser.placeOfDuty,
      )
      const responsibleCenter = text(
        employee,
        ['ResponsibilityCenter', 'Responsibility_Center'],
        authUser.responsibleCenter,
      )
      const org = await resolveEmployeeOrgDisplayFields(employee, authUser)
      res.json({
        fullName,
        email,
        placeOfDuty,
        responsibleCenter,
        jobTitle,
        jobGrade,
        phoneNumber,
        gender,
        departmentName: org.departmentName || authUser.departmentName,
        departmentCode: org.departmentCode || authUser.department,
        sector: text(employee, ['Sector', 'SectorName', 'Sector_Name']),
        division: org.division,
        district: org.district,
        branchName: org.branchName,
        branchCode: org.branchCode,
        maritalStatus: text(employee, ['MaritalStatus', 'Marital_Status']),
        employmentType:
          employmentTypeLabel(
            text(employee, [
              'EmployementType',
              'EmployeeContractType',
              'Employee_Contract_Type',
              'EmploymentType',
              'Employment_Type',
              'ContractType',
              'Contract_Type',
              'EmployeeType',
              'Employee_Type',
              'StaffType',
              'Staff_Type',
              'EmploymentStatus',
              'Employment_Status',
              'EmploymentCategory',
              'Employment_Category',
              'EmployeesType',
              'Employee_Type_Code',
              'ContractStatus',
            ]),
          ) || '—',
        employmentDate: dateOfJoin,
        dateOfJoin,
        yearsOfService,
        contractStartDate: filterBcDate(
          text(employee, [
            'ContractStartDate',
            'Contract_Start_Date',
            'ContractStart',
            'StartDate',
            'EmploymentDate',
            'Employment_Date',
            'DateOfJoiningtheCompany',
            'ActingjobStartDate',
          ]),
        ),
        contractEndDate: filterBcDate(
          text(employee, [
            'ContractEndDate',
            'Contract_End_Date',
            'EndofContractDate',
            'ContractExpiryDate',
            'Contract_Expiry_Date',
            'ContractEnd',
            'EndDate',
            'ContractExpirationDate',
            'TemporaryjobExpiryDate',
            'ActingjobExpiryDate',
          ]),
        ),
        probationEndDate: filterBcDate(
          text(employee, [
            'EndOfProbationDate',
            'End_Of_Probation_Date',
            'ProbationEndDate',
            'Probation_End_Date',
            'ProbationEnd',
            'ConfirmationDate',
            'Confirmation_Date',
            'DateConfirmed',
            'Probation_Date',
          ]),
        ),
        confirmationDate: filterBcDate(
          text(employee, [
            'ConfirmationDate',
            'Confirmation_Date',
            'DateConfirmed',
            'Date_Confirmed',
            'EndOfProbationDate',
            'ProbationEndDate',
            'Probation_End_Date',
          ]),
        ),
        birthDate: dateOfBirth,
        dateOfBirth,
        lastPromotionDate: filterBcDate(
          text(employee, [
            'DemotionTransferPromotionDate',
            'LastPromotionDate',
            'Last_Promotion_Date',
            'PromotionDate',
            'Promotion_Date',
            'DateOfLastPromotion',
          ]),
        ),
        retirementDate: filterBcDate(
          text(employee, ['Retirementdate', 'RetirementDate', 'Retirement_Date', 'ExpectedRetirementDate']),
        ),
        lastDateWorked: filterBcDate(
          text(employee, ['LastDateWorked', 'Last_Date_Worked', 'TerminationDate', 'DateLeft']),
        ),
        nextOfKin: (Array.isArray(kin) ? kin : []).map((row) => ({
          // BC's dependants/kin query splits the name into "Other Names" + "SurName".
          name:
            [text(row, ['OtherNames', 'Other_Names']), text(row, ['SurName', 'Sur_Name', 'Surname'])]
              .filter(Boolean)
              .join(' ')
              .trim() || text(row, ['Name', 'FullName', 'KinName', 'Kin_Name', 'NextOfKinName']),
          relationship: text(row, ['Relationship', 'KinRelationship', 'Kin_Relationship']),
          phone: text(row, [
            'HomeTelNo',
            'Home_Tel_No',
            'OfficeTelNo',
            'Office_Tel_No',
            'PhoneNo',
            'PhoneNumber',
            'Phone_No',
          ]),
          address: text(row, ['Address', 'KinAddress', 'Kin_Address']),
        })),
        employmentHistory: (() => {
          let soapHistory: ODataRecord[] = []
          const rawSoap = String(empHistorySoap?.returnValue ?? '').trim()
          if (rawSoap) {
            try {
              const parsed = JSON.parse(rawSoap)
              if (Array.isArray(parsed)) soapHistory = parsed as ODataRecord[]
            } catch {
              soapHistory = []
            }
          }
          const sourceRows =
            soapHistory.length > 0 ? soapHistory : Array.isArray(historyRaw) ? historyRaw : []
          const mapped = sourceRows
            .map((row) => {
              const reason = text(row, [
                'reasonForChange',
                'Reason_for_Change',
                'ReasonForChange',
                'Reason_For_Change',
                'Type',
                'EmploymentType',
              ])
              const company = text(row, [
                'companyName',
                'Company_Name',
                'CompanyName',
                'Employer',
                'Organisation',
                'Organization',
              ])
              const isCurrent =
                row.current === true ||
                String(row.current ?? '').toLowerCase() === 'true'
              const isInternal =
                /promotion|demotion|transfer|employment|acting|temporary|delegation|internal/i.test(
                  `${reason} ${company}`,
                ) || !company
              const rawTo = filterBcDate(
                text(row, ['toDate', 'To_Date', 'ToDate', 'EndDate', 'To']),
              )
              return {
                organisation: company || 'Hijra Bank',
                position: text(row, ['jobTitle', 'Job_Title', 'JobTitle', 'Position', 'Job']),
                fromDate: filterBcDate(
                  text(row, ['fromDate', 'From', 'FromDate', 'StartDate', 'From_Date']),
                ),
                toDate: rawTo || 'Present',
                type: reason || (isCurrent ? 'Current' : isInternal ? 'Internal' : 'External'),
              }
            })
            .sort((left, right) => (left.fromDate || '').localeCompare(right.fromDate || ''))
          // Only synthesize a single current-role row when BC has zero history records.
          if (mapped.length === 0) {
            const organisation =
              text(employee, ['CompanyName', 'Company_Name', 'Company', 'Employer']) || 'Hijra Bank'
            const position =
              jobTitle ||
              text(employee, ['JobTitle', 'Job_Title', 'CurrentJobTitle'], authUser.jobTitle) ||
              '—'
            mapped.push({
              organisation,
              position,
              fromDate: dateOfJoin,
              toDate: 'Present',
              type: 'Current',
            })
          }
          return mapped
        })(),
        qualifications: (Array.isArray(qualifications) ? qualifications : []).map((row) => ({
          title: text(row, ['Qualification', 'Description', 'HighestQualification']),
          institution: text(row, ['Institution', 'InstitutionName']),
          year: filterBcDate(text(row, ['Year', 'CompletionYear', 'ToDate', 'FromDate'])) ||
            text(row, ['Year', 'CompletionYear']),
          level: text(row, ['HighestQualification', 'Type', 'Rank', 'Level', 'QualificationType']),
        })),
        assignedAssets: (Array.isArray(assets) ? assets : []).map((row) => ({
          tagNumber: text(row, ['No', 'FATagNumber']),
          description: text(row, ['Description']),
          assignedDate: text(row, ['AcquisitionDate', 'AssignedDate']),
          status: text(row, ['Status'], 'Active'),
        })),
        jobResponsibilities: await (async () => {
          const parsedSoap = (() => {
            try {
              const raw = String(jobRespSoap?.returnValue ?? '').trim()
              if (!raw) return null
              const parsed = JSON.parse(raw)
              return Array.isArray(parsed) ? parsed : null
            } catch {
              return null
            }
          })()
          if (parsedSoap && parsedSoap.length > 0) {
            return parsedSoap.map((row: ODataRecord) => ({
              code: text(row, ['code', 'ResponsibilityCode']),
              jobId: text(row, ['jobId', 'JobID']),
              description: text(row, ['description', 'ResponsibilityDescription']),
              remarks: text(row, ['remarks', 'Remarks']),
              startDate: filterBcDate(text(row, ['startDate', 'StartDate'])),
              endDate: filterBcDate(text(row, ['endDate', 'EndDate'])),
            }))
          }
          const jobId = text(employee, ['JobID', 'Job_ID', 'ActingJobID', 'TemporaryJobID'])
          if (!jobId) return []
          for (const service of ['QyEmployeeResponsibilities', 'QyHRJobResponsibilities', 'HRJobResponsibilities']) {
            const rows = (await fetchOData(service, {
              $filter: `JobID eq '${odataString(jobId)}' or Job_ID eq '${odataString(jobId)}' or Position eq '${odataString(jobId)}'`,
            }).catch(() => null)) as ODataRecord[] | null
            if (Array.isArray(rows) && rows.length > 0) {
              return rows.map((row) => ({
                code: text(row, ['ResponsibilityCode', 'Responsibility_Code']),
                jobId: text(row, ['JobID', 'Job_ID'], jobId),
                description: text(row, ['ResponsibilityDescription', 'Responsibility_Description']),
                remarks: text(row, ['Remarks']),
                startDate: filterBcDate(text(row, ['StartDate', 'Start_Date'])),
                endDate: filterBcDate(text(row, ['EndDate', 'End_Date'])),
              }))
            }
          }
          return []
        })(),
      })
    }),
  )

  const employeeDataSoapEndpoint = {
    url:
      config.BC_SOAP_EMPLOYEE_DATA_CODEUNIT_URL ??
      deriveCodeunitSoapUrl(config.BC_SOAP_CODEUNIT_URL, 'CuPortalEmployeeData'),
    namespace:
      config.BC_SOAP_EMPLOYEE_DATA_NAMESPACE ??
      codeunitSoapNamespace('CuPortalEmployeeData'),
  }

  async function fetchTrainingHistoryRowsForEmployee(employeeNo: string): Promise<ODataRecord[]> {
    try {
      const soapResult = await callSoapMethod(
        'GetEmployeeTrainingHistory',
        { employeeNo },
        employeeDataSoapEndpoint,
      )
      const raw = String(soapResult.returnValue ?? '').trim()
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) return parsed as ODataRecord[]
      }
    } catch {
      // Fall back to OData query when SOAP method is not yet published.
    }
    const odataRows = (await fetchOData('QyEmployeeTrainingHistory', {
      $filter: `EmployeeNo eq '${odataString(employeeNo)}'`,
    }).catch(() => [])) as ODataRecord[] | null
    return Array.isArray(odataRows) ? odataRows : []
  }

  async function fetchTrainingCourseTitleMap(): Promise<Map<string, string>> {
    const map = new Map<string, string>()
    const services = ['QyTrainingCourses', 'QyHRTrainingCourses', 'HRTrainingCourses']
    for (const service of services) {
      try {
        const rows = (await fetchOData(service, {})) as ODataRecord[] | null
        if (!Array.isArray(rows) || rows.length === 0) continue
        for (const row of rows) {
          const code = text(row, ['CourseCode', 'Course_Code', 'Code']).trim()
          const title = text(row, [
            'CourseTittle',
            'CourseTitle',
            'Course_Title',
            'CourseName',
            'Course_Name',
            'Description',
          ]).trim()
          if (code && title) map.set(code.toLowerCase(), title)
        }
        if (map.size > 0) return map
      } catch (err) {
        console.warn(`[trainings] Failed to load ${service}:`, err instanceof Error ? err.message : err)
      }
    }
    return map
  }

  function resolveTrainingCourseName(
    candidates: Array<string | undefined>,
    courseTitleMap: Map<string, string>,
  ) {
    for (const candidate of candidates) {
      const trimmed = String(candidate ?? '').trim()
      if (!trimmed) continue
      const mapped = courseTitleMap.get(trimmed.toLowerCase())
      if (mapped) return mapped
    }
    for (const candidate of candidates) {
      const trimmed = String(candidate ?? '').trim()
      if (trimmed) return trimmed
    }
    return '—'
  }

  async function buildEmployeeTrainingsList(
    employeeNo: string,
    defaultDepartment = '',
    courseTitleMap?: Map<string, string>,
  ) {
    const [historyRows, appRows, titleMap] = await Promise.all([
      fetchTrainingHistoryRowsForEmployee(employeeNo),
      fetchOData('QyTrainingApplicationHeader', {
        $filter: `EmployeeNo eq '${odataString(employeeNo)}'`,
      }).catch(() => [] as ODataRecord[]),
      courseTitleMap ? Promise.resolve(courseTitleMap) : fetchTrainingCourseTitleMap(),
    ])

    const mappedHistory = historyRows.map((row) => {
      const entryNo = text(row, ['entryNo', 'EntryNo', 'Entry_No'])
      const trainingPlanNo = text(row, ['trainingPlanNo', 'TrainingPlanNo', 'Training_Plan_No'])
      const courseCode = text(row, ['courseCode', 'CourseCode', 'Course_Code'])
      const trainingTitle = text(row, ['trainingTitle', 'TrainingTitle', 'Training_Title'])
      const courseTitle = text(row, ['courseTitle', 'CourseTitle', 'Course_Title'])
      const startDate = filterBcDate(text(row, ['startDate', 'TrainingStartDate', 'Training_Start_Date']))
      const endDate = filterBcDate(text(row, ['endDate', 'TrainingEndDate', 'Training_End_Date']))
      const completionDate = filterBcDate(text(row, ['completionDate', 'CompletionDate', 'Completion_Date']))
      const trainer = text(row, ['trainerName', 'TrainerName', 'Trainer_Name']) ||
        text(row, ['providerName', 'ProviderName', 'Provider_Name'])
      const provider = text(row, ['providerName', 'ProviderName', 'Provider_Name'])
      const location = text(row, ['venue', 'Venue']) || defaultDepartment
      const finalResult = text(row, ['finalResult', 'FinalResult', 'Final_Result']) || 'Completed'
      const certObtained =
        row.certificateObtained === true ||
        row.CertificateObtained === true ||
        String(row.certificateObtained ?? row.CertificateObtained ?? '').toLowerCase() === 'true'
      const certNo = text(row, ['certificateNo', 'CertificateNo', 'Certificate_No'])
      return {
        applicationNo: trainingPlanNo || (entryNo ? `ETH-${entryNo}` : courseCode),
        trainingPlanNo,
        courseCode,
        course: resolveTrainingCourseName([trainingTitle, courseTitle, courseCode], titleMap),
        fromDate: startDate,
        toDate: endDate || completionDate,
        completionDate,
        trainer: trainer || provider,
        provider,
        location,
        status: 'Completed',
        result: certNo ? `${finalResult} (Cert: ${certNo})` : certObtained ? `${finalResult} (Certified)` : finalResult,
        certificateNo: certNo,
        purpose: '',
        year: (completionDate || endDate || startDate).slice(0, 4),
        source: 'history' as const,
      }
    })

    const mappedApps = await Promise.all(
      (Array.isArray(appRows) ? appRows : []).map(async (row) => {
        const applicationNo = text(row, ['ApplicationNo', 'Application_No', 'No'])
        const courseTitle = text(row, ['CourseTitle', 'Course_Title', 'TrainingNeed'])
        let assessment: ODataRecord | null = null
        if (applicationNo) {
          try {
            const assessmentResult = await callSoapMethod(
              'GetTrainingAssessment',
              { applicationNo },
              trainingSoapEndpoint,
            )
            assessment = JSON.parse(String(assessmentResult.returnValue ?? '{}')) as ODataRecord
          } catch {
            assessment = null
          }
        }
        const periodStart = filterBcDate(String(assessment?.periodStart ?? ''))
        const periodEnd = filterBcDate(String(assessment?.periodEnd ?? ''))
        const courseCode = text(row, ['CourseCode', 'Course_Code']) || String(assessment?.trainingNeed ?? '')
        const otherTrainingName = String(assessment?.otherTrainingName ?? '').trim()
        return {
          applicationNo,
          trainingPlanNo: '',
          courseCode,
          course: resolveTrainingCourseName(
            [otherTrainingName, String(assessment?.trainingNeed ?? ''), courseTitle, courseCode],
            titleMap,
          ),
          fromDate: periodStart,
          toDate: periodEnd,
          completionDate: '',
          trainer: String(assessment?.vendor ?? ''),
          provider: String(assessment?.vendor ?? ''),
          location: String(assessment?.department ?? defaultDepartment ?? ''),
          status: text(row, ['Status', 'ApprovalStatus']),
          result: String(assessment?.remark ?? ''),
          certificateNo: '',
          purpose: String(assessment?.purpose ?? text(row, ['PurposeofTraining', 'Purpose_of_Training'])),
          year: periodStart
            ? periodStart.slice(0, 4)
            : text(row, ['ApplicationDate', 'Application_Date']).slice(0, 4),
          source: 'application' as const,
        }
      }),
    )

    return [...mappedHistory, ...mappedApps]
  }

  router.get(
    '/profile/trainings',
    safe(async (req, res) => {
      const authUser = user(req)
      const rows = await buildEmployeeTrainingsList(authUser.employeeNo, authUser.departmentName ?? '')
      res.json({ rows })
    }),
  )

  router.get(
    '/profile/team-trainings',
    safe(async (req, res) => {
      const authUser = user(req)
      const bankWide = Boolean(authUser.CEO || authUser.roles?.includes('hr'))
      const hasSupervisorRole = Boolean(
        authUser.HOD ||
        authUser.isSupervisor ||
        authUser.canApprove ||
        authUser.roles?.includes('hod') ||
        authUser.roles?.includes('lineManager'),
      )

      let staffRows: ODataRecord[] = []
      if (bankWide) {
        staffRows = (await fetchOData('QyHREmployee', {
          $filter: `Status ne 'InActive'`,
          $top: 500,
        }).catch(() => [])) as ODataRecord[]
      } else {
        staffRows = await fetchSupervisorTeamStaff(authUser)
        if (!hasSupervisorRole && staffRows.length === 0) {
          throw portalError(
            'Only supervisors, HODs, HR, or CEO can view team training history.',
            403,
            'SUPERVISOR_ONLY',
          )
        }
      }

      const courseTitleMap = await fetchTrainingCourseTitleMap()
      const teamRows = await mapInBatches(staffRows, 6, async (emp) => {
        const empNo = text(emp, ['No', 'EmployeeNo', 'Employee_No'])
        if (!empNo) return []
        const empName =
          text(emp, ['FullName', 'Name']) ||
          employeeDisplayName(emp) ||
          empNo
        const dept = text(emp, [
          'DepartmentName',
          'GlobalDimension2Name',
          'GlobalDimension2Code',
          'DepartmentCode',
          'DistrictName',
          'Branch_Name',
        ])
        const jobTitle = text(emp, ['JobTitle', 'Job_Title'])
        const items = await buildEmployeeTrainingsList(empNo, dept, courseTitleMap)
        return items.map((item) => ({
          ...item,
          employeeNo: empNo,
          employeeName: empName,
          department: dept,
          jobTitle,
        }))
      })

      res.json({ rows: teamRows.flat() })
    }),
  )

  router.get(
    '/training/needs',
    safe(async (req, res) => {
      const authUser = user(req)
      const bankWide = Boolean(authUser.CEO || authUser.roles?.includes('hr'))
      const hasSupervisorRole = Boolean(
        authUser.HOD ||
        authUser.isSupervisor ||
        authUser.canApprove ||
        authUser.roles?.includes('hod') ||
        authUser.roles?.includes('lineManager'),
      )

      const allowedEmployees = new Set<string>([authUser.employeeNo.trim().toUpperCase()].filter(Boolean))
      const allowedUsers = new Set<string>(
        (await approverIdCandidates(authUser)).map((id) => id.trim().toUpperCase()),
      )
      const allowedDepts = new Set<string>()
      if (!bankWide && hasSupervisorRole) {
        const [teamStaff, hodDepts] = await Promise.all([
          fetchSupervisorTeamStaff(authUser).catch(() => [] as ODataRecord[]),
          fetchHodDepartmentCodes(authUser).catch(() => [] as string[]),
        ])
        for (const emp of Array.isArray(teamStaff) ? teamStaff : []) {
          const empNo = text(emp, ['No', 'EmployeeNo', 'Employee_No']).trim().toUpperCase()
          if (empNo) allowedEmployees.add(empNo)
          const uid = text(emp, ['UserID', 'User_ID']).trim().toUpperCase()
          if (uid) allowedUsers.add(uid)
        }
        for (const dept of hodDepts) {
          if (dept.trim()) allowedDepts.add(dept.trim().toUpperCase())
        }
      }

      let rawNeeds: ODataRecord[] = []
      for (const service of ['QyTrainingNeeds', 'HRTrainingNeedsAnalysis', 'TrainingNeeds']) {
        const fetched = (await fetchOData(service, { $top: 500 }).catch(() => null)) as
          | ODataRecord[]
          | null
        if (Array.isArray(fetched)) {
          rawNeeds = fetched
          break
        }
      }

      const byCode = new Map<string, Record<string, unknown>>()
      for (const row of rawNeeds) {
        const code = text(row, ['Code'])
        if (!code) continue
        const rowEmp = text(row, ['EmployeeNo', 'Employee_No']).trim().toUpperCase()
        const rowUser = text(row, ['UserID', 'User_ID']).trim().toUpperCase()
        const rowDept = text(row, ['Department', 'DepartmentName', 'Directorate']).trim().toUpperCase()
        if (!bankWide) {
          const matchesEmp = rowEmp && allowedEmployees.has(rowEmp)
          const matchesUser = rowUser && allowedUsers.has(rowUser)
          const matchesDept = hasSupervisorRole && rowDept && allowedDepts.has(rowDept)
          if (!matchesEmp && !matchesUser && !matchesDept) continue
        }
        byCode.set(code.toUpperCase(), {
          code,
          description: text(row, ['Description', 'CourseVersionDescription']),
          courseCode: text(row, ['CourseCode', 'Course_Code']),
          employeeNo: text(row, ['EmployeeNo', 'Employee_No']),
          employeeName: text(row, ['EmployeeName', 'Employee_Name']),
          department: text(row, ['DepartmentName', 'Department', 'DirectorateName', 'Directorate']),
          directorate: text(row, ['DirectorateName', 'Directorate']),
          needSource: text(row, ['NeedSource', 'Need_Source']) || 'Employee',
          proposedStartDate: text(row, ['ProposedStartDate', 'Proposed_Start_Date']),
          proposedEndDate: text(row, ['ProposedEndDate', 'Proposed_End_Date']),
          duration: number(row, ['Duration']),
          durationUnits: text(row, ['DurationUnits', 'Duration_Units']) || 'Days',
          participants: Math.round(number(row, ['NoofParticipants', 'No_of_Participants', 'NoofRequiredParticipants'])),
          costOfTraining: number(row, ['CostOfTraining', 'Cost_Of_Training']),
          quarterOffered: text(row, ['QuarterOffered', 'Quarter_Offered']),
          status: text(row, ['Status']) || 'Open',
          trainingStatus: text(row, ['TrainingStatus', 'Training_Status']),
          applicationDate: text(row, ['ApplicationDate', 'Application_Date']),
          closed: row.Closed === true || String(row.Closed ?? '').toLowerCase() === 'true',
        })
      }

      // Always include the user's submitted Training Need Assessments as fallback
      // if QyTrainingNeeds is not yet published in Business Central.
      if (byCode.size === 0) {
        const fallbackRows = await mappedModuleRows('training', authUser).catch(
          () => [] as Array<Record<string, unknown>>,
        )
        for (const item of fallbackRows) {
          const rec = item as Record<string, unknown>
          const payload = (rec.payload as Record<string, unknown> | undefined) ?? {}
          const appNo = String(rec.requestNo ?? rec.id ?? '').replace(/^training-/, '')
          const tnaCode = `TNA-${appNo}`.slice(0, 20)
          byCode.set(tnaCode.toUpperCase(), {
            code: tnaCode,
            description: String(
              payload.otherTrainingName || payload.trainingNeed || rec.title || 'Training Need',
            ),
            courseCode: String(payload.trainingCourseCode ?? ''),
            employeeNo: String(rec.employeeNo ?? payload.employeeNo ?? authUser.employeeNo),
            employeeName: String(rec.employeeName ?? payload.employeeName ?? authUser.displayName),
            department: String(payload.department ?? rec.departmentName ?? rec.departmentCode ?? ''),
            directorate: '',
            needSource: 'Employee',
            proposedStartDate: String(payload.periodStart ?? ''),
            proposedEndDate: String(payload.periodEnd ?? ''),
            duration: Number(payload.durationDays ?? 0),
            durationUnits: 'Days',
            participants: Number(payload.participants ?? 1),
            costOfTraining: Number(String(payload.estimatedBudget ?? '').replace(/[^0-9.]/g, '')) || 0,
            quarterOffered: String(payload.quarter ?? ''),
            status: String(rec.status ?? 'Open'),
            trainingStatus: '',
            applicationDate: String(rec.createdAt ?? '').slice(0, 10),
            closed: false,
          })
        }
      }

      const rows = [...byCode.values()].sort((a, b) =>
        String(b.applicationDate || b.code).localeCompare(String(a.applicationDate || a.code)),
      )
      res.json({ rows })
    }),
  )

  router.get(
    '/debug/employee-salary',
    safe(async (req, res) => {
      const authUser = user(req)
      const employeeNo =
        typeof req.query.employeeNo === 'string' && req.query.employeeNo.trim()
          ? req.query.employeeNo.trim()
          : authUser.employeeNo
      const customerNo = typeof req.query.customerNo === 'string' ? req.query.customerNo.trim() : ''
      if (!employeeNo) throw portalError('employeeNo is required', 400)
      res.json(await probeEmployeeSalarySources(employeeNo, { customerNo }))
    }),
  )

  router.get(
    '/profile/attachments',
    safe(async (req, res) => {
      const authUser = user(req)
      const rows = await fetchOData('QyDocumentAttachments', {
        $filter:
          `No eq '${odataString(authUser.employeeNo)}'` +
          ' and TableID eq 50746',
      }).catch(() => [] as ODataRecord[])
      res.json({ rows: mapAttachments(rows) })
    }),
  )

  router.get(
    '/profile/attachments/:attachmentId/download',
    safe(async (req, res) => {
      const authUser = user(req)
      const result = await callSoapMethod('GetDocumentAttachment', {
        docNo: authUser.employeeNo,
        attachmentID: req.params.attachmentId,
        tableID: 50746,
      })
      if (!result.returnValue) throw portalError('Employee attachment was not found', 404)
      const fileName = String(req.query.fileName ?? 'employee-attachment').replaceAll('"', '')
      res.setHeader('Content-Type', String(req.query.fileType ?? 'application/octet-stream'))
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`)
      res.send(Buffer.from(result.returnValue, 'base64'))
    }),
  )

  router.get(
    '/profile/experience-letters',
    safe(async (req, res) => {
      const authUser = user(req)
      const rows = await listEmployeeWorkExperienceLetters(authUser.employeeNo)
      res.json({ rows })
    }),
  )

  router.get(
    '/profile/experience-letters/:requestNo/pdf',
    safe(async (req, res) => {
      const authUser = user(req)
      const requestNo = String(req.params.requestNo ?? '').trim()
      if (!requestNo) throw portalError('Work experience letter request number is required', 422)
      const pdf = await getEmployeeWorkExperienceLetterPdf(requestNo, authUser.employeeNo)
      res.setHeader('Content-Type', pdf.contentType)
      res.setHeader('Content-Disposition', `attachment; filename="${pdf.fileName}"`)
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.send(pdf.buffer)
    }),
  )

  router.get(
    '/documents',
    safe(async (_req, res) => {
      const rows = (await fetchOData('PgHrDownloads')) as ODataRecord[] | null
      res.json({
        rows: (Array.isArray(rows) ? rows : []).map((row) => {
          const id = text(row, ['No', 'Code', 'SystemId'])
          return {
            id,
            title: text(row, ['Description', 'Title', 'Name'], id),
            category: text(row, ['Category', 'DocumentType'], 'HR'),
            updated: text(row, ['LastModifiedDateTime', 'Date', 'UpdatedAt']),
            fileName: text(row, ['FileName'], `${id || 'policy-document'}.pdf`),
            mimeType: 'application/pdf',
          }
        }),
      })
    }),
  )

  router.get(
    '/documents/:id/download',
    safe(async (req, res) => {
      const result = await callSoapMethod('FnGetDocumentAttachmentBase64', {
        docNo: req.params.id,
        tableID: 51007,
      })
      if (!result.returnValue) throw portalError('Document attachment was not found', 404)
      const bytes = Buffer.from(result.returnValue, 'base64')
      res.setHeader('Content-Type', 'application/pdf')
      res.setHeader('Content-Disposition', `attachment; filename="${req.params.id}.pdf"`)
      res.send(bytes)
    }),
  )

  router.post(
    '/work-tickets',
    safe(async (req, res) => {
      const spec = findModuleSpec('work-tickets')
      if (!spec) throw portalError('Work tickets are not configured', 501)
      const ticketNo = await createPortalModuleRequest(spec, user(req), req.body ?? {})
      const [tickets] = await Promise.all([
        fetchOData('QyWorkTickets', {
          $filter: `TicketNo eq '${odataString(ticketNo)}'`,
          $top: 1,
        }) as Promise<ODataRecord[] | null>,
      ])
      const row = Array.isArray(tickets) ? tickets[0] : undefined
      res.status(201).json({
        id: ticketNo,
        ticketNo,
        previousTicketNo: text(row ?? {}, ['PreviousWTNo']),
        gkNo: text(row ?? {}, ['GKNo']),
        type: text(row ?? {}, ['Type']),
        department: text(row ?? {}, ['DepartmentName', 'Department']),
        status: text(row ?? {}, ['Status'], 'Open'),
        lines: [],
      })
    }),
  )

  router.post(
    '/work-tickets/:ticketNo/flight',
    safe(async (req, res) => {
      const ticketNo = String(req.params.ticketNo)
      const ticketClassRaw = String(req.body?.ticketClass ?? '1')
      const ticketClass =
        ticketClassRaw.toLowerCase() === 'business' || ticketClassRaw === '2' ? 2 : 1
      const result = await callSoapMethod(
        'SaveWorkTicketFlightDetails',
        {
          ticketNo,
          travelerEmployeeNo: req.body?.travelerEmployeeNo ?? user(req).employeeNo,
          flightFrom: req.body?.flightFrom ?? '',
          flightTo: req.body?.flightTo ?? '',
          departureDate: req.body?.departureDate ?? '',
          returnDate: req.body?.returnDate ?? '',
          ticketClass,
          airlinePreference: req.body?.airlinePreference ?? '',
          justification: req.body?.justification ?? '',
        },
        facilitySoapEndpoint,
      )
      if (String(result.returnValue).toLowerCase() !== 'true') {
        throw portalError('Business Central did not save the flight-booking details', 502)
      }
      res.json({ ok: true })
    }),
  )

  router.post(
    '/work-tickets/:ticketNo/lines',
    safe(async (req, res) => {
      const spec = findModuleSpec('work-tickets')
      if (!spec) throw portalError('Work tickets are not configured', 501)
      const ticketNo = String(req.params.ticketNo)
      await savePortalModuleLine(spec, user(req), ticketNo, req.body ?? {})
      res.status(201).json({ ok: true })
    }),
  )

  router.get(
    '/work-tickets',
    safe(async (req, res) => {
      const authUser = user(req)
      const [rows, flights, approvals] = await Promise.all([
        fetchOData('QyWorkTickets') as Promise<ODataRecord[] | null>,
        fetchOData('QyWorkTicketFlight').catch(() => [] as ODataRecord[]) as Promise<
          ODataRecord[] | null
        >,
        fetchOData('QyApprovalEntry', {
          $filter: `TableID eq ${APPROVAL_TABLE_IDS.workTicket}`,
          $top: 1000,
        }).catch(() => [] as ODataRecord[]) as Promise<ODataRecord[] | null>,
      ])
      const flightsByTicket = new Map(
        (Array.isArray(flights) ? flights : []).map((flight) => [
          text(flight, ['TicketNo']),
          flight,
        ]),
      )
      const approvalsByTicket = new Map<string, ODataRecord[]>()
      for (const approval of Array.isArray(approvals) ? approvals : []) {
        const documentNo = text(approval, ['DocumentNo', 'Document_No'])
        const bucket = approvalsByTicket.get(documentNo) ?? []
        bucket.push(approval)
        approvalsByTicket.set(documentNo, bucket)
      }
      res.json({
        rows: (Array.isArray(rows) ? rows : []).map((row) => {
          const ticketNo = text(row, ['TicketNo', 'No'])
          return {
            id: ticketNo,
            ticketNo,
            previousTicketNo: text(row, ['PreviousWTNo']),
            gkNo: text(row, ['GKNo']),
            type: text(row, ['Type']),
            department: text(row, ['DepartmentName', 'Department']),
            status: resolveModuleRequestStatus(row, 'workTickets', approvalsByTicket.get(ticketNo) ?? []),
            employeeNo: text(row, ['EmployeeNo'], authUser.employeeNo),
            ...workTicketFlight(flightsByTicket.get(ticketNo)),
          }
        }),
      })
    }),
  )

  router.get(
    '/work-tickets/:ticketNo',
    safe(async (req, res) => {
      const ticketNo = String(req.params.ticketNo)
      const [tickets, lines, flights, approvals] = await Promise.all([
        fetchOData('QyWorkTickets', {
          $filter: `TicketNo eq '${odataString(ticketNo)}'`,
          $top: 1,
        }) as Promise<ODataRecord[] | null>,
        fetchOData('QyWorkTicketLines', {
          $filter: `TicketNo eq '${odataString(ticketNo)}'`,
        }).catch(() => [] as ODataRecord[]),
        fetchOData('QyWorkTicketFlight', {
          $filter: `TicketNo eq '${odataString(ticketNo)}'`,
          $top: 1,
        }).catch(() => [] as ODataRecord[]),
        fetchOData('QyApprovalEntry', {
          $filter:
            `DocumentNo eq '${odataString(ticketNo)}' and ` +
            `TableID eq ${APPROVAL_TABLE_IDS.workTicket}`,
        }).catch(() => [] as ODataRecord[]),
      ])
      const row = Array.isArray(tickets) ? tickets[0] : undefined
      const flight = Array.isArray(flights) ? flights[0] : undefined
      if (!row) throw portalError('Work ticket was not found', 404)
      res.json({
        id: ticketNo,
        ticketNo,
        previousTicketNo: text(row, ['PreviousWTNo']),
        gkNo: text(row, ['GKNo']),
        type: text(row, ['Type']),
        department: text(row, ['DepartmentName', 'Department']),
        status: resolveModuleRequestStatus(
          row,
          'workTickets',
          Array.isArray(approvals) ? approvals : [],
        ),
        ...workTicketFlight(flight),
        lines: (Array.isArray(lines) ? lines : []).map((line, index) => ({
          id: text(line, ['LineNo', 'Line_No', 'SystemId'], String(index + 1)),
          lineNo: text(line, ['LineNo', 'Line_No'], String(index + 1)),
          driverName: text(line, ['DriverName']),
          departureFrom: text(line, ['DepartureFrom']),
          destination: text(line, ['Destination']),
          workDate: text(line, ['WorkDate']),
          authorizingOfficerName: text(line, ['AuthorizingOfficerName']),
        })),
      })
    }),
  )

  router.post(
    '/work-tickets/:ticketNo/confirmation',
    safe(async (req, res) => {
      const confirmationNo = String(req.body?.confirmationNo ?? '').trim()
      if (!confirmationNo) throw portalError('Booking confirmation number is required')
      const result = await callSoapMethod(
        'ConfirmWorkTicketBooking',
        {
          ticketNo: req.params.ticketNo,
          confirmationNo,
          myUserID: user(req).userID,
        },
        facilitySoapEndpoint,
      )
      if (String(result.returnValue).toLowerCase() !== 'true') {
        throw portalError('Business Central did not confirm the flight booking', 502)
      }
      res.json({ ok: true })
    }),
  )

  router.post(
    '/work-tickets/:ticketNo/submit',
    safe(async (req, res) => {
      const result = await callSoapMethod(
        'RequestWorkTicketApproval',
        { ticketNo: req.params.ticketNo },
        facilitySoapEndpoint,
      )
      if (String(result.returnValue).toLowerCase() !== 'true') {
        throw portalError('Business Central did not submit the work ticket for approval', 502)
      }
      res.json({ ok: true })
    }),
  )

  router.post(
    '/work-tickets/:ticketNo/cancel',
    safe(async (req, res) => {
      const result = await callSoapMethod(
        'CancelWorkTicketApproval',
        { ticketNo: req.params.ticketNo },
        facilitySoapEndpoint,
      )
      if (String(result.returnValue).toLowerCase() !== 'true') {
        throw portalError('Business Central did not cancel the work-ticket approval', 502)
      }
      res.json({ ok: true })
    }),
  )

  router.delete(
    '/work-tickets/:ticketNo/lines/:lineNo',
    safe(async (req, res) => {
      const result = await callSoapMethod('DeleteWorkTicketLine', {
        lineNo: req.params.lineNo,
        ticketNo: req.params.ticketNo,
      })
      if (!result.returnValue || String(result.returnValue).toLowerCase() === 'false') {
        throw portalError('Business Central did not delete the work-ticket line', 502)
      }
      res.status(204).send()
    }),
  )

  router.get(
    '/performance',
    safe(async (req, res) => {
      const authUser = user(req)
      const bankWide = Boolean(authUser.CEO || authUser.roles?.includes('hr'))
      const isSupervisorOrHod = Boolean(
        bankWide ||
        authUser.HOD ||
        authUser.isSupervisor ||
        authUser.roles?.includes('hod') ||
        authUser.roles?.includes('lineManager'),
      )
      const merged = new Map<string, ODataRecord>()
      const addRows = (list: unknown) => {
        for (const row of Array.isArray(list) ? (list as ODataRecord[]) : []) {
          const id = text(row, ['Appraisal_No', 'AppraisalNo', 'No', 'SystemId'])
          if (id) merged.set(id, row)
        }
      }
      if (bankWide) {
        addRows(await fetchOData('PgHRAppraisalHeaderList', { $top: 500 }).catch(() => [] as ODataRecord[]))
      } else {
        addRows(
          await fetchOData('PgHRAppraisalHeaderList', {
            $filter:
              `EmployeeNo eq '${odataString(authUser.employeeNo)}'` +
              ` or Supervisor eq '${odataString(authUser.employeeNo)}'`,
          }).catch(() => [] as ODataRecord[]),
        )
        if (isSupervisorOrHod) {
          const team = await fetchSupervisorTeamStaff(authUser)
          const teamEmpNos = [...new Set(team.map((e) => text(e, ['No', 'EmployeeNo', 'Employee_No'])).filter(Boolean))]
          for (let offset = 0; offset < teamEmpNos.length; offset += 10) {
            const chunk = teamEmpNos.slice(offset, offset + 10)
            const filter = chunk.map((no) => `EmployeeNo eq '${odataString(no)}'`).join(' or ')
            addRows(
              await fetchOData('PgHRAppraisalHeaderList', { $filter: filter }).catch(() => [] as ODataRecord[]),
            )
          }
        }
      }
      res.json({
        rows: [...merged.values()].map((row) => ({
          id: text(row, ['Appraisal_No', 'AppraisalNo', 'No', 'SystemId']),
          employeeNo: text(row, ['EmployeeNo', 'Employee_No']),
          employeeName: text(row, ['EmployeeName', 'Employee_Name', 'FullName']),
          period: text(row, ['AppraisalPeriod', 'Appraisal_Period', 'Period']),
          supervisorEmployeeNo: text(row, ['Supervisor', 'SupervisorNo', 'Supervisor_No']),
          supervisorName: text(row, ['SupervisorName', 'Supervisor_Name']),
          departmentCode: text(row, ['DepartmentCode', 'Department_Code', 'ShortcutDimension2Code']),
          departmentName: text(row, ['DepartmentName', 'Department_Name']),
          status: text(row, ['Status']),
        })),
      })
    }),
  )

  router.get(
    '/items',
    safe(async (_req, res) => {
      const rows = (await fetchOData('QyItem')) as ODataRecord[] | null
      res.json({ rows: (Array.isArray(rows) ? rows : []).map(mapItem) })
    }),
  )

  router.get('/payroll/payslip', (_req, res) => {
    res.status(501).json({
      message: 'Payslips are available as PDF downloads from Business Central.',
      code: 'PAYSLIP_JSON_NOT_AVAILABLE',
    })
  })

  router.get(
    '/payroll/periods',
    safe(async (_req, res) => {
      const rows = await fetchOData('QyPayrollPeriods', {
        $filter: 'Closed eq true',
      }).catch(() => [] as ODataRecord[])
      const periods = new Map<string, { year: number; month: string }>()
      for (const row of Array.isArray(rows) ? rows : []) {
        const year = number(row, ['PeriodYear', 'Year'])
        const month = text(row, ['PeriodMonth', 'Month', 'PeriodName'])
        if (year && month) periods.set(`${year}-${month}`, { year, month })
      }
      res.json({ rows: [...periods.values()] })
    }),
  )

  router.get(
    '/payroll/payslip/pdf',
    safe(async (req, res) => {
      const authUser = user(req)
      const year = String(req.query.year ?? '')
      const month = String(req.query.month ?? '')
      if (!year || !month) throw portalError('Payroll year and month are required', 422)
      const fileName = `${authUser.employeeNo.replaceAll('/', '_')}_ps.pdf`
      const result = await callSoapMethod('GeneratePayslip', {
        employeeNo: authUser.employeeNo,
        year,
        month,
        filenameFromApp: fileName,
      })
      if (!result.returnValue) throw portalError('Business Central did not generate the payslip', 502)
      res.setHeader('Content-Type', 'application/pdf')
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`)
      res.send(Buffer.from(result.returnValue, 'base64'))
    }),
  )

  router.get(
    '/leave/statement',
    safe(async (req, res) => {
      const authUser = user(req)
      const leaveType = String(req.query.leaveType ?? '')
      if (!leaveType) throw portalError('Leave type is required', 422)
      const target = await resolveAuthorizedTeamMember(
        authUser,
        String(req.query.employeeNo ?? '').trim(),
      )
      const fileName = `${target.employeeNo.replaceAll('/', '_')}_leave.pdf`
      const result = await callSoapMethod('GenerateLeaveStatement', {
        employeeNo: target.employeeNo,
        leaveType,
        filenameFromApp: fileName,
      })
      if (!result.returnValue) throw portalError('Business Central did not generate the leave statement', 502)
      res.setHeader('Content-Type', 'application/pdf')
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`)
      res.send(Buffer.from(result.returnValue, 'base64'))
    }),
  )

  router.get('/payroll/master-roll', (_req, res) => {
    res.status(501).json({
      message: 'The payroll master roll is available as a PDF download from Business Central.',
      code: 'MASTER_ROLL_JSON_NOT_AVAILABLE',
    })
  })

  router.get(
    '/payroll/master-roll/pdf',
    safe(async (req, res) => {
      const authUser = user(req)
      if (!authUser.CEO) throw portalError('CEO access required', 403)
      const year = String(req.query.year ?? '')
      const month = String(req.query.month ?? '')
      const postingGroup = String(req.query.postingGroup ?? '')
      if (!year || !month) throw portalError('Payroll year and month are required', 422)
      const fileName = `${year}-${month}_masterroll.pdf`
      const result = await callSoapMethod('FnPayrollMasterRollReport', {
        year,
        month,
        postingGroup,
        filenameFromApp: fileName,
      })
      if (!result.returnValue) throw portalError('Business Central did not generate the master roll', 502)
      res.setHeader('Content-Type', 'application/pdf')
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`)
      res.send(Buffer.from(result.returnValue, 'base64'))
    }),
  )

  router.get(
    '/hod/team-requests',
    safe(async (req, res) => {
      const authUser = user(req)
      const bankWide = Boolean(authUser.CEO || authUser.roles?.includes('hr'))
      const isSupervisorOrHod = Boolean(
        bankWide ||
        authUser.HOD ||
        authUser.isSupervisor ||
        authUser.roles?.includes('hod') ||
        authUser.roles?.includes('lineManager'),
      )
      if (!isSupervisorOrHod) throw portalError('Supervisor or HOD access required', 403)
      const rows = bankWide
        ? ((await fetchOData('QyHREmployee', { $filter: `Status eq 'Active'`, $top: 500 }).catch(() => [])) as ODataRecord[])
        : await fetchSupervisorTeamStaff(authUser)
      res.json({
        rows: rows.map((row) => {
          const employeeNo = text(row, ['No', 'EmployeeNo'])
          const annualLeaveBalance = employeeAnnualLeaveBalance(row)
          return {
            id: employeeNo,
            employeeNo,
            employee: employeeDisplayName(row) || employeeNo,
            jobTitle: text(row, ['JobTitle', 'Job_Title']),
            department: text(row, ['DepartmentName', 'Department_Name'], authUser.departmentName),
            employmentDate: text(row, ['EmploymentDate', 'DateOfJoin']),
            status: text(row, ['Status'], 'Active'),
            // HOD / Supervisor team view surfaces each member's annual leave balance
            // (from the QyHREmployee card). null when BC does not expose it.
            leaveBalance: annualLeaveBalance,
          }
        }),
      })
    }),
  )

  router.get(
    '/hod/department-staff',
    safe(async (req, res) => {
      const authUser = user(req)
      const bankWide = Boolean(authUser.CEO || authUser.roles?.includes('hr'))
      const isSupervisorOrHod = Boolean(
        bankWide ||
        authUser.HOD ||
        authUser.isSupervisor ||
        authUser.roles?.includes('hod') ||
        authUser.roles?.includes('lineManager'),
      )
      if (!isSupervisorOrHod) throw portalError('Supervisor or HOD access required', 403)
      const rows = bankWide
        ? ((await fetchOData('QyHREmployee', { $filter: `Status eq 'Active'`, $top: 500 }).catch(() => [])) as ODataRecord[])
        : await fetchSupervisorTeamStaff(authUser)
      res.json({
        rows: rows.map((row) => {
          const employeeNo = text(row, ['No', 'EmployeeNo'])
          const annualLeaveBalance = employeeAnnualLeaveBalance(row)
          return {
            id: employeeNo,
            employeeNo,
            employee: employeeDisplayName(row) || employeeNo,
            jobTitle: text(row, ['JobTitle', 'Job_Title']),
            department: text(row, ['DepartmentName', 'Department_Name'], authUser.departmentName),
            employmentDate: text(row, ['EmploymentDate', 'DateOfJoin']),
            status: text(row, ['Status'], 'Active'),
            // HOD / Supervisor team view surfaces each member's annual leave balance
            // (from the QyHREmployee card). null when BC does not expose it.
            leaveBalance: annualLeaveBalance,
          }
        }),
      })
    }),
  )

  router.get(
    '/hod/staff-on-leave',
    safe(async (req, res) => {
      const authUser = user(req)
      const bankWide = Boolean(authUser.CEO || authUser.roles?.includes('hr'))
      const isSupervisorOrHod = Boolean(
        bankWide ||
        authUser.HOD ||
        authUser.isSupervisor ||
        authUser.roles?.includes('hod') ||
        authUser.roles?.includes('lineManager'),
      )
      if (!isSupervisorOrHod) throw portalError('Supervisor or HOD access required', 403)
      const employees = bankWide
        ? ((await fetchOData('QyHREmployee', {
            $filter: `No ne '${odataString(authUser.employeeNo)}' and Status eq 'Active'`,
            $top: 500,
          }).catch(() => [])) as ODataRecord[])
        : await fetchSupervisorTeamStaff(authUser)

      const rows = []
      for (const employee of Array.isArray(employees) ? employees : []) {
        const employeeNo = text(employee, ['No', 'EmployeeNo'])
        if (!employeeNo) continue
        const leave = await activeLeaveForEmployee(employeeNo)
        if (!leave) continue
        rows.push({
          id: employeeNo,
          employeeNo,
          employee: employeeDisplayName(employee) || text(leave, ['EmployeeName', 'StaffName']) || employeeNo,
          leaveType: text(leave, ['LeaveType', 'Leave_Type']),
          daysApplied: text(leave, ['DaysApplied', 'Days_Applied', 'NoofDays']),
          from: text(leave, ['StartDate', 'Start_Date']),
          to: text(leave, ['EndDate', 'End_Date']),
          returnDate: text(leave, ['ReturnDate', 'Return_Date']),
          status: text(leave, ['Status'], 'Posted'),
        })
      }
      res.json({ rows })
    }),
  )

  router.get(
    '/hod/employee/:employeeNo',
    safe(async (req, res) => {
      const authUser = user(req)
      const requested = String(req.params.employeeNo ?? '').trim()
      if (!requested) throw portalError('Employee number is required', 422)
      const target = await resolveAuthorizedTeamMember(authUser, requested)
      let employee = target.record
      if (!employee) {
        const rows = (await fetchOData('QyHREmployee', {
          $filter: `No eq '${odataString(target.employeeNo)}'`,
          $top: 1,
        }).catch(() => [])) as ODataRecord[]
        employee = Array.isArray(rows) && rows.length > 0 ? rows[0]! : null
      }
      if (!employee) throw portalError('Employee details not found', 404)
      res.json({
        employeeNo: text(employee, ['No', 'EmployeeNo']),
        firstName: text(employee, ['FirstName', 'First_Name']),
        middleName: text(employee, ['MiddleName', 'Middle_Name']),
        lastName: text(employee, ['LastName', 'Last_Name']),
        phoneNumber: text(employee, ['CellPhoneNumber', 'Home_Phone_Number', 'PhoneNo']),
        email: text(employee, ['EMail', 'E_Mail', 'Email']),
        idNumber: text(employee, ['IDNumber', 'ID_Number']),
        gender: text(employee, ['Gender']),
        contractType: text(employee, ['TypeofContract', 'Type_of_Contract']),
        jobTitle: await resolveEmployeeJobTitle(employee as never, text(employee, ['No', 'EmployeeNo'])),
        department: text(employee, ['DepartmentName', 'Department_Name'], authUser.departmentName),
        employmentDate: text(employee, ['EmploymentDate', 'DateOfJoin']),
      })
    }),
  )
  router.get(
    '/reports/store-usage',
    safe(async (req, res) => {
      const from = String(req.query.from ?? '').slice(0, 10)
      const to = String(req.query.to ?? '').slice(0, 10)
      const department = String(req.query.department ?? '').trim().toLowerCase()
      const lineType = String(req.query.type ?? '').trim().toLowerCase()

      const [linesResult, headersResult] = await Promise.all([
        fetchOData('QyStoreRequisitionLines').catch(() => [] as ODataRecord[]),
        fetchOData('QyStoreRequisitionHeader').catch(() => [] as ODataRecord[]),
      ])
      const lines = Array.isArray(linesResult) ? linesResult : []
      const headers = Array.isArray(headersResult) ? headersResult : []
      const headerByNo = new Map<string, ODataRecord>()
      for (const header of headers) {
        const no = text(header, ['No', 'No_']).trim().toUpperCase()
        if (no) headerByNo.set(no, header)
      }

      const storeLineTypeLabel = (value: string) => {
        const normalized = value.trim().toLowerCase()
        if (normalized === '1' || normalized === 'item') return 'Item'
        if (normalized === '2' || normalized === 'asset') return 'Fixed Asset'
        return value || 'Item'
      }

      const mapped = lines
        .map((row) => {
          const requisitionNo = text(row, ['RequistionNo', 'RequisitionNo', 'Requisition_No', 'DocumentNo'])
          const header = headerByNo.get(requisitionNo.trim().toUpperCase()) ?? {}
          const typeRaw = text(row, ['Type', 'type'], '1')
          const typeLabel = storeLineTypeLabel(typeRaw)
          const issueDate =
            filterBcDate(text(row, ['LastDateofIssue', 'Last_Date_of_Issue', 'lastIssueDate'])) ||
            filterBcDate(text(header, ['IssueDate', 'Issue_Date', 'PostingDate', 'Posting_Date']))
          const qtyIssued = number(row, ['QuantityIssued', 'Quantity_Issued', 'IssueQuantity', 'Issue_Quantity'])
          const qtyRequested = number(row, ['QuantityRequested', 'Quantity_Requested', 'Quantity'])
          const unitCost = number(row, ['UnitCost', 'Unit_Cost'])
          const lineAmount = number(row, ['LineAmount', 'Line_Amount'])
          const departmentName = text(header, [
            'ShortcutDimension2Code',
            'Shortcut_Dimension_2_Code',
            'GlobalDimension2Code',
            'DepartmentName',
            'Department_Name',
          ])
          const departmentCode = text(row, [
            'ShortcutDimension2Code',
            'Shortcut_Dimension_2_Code',
          ], departmentName)
          return {
            requisitionNo,
            lineNo: text(row, ['LineNo', 'Line_No']),
            type: typeLabel,
            typeCode: typeRaw,
            itemCode: text(row, ['No', 'ItemNo', 'Item_No']),
            description: text(row, ['Description']),
            tagNo: text(row, ['TagNo', 'Tag_No', 'Tag No']),
            issuingStore: text(row, ['IssuingStore', 'Issuing_Store']),
            quantityRequested: qtyRequested,
            quantityIssued: qtyIssued,
            unitOfMeasure: text(row, ['UnitofMeasure', 'Unit_of_Measure', 'UnitOfMeasure']),
            unitCost,
            lineAmount: lineAmount > 0 ? lineAmount : unitCost > 0 && qtyIssued > 0 ? unitCost * qtyIssued : 0,
            department: departmentName || departmentCode,
            departmentCode,
            issueDate,
            budgetName: text(row, ['BudgetName', 'Budget_Name']),
            voteAccount: text(row, ['VoteAccount', 'Vote_Account']),
            requestStatus: text(row, ['RequestStatus', 'Request_Status']),
          }
        })
        .filter((row) => {
          if (lineType === 'item' && row.type !== 'Item') return false
          if (lineType === 'asset' && row.type !== 'Fixed Asset') return false
          if (department) {
            const haystack = `${row.department} ${row.departmentCode}`.trim().toLowerCase()
            if (!haystack.includes(department)) return false
          }
          if (from && row.issueDate && row.issueDate < from) return false
          if (to && row.issueDate && row.issueDate > to) return false
          return Boolean(row.requisitionNo || row.itemCode)
        })

      res.json(mapped)
    }),
  )
  router.get(
    '/reports/leave-balance',
    safe(async (req, res) => {
      const authUser = user(req)
      const bankWide = Boolean(authUser.CEO || authUser.roles?.includes('hr'))
      const hasSupervisorRole = Boolean(
        authUser.HOD ||
        authUser.isSupervisor ||
        authUser.roles?.includes('hod') ||
        authUser.roles?.includes('lineManager'),
      )

      let employees: ODataRecord[] = []
      if (bankWide) {
        employees = (await fetchOData('QyHREmployee', {
          $filter: `Status eq 'Active'`,
        }).catch(() => [])) as ODataRecord[]
      } else {
        const team = await fetchSupervisorTeamStaff(authUser)
        if (!hasSupervisorRole && team.length === 0) {
          throw portalError(
            'Only supervisors, HODs, HR, or CEO can view team leave balances.',
            403,
            'SUPERVISOR_ONLY',
          )
        }
        employees = team
      }

      const employeeNos = [
        ...new Set(
          (Array.isArray(employees) ? employees : [])
            .map((emp) => text(emp, ['No', 'EmployeeNo']))
            .filter(Boolean),
        ),
      ]

      const fetchTeamLedgerRows = async (): Promise<ODataRecord[]> => {
        if (bankWide) {
          const rows = (await fetchOData('QyHRLeaveLedger').catch(() => [])) as ODataRecord[]
          return Array.isArray(rows) ? rows : []
        }
        if (employeeNos.length === 0) return []
        const allRows: ODataRecord[] = []
        for (let offset = 0; offset < employeeNos.length; offset += 10) {
          const chunk = employeeNos.slice(offset, offset + 10)
          const filter = chunk.map((no) => `EmployeeNo eq '${odataString(no)}'`).join(' or ')
          const rows = (await fetchOData('QyHRLeaveLedger', {
            $filter: `(${filter})`,
          }).catch(() => [])) as ODataRecord[]
          if (Array.isArray(rows)) allRows.push(...rows)
        }
        return allRows
      }

      const fetchTeamAllocationRows = async (): Promise<ODataRecord[]> => {
        if (bankWide) {
          const rows = (await fetchOData('QyHrLeaveAllocationPortal').catch(() => [])) as ODataRecord[]
          return Array.isArray(rows) ? rows : []
        }
        if (employeeNos.length === 0) return []
        const allRows: ODataRecord[] = []
        for (let offset = 0; offset < employeeNos.length; offset += 10) {
          const chunk = employeeNos.slice(offset, offset + 10)
          const filter = chunk.map((no) => `EmployeeNo eq '${odataString(no)}'`).join(' or ')
          const rows = (await fetchOData('QyHrLeaveAllocationPortal', {
            $filter: `(${filter})`,
          }).catch(() => [])) as ODataRecord[]
          if (Array.isArray(rows)) allRows.push(...rows)
        }
        return allRows
      }

      const [leaveTypes, ledgerRows, allocationRows] = await Promise.all([
        fetchOData('QyHRLeaveType').catch(() => [] as ODataRecord[]),
        fetchTeamLedgerRows(),
        fetchTeamAllocationRows(),
      ])

      const leaveTypeRows = (Array.isArray(leaveTypes) ? leaveTypes : []).filter((row) =>
        text(row, ['Code']),
      )

      const currentPeriod = new Date().getFullYear()
      type LedgerTotals = {
        additions: number
        deductions: number
        openNet: number
        currentPeriodNet: number
        hasOpenEntries: boolean
        hasCurrentPeriodEntries: boolean
      }
      const ledgerByEmployeeAndType = new Map<string, LedgerTotals>()
      for (const row of Array.isArray(ledgerRows) ? ledgerRows : []) {
        const employeeNo = text(row, ['EmployeeNo', 'Employee_No'])
        const leaveType = text(row, ['LeaveType', 'Leave_Type'])
        if (!employeeNo || !leaveType) continue
        const key = `${employeeNo.toUpperCase()}::${leaveType.toUpperCase()}`
        const totals = ledgerByEmployeeAndType.get(key) ?? {
          additions: 0,
          deductions: 0,
          openNet: 0,
          currentPeriodNet: 0,
          hasOpenEntries: false,
          hasCurrentPeriodEntries: false,
        }
        const days = number(row, ['NoofDays', 'No_of_Days'])
        if (days < 0) totals.deductions += Math.abs(days)
        else totals.additions += days
        const closed =
          row?.Closed === true || String(row?.Closed ?? '').trim().toLowerCase() === 'true'
        if (!closed) {
          totals.hasOpenEntries = true
          totals.openNet += days
          if (number(row, ['LeavePeriod', 'Leave_Period']) === currentPeriod) {
            totals.hasCurrentPeriodEntries = true
            totals.currentPeriodNet += days
          }
        }
        ledgerByEmployeeAndType.set(key, totals)
      }

      // Also fold in HR Leave Allocation (used by HRLeaveApplication posting) when ledger rows are absent.
      const allocByEmployeeAndType = new Map<string, { additions: number; deductions: number }>()
      for (const row of Array.isArray(allocationRows) ? allocationRows : []) {
        const employeeNo = text(row, ['EmployeeNo', 'No'])
        const leaveType = text(row, ['LeaveType', 'Leave_Type'])
        if (!employeeNo || !leaveType) continue
        const closed =
          row?.Closed === true || String(row?.Closed ?? '').trim().toLowerCase() === 'true'
        if (closed) continue
        const entryType = text(row, ['EntryType', 'Entry_Type']).toLowerCase()
        const posted =
          row?.Posted === true || String(row?.Posted ?? '').trim().toLowerCase() === 'true'
        const days = number(row, ['NoOfDays', 'NoofDays', 'No_Of_days'])
        const key = `${employeeNo.toUpperCase()}::${leaveType.toUpperCase()}`
        const bucket = allocByEmployeeAndType.get(key) ?? { additions: 0, deductions: 0 }
        if (entryType.includes('negative') || days < 0) {
          if (posted) bucket.deductions += Math.abs(days)
        } else {
          bucket.additions += Math.abs(days)
        }
        allocByEmployeeAndType.set(key, bucket)
      }
      for (const [key, alloc] of allocByEmployeeAndType.entries()) {
        const existing = ledgerByEmployeeAndType.get(key)
        if (!existing) {
          const net = alloc.additions - alloc.deductions
          ledgerByEmployeeAndType.set(key, {
            additions: alloc.additions,
            deductions: alloc.deductions,
            openNet: net,
            currentPeriodNet: net,
            hasOpenEntries: alloc.additions > 0 || alloc.deductions > 0,
            hasCurrentPeriodEntries: alloc.additions > 0 || alloc.deductions > 0,
          })
        } else if (existing.deductions === 0 && alloc.deductions > 0) {
          existing.deductions = alloc.deductions
        }
      }

      res.json(
        (Array.isArray(employees) ? employees : []).map((employee) => {
          const employeeNo = text(employee, ['No', 'EmployeeNo'])
          const firstName = text(employee, ['FirstName'])
          const middleName = text(employee, ['MiddleName'])
          const lastName = text(employee, ['LastName'])
          const fullName = text(
            employee,
            ['FullName', 'Name'],
            [firstName, middleName, lastName].filter(Boolean).join(' '),
          )
          const gender = normalizeEmployeeGender(
            text(employee, ['Gender', 'Sex']) || '',
          )
          const metrics = employeeLeaveMetrics(employee, null)
          const applicableTypes = leaveTypeRows.filter((row) => leaveTypeMatchesGender(row, gender))
          return {
            employeeNo,
            name: fullName,
            department: text(employee, [
              'DepartmentName',
              'Department_Name',
              'Department',
              'GlobalDimension2Name',
              'GlobalDimension2Code',
              'ShortcutDimension2Code',
              'DepartmentCode',
              'DivisionName',
              'Division',
              'DistrictName',
              'District',
              'BranchName',
              'Branch_Name',
              'GlobalDimension1Name',
              'GlobalDimension1Code',
              'GlobalDimension3Name',
              'GlobalDimension3Code',
              'ResponsibilityCenter',
            ]),
            leaveTypes: applicableTypes.map((leaveTypeRow) => {
              const code = text(leaveTypeRow, ['Code'])
              const label = text(leaveTypeRow, ['Description', 'Code'])
              const setupDays = number(leaveTypeRow, ['Days', 'NoofDays'])
              const unlimitedRaw = leaveTypeRow?.UnlimitedDays ?? leaveTypeRow?.Unlimited_Days
              const leaveTypeUnlimitedDays =
                unlimitedRaw === true || String(unlimitedRaw ?? '').trim().toLowerCase() === 'true'
              const maximumApplicationDays = number(
                leaveTypeRow,
                ['MaximumApplicationDays', 'Maximum_Application_Days', 'MaxApplicationDays', 'Max_Application_Days'],
              )
              const totals = ledgerByEmployeeAndType.get(
                `${employeeNo.toUpperCase()}::${code.toUpperCase()}`,
              ) ?? {
                additions: 0,
                deductions: 0,
                openNet: 0,
                currentPeriodNet: 0,
                hasOpenEntries: false,
                hasCurrentPeriodEntries: false,
              }
              const used = Math.max(0, totals.deductions)
              const isAnnual = leaveTypeIsAnnual(leaveTypeRow)
              const balance = resolveBcLeaveBalance({
                isAnnual,
                leaveTypeDays: setupDays,
                leaveTypeUnlimitedDays,
                maximumApplicationDays: maximumApplicationDays > 0 ? maximumApplicationDays : null,
                summary: null,
                cardAnnualBalance: metrics.annualLeaveBalance,
                earnedLeaveDays: metrics.earnedLeaveDays,
                hasCurrentPeriodEntries: totals.hasCurrentPeriodEntries,
                currentPeriodNet: totals.currentPeriodNet,
                hasOpenEntries: totals.hasOpenEntries,
                openNet: totals.openNet,
                ledgerNetDays: totals.additions - totals.deductions,
              })
              return {
                code,
                label,
                balance: Math.round(balance * 100) / 100,
                used: Math.round(used * 100) / 100,
              }
            }),
          }
        }),
      )
    }),
  )
  router.get(
    '/reports/gate-pass-log',
    safe(async (_req, res) => {
      const [
        rowsResult,
        storeIssuesResult,
        transferShipmentsResult,
        assetTransfersResult,
        maintenanceResult,
        returnsResult,
      ] = await Promise.all([
        fetchOData('QyGatePass').catch(() => [] as ODataRecord[]),
        fetchOData('QyStoreRequisitionHeader').catch(() => [] as ODataRecord[]),
        fetchOData('QyGatePassTransferShipments').catch(() => [] as ODataRecord[]),
        fetchOData('QyGatePassAssetTransfers').catch(() => [] as ODataRecord[]),
        fetchOData('QyFuelMaintenanceRequests').catch(() => [] as ODataRecord[]),
        fetchOData('QyGatePassReturns').catch(() => [] as ODataRecord[]),
      ])
      const rows = Array.isArray(rowsResult) ? rowsResult : []
      const storeIssues = gatePassRecordIndex(
        Array.isArray(storeIssuesResult) ? storeIssuesResult : [],
        ['No', 'No_'],
      )
      const transferShipments = gatePassRecordIndex(
        Array.isArray(transferShipmentsResult) ? transferShipmentsResult : [],
        ['No', 'No_'],
      )
      const assetTransfers = gatePassRecordIndex(
        Array.isArray(assetTransfersResult) ? assetTransfersResult : [],
        ['No', 'No_'],
      )
      const maintenance = gatePassRecordIndex(
        Array.isArray(maintenanceResult) ? maintenanceResult : [],
        ['RequisitionNo', 'Requisition_No', 'No', 'No_'],
      )
      const returns = gatePassRecordIndex(
        Array.isArray(returnsResult) ? returnsResult : [],
        ['AssetRecordNo', 'Asset_Record_No', 'GatePassNo', 'Gate_Pass_No'],
      )

      res.json(rows.map((row) => {
        const sourceDocumentNo = text(row, ['TransferNo', 'Transfer_No']).trim().toUpperCase()
        const source = gatePassSourceFromRow(row)
        const sourceRecord =
          source === 'storeIssue'
            ? storeIssues.get(sourceDocumentNo)
            : source === 'transferOrder'
              ? transferShipments.get(sourceDocumentNo)
              : source === 'assetTransfer'
                ? assetTransfers.get(sourceDocumentNo)
                : maintenance.get(sourceDocumentNo)
        const returnRecord =
          returns.get(text(row, ['No']).trim().toUpperCase()) ??
          returns.get(text(row, ['GatePassNo', 'Gate_Pass_No']).trim().toUpperCase())
        return mapGatePassLogRow(row, sourceRecord ?? {}, returnRecord ?? {})
      }))
    }),
  )

  router.get(
    '/hr/employee-exit',
    safe(async (req, res) => {
      const authUser = user(req)
      res.json({ rows: await listEmployeeExitRequests(authUser.employeeNo) })
    }),
  )

  router.post(
    '/hr/employee-exit',
    safe(async (req, res) => {
      const authUser = user(req)
      const requestType = String(req.body?.requestType ?? '') as EmployeeExitRequestType
      if (!EMPLOYEE_EXIT_REQUEST_TYPES.includes(requestType)) {
        throw portalError('Invalid employee exit request type', 422, 'INVALID_EXIT_TYPE')
      }
      res.json(
        await createEmployeeExitRequest({
          requestType,
          employeeNo: authUser.employeeNo,
          employeeName: authUser.displayName,
          departmentName: authUser.departmentName || authUser.department,
          requesterUserId: authUser.userID,
          details: (req.body?.details ?? {}) as Record<string, unknown>,
        }),
      )
    }),
  )

  router.post(
    '/hr/employee-exit/:id/request-cancellation',
    safe(async (req, res) => {
      const authUser = user(req)
      res.json(
        await requestEmployeeExitCancellation({
          id: String(req.params.id ?? ''),
          employeeNo: authUser.employeeNo,
          reason: String(req.body?.reason ?? ''),
        }),
      )
    }),
  )

  router.post(
    '/hr/employee-exit/:id/cancel',
    safe(async (req, res) => {
      const authUser = user(req)
      res.json(
        await withdrawEmployeeExitRequest({
          id: String(req.params.id ?? ''),
          employeeNo: authUser.employeeNo,
        }),
      )
    }),
  )

  router.get(
    '/hr/service-letters',
    safe(async (req, res) => {
      const authUser = user(req)
      res.json({ rows: await listHrServiceLetterRequests(authUser.employeeNo) })
    }),
  )

  router.get(
    '/hr/monthly-salary-base',
    safe(async (req, res) => {
      const authUser = user(req)
      let monthlySalaryBase = Number(authUser.monthlySalaryBase ?? 0)
      if (!(monthlySalaryBase > 0)) {
        monthlySalaryBase = await fetchEmployeeSalaryBaseFast(authUser.employeeNo, {
          customerNo: authUser.imprestNo || authUser.accountNumber,
        })
      }
      if (!(monthlySalaryBase > 0)) {
        monthlySalaryBase = await resolveEmployeeMonthlySalaryBase(authUser.employeeNo, {
          customerNo: authUser.imprestNo || authUser.accountNumber,
        })
      }
      if (monthlySalaryBase > 0) {
        req.session.authUser = { ...authUser, monthlySalaryBase }
      }
      res.json({ monthlySalaryBase })
    }),
  )

  router.post(
    '/hr/service-letters',
    safe(async (req, res) => {
      const authUser = user(req)
      const letterType = String(req.body?.letterType ?? '') as RequestableHrServiceLetterType
      if (!REQUESTABLE_HR_SERVICE_LETTER_TYPES.includes(letterType)) {
        throw portalError('Invalid HR service letter type', 422, 'INVALID_LETTER_TYPE')
      }
      res.json(
        await createHrServiceLetterRequest({
          letterType,
          employeeNo: authUser.employeeNo,
          employeeName: authUser.displayName,
          departmentName: authUser.departmentName || authUser.department,
          monthlySalaryBase: authUser.monthlySalaryBase,
          customerNo: authUser.imprestNo || authUser.accountNumber,
          details: (req.body?.details ?? {}) as Record<string, unknown>,
        }),
      )
    }),
  )

  router.post(
    '/hr/service-letters/:id/cancel',
    safe(async (req, res) => {
      const authUser = user(req)
      res.json(
        await cancelHrServiceLetterRequest(
          String(req.params.id ?? ''),
          authUser.employeeNo,
        ),
      )
    }),
  )

  return router
}
