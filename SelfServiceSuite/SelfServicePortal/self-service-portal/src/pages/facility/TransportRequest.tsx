import { formatISO } from 'date-fns'
import { MultiStepRequestPage } from '@/components/shared/MultiStepRequestPage'
import { listModuleRequests } from '@/api/endpoints/requestEndpoint'
import { passengerTypeOptions, transportRequestTypeOptions } from '@/data/essOptions'
import { transportHeaderSchema, transportPassengerLineSchema } from '@/schemas/requestSchemas'
import { useAuth } from '@/hooks/useAuth'
import { useLookupOptions } from '@/hooks/useLookupOptions'

const today = formatISO(new Date(), { representation: 'date' })
const module = { module: 'transport', entity: 'selfServiceTransportRequests' } as const

export function TransportRequest() {
  const { employee } = useAuth()
  const employees = useLookupOptions('employees')
  const autoResponsibilityCenter =
    employee?.responsibleCenter ||
    employee?.departmentCode ||
    employee?.branchCode ||
    ''

  return (
    <MultiStepRequestPage
      title="Transport Requisition"
      headerLabel="New Transport Requisition"
      description="Create the transport header, then add passengers before requesting approval. The system blocks a second request from the same user for the same route on the same trip date."
      module={module}
      queryKey={['facility', 'transport-request']}
      listRequests={() => listModuleRequests(module)}
      newButtonLabel="New Transport Requisition"
      listValueColumn={{
        id: 'passengers',
        header: 'Passengers',
        cell: (row) => {
          const passengers = Number(
            row.payload?.passengerCount ??
            row.payload?.No_Of_Passangers ??
            row.payload?.NoOfPassengers ??
            0
          )
          return passengers > 0 ? String(passengers) : '—'
        },
      }}
      headerSchema={transportHeaderSchema}
      headerDefaults={{
        requestType: '0',
        commencement: '',
        destination: '',
        dateOfTrip: today,
        responsibilityCenter: autoResponsibilityCenter,
        noOfDays: 1,
        noOfPassengers: 1,
        purpose: '',
      }}
      buildHeaderPayload={(values) => ({
        ...values,
        responsibilityCenter: autoResponsibilityCenter || String(values.responsibilityCenter ?? ''),
        tripDate: values.dateOfTrip,
        transportType: values.requestType,
        title: String(values.purpose || 'Transport Requisition'),
      })}
      headerFields={[
        { name: 'requestType', label: 'Request Type', type: 'select', options: transportRequestTypeOptions, valuePaths: ['RequestType', 'Request_Type'], valueMap: { city: '0', 'field trip': '1', field: '1' } },
        { name: 'commencement', label: 'Trip Origin / Starting From', type: 'text', valuePaths: ['Commencement', 'CommenceFrom', 'StartingFrom'] },
        { name: 'destination', label: 'Destination', type: 'text', valuePaths: ['Destination'] },
        { name: 'dateOfTrip', label: 'Date of Trip', type: 'date', valuePaths: ['Date_of_Trip', 'DateOfTrip'] },
        { name: 'responsibilityCenter', label: 'Responsibility Center (Auto-filled)', type: 'text', readOnly: true, valuePaths: ['Responsibility_Center', 'ResponsibilityCenter'] },
        { name: 'noOfDays', label: 'No. of Days', type: 'number', valuePaths: ['No_of_Days_Requested', 'NoOfDays'] },
        { name: 'noOfPassengers', label: 'No. of Passengers', type: 'number', valuePaths: ['No_Of_Passangers', 'NoOfPassengers'] },
        { name: 'purpose', label: 'Purpose of the Trip', type: 'textarea', valuePaths: ['Purpose_of_Trip', 'PurposeOfTrip', 'Purpose'] },
      ]}
      detailFields={[
        { label: 'Requisition No.', paths: ['request.requestNo'] },
        { label: 'Request Type', paths: ['payload.transportRequestTypeLabel', 'payload.RequestType', 'payload.Request_Type', 'payload.VehicleType', 'payload.Vehicle_Type'] },
        { label: 'Trip Origin / Starting From', paths: ['payload.Commencement', 'payload.CommenceFrom', 'payload.StartingFrom'] },
        { label: 'Destination', paths: ['payload.Destination'] },
        { label: 'Date of Trip', paths: ['payload.Date_of_Trip', 'payload.DateOfTrip'], format: 'date' },
        { label: 'Responsibility Center', paths: ['payload.Responsibility_Center', 'payload.ResponsibilityCenter', 'request.responsibleCenter'] },
        { label: 'No. of Days', paths: ['payload.No_of_Days_Requested', 'payload.NoOfDays'] },
        { label: 'No. of Passengers', paths: ['payload.No_Of_Passangers', 'payload.NoOfPassengers'] },
        { label: 'Purpose', paths: ['payload.Purpose_of_Trip', 'payload.PurposeOfTrip', 'payload.Purpose'] },
        { label: 'Vehicle Allocated', paths: ['payload.Vehicle_Allocated', 'payload.VehicleAllocated'] },
        { label: 'Driver Allocated', paths: ['payload.Driver_Allocated', 'payload.DriverAllocated'] },
        { label: 'Driver Name', paths: ['payload.Driver_Name', 'payload.DriverName'] },
        { label: 'External Vehicle / Carrier', paths: ['payload.External_Vehicle', 'payload.ExternalVehicle'] },
        { label: 'External Driver', paths: ['payload.External_Driver', 'payload.ExternalDriver'] },
        { label: 'Fuel Card No.', paths: ['payload.Fuel_Card_No', 'payload.FuelCardNo'] },
        { label: 'Status', paths: ['request.status'], format: 'status' },
      ]}
      line={{
        label: 'Passengers',
        addLabel: 'Add Passenger',
        canEdit: false,
        schema: transportPassengerLineSchema,
        defaultValues: { passengerType: 'Staff', employeeNo: '', externalPassName: '', externalPassOrganization: '' },
        fields: [
          { name: 'passengerType', label: 'Passenger Type', type: 'select', options: passengerTypeOptions },
          { name: 'employeeNo', label: 'Employee', type: 'select', options: employees.options },
          { name: 'externalPassName', label: 'External Passenger Name', type: 'text' },
          { name: 'externalPassOrganization', label: 'Organization (External)', type: 'text' },
        ],
        columns: [
          { key: 'passengerType', header: 'Type' },
          { key: 'employeeNo', header: 'Employee No.' },
          { key: 'passengerName', header: 'Passenger Name' },
          { key: 'passengerOrganization', header: 'Organization / Position' },
        ],
        emptyText: '*** No Passengers Found ***',
      }}
    />
  )
}
