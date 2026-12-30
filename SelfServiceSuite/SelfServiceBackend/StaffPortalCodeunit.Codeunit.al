codeunit 50049 "Staff Portal Codeunit"
{

    trigger OnRun()
    begin
    end;

    var
        NextNo: Code[20];
        CuNoSeriesMgt: Codeunit "No. Series";
        TbApprovalEntry: Record "Approval Entry";
        TbApprovalCommentLine: Record "Approval Comment Line";
        TbHRLeaveRequisition: Record "HR Leave Application";
        TbPrSalaryCard: Record "PR Salary Card";
        TbGeneralSetup: Record "General Set-Up";
        FILESPATH: Text[250];
        filename: Text[250];
        TbEmployeeMaster: Record "HR-Employee";
        Convert: DotNet Convert;
        IOFile: dotnet File;
        TbEmployee: Record "HR-Employee";
        TbImprestRequisitionHeader: Record "Imprest Header";
        TbImprestRequisitionLines: Record "Imprest Lines";
        TbCashOfficeSetup: Record "Cash Office Setup";
        TbAdvFinSetup: Record "General Ledger Setup";
        VarVariant: Variant;
        CuCustomApprovals: Codeunit "Custom Approvals Codeunit";
        CuLeaveApprovals: Codeunit "Custom Approvals CU";
        CuApprovalsManagement: Codeunit "Approvals Mgmt.";
        PortalWorkflowApprovalAuth: Codeunit "Portal Workflow Approval Auth";
        TbCommitments: Record Committment;
        CuBudgetaryControl: Codeunit "GLBudget-Open";
        // TbReceiptPaymentType: Record UnknownRecord52202804;
        TbCustomer: Record Customer;
        TbStoreRequisition: Record "Store Requistion Header";
        TbStoreRequisitionLine: Record "Store Requistion Lines";
        TbItem: Record Item;
        TbPurchaseHeader: Record "Purchase Header";
        TbPurchaseLine: Record "Purchase Line";
        TbProcurementSetup: Record "Purchases & Payables Setup";
        TbTransportRequisition: Record "FLT-Transport Requisition";
        TbUserSetup: Record "User Setup";
        TbDocumentAttachment: Record "Document Attachment";
        TbImprestSurrenderHeader: Record "Imprest Surrender Header";
        TbImprestSurrenderHeader2: Record "Imprest Surrender Header";
        PettyCashHeaderTbl: Record "Payments Header";
        PettyCashLineTbl: Record "Payment Line";
        TbImprestSurrenderLines: Record "Imprest Surrender Details";
        TbStaffClaimsHeader: Record "Staff Claims Header";
        // TbHRJobs: Record UnknownRecord52202538;
        DocType: Option Quote,"Order",Invoice,"Credit Memo","Blanket Order","Return Order","None","Payment Voucher","Petty Cash",Imprest,Requisition,ImprestSurrender,Interbank,TransportRequest,Maintenance,Fuel,ImporterExporter,"Import Permit","Export Permit",TR,"Safari Notice","Student Applications","Water Research","Consultancy Requests","Consultancy Proposals","Meals Bookings","General Journal","Student Admissions","Staff Claim",KitchenStoreRequisition,"Leave Application","Staff Advance","Staff Advance Accounting";
        DocState: Option Open,"Pending Approval",Cancelled,Approved;
        RpLeaveStatement: Report "Leave statements1";
        TbLeaveLedger: Record "HR Leave Ledger";
        TbLeaveLedger2: Record "HR Leave Ledger";
        TbStaffClaimHeader: Record "Staff Claims Header";
        TbStaffClaimLines: Record "Staff Claim Lines";
        TbTenantMedia: Record "Tenant Media";
        IndividualPayslip: Report "Individual Payslips mst";
        RpPayslip: Report "PR Individual Payslip";
        RpPnine: Report "P9 Report (Final)";
        TbEmployeePnine: Record "HR-Employee";
        // CuImprestMgt: Codeunit UnknownCodeunit52202434;
        // TbClaimSetup: Record UnknownRecord52202487;
        TbHRSetup: Record "HR Setup";
        TbPVHeader: Record "Payments Header";
        TbPVLine: Record "Payment Line";
        // TbCashMgtSetup: Record UnknownRecord52202787;
        // TODO: Staff Portal: Find correct Payment Voucher
        RpPV: Report "Payment Voucher Vend";
        TbPaPerTrans: Record "PR Period Transactions";
        TbLeavePeriod: Record "HR Leave Calendar.";
        TbEmp99Info: Record "PR Employee P9 Info";
        PRSalaryCard: Record "PR Salary Card";
        // TODO: Staff Portal Get Correct Payroll summary Detailed
        RpMasterRoll: Report "Company Payroll Summary";
        MyRecordRef: RecordRef;
        MyOutstream: OutStream;
        TbTempBlob: Codeunit "Temp Blob";
        // TODO: Staff Portal: Align Training MOdule
        TbTrainingHe: Record "HR Training Applications";
        // TODO: Staff Portal: Align Training MOdule
        TbTrainingParticipant: Record "HR Training Participants";
        // TODO: Staff Portal: Align Appraisla Module
        // TbAppraisalScore: Record UnknownRecord52202473;
        TbAppraisalHe: Record "HR Appraisal Header - UP";
        DocumentAttachment: Record "Document Attachment";
        HRLeaveApplication: Record "HR Leave Application";

    procedure DocumentApproval(entryNo: Integer; docNo: Code[100]; userID: Code[100]; isApprove: Boolean; comments: Text[250]) return_value: Boolean
    var
        RequesterUserID: Code[50];
        PortalApproverID: Code[50];
        DocTypeForComment: Integer;
        RecordIdForComment: RecordId;
        SequenceNoForComment: Integer;
        TableIdForComment: Integer;
    begin
        // Portal SOAP runs as ADMIN/service account. The real approver identity is supplied
        // by the portal in userID. Do not require Approval Administrator on ADMIN: BC
        // explicitly forbids that setup, and the approval audit must retain the real user.
        return_value := false;
        PortalApproverID := userID;
        if PortalApproverID = '' then
            Error('Approver user ID is required.');

        if not FnFindOpenApprovalEntry(entryNo, docNo, PortalApproverID) then
            Error('Record to approve not found for approver %1.', PortalApproverID);

        if (not isApprove) and (StrLen(DelChr(comments, '=', ' ')) < 3) then
            Error('A rejection reason of at least 3 characters is required.');

        if (TbApprovalEntry."Sender ID" = '') or (TbApprovalEntry."Sender ID" = 'ADMIN') then begin
            RequesterUserID := FnStoreReqRequesterUserID(docNo, '');
            if (RequesterUserID <> '') and (RequesterUserID <> 'ADMIN') then begin
                TbApprovalEntry."Sender ID" := RequesterUserID;
                TbApprovalEntry.Modify();
                Commit();
            end;
        end;

        DocTypeForComment := TbApprovalEntry."Document Type";
        RecordIdForComment := TbApprovalEntry."Record ID to Approve";
        SequenceNoForComment := TbApprovalEntry."Sequence No.";
        TableIdForComment := TbApprovalEntry."Table ID";

        FnApproveOrRejectOnBehalfOfPortalUser(TbApprovalEntry, PortalApproverID, isApprove);

        DocumentApprovalComments(docNo, comments, PortalApproverID, DocTypeForComment, RecordIdForComment, SequenceNoForComment, TableIdForComment);

        if not FnApprovalDecisionCompleted(entryNo, isApprove) then
            Error('Approval decision for %1 did not complete for approver %2.', docNo, PortalApproverID);

        return_value := true;
    end;

    procedure LeaveDocumentApproval(entryNo: Integer; docNo: Code[100]; userID: Code[100]; isApprove: Boolean; comments: Text[250]; leaveReliever: Code[30]) return_value: Boolean
    var
        TbLeaveApp: Record "HR Leave Application";
        PortalLeaveNotification: Codeunit "Portal Leave Notification";
        PortalApproverID: Code[50];
        DocTypeForComment: Integer;
        RecordIdForComment: RecordId;
        SequenceNoForComment: Integer;
        TableIdForComment: Integer;
    begin
        return_value := false;
        PortalApproverID := userID;
        if PortalApproverID = '' then
            Error('Approver user ID is required.');

        if not FnFindOpenApprovalEntry(entryNo, docNo, PortalApproverID) then
            Error('Record to approve not found for approver %1.', PortalApproverID);

        if (not isApprove) and (StrLen(DelChr(comments, '=', ' ')) < 3) then
            Error('A rejection reason of at least 3 characters is required.');

        DocTypeForComment := TbApprovalEntry."Document Type";
        RecordIdForComment := TbApprovalEntry."Record ID to Approve";
        SequenceNoForComment := TbApprovalEntry."Sequence No.";
        TableIdForComment := TbApprovalEntry."Table ID";

        if isApprove and (SequenceNoForComment = 1) and (leaveReliever <> '') then begin
            TbLeaveApp.Reset;
            TbLeaveApp.SetRange(TbLeaveApp."Application Code", docNo);
            TbLeaveApp.SetRange(Status, TbLeaveApp.Status::"Pending Approval");
            if TbLeaveApp.FindFirst() then begin
                TbLeaveApp.Reliever := leaveReliever;
                TbLeaveApp.Validate(Reliever);
                TbLeaveApp.Modify();
            end;
        end;

        FnApproveOrRejectOnBehalfOfPortalUser(TbApprovalEntry, PortalApproverID, isApprove);

        DocumentApprovalComments(docNo, comments, PortalApproverID, DocTypeForComment, RecordIdForComment, SequenceNoForComment, TableIdForComment);

        if not FnApprovalDecisionCompleted(entryNo, isApprove) then
            Error('Approval decision for %1 did not complete for approver %2.', docNo, PortalApproverID);

        if isApprove then
            PostPortalLeaveWhenFullyApproved(docNo);

        // Persist the approval/rejection and its requester-visible comment
        // before notification is queued. Email delivery is asynchronous and
        // must not control the business decision transaction.
        Commit();

        if TbLeaveApp.Get(docNo) then
            if isApprove then
                PortalLeaveNotification.NotifyApprovedStep(TbLeaveApp, SequenceNoForComment)
            else
                PortalLeaveNotification.NotifyRejected(TbLeaveApp, comments);

        return_value := true;
    end;

    procedure PostApprovedPortalLeave(employeeNo: Code[100]; applicationCode: Code[50]) return_value: Boolean
    var
        LeaveApp: Record "HR Leave Application";
    begin
        return_value := false;
        LeaveApp.Reset();
        LeaveApp.SetRange("Application Code", applicationCode);
        if employeeNo <> '' then
            LeaveApp.SetRange("Employee No.", employeeNo);
        if not LeaveApp.FindFirst() then
            Error('Leave application %1 was not found.', applicationCode);
        if LeaveApp.Posted or (LeaveApp.Status = LeaveApp.Status::Posted) then begin
            return_value := true;
            exit;
        end;

        // The portal shows Approved from the approval entries. The document Status
        // can still be Pending Approval, and the balance is deducted only when
        // Status is validated to Approved.
        EnsureLeaveHeaderApproved(LeaveApp);
        if (LeaveApp.Status <> LeaveApp.Status::Approved) and (LeaveApp.Status <> LeaveApp.Status::Posted) then
            Error('Leave application %1 must be fully approved before it can be posted.', applicationCode);
        CloseApprovedLeave(LeaveApp);
        return_value := true;
    end;

    local procedure PostPortalLeaveWhenFullyApproved(ApplicationCode: Code[50])
    var
        LeaveApp: Record "HR Leave Application";
    begin
        LeaveApp.Reset();
        LeaveApp.SetRange("Application Code", ApplicationCode);
        if not LeaveApp.FindFirst() then
            exit;
        if LeaveApp.Posted or (LeaveApp.Status = LeaveApp.Status::Posted) then
            exit;
        if not LeaveApprovalsAreComplete(LeaveApp."Application Code") then
            exit;

        EnsureLeaveHeaderApproved(LeaveApp);
        CloseApprovedLeave(LeaveApp);
    end;

    local procedure LeaveApprovalsAreComplete(ApplicationCode: Code[50]): Boolean
    var
        OpenEntry: Record "Approval Entry";
        ApprovedEntry: Record "Approval Entry";
    begin
        OpenEntry.Reset();
        OpenEntry.SetRange("Table ID", Database::"HR Leave Application");
        OpenEntry.SetRange("Document No.", ApplicationCode);
        OpenEntry.SetFilter(Status, '%1|%2', OpenEntry.Status::Open, OpenEntry.Status::Created);
        if not OpenEntry.IsEmpty() then
            exit(false);

        ApprovedEntry.Reset();
        ApprovedEntry.SetRange("Table ID", Database::"HR Leave Application");
        ApprovedEntry.SetRange("Document No.", ApplicationCode);
        ApprovedEntry.SetRange(Status, ApprovedEntry.Status::Approved);
        exit(not ApprovedEntry.IsEmpty());
    end;

    local procedure EnsureLeaveHeaderApproved(var LeaveApp: Record "HR Leave Application")
    begin
        if LeaveApp.Posted or (LeaveApp.Status = LeaveApp.Status::Posted) or (LeaveApp.Status = LeaveApp.Status::Approved) then
            exit;
        if not LeaveApprovalsAreComplete(LeaveApp."Application Code") then
            Error('Leave application %1 is still waiting for an approver.', LeaveApp."Application Code");

        LeaveApp.Validate(Status, LeaveApp.Status::Approved);
        LeaveApp."Approval Status" := LeaveApp."Approval Status"::Approved;
        LeaveApp.Modify(true);
    end;

    local procedure CloseApprovedLeave(var LeaveApp: Record "HR Leave Application")
    var
        LeaveAlloc: Record "HR Leave Allocation";
    begin
        if LeaveApp.Posted or (LeaveApp.Status = LeaveApp.Status::Posted) then
            exit;

        LeaveAlloc.Reset();
        LeaveAlloc.SetRange("Document No.", LeaveApp."Application Code");
        LeaveAlloc.SetRange("No.", LeaveApp."Employee No.");
        LeaveAlloc.SetRange(Posted, true);
        if LeaveAlloc.IsEmpty() then begin
            LeaveApp.fn_PostLeaveApplication(LeaveApp."Application Code");
            exit;
        end;

        // Status.OnValidate already wrote the negative allocation. Mark the
        // document posted without writing that day a second time.
        LeaveApp.Status := LeaveApp.Status::Posted;
        LeaveApp.Posted := true;
        LeaveApp."Posted By" := UserId;
        LeaveApp."Date Posted" := Today;
        LeaveApp."Time Posted" := Time;
        LeaveApp.Modify(true);
    end;

    local procedure FnFindOpenApprovalEntry(entryNo: Integer; docNo: Code[100]; portalApproverID: Code[50]): Boolean
    begin
        TbApprovalEntry.Reset;
        TbApprovalEntry.SetRange("Entry No.", entryNo);
        TbApprovalEntry.SetRange("Document No.", docNo);
        TbApprovalEntry.SetRange("Approver ID", portalApproverID);
        TbApprovalEntry.SetRange(Status, TbApprovalEntry.Status::Open);
        if TbApprovalEntry.FindFirst() then
            exit(true);

        // Permit only formatting/case differences in a portal alias. The entry number,
        // document number, and Open status still have to match exactly.
        TbApprovalEntry.Reset;
        TbApprovalEntry.SetRange("Entry No.", entryNo);
        TbApprovalEntry.SetRange("Document No.", docNo);
        TbApprovalEntry.SetRange(Status, TbApprovalEntry.Status::Open);
        if TbApprovalEntry.FindFirst() then
            if UpperCase(DelChr(TbApprovalEntry."Approver ID", '=', '._- ')) = UpperCase(DelChr(portalApproverID, '=', '._- ')) then
                exit(true);

        exit(false);
    end;

    local procedure FnApprovalDecisionCompleted(entryNo: Integer; isApprove: Boolean): Boolean
    begin
        TbApprovalEntry.Reset;
        if not TbApprovalEntry.Get(entryNo) then
            exit(false);

        if isApprove then
            exit(TbApprovalEntry.Status = TbApprovalEntry.Status::Approved);

        exit(TbApprovalEntry.Status = TbApprovalEntry.Status::Rejected);
    end;

    local procedure FnApproveOrRejectOnBehalfOfPortalUser(var ApprovalEntry: Record "Approval Entry"; PortalApproverID: Code[50]; isApprove: Boolean)
    begin
        FnApproveOrRejectNatively(ApprovalEntry, PortalApproverID, isApprove);
    end;

    local procedure FnApproveOrRejectNatively(ApprovalEntry: Record "Approval Entry"; PortalApproverID: Code[50]; isApprove: Boolean)
    var
        WorkflowApprovalEntry: Record "Approval Entry";
        EntryNo: Integer;
    begin
        EntryNo := ApprovalEntry."Entry No.";
        WorkflowApprovalEntry.Reset();
        WorkflowApprovalEntry.SetRange("Entry No.", EntryNo);
        WorkflowApprovalEntry.SetRange("Table ID", ApprovalEntry."Table ID");
        WorkflowApprovalEntry.SetRange("Document No.", ApprovalEntry."Document No.");
        WorkflowApprovalEntry.SetRange("Record ID to Approve", ApprovalEntry."Record ID to Approve");
        WorkflowApprovalEntry.SetRange("Approver ID", PortalApproverID);
        WorkflowApprovalEntry.SetRange(Status, WorkflowApprovalEntry.Status::Open);
        if not WorkflowApprovalEntry.FindFirst() then
            Error('Approval entry %1 was not found for approver %2.', EntryNo, PortalApproverID);

        // The SOAP session is the restricted portal service account, while the
        // Approval Entry retains the real ABH approver. The single-session context
        // authorizes only this exact verified entry through the native workflow
        // check; it never grants the service account a general approval-admin role.
        PortalWorkflowApprovalAuth.BeginDecision(WorkflowApprovalEntry, PortalApproverID);
        if isApprove then
            CuApprovalsManagement.ApproveApprovalRequests(WorkflowApprovalEntry)
        else
            CuApprovalsManagement.RejectApprovalRequests(WorkflowApprovalEntry);
        PortalWorkflowApprovalAuth.EndDecision();

        // Approvals Mgmt. records the BC service session as modifier. Preserve the
        // authenticated portal approver in the audit fields after native workflow
        // processing has completed.
        WorkflowApprovalEntry.Reset();
        if WorkflowApprovalEntry.Get(EntryNo) then begin
            WorkflowApprovalEntry."Approver ID" := PortalApproverID;
            WorkflowApprovalEntry."Last Modified By User ID" := PortalApproverID;
            WorkflowApprovalEntry.Modify(false);
        end;
    end;

    local procedure FnStoreReqRequesterUserID(StoreReqNo: Code[100]; EmployeeNo: Code[100]) RequesterUserID: Code[50]
    var
        StoreReqHeader: Record "Store Requistion Header";
    begin
        if StoreReqHeader.Get(StoreReqNo) then begin
            RequesterUserID := StoreReqHeader."User ID";
            if (RequesterUserID <> '') and (RequesterUserID <> 'ADMIN') then
                exit(RequesterUserID);

            if EmployeeNo = '' then
                EmployeeNo := StoreReqHeader."Employee No";
        end;

        if EmployeeNo <> '' then begin
            TbUserSetup.Reset();
            TbUserSetup.SetRange("Employee No.", EmployeeNo);
            if TbUserSetup.FindFirst() then
                if (TbUserSetup."User ID" <> '') and (TbUserSetup."User ID" <> 'ADMIN') then
                    exit(TbUserSetup."User ID");

            TbEmployee.Reset();
            TbEmployee.SetRange("No.", EmployeeNo);
            if TbEmployee.FindFirst() then
                if (TbEmployee."User ID" <> '') and (TbEmployee."User ID" <> 'ADMIN') then
                    exit(TbEmployee."User ID");
        end;

        exit(RequesterUserID);
    end;

    /// <summary>
    /// The approver's comment as Approval Comment lines. A comment longer than one line (80
    /// characters) is kept as several lines, split between words, with the same user, step and
    /// time; the portal and the store pages read them as one comment again.
    /// </summary>
    procedure DocumentApprovalComments(docNo: Code[100]; comments: Text[250]; userID: Code[100]; docType: Integer; recordID: RecordID; sequenceNo: Integer; tableID: Integer) return_value: Boolean
    var
        NextEntryNo: Integer;
        Remaining: Text;
        LineText: Text;
        CutAt: Integer;
        WrittenAt: DateTime;
    begin
        return_value := false;
        if DelChr(comments, '=', ' ') = '' then begin
            return_value := true;
            exit(return_value);
        end;
        TbApprovalCommentLine.Reset;
        if TbApprovalCommentLine.FindLast() then
            NextEntryNo := TbApprovalCommentLine."Entry No." + 1
        else
            NextEntryNo := 1;
        WrittenAt := CurrentDateTime;
        Remaining := DelChr(comments, '<>', ' ');
        while Remaining <> '' do begin
            CutAt := StrLen(Remaining);
            if CutAt > MaxStrLen(TbApprovalCommentLine.Comment) then begin
                CutAt := MaxStrLen(TbApprovalCommentLine.Comment);
                while (CutAt > 40) and (CopyStr(Remaining, CutAt + 1, 1) <> ' ') do
                    CutAt -= 1;
                if CutAt <= 40 then
                    CutAt := MaxStrLen(TbApprovalCommentLine.Comment);
            end;
            LineText := DelChr(CopyStr(Remaining, 1, CutAt), '>', ' ');
            Remaining := DelChr(CopyStr(Remaining, CutAt + 1), '<', ' ');
            TbApprovalCommentLine.Reset;
            TbApprovalCommentLine.Init;
            TbApprovalCommentLine."Entry No." := NextEntryNo;
            TbApprovalCommentLine."Table ID" := tableID;
            TbApprovalCommentLine."Document Type" := docType;
            TbApprovalCommentLine."Document No." := docNo;
            TbApprovalCommentLine."User ID" := userID;
            TbApprovalCommentLine.Comment := CopyStr(LineText, 1, MaxStrLen(TbApprovalCommentLine.Comment));
            TbApprovalCommentLine."Date and Time" := WrittenAt;
            TbApprovalCommentLine."Sequence No" := sequenceNo;
            TbApprovalCommentLine."Record ID to Approve" := recordID;
            TbApprovalCommentLine.Insert;
            NextEntryNo += 1;
        end;
        return_value := true;
    end;

    /// <summary>
    /// The longest approval comment DocumentApproval keeps (as several Approval Comment lines). The
    /// portal asks for it before it allows comments longer than one 80-character line.
    /// </summary>
    procedure PortalApprovalCommentMaxLength() return_value: Integer
    begin
        return_value := 250;
    end;

    procedure LeaveApplication(leaveNo: Code[100]; employeeNo: Code[100]; leaveType: Code[30]; reason: Text[250]; daysApplied: Decimal; startDate: DateTime; reliever: Code[30]; isRequestLeaveAllowance: Boolean; "action": Text; myUserID: Code[30]; endDate: DateTime; isHalfDayLeave: Boolean; returnDate: DateTime; familyMember: Text[30]; deliveryDate: DateTime) return_value: Code[30]
    begin
        return_value := '';
        TbHRLeaveRequisition.Reset;
        if action = 'create' then begin
            if TbHRLeaveRequisition.FindLast then
                NextNo := IncStr(TbHRLeaveRequisition."Application Code")
            else
                NextNo := 'LV-00001';
            TbHRLeaveRequisition.Init;
            TbHRLeaveRequisition."Application Code" := NextNo;
            TbHRLeaveRequisition."Application Date" := Today;
            TbHRLeaveRequisition."Employee No." := employeeNo;
            TbHRLeaveRequisition."User ID" := myUserID;
            // Insert before validating. "Days Applied" OnValidate calls Modify internally, which
            // fails with "The HR Leave Application does not exist" while the record is Init-only.
            TbHRLeaveRequisition.Insert(true);
            ApplyPortalLeaveFields(
              TbHRLeaveRequisition, employeeNo, leaveType, reason, daysApplied, startDate, endDate,
              returnDate, reliever, isRequestLeaveAllowance, isHalfDayLeave, myUserID, familyMember, deliveryDate);
            TbHRLeaveRequisition.Modify(true);
            return_value := TbHRLeaveRequisition."Application Code";
        end else begin
            TbHRLeaveRequisition.SetRange(TbHRLeaveRequisition."Application Code", leaveNo);
            TbHRLeaveRequisition.SetRange("Employee No.", employeeNo);
            TbHRLeaveRequisition.SetRange(Status, TbHRLeaveRequisition.Status::Open);
            if TbHRLeaveRequisition.FindFirst() then begin
                ApplyPortalLeaveFields(
                  TbHRLeaveRequisition, employeeNo, leaveType, reason, daysApplied, startDate, endDate,
                  returnDate, reliever, isRequestLeaveAllowance, isHalfDayLeave, myUserID, familyMember, deliveryDate);
                TbHRLeaveRequisition.Modify(true);
                return_value := TbHRLeaveRequisition."Application Code";
            end else
                Error('Leave application is not editable or was not found');
        end;
    end;

    procedure CancelLeaveApplication(employeeNo: Code[100]; requisitionNo: Code[100]) return_value: Boolean
    var
        PortalLeaveNotification: Codeunit "Portal Leave Notification";
    begin
        return_value := false;
        TbHRLeaveRequisition.Reset;
        TbHRLeaveRequisition.SetRange(TbHRLeaveRequisition."Application Code", requisitionNo);
        TbHRLeaveRequisition.SetRange("Employee No.", employeeNo);
        TbHRLeaveRequisition.SetRange(Status, TbHRLeaveRequisition.Status::"Pending Approval");
        if TbHRLeaveRequisition.FindFirst() then begin
            CancelPortalLeaveApproval(TbHRLeaveRequisition);
            CancelActiveLeaveApprovalEntries(TbHRLeaveRequisition);

            if TbHRLeaveRequisition.Status <> TbHRLeaveRequisition.Status::Open then
                TbHRLeaveRequisition.Validate(Status, TbHRLeaveRequisition.Status::Open);
            TbHRLeaveRequisition."Approval Status" := TbHRLeaveRequisition."Approval Status"::Open;
            TbHRLeaveRequisition.Modify(true);
            Commit();
            PortalLeaveNotification.NotifyCancelled(TbHRLeaveRequisition);
            return_value := true;
        end else begin
            Error('Leave application cannot be cancelled or was not found');
        end;
    end;

    procedure DeleteLeaveApplication(employeeNo: Code[100]; requisitionNo: Code[100]) return_value: Boolean
    var
        PortalAttachment: Record "Document Attachment";
        ActiveApprovalEntry: Record "Approval Entry";
    begin
        return_value := false;
        TbHRLeaveRequisition.Reset();
        TbHRLeaveRequisition.SetRange("Application Code", requisitionNo);
        TbHRLeaveRequisition.SetRange("Employee No.", employeeNo);
        TbHRLeaveRequisition.SetRange(Status, TbHRLeaveRequisition.Status::Open);
        if not TbHRLeaveRequisition.FindFirst() then
            Error('Only an open leave draft can be deleted.');

        if FindActiveLeaveApprovalEntry(TbHRLeaveRequisition.RecordId, ActiveApprovalEntry) then
            Error('Cancel the pending leave approval before deleting this draft.');

        PortalAttachment.Reset();
        PortalAttachment.SetRange("Table ID", Database::"HR Leave Application");
        PortalAttachment.SetRange("No.", requisitionNo);
        if not PortalAttachment.IsEmpty then
            PortalAttachment.DeleteAll(true);

        TbHRLeaveRequisition.Delete(true);
        return_value := true;
    end;

    local procedure AssertNoActivePortalApproval(RecID: RecordId)
    var
        ApprovalEntry: Record "Approval Entry";
    begin
        ApprovalEntry.Reset();
        ApprovalEntry.SetRange("Record ID to Approve", RecID);
        ApprovalEntry.SetFilter(Status, '%1|%2', ApprovalEntry.Status::Open, ApprovalEntry.Status::Created);
        if ApprovalEntry.FindFirst() then
            Error('Cancel the pending approval before deleting this draft.');
    end;

    local procedure DeletePortalDocAttachments(TableID: Integer; DocNo: Code[20])
    var
        PortalAttachment: Record "Document Attachment";
    begin
        PortalAttachment.Reset();
        PortalAttachment.SetRange("Table ID", TableID);
        PortalAttachment.SetRange("No.", DocNo);
        if not PortalAttachment.IsEmpty then
            PortalAttachment.DeleteAll(true);
    end;

    /// <summary>
    /// Permanently deletes an open/pending portal draft (same rules as DeleteLeaveApplication).
    /// moduleCode values match portal staff module keys (imprest, store-requisition, â€¦).
    /// </summary>
    procedure DeletePortalDraftDocument(employeeNo: Code[100]; requisitionNo: Code[100]; moduleCode: Text) return_value: Boolean
    var
        ModuleKey: Text;
        StaffAdvanceHeader: Record "Staff Advance Header";
        FuelMaintReq: Record "FLT-Fuel & Maintenance Req.";
        GatePassRec: Record "Gate Pass";
        TransferHeader: Record "Transfer Header";
        TrainingApp: Record "HR Training Applications";
        GatePassNoInt: Integer;
    begin
        return_value := false;
        ModuleKey := LowerCase(DelChr(moduleCode, '=', ' '));
        if ModuleKey = '' then
            Error('Module code is required to delete a portal draft.');
        if requisitionNo = '' then
            Error('Document number is required to delete a portal draft.');

        case ModuleKey of
            'leave':
                exit(DeleteLeaveApplication(employeeNo, requisitionNo));

            'imprest':
                begin
                    TbImprestRequisitionHeader.Reset();
                    TbImprestRequisitionHeader.SetRange("No.", requisitionNo);
                    if not TbImprestRequisitionHeader.FindFirst() then
                        Error('Only a pending or cancelled imprest draft can be deleted.');
                    // 1.0.3.662: an advance whose approval was cancelled or sent back but that still shows Pending
                    // Approval (no active approval entry left) is reopened first, then deleted.
                    if not (TbImprestRequisitionHeader.Status in [TbImprestRequisitionHeader.Status::Pending, TbImprestRequisitionHeader.Status::Cancelled]) then begin
                        if HasActiveImprestApproval(requisitionNo) or not ImprestCanBeReopened(TbImprestRequisitionHeader) then
                            Error('Only a pending or cancelled imprest draft can be deleted.');
                        ReopenImprestAfterCancel(TbImprestRequisitionHeader);
                    end;
                    AssertNoActivePortalApproval(TbImprestRequisitionHeader.RecordId);
                    DeletePortalDocAttachments(Database::"Imprest Header", requisitionNo);
                    TbImprestRequisitionHeader.Delete(true);
                    return_value := true;
                end;

            'imprest-surrender':
                begin
                    TbImprestSurrenderHeader.Reset();
                    TbImprestSurrenderHeader.SetRange(No, requisitionNo);
                    TbImprestSurrenderHeader.SetFilter(Status, '%1|%2', TbImprestSurrenderHeader.Status::Pending, TbImprestSurrenderHeader.Status::Cancelled);
                    if not TbImprestSurrenderHeader.FindFirst() then
                        Error('Only a pending or cancelled imprest surrender draft can be deleted.');
                    AssertNoActivePortalApproval(TbImprestSurrenderHeader.RecordId);
                    DeletePortalDocAttachments(Database::"Imprest Surrender Header", requisitionNo);
                    TbImprestSurrenderHeader.Delete(true);
                    return_value := true;
                end;

            'claim', 'staff-claim':
                begin
                    TbStaffClaimHeader.Reset();
                    TbStaffClaimHeader.SetRange("No.", requisitionNo);
                    TbStaffClaimHeader.SetFilter(Status, '%1|%2', TbStaffClaimHeader.Status::Pending, TbStaffClaimHeader.Status::Cancelled);
                    if not TbStaffClaimHeader.FindFirst() then
                        Error('Only a pending or cancelled staff claim draft can be deleted.');
                    AssertNoActivePortalApproval(TbStaffClaimHeader.RecordId);
                    DeletePortalDocAttachments(Database::"Staff Claims Header", requisitionNo);
                    TbStaffClaimHeader.Delete(true);
                    return_value := true;
                end;

            'petty-cash', 'inter-bank-transfer':
                begin
                    PettyCashHeaderTbl.Reset();
                    PettyCashHeaderTbl.SetRange("No.", requisitionNo);
                    PettyCashHeaderTbl.SetFilter(Status, '%1|%2', PettyCashHeaderTbl.Status::Pending, PettyCashHeaderTbl.Status::Cancelled);
                    if not PettyCashHeaderTbl.FindFirst() then
                        Error('Only a pending or cancelled payment/petty cash document can be deleted.');
                    AssertNoActivePortalApproval(PettyCashHeaderTbl.RecordId);
                    DeletePortalDocAttachments(Database::"Payments Header", requisitionNo);
                    PettyCashHeaderTbl.Delete(true);
                    return_value := true;
                end;

            'store-requisition':
                begin
                    if employeeNo = '' then
                        Error('Employee No. is required to delete a store requisition draft.');
                    TbStoreRequisition.Reset();
                    TbStoreRequisition.SetRange("No.", requisitionNo);
                    TbStoreRequisition.SetRange("Employee No", employeeNo);
                    TbStoreRequisition.SetRange(Status, TbStoreRequisition.Status::Open);
                    if not TbStoreRequisition.FindFirst() then
                        Error('Only your own open store requisition draft can be deleted. Cancel a pending approval first.');
                    AssertNoActivePortalApproval(TbStoreRequisition.RecordId);
                    DeletePortalDocAttachments(Database::"Store Requistion Header", requisitionNo);
                    TbStoreRequisition.Delete(true);
                    return_value := true;
                end;

            'purchase-requisition':
                begin
                    TbPurchaseHeader.Reset();
                    TbPurchaseHeader.SetRange("Document Type", TbPurchaseHeader."Document Type"::Quote);
                    TbPurchaseHeader.SetRange("No.", requisitionNo);
                    TbPurchaseHeader.SetRange(Status, TbPurchaseHeader.Status::Open);
                    if not TbPurchaseHeader.FindFirst() then
                        Error('Only an open purchase requisition draft can be deleted.');
                    // 1.0.3.698: LPRs linked to an approved Store Requisition cannot be deleted — return to Store instead.
                    if TbPurchaseHeader."ABH Store Requisition No." <> '' then
                        Error('Purchase requisition %1 is linked to Store Requisition %2 and cannot be deleted. Return it to the Store Manager instead.', requisitionNo, TbPurchaseHeader."ABH Store Requisition No.");
                    if TbPurchaseHeader."ABH Created RFQ No." <> '' then
                        Error('Purchase requisition %1 already created RFQ %2 and cannot be deleted.', requisitionNo, TbPurchaseHeader."ABH Created RFQ No.");
                    if (TbPurchaseHeader.DocApprovalType = TbPurchaseHeader.DocApprovalType::Requisition) and
                       not (TbPurchaseHeader."ABH LPR Status" in [
                           TbPurchaseHeader."ABH LPR Status"::Draft,
                           TbPurchaseHeader."ABH LPR Status"::Cancelled,
                           TbPurchaseHeader."ABH LPR Status"::Rejected])
                    then
                        Error('Purchase requisition %1 cannot be deleted at stage %2.', requisitionNo, TbPurchaseHeader."ABH LPR Status");
                    AssertNoActivePortalApproval(TbPurchaseHeader.RecordId);
                    DeletePortalDocAttachments(Database::"Purchase Header", requisitionNo);
                    TbPurchaseHeader.Delete(true);
                    return_value := true;
                end;

            'transport':
                begin
                    TbTransportRequisition.Reset();
                    TbTransportRequisition.SetRange("Transport Requisition No", requisitionNo);
                    TbTransportRequisition.SetRange(Status, TbTransportRequisition.Status::Open);
                    if not TbTransportRequisition.FindFirst() then
                        Error('Only an open transport draft can be deleted.');
                    AssertNoActivePortalApproval(TbTransportRequisition.RecordId);
                    DeletePortalDocAttachments(Database::"FLT-Transport Requisition", requisitionNo);
                    TbTransportRequisition.Delete(true);
                    return_value := true;
                end;

            'fuel', 'maintenance':
                begin
                    FuelMaintReq.Reset();
                    FuelMaintReq.SetRange("Requisition No", requisitionNo);
                    FuelMaintReq.SetFilter(Status, '%1|%2', FuelMaintReq.Status::Open, FuelMaintReq.Status::Cancelled);
                    if not FuelMaintReq.FindFirst() then
                        Error('Only an open or cancelled fuel/maintenance draft can be deleted.');
                    AssertNoActivePortalApproval(FuelMaintReq.RecordId);
                    DeletePortalDocAttachments(Database::"FLT-Fuel & Maintenance Req.", requisitionNo);
                    FuelMaintReq.Delete(true);
                    return_value := true;
                end;

            'transfer-order':
                begin
                    if not TransferHeader.Get(requisitionNo) then
                        Error('Transfer order %1 was not found.', requisitionNo);
                    if TransferHeader.Status <> TransferHeader.Status::Open then
                        Error('Only an open transfer order draft can be deleted.');
                    AssertNoActivePortalApproval(TransferHeader.RecordId);
                    DeletePortalDocAttachments(Database::"Transfer Header", requisitionNo);
                    TransferHeader.Delete(true);
                    return_value := true;
                end;

            'salary-advance':
                begin
                    StaffAdvanceHeader.Reset();
                    StaffAdvanceHeader.SetRange("No.", requisitionNo);
                    StaffAdvanceHeader.SetFilter(Status, '%1|%2', StaffAdvanceHeader.Status::Pending, StaffAdvanceHeader.Status::Cancelled);
                    if not StaffAdvanceHeader.FindFirst() then
                        Error('Only a pending or cancelled salary advance draft can be deleted.');
                    AssertNoActivePortalApproval(StaffAdvanceHeader.RecordId);
                    DeletePortalDocAttachments(Database::"Staff Advance Header", requisitionNo);
                    StaffAdvanceHeader.Delete(true);
                    return_value := true;
                end;

            'training':
                begin
                    TrainingApp.Reset();
                    TrainingApp.SetRange("Application No", requisitionNo);
                    TrainingApp.SetRange(Status, TrainingApp.Status::New);
                    if not TrainingApp.FindFirst() then
                        Error('Only a new training draft can be deleted.');
                    AssertNoActivePortalApproval(TrainingApp.RecordId);
                    DeletePortalDocAttachments(Database::"HR Training Applications", requisitionNo);
                    TrainingApp.Delete(true);
                    return_value := true;
                end;

            'gate-pass':
                begin
                    if not Evaluate(GatePassNoInt, requisitionNo) then
                        Error('Gate pass number %1 is invalid.', requisitionNo);
                    if not GatePassRec.Get(GatePassNoInt) then
                        Error('Gate pass %1 was not found.', requisitionNo);
                    if GatePassRec.Status <> GatePassRec.Status::Open then
                        Error('Only an open gate pass draft can be deleted.');
                    AssertNoActivePortalApproval(GatePassRec.RecordId);
                    GatePassRec.Delete(true);
                    return_value := true;
                end;
            else
                Error('Delete is not supported for module %1.', moduleCode);
        end;
    end;

    local procedure CancelActiveLeaveApprovalEntries(var LeaveApp: Record "HR Leave Application")
    var
        ApprovalEntry: Record "Approval Entry";
        WorkflowStepInstance: Record "Workflow Step Instance";
        ApprovalsMgmt: Codeunit "Approvals Mgmt.";
        WorkflowManagement: Codeunit "Workflow Management";
        RecordRestrictionMgt: Codeunit "Record Restriction Mgt.";
        LeaveRecRef: RecordRef;
        ActiveEntryNo: Integer;
        WorkflowInstanceId: Guid;
    begin
        LeaveRecRef.GetTable(LeaveApp);

        // A cancellation workflow can be enabled without a matching cancellation
        // response. Always reconcile the actual approval rows before reopening the
        // document. Standard approval management preserves the entries as Canceled
        // and creates the normal cancellation notifications.
        while FindActiveLeaveApprovalEntry(LeaveApp.RecordId, ApprovalEntry) do begin
            ActiveEntryNo := ApprovalEntry."Entry No.";
            WorkflowInstanceId := ApprovalEntry."Workflow Step Instance ID";

            if not IsNullGuid(WorkflowInstanceId) then begin
                WorkflowStepInstance.Reset();
                WorkflowStepInstance.SetRange(ID, WorkflowInstanceId);
                if WorkflowStepInstance.FindFirst() then begin
                    ApprovalsMgmt.CancelApprovalRequestsForRecord(LeaveRecRef, WorkflowStepInstance);
                    WorkflowManagement.ArchiveWorkflowInstance(WorkflowStepInstance);
                end;
            end;

            // Legacy ABH approvals can have no live workflow step instance. Keep
            // the approval row for audit, but close it so the document is no longer
            // restricted. This also guards against an incomplete configured response.
            if ApprovalEntry.Get(ActiveEntryNo) and
               (ApprovalEntry.Status in [ApprovalEntry.Status::Open, ApprovalEntry.Status::Created])
            then begin
                ApprovalEntry.Validate(Status, ApprovalEntry.Status::Canceled);
                ApprovalEntry.Modify(true);
            end;
        end;

        // Workflow-step deletion normally removes the record restriction. The
        // explicit allow is required for legacy approval entries whose workflow
        // step instance was already orphaned before this cancellation.
        RecordRestrictionMgt.AllowRecordUsage(LeaveApp);
    end;

    local procedure FindActiveLeaveApprovalEntry(LeaveRecordId: RecordId; var ApprovalEntry: Record "Approval Entry"): Boolean
    begin
        ApprovalEntry.Reset();
        ApprovalEntry.SetRange("Table ID", Database::"HR Leave Application");
        ApprovalEntry.SetRange("Record ID to Approve", LeaveRecordId);
        ApprovalEntry.SetFilter(Status, '%1|%2', ApprovalEntry.Status::Open, ApprovalEntry.Status::Created);
        exit(ApprovalEntry.FindFirst());
    end;

    local procedure FindOpenLeaveApplication(requisitionNo: Code[100]; employeeNo: Code[100]; var LeaveApp: Record "HR Leave Application"): Boolean
    begin
        LeaveApp.Reset;
        LeaveApp.SetRange("Application Code", requisitionNo);
        LeaveApp.SetRange(Status, LeaveApp.Status::Open);
        // Keep Employee No. bound — never fall back to any open leave with the same code.
        if employeeNo <> '' then
            LeaveApp.SetRange("Employee No.", employeeNo);
        exit(LeaveApp.FindFirst());
    end;

    local procedure SendPortalLeaveApproval(var LeaveApp: Record "HR Leave Application")
    var
        PortalWorkflow: Codeunit "ABH Portal Workflow Approval";
        WorkflowManagement: Codeunit "Workflow Management";
        LeaveVariant: Variant;
        LeaveCuEvent: Code[128];
        HrLeaveEvent: Code[128];
    begin
        LeaveVariant := LeaveApp;
        LeaveCuEvent := CopyStr('RUNWORKFLOWONSEND_LEAVE_APPLICATION_FORAPPROVAL', 1, MaxStrLen(LeaveCuEvent));
        HrLeaveEvent := CopyStr('RUNWORKFLOWONSENDHRLEAVEFORAPPROVAL', 1, MaxStrLen(HrLeaveEvent));
        // BC Leave card uses Custom Approvals Codeunit (HRLEAVE). Portal used to
        // fire only Custom Approvals CU (LEAVE_APPLICATION). Send on whichever
        // workflow is actually enabled.
        if WorkflowManagement.CanExecuteWorkflow(LeaveVariant, LeaveCuEvent) then begin
            CuLeaveApprovals.RunWorkflowOnSendApprovalRequest(LeaveVariant);
            exit;
        end;
        if WorkflowManagement.CanExecuteWorkflow(LeaveVariant, HrLeaveEvent) then begin
            CuCustomApprovals.RunWorkflowOnSendApprovalRequest(LeaveVariant);
            exit;
        end;
        Error(
            StrSubstNo(
                'Leave application %1 has no enabled approval workflow. Enable a Leave Application workflow whose first event is either "Approval of a LEAVE_APPLICATION is requested" or "An Approval Request for Leave application has been Requested", then assign an approver in Approval User Setup.',
                LeaveApp."Application Code") + PortalWorkflow.RequesterText(LeaveApp."Employee No."));
    end;

    local procedure CancelPortalLeaveApproval(var LeaveApp: Record "HR Leave Application")
    var
        WorkflowManagement: Codeunit "Workflow Management";
        LeaveVariant: Variant;
        LeaveCuEvent: Code[128];
        HrLeaveEvent: Code[128];
    begin
        LeaveVariant := LeaveApp;
        LeaveCuEvent := CopyStr('RUNWORKFLOWONCANCEL_LEAVE_APPLICATION_FORAPPROVAL', 1, MaxStrLen(LeaveCuEvent));
        HrLeaveEvent := CopyStr('RUNWORKFLOWONCANCELHRLEAVEFORAPPROVAL', 1, MaxStrLen(HrLeaveEvent));
        if WorkflowManagement.CanExecuteWorkflow(LeaveVariant, LeaveCuEvent) then begin
            CuLeaveApprovals.OnCancelDocApprovalRequest(LeaveVariant);
            exit;
        end;
        if WorkflowManagement.CanExecuteWorkflow(LeaveVariant, HrLeaveEvent) then begin
            CuCustomApprovals.OnCancelDocApprovalRequest(LeaveVariant);
            exit;
        end;
        CuLeaveApprovals.OnCancelDocApprovalRequest(LeaveVariant);
        CuCustomApprovals.OnCancelDocApprovalRequest(LeaveVariant);
    end;

    procedure RequestLeaveApproval(employeeNo: Code[100]; requisitionNo: Code[100]; tableID: Integer) return_value: Boolean
    var
        LeaveAfterApproval: Record "HR Leave Application";
        PortalLeaveNotification: Codeunit "Portal Leave Notification";
        LeaveRecRef: RecordRef;
        RecordIdToApprove: RecordId;
        HasApprovalEntry: Boolean;
    begin
        return_value := false;
        if not FindOpenLeaveApplication(requisitionNo, employeeNo, TbHRLeaveRequisition) then
            Error('Leave application %1 cannot be sent for approval or was not found (must still be Open).', requisitionNo);

        TbHRLeaveRequisition.TestField("Days Applied");
        TbHRLeaveRequisition.TestField("Reason for leave");
        if TbHRLeaveRequisition."Return Date" = 0D then
            Error('Return Date must be populated before sending leave for approval.');

        if TbHRLeaveRequisition."Days Applied" > TbHRLeaveRequisition."Current Leave Balance" then
            Error('Days applied cannot exceed Available Leave Balance');

        if LeaveRequiresMedicalAttachment(TbHRLeaveRequisition) and
           not HasPortalDocumentAttachment(Database::"HR Leave Application", requisitionNo)
        then
            Error('A supporting attachment is required before requesting approval for sick leave.');

        SendPortalLeaveApproval(TbHRLeaveRequisition);
        Commit;

        if not LeaveAfterApproval.Get(requisitionNo) then
            Error('Leave application %1 was not found after requesting approval.', requisitionNo);

        LeaveRecRef.GetTable(LeaveAfterApproval);
        RecordIdToApprove := LeaveRecRef.RecordId;
        if LeaveAfterApproval."User ID" <> '' then begin
            FnUpdateApprovalEntries(requisitionNo, LeaveAfterApproval."User ID", RecordIdToApprove);
            Commit();
        end;

        TbApprovalEntry.Reset;
        TbApprovalEntry.SetRange("Record ID to Approve", RecordIdToApprove);
        TbApprovalEntry.SetRange("Table ID", Database::"HR Leave Application");
        TbApprovalEntry.SetFilter(Status, '%1|%2', TbApprovalEntry.Status::Open, TbApprovalEntry.Status::Created);
        HasApprovalEntry := not TbApprovalEntry.IsEmpty;
        if not HasApprovalEntry then begin
            TbApprovalEntry.Reset;
            TbApprovalEntry.SetRange("Document No.", requisitionNo);
            TbApprovalEntry.SetRange("Table ID", Database::"HR Leave Application");
            TbApprovalEntry.SetFilter(Status, '%1|%2', TbApprovalEntry.Status::Open, TbApprovalEntry.Status::Created);
            HasApprovalEntry := not TbApprovalEntry.IsEmpty;
        end;

        if (LeaveAfterApproval.Status <> LeaveAfterApproval.Status::"Pending Approval") and HasApprovalEntry then begin
            LeaveAfterApproval.Validate(Status, LeaveAfterApproval.Status::"Pending Approval");
            LeaveAfterApproval.Modify(false);
            Commit();
        end;

        if LeaveAfterApproval.Get(requisitionNo) then
            return_value := (LeaveAfterApproval.Status = LeaveAfterApproval.Status::"Pending Approval") or HasApprovalEntry;

        if not return_value then
            Error(
                'Business Central did not create approval entries for leave application %1. Enable the Leave workflow and confirm Approval User Setup has an approver for the requester.',
                requisitionNo);

        PortalLeaveNotification.NotifySubmitted(LeaveAfterApproval);
    end;

    local procedure HasPortalDocumentAttachment(TableId: Integer; DocumentNo: Code[100]): Boolean
    var
        PortalAttachment: Record "Document Attachment";
    begin
        PortalAttachment.Reset();
        PortalAttachment.SetRange("Table ID", TableId);
        PortalAttachment.SetRange("No.", DocumentNo);
        exit(PortalAttachment.FindFirst());
    end;

    local procedure HasPortalAttachmentDescription(TableId: Integer; DocumentNo: Code[100]; SearchText: Text): Boolean
    var
        PortalAttachment: Record "Document Attachment";
    begin
        PortalAttachment.Reset();
        PortalAttachment.SetRange("Table ID", TableId);
        PortalAttachment.SetRange("No.", DocumentNo);
        if PortalAttachment.FindSet() then
            repeat
                if (StrPos(UpperCase(PortalAttachment."Document Description"), UpperCase(SearchText)) > 0) or
                (StrPos(UpperCase(PortalAttachment."File Name"), UpperCase(SearchText)) > 0) then
                    exit(true);
            until PortalAttachment.Next() = 0;
        exit(false);
    end;

    local procedure LeaveRequiresMedicalAttachment(LeaveApplication: Record "HR Leave Application"): Boolean
    var
        LeaveType: Record "Leave Types";
        SearchText: Text;
    begin
        SearchText := UpperCase(LeaveApplication."Leave Type");
        if LeaveType.Get(LeaveApplication."Leave Type") then
            SearchText += ' ' + UpperCase(LeaveType.Code) + ' ' + UpperCase(LeaveType.Description);
        exit(
            (StrPos(SearchText, 'SICK') > 0) or
            (StrPos(SearchText, 'MEDICAL') > 0) or
            (StrPos(SearchText, 'ILLNESS') > 0) or
            (StrPos(SearchText, 'HOSPITAL') > 0));
    end;

    procedure GeneratePayslip(employeeNo: Code[100]; year: Integer; month: Integer; filenameFromApp: Text[200]) return_value: Text
    var
        LocalPayslip: Report "Individual Payslips mst";
        MyRecordRef: RecordRef;
        MyOutstream: OutStream;
        MyInstream: InStream;
        TbTempBlob: Codeunit "Temp Blob";
        Base64Convert: Codeunit "Base64 Convert";
        PeriodDate: Date;
    begin
        return_value := '';
        PeriodDate := Dmy2date(1, month, year);

        PRSalaryCard.Reset;
        PRSalaryCard.SetFilter("Employee Code", '=%1', employeeNo);
        PRSalaryCard.SetFilter("Portal Period Filter", '=%1', PeriodDate);
        if PRSalaryCard.FindFirst() then begin
            Clear(LocalPayslip);
            LocalPayslip.SetTableview(PRSalaryCard);
            MyRecordRef.GetTable(PRSalaryCard);
            TbTempBlob.CreateOutStream(MyOutstream);
            LocalPayslip.SaveAs('', ReportFormat::Pdf, MyOutstream, MyRecordRef);
            if not TbTempBlob.HasValue() then
                Error('Failed to generate payslip PDF for employee %1.', employeeNo);
            TbTempBlob.CreateInStream(MyInstream);
            return_value := Base64Convert.ToBase64(MyInstream);
        end else begin
            Error('No data found in Employee D');
        end;
    end;

    procedure GeneratePNine(employeeNo: Code[100]; year: Integer; filenameFromApp: Text[200]) return_value: Text
    var
        LocalPnine: Report "P9 Report (Final)";
        MyRecordRef: RecordRef;
        MyOutstream: OutStream;
        MyInstream: InStream;
        TbTempBlob: Codeunit "Temp Blob";
        Base64Convert: Codeunit "Base64 Convert";
    begin
        return_value := '';
        TbEmployee.Reset;
        TbEmployee.SetFilter(TbEmployee."No.", '=%1', employeeNo);
        TbEmployee.SetFilter(TbEmployee."Period Year Filter", '=%1', year);
        if not TbEmployee.FindFirst() then
            Error('No data found in Employee');

        Clear(LocalPnine);
        LocalPnine.SetTableview(TbEmployee);
        TbEmp99Info.Reset;
        TbEmp99Info.SetFilter("Employee Code", '=%1', employeeNo);
        TbEmp99Info.SetFilter("Payroll Period", '%1..%2', Dmy2date(1, 1, year), Dmy2date(31, 12, year));
        if TbEmp99Info.FindSet then
            LocalPnine.SetTableview(TbEmp99Info);

        MyRecordRef.GetTable(TbEmployee);
        TbTempBlob.CreateOutStream(MyOutstream);
        LocalPnine.SaveAs('', ReportFormat::Pdf, MyOutstream, MyRecordRef);
        if not TbTempBlob.HasValue() then
            Error('Failed to generate P9 PDF for employee %1.', employeeNo);
        TbTempBlob.CreateInStream(MyInstream);
        return_value := Base64Convert.ToBase64(MyInstream);
    end;

    local procedure ResolvePortalImprestHolder(ImprestHeader: Record "Imprest Header"; EmployeeNo: Code[20]): Code[20]
    var
        PortalCustomer: Record Customer;
    begin
        // Prefer employee Customer No so portal users work when User Setup Imprest Account is blank.
        if EmployeeNo <> '' then
            if TbEmployee.Get(EmployeeNo) then
                if TbEmployee."Customer No" <> '' then
                    exit(TbEmployee."Customer No");

        // Migration-safe fallback: ABH can already have the staff IMPREST
        // customer linked by Customer."Staff No." without backfilling the
        // employee/user-setup account fields.
        if EmployeeNo <> '' then begin
            PortalCustomer.Reset();
            PortalCustomer.SetRange("Staff No.", EmployeeNo);
            if PortalCustomer.FindFirst() then
                exit(PortalCustomer."No.");
        end;

        exit(ImprestHeader."Account No.");
    end;

    local procedure SetPortalImprestAccount(var ImprestHeader: Record "Imprest Header"; EmployeeNo: Code[20])
    var
        ImprestHolder: Code[20];
    begin
        ImprestHolder := ResolvePortalImprestHolder(ImprestHeader, EmployeeNo);
        if ImprestHolder = '' then
            Error(
                'No imprest/customer account is configured for employee %1. Update the employee card (Customer No) or User Setup Imprest Account before creating an imprest.',
                EmployeeNo);

        if (ImprestHeader."Account Type" = ImprestHeader."Account Type"::Customer) and
           (ImprestHeader."Account No." = ImprestHolder) then
            exit;

        ImprestHeader."Account Type" := ImprestHeader."Account Type"::Customer;
        ImprestHeader.Validate("Account No.", ImprestHolder);
    end;

    procedure ImprestRequisitionHeader(myUserId: Code[100]; "action": Text; DocNo: Code[50]; purpose: Text; travelDestination: Text[250]; travelDate: Date; returnDate: Date; EmployeeNo: Code[20]; dateRequired: Date) return_value: Code[50]
    begin
        return_value := '';
        TbImprestRequisitionHeader.Reset;
        if action = 'create' then begin
            TbCashOfficeSetup.Get;
            TbCashOfficeSetup.TestField("Imprest Req No");
            NextNo := CuNoSeriesMgt.GetNextNo(TbCashOfficeSetup."Imprest Req No", 0D, true);
            //
            TbImprestRequisitionHeader.Init;
            TbImprestRequisitionHeader."No." := NextNo;
            TbImprestRequisitionHeader.Date := Today;
            TbImprestRequisitionHeader."Requested By" := myUserId;
            TbImprestRequisitionHeader.Cashier := myUserId;
            TbImprestRequisitionHeader.Purpose := CopyStr(purpose, 1, MaxStrLen(TbImprestRequisitionHeader.Purpose));
            TbImprestRequisitionHeader."Request Justification" := CopyStr(purpose, 1, MaxStrLen(TbImprestRequisitionHeader."Request Justification"));
            TbImprestRequisitionHeader."Activity Location" := travelDestination;
            if travelDate <> 0D then
                TbImprestRequisitionHeader."Activity Start Date" := travelDate;
            if returnDate <> 0D then
                TbImprestRequisitionHeader."Activity End Date" := returnDate;
            TbImprestRequisitionHeader."Employee No." := EmployeeNo;
            if TbEmployee.Get(EmployeeNo) then begin
                TbImprestRequisitionHeader."Global Dimension 1 Code" := TbEmployee."Global Dimension 1 Code";
                TbImprestRequisitionHeader."Shortcut Dimension 2 Code" := TbEmployee."Global Dimension 2 Code";
            end;
            TbImprestRequisitionHeader."Expected Return Date" := returnDate;
            if dateRequired <> 0D then
                TbImprestRequisitionHeader."Date Required" := dateRequired;
            TbImprestRequisitionHeader.Date := Today;

            TbImprestRequisitionHeader.Insert(true);
            // OnInsert may stamp a blank/service account; force the portal employee's customer.
            SetPortalImprestAccount(TbImprestRequisitionHeader, EmployeeNo);
            TbImprestRequisitionHeader.Modify(true);
            return_value := NextNo;
        end else begin
            TbImprestRequisitionHeader.SetRange("No.", DocNo);
            TbImprestRequisitionHeader.SetRange(Status, TbImprestRequisitionHeader.Status::Pending);
            if TbImprestRequisitionHeader.FindFirst() then begin
                TbImprestRequisitionHeader.Purpose := CopyStr(purpose, 1, MaxStrLen(TbImprestRequisitionHeader.Purpose));
                TbImprestRequisitionHeader."Request Justification" := CopyStr(purpose, 1, MaxStrLen(TbImprestRequisitionHeader."Request Justification"));
                TbImprestRequisitionHeader."Activity Location" := travelDestination;
                if travelDate <> 0D then
                    TbImprestRequisitionHeader."Activity Start Date" := travelDate;
                if returnDate <> 0D then
                    TbImprestRequisitionHeader."Activity End Date" := returnDate;
                TbImprestRequisitionHeader."Employee No." := EmployeeNo;
                TbImprestRequisitionHeader."Expected Return Date" := returnDate;
                if dateRequired <> 0D then
                    TbImprestRequisitionHeader."Date Required" := dateRequired;
                TbImprestRequisitionHeader.Cashier := myUserId;
                SetPortalImprestAccount(TbImprestRequisitionHeader, EmployeeNo);
                TbImprestRequisitionHeader.Modify();
                return_value := DocNo;
            end else begin
                Error('Requisition is no longer editable or it does not exist.');
            end;
        end;
    end;

    /// <summary>ESSP Advance Payment: purpose dropdown filtered by employee division (DOCX §3.2).</summary>
    procedure PortalAdvancePaymentContext(employeeNo: Code[20]) return_value: Text
    var
        AdvancePurposeMgt: Codeunit "ABH Advance Purpose Mgt";
    begin
        exit(AdvancePurposeMgt.ContextJson(employeeNo));
    end;

    /// <summary>ESSP Advance Payment: set Request Purpose / Other details / Justification / activity fields.</summary>
    procedure PortalAdvancePaymentDetails(employeeNo: Code[20]; docNo: Code[20]; purposeCode: Code[20]; otherPurposeDetails: Text[250]; requestJustification: Text[1000]; activityLocation: Text[250]; activityStartDate: Date; activityEndDate: Date; dateRequired: Date) return_value: Boolean
    var
        AdvancePurposeMgt: Codeunit "ABH Advance Purpose Mgt";
    begin
        return_value := false;
        TbImprestRequisitionHeader.Reset();
        TbImprestRequisitionHeader.SetRange("No.", docNo);
        TbImprestRequisitionHeader.SetRange("Employee No.", employeeNo);
        TbImprestRequisitionHeader.SetRange(Status, TbImprestRequisitionHeader.Status::Pending);
        if not TbImprestRequisitionHeader.FindFirst() then
            Error('Advance payment %1 is no longer editable or was not found for employee %2.', docNo, employeeNo);

        AdvancePurposeMgt.ApplyDetails(
            TbImprestRequisitionHeader, purposeCode, otherPurposeDetails, requestJustification,
            activityLocation, activityStartDate, activityEndDate, dateRequired);
        TbImprestRequisitionHeader.Modify(true);
        return_value := true;
    end;

    /// <summary>ESSP Advance Request (1.0.3.653): the requester confirms receipt of the paid advance (then it can be settled).</summary>
    procedure PortalAdvanceConfirmReceipt(employeeNo: Code[20]; docNo: Code[20]; remarks: Text[250]) return_value: Text
    var
        SettlementMgt: Codeunit "ABH Advance Settlement Mgt";
    begin
        exit(SettlementMgt.ConfirmReceipt(employeeNo, docNo, remarks));
    end;

    /// <summary>ESSP Advance Request (1.0.3.653): what the advance is for when the Advance Type is Other (Specify).</summary>
    procedure PortalAdvanceTypeDetails(employeeNo: Code[20]; docNo: Code[20]; details: Text[100]) return_value: Boolean
    var
        PurposeMgt: Codeunit "ABH Advance Purpose Mgt";
    begin
        PurposeMgt.SetAdvanceTypeDetails(employeeNo, docNo, details);
        exit(true);
    end;

    /// <summary>ESSP Advance Request (1.0.3.651): optional Project / Assignment on a draft advance.</summary>
    procedure PortalAdvanceProjectAssignment(employeeNo: Code[20]; docNo: Code[20]; projectAssignment: Text[100]) return_value: Boolean
    begin
        return_value := false;
        TbImprestRequisitionHeader.Reset();
        TbImprestRequisitionHeader.SetRange("No.", docNo);
        TbImprestRequisitionHeader.SetRange("Employee No.", employeeNo);
        TbImprestRequisitionHeader.SetRange(Status, TbImprestRequisitionHeader.Status::Pending);
        if not TbImprestRequisitionHeader.FindFirst() then
            Error('Advance payment %1 is no longer editable or was not found for employee %2.', docNo, employeeNo);
        TbImprestRequisitionHeader."Project / Assignment" := projectAssignment;
        TbImprestRequisitionHeader.Modify(true);
        return_value := true;
    end;

    /// <summary>
    /// ESSP Advance Request (1.0.3.668): project-related Yes/No. When Yes, Project No. must be an active Job and
    /// Project Justification is required. When No, both are cleared.
    /// </summary>
    procedure PortalAdvanceProjectRelated(employeeNo: Code[20]; docNo: Code[20]; projectRelated: Boolean; projectNo: Code[20]; projectJustification: Text[250]) return_value: Boolean
    var
        Job: Record Job;
    begin
        return_value := false;
        TbImprestRequisitionHeader.Reset();
        TbImprestRequisitionHeader.SetRange("No.", docNo);
        TbImprestRequisitionHeader.SetRange("Employee No.", employeeNo);
        TbImprestRequisitionHeader.SetRange(Status, TbImprestRequisitionHeader.Status::Pending);
        if not TbImprestRequisitionHeader.FindFirst() then
            Error('Advance payment %1 is no longer editable or was not found for employee %2.', docNo, employeeNo);

        if projectRelated then begin
            if projectNo = '' then
                Error('Select the project this advance is related to.');
            Job.Get(projectNo);
            if Job.Blocked <> Job.Blocked::" " then
                Error('Project %1 is blocked and cannot be used on an advance.', projectNo);
            if DelChr(projectJustification, '<>', ' ') = '' then
                Error('Enter the project justification.');
            TbImprestRequisitionHeader."Project Related" := true;
            TbImprestRequisitionHeader.Validate("Project No.", projectNo);
            TbImprestRequisitionHeader."Project Justification" := CopyStr(projectJustification, 1, MaxStrLen(TbImprestRequisitionHeader."Project Justification"));
        end else begin
            TbImprestRequisitionHeader."Project Related" := false;
            TbImprestRequisitionHeader."Project No." := '';
            TbImprestRequisitionHeader."Project Justification" := '';
            TbImprestRequisitionHeader."Project / Assignment" := '';
        end;
        TbImprestRequisitionHeader.Modify(true);
        return_value := true;
    end;

    /// <summary>
    /// ESSP Advance Request (1.0.3.673): payment method "Bank transfer" / "Cheque" -> Pay Mode (EFT / Cheque).
    /// </summary>
    procedure PortalAdvancePaymentMethod(employeeNo: Code[20]; docNo: Code[20]; paymentMethod: Text[50]; bankName: Text[100]; bankAccountNo: Text[50]) return_value: Boolean
    begin
        return_value := false;
        TbImprestRequisitionHeader.Reset();
        TbImprestRequisitionHeader.SetRange("No.", docNo);
        TbImprestRequisitionHeader.SetRange("Employee No.", employeeNo);
        TbImprestRequisitionHeader.SetRange(Status, TbImprestRequisitionHeader.Status::Pending);
        if not TbImprestRequisitionHeader.FindFirst() then
            Error('Advance payment %1 is no longer editable or was not found for employee %2.', docNo, employeeNo);

        case UpperCase(DelChr(paymentMethod, '=', ' -_')) of
            'BANKTRANSFER', 'EFT', 'BANK':
                begin
                    TbImprestRequisitionHeader."Pay Mode" := TbImprestRequisitionHeader."Pay Mode"::EFT;
                    if bankName <> '' then
                        TbImprestRequisitionHeader."Bank Name" := CopyStr(bankName, 1, MaxStrLen(TbImprestRequisitionHeader."Bank Name"));
                    TbImprestRequisitionHeader."Payment Method" := 'Bank transfer';
                    if bankAccountNo <> '' then
                        TbImprestRequisitionHeader."Employee Bank Account" := CopyStr(bankAccountNo, 1, MaxStrLen(TbImprestRequisitionHeader."Employee Bank Account"));
                end;
            'CHEQUE', 'CHECK':
                begin
                    TbImprestRequisitionHeader."Pay Mode" := TbImprestRequisitionHeader."Pay Mode"::Cheque;
                    TbImprestRequisitionHeader."Payment Method" := 'Cheque';
                    TbImprestRequisitionHeader."Employee Bank Account" := '';
                end;
            'CASH':
                begin
                    TbImprestRequisitionHeader."Pay Mode" := TbImprestRequisitionHeader."Pay Mode"::Cash;
                    TbImprestRequisitionHeader."Payment Method" := 'Cash';
                end;
        end;
        TbImprestRequisitionHeader.Modify(true);
        return_value := true;
    end;

    procedure FetchImprestLineAmount(headerNo: Code[20]; noOfDays: Integer; advanceType: Code[20]; destinationCode: Code[20]) returnValue: Decimal
    var
        ImprestHdr: Record "Imprest Header";
    begin
        // UAT 25/07/2026: the portal "requested amount" never picked up the ERP daily rate.
        // Cause: this validated Destination, whose OnValidate no longer calculates anything
        // (CalculateTravelRates is commented out), and the Imprest Holder was never set â€” so
        // CalculateTravelAmounts() never ran and Amount stayed 0.
        // Fix: set the Imprest Holder from the header (needed to resolve the employee Job Group
        // -> Job Grade Advance Rates), then Validate "No of Days", which runs
        // CalculateTravelAmounts() and stamps "Daily Rate(Amount)" + Amount from the ERP setup.
        TbImprestRequisitionLines.Init();
        TbImprestRequisitionLines.No := headerNo;
        TbImprestRequisitionLines."Advance Type" := advanceType;
        TbImprestRequisitionLines."Destination Code" := destinationCode;

        if ImprestHdr.Get(headerNo) then
            TbImprestRequisitionLines."Imprest Holder" :=
                ResolvePortalImprestHolder(ImprestHdr, ImprestHdr."Employee No.");

        TbImprestRequisitionLines.Validate("No of Days", noOfDays);

        returnValue := TbImprestRequisitionLines.Amount;
    end;

    procedure ImprestRequisitionLine("action": Text; lineNo: Integer; docNo: Code[50]; advanceType: Code[30]; amount: Decimal; destination: Code[30]; noOfDays: Decimal; dutyArea: Text; employeeNo: Code[30]; dailyRate: Decimal) return_value: Boolean
    begin
        return_value := false;
        //
        TbImprestRequisitionHeader.SetRange("No.", docNo);
        if TbImprestRequisitionHeader.FindFirst() then;
        //
        TbImprestRequisitionLines.Reset;
        if action = 'create' then begin
            TbImprestRequisitionLines.Reset;
            if TbImprestRequisitionLines.FindLast then
                lineNo := TbImprestRequisitionLines."Line No." + 1
            else
                lineNo := 1;
            //
            TbImprestRequisitionLines.Init;
            TbImprestRequisitionLines.No := docNo;
            TbImprestRequisitionLines."Line No." := lineNo;    //
            TbImprestRequisitionLines."Advance Type" := advanceType;    //
            TbImprestRequisitionLines.Validate("Advance Type");
            TbImprestRequisitionLines."Imprest Holder" :=
                ResolvePortalImprestHolder(TbImprestRequisitionHeader, employeeNo);
            TbImprestRequisitionLines."Destination Code" := destination;
            if dutyArea <> '' then TbImprestRequisitionLines.Purpose := CopyStr(dutyArea, 1, MaxStrLen(TbImprestRequisitionLines.Purpose));
            // UAT 29/07/2026: Manual rate-source advance types (e.g. PETTY CASH) have no
            // per-diem rate in the ERP master, so the "No of Days" validation errors with
            // "Please enter Daily Rate...". Stamp the requester/ERP daily rate first so the
            // validation passes; Job Grade rate-source types overwrite it with the setup rate.
            if dailyRate > 0 then
                TbImprestRequisitionLines."Daily Rate(Amount)" := dailyRate;
            // UAT 28/07/2026: Validate days so BC stamps Daily Rate + Amount from ERP setup.
            TbImprestRequisitionLines.Validate("No of Days", noOfDays);
            if amount > 0 then
                TbImprestRequisitionLines.Amount := amount;
            TbImprestRequisitionLines.Insert(true);
            return_value := true;
        end else begin
            TbImprestRequisitionLines.SetRange(No, docNo);
            TbImprestRequisitionLines.SetRange("Line No.", lineNo);
            if TbImprestRequisitionLines.FindFirst() then begin
                TbImprestRequisitionLines."Advance Type" := advanceType;    //
                TbImprestRequisitionLines.Validate("Advance Type");
                if dutyArea <> '' then TbImprestRequisitionLines.Purpose := CopyStr(dutyArea, 1, MaxStrLen(TbImprestRequisitionLines.Purpose));
                TbImprestRequisitionLines."Imprest Holder" :=
                    ResolvePortalImprestHolder(TbImprestRequisitionHeader, employeeNo);
                TbImprestRequisitionLines."Destination Code" := destination;
                if dailyRate > 0 then
                    TbImprestRequisitionLines."Daily Rate(Amount)" := dailyRate;
                TbImprestRequisitionLines.Validate("No of Days", noOfDays);
                if amount > 0 then
                    TbImprestRequisitionLines.Amount := amount;
                TbImprestRequisitionLines.Modify;
                return_value := true;
            end else begin
                Error('Requisition line is no longer editable or it does not exist.');
            end;
        end;
    end;

    procedure DeleteImprestLine(lineNo: Integer; requisitionNo: Code[100]) return_value: Boolean
    begin
        return_value := false;
        TbImprestRequisitionLines.Reset;
        TbImprestRequisitionLines.SetRange(No, requisitionNo);
        TbImprestRequisitionLines.SetRange("Line No.", lineNo);
        if TbImprestRequisitionLines.FindFirst() then begin
            TbImprestRequisitionLines.Delete;
            return_value := true;
        end else begin
            Error('Requisition line cannot be deleted or was not found');
        end;
    end;

    /// <summary>
    /// Cancel Approval / Reopen to Correct of an Advance Request. 1.0.3.662: the advance always ends Open (Pending)
    /// with no active approval entry, like Store Requisition. Some companies' cancel event lacks the "Cancel all
    /// approval requests" / "Open document" responses (the entries were cancelled but the advance stayed Pending
    /// Approval), and after a send back the workflow is already finished, so nothing reopened it.
    /// </summary>
    procedure CancelImprestRequisition(employeeNo: Code[100]; requisitionNo: Code[100]; tableID: Integer) return_value: Boolean
    begin
        return_value := false;
        TbImprestRequisitionHeader.Reset;
        TbImprestRequisitionHeader.SetRange("No.", requisitionNo);
        TbImprestRequisitionHeader.SetRange("Employee No.", employeeNo);
        if not TbImprestRequisitionHeader.FindFirst() then
            Error('Requisition cannot be cancelled or was not found');
        if not ImprestCanBeReopened(TbImprestRequisitionHeader) then
            Error('Advance payment %1 is %2 and its approval can no longer be cancelled.', requisitionNo, Format(TbImprestRequisitionHeader.Status));

        if HasActiveImprestApproval(TbImprestRequisitionHeader."No.") then begin
            VarVariant := TbImprestRequisitionHeader;
            CuCustomApprovals.OnCancelDocApprovalRequest(VarVariant);
        end;
        if not TbImprestRequisitionHeader.Get(requisitionNo) then
            Error('Advance payment %1 was not found after cancelling its approval.', requisitionNo);
        ReopenImprestAfterCancel(TbImprestRequisitionHeader);

        if HasActiveImprestApproval(requisitionNo) then
            Error('Business Central still has active approval entries for advance payment %1.', requisitionNo);
        return_value := true;
    end;

    /// <summary>1.0.3.662: still in approval, or sent back / rejected — never once fully approved, paid or received.</summary>
    local procedure ImprestCanBeReopened(var ImprestHeader: Record "Imprest Header"): Boolean
    var
        SettlementMgt: Codeunit "ABH Advance Settlement Mgt";
    begin
        if ImprestHeader.Posted or ImprestHeader."Fully Paid" or ImprestHeader."Receipt Confirmed" then
            exit(false);
        case ImprestHeader.Status of
            ImprestHeader.Status::Posted:
                exit(false);
            ImprestHeader.Status::Approved:
                // Approved only by the old Status rule after a send back / rejection (before 1.0.3.662).
                exit(SettlementMgt.LatestDecisionRejected(ImprestHeader."No."));
        end;
        exit(true);
    end;

    local procedure HasActiveImprestApproval(DocNo: Code[20]): Boolean
    var
        ApprovalEntry: Record "Approval Entry";
    begin
        exit(FindActiveImprestApprovalEntry(DocNo, ApprovalEntry));
    end;

    local procedure FindActiveImprestApprovalEntry(DocNo: Code[20]; var ApprovalEntry: Record "Approval Entry"): Boolean
    begin
        ApprovalEntry.Reset();
        ApprovalEntry.SetRange("Table ID", Database::"Imprest Header");
        ApprovalEntry.SetRange("Document No.", DocNo);
        ApprovalEntry.SetFilter(Status, '%1|%2', ApprovalEntry.Status::Open, ApprovalEntry.Status::Created);
        exit(ApprovalEntry.FindFirst());
    end;

    /// <summary>1.0.3.662: close what is still active (kept as Canceled for the audit trail) and open the advance.</summary>
    local procedure ReopenImprestAfterCancel(var ImprestHeader: Record "Imprest Header")
    var
        ApprovalEntry: Record "Approval Entry";
        WorkflowStepInstance: Record "Workflow Step Instance";
        ApprovalsMgmt: Codeunit "Approvals Mgmt.";
        WorkflowManagement: Codeunit "Workflow Management";
        RecordRestrictionMgt: Codeunit "Record Restriction Mgt.";
        ImprestRecRef: RecordRef;
        ActiveEntryNo: Integer;
        WorkflowInstanceId: Guid;
    begin
        ImprestRecRef.GetTable(ImprestHeader);
        while FindActiveImprestApprovalEntry(ImprestHeader."No.", ApprovalEntry) do begin
            ActiveEntryNo := ApprovalEntry."Entry No.";
            WorkflowInstanceId := ApprovalEntry."Workflow Step Instance ID";
            if not IsNullGuid(WorkflowInstanceId) then begin
                WorkflowStepInstance.Reset();
                WorkflowStepInstance.SetRange(ID, WorkflowInstanceId);
                if WorkflowStepInstance.FindFirst() then begin
                    ApprovalsMgmt.CancelApprovalRequestsForRecord(ImprestRecRef, WorkflowStepInstance);
                    WorkflowManagement.ArchiveWorkflowInstance(WorkflowStepInstance);
                end;
            end;
            if ApprovalEntry.Get(ActiveEntryNo) and
               (ApprovalEntry.Status in [ApprovalEntry.Status::Open, ApprovalEntry.Status::Created])
            then begin
                ApprovalEntry.Validate(Status, ApprovalEntry.Status::Canceled);
                ApprovalEntry.Modify(true);
            end;
        end;
        RecordRestrictionMgt.AllowRecordUsage(ImprestHeader);

        if not ImprestHeader.Get(ImprestHeader."No.") then
            exit;
        if ImprestHeader.Status <> ImprestHeader.Status::Pending then begin
            // Assigned, not validated: the old Status rule would turn it Approved when an earlier step had approved.
            ImprestHeader.Status := ImprestHeader.Status::Pending;
            ImprestHeader.Modify(true);
        end;
        // The commitments of the cancelled approval, as Status Pending does.
        TbCommitments.Reset();
        TbCommitments.SetRange("Document Type", TbCommitments."Document Type"::Imprest);
        TbCommitments.SetRange("Document No.", ImprestHeader."No.");
        if not TbCommitments.IsEmpty() then
            TbCommitments.DeleteAll();
    end;

    procedure RequestImprestApproval(employeeNo: Code[100]; reqNo: Code[50]; tableID: Integer) return_value: Boolean
    var
        ImprestAfterApproval: Record "Imprest Header";
        PortalWorkflow: Codeunit "ABH Portal Workflow Approval";
        AdvancePurposeMgt: Codeunit "ABH Advance Purpose Mgt";
        ImprestRecRef: RecordRef;
        RecordIdToApprove: RecordId;
        HasApprovalEntry: Boolean;
        FromEntryNo: Integer;
        AmountApprover: Code[50];
        AmountRole: Text[50];
        FinalApprover: Code[50];
        FinalRole: Text[50];
        SenderId: Code[50];
    begin
        // Advance Payment: first approver = Workflow User Group (Superior), like Store.
        // Code only appends FAD / COO / CEO by Total Net Amount after that.
        return_value := false;
        if not IsImprestLinesExists(reqNo) then
            Error('You must add advance payment lines before sending for approval.');
        TbImprestRequisitionHeader.Reset;
        TbImprestRequisitionHeader.SetRange("No.", reqNo);
        TbImprestRequisitionHeader.SetRange("Employee No.", employeeNo);
        if TbImprestRequisitionHeader.FindFirst() then begin
            AdvancePurposeMgt.ValidateForSubmit(TbImprestRequisitionHeader);

            // Stamp requester as the employee's mapped BC user (same as Store).
            TbUserSetup.Reset();
            TbUserSetup.SetRange("Employee No.", employeeNo);
            if TbUserSetup.FindFirst() then begin
                SenderId := TbUserSetup."User ID";
                if SenderId <> '' then begin
                    if TbImprestRequisitionHeader.Cashier <> SenderId then
                        TbImprestRequisitionHeader.Cashier := CopyStr(SenderId, 1, MaxStrLen(TbImprestRequisitionHeader.Cashier));
                    if TbImprestRequisitionHeader."Requested By" <> SenderId then
                        TbImprestRequisitionHeader."Requested By" := CopyStr(SenderId, 1, MaxStrLen(TbImprestRequisitionHeader."Requested By"));
                    TbImprestRequisitionHeader.Modify(false);
                end;
            end;

            TbCommitments.Reset;
            TbCommitments.SetRange(TbCommitments."Document Type", TbCommitments."document type"::Imprest);
            TbCommitments.SetRange(TbCommitments."Document No.", reqNo);
            TbCommitments.DeleteAll;

            ResolveAdvancePaymentAmountApprover(TbImprestRequisitionHeader, AmountApprover, AmountRole, FinalApprover, FinalRole);

            VarVariant := TbImprestRequisitionHeader;
            if not CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then
                Error('Business Central approval workflow is not configured for advance payment %1.', reqNo);

            FromEntryNo := PortalWorkflow.NextEntryNo();
            CuCustomApprovals.OnSendDocForApproval(VarVariant);
            Commit();

            if not ImprestAfterApproval.Get(reqNo) then
                Error('Advance payment %1 was not found after requesting approval.', reqNo);

            ImprestRecRef.GetTable(ImprestAfterApproval);
            RecordIdToApprove := ImprestRecRef.RecordId;
            if SenderId = '' then
                SenderId := ImprestAfterApproval.Cashier;
            if SenderId = '' then
                SenderId := CopyStr(UserId(), 1, MaxStrLen(SenderId));
            if SenderId <> '' then begin
                FnUpdateApprovalEntries(reqNo, SenderId, RecordIdToApprove);
                Commit();
            end;

            // Keep Workflow User Group as first step (Superior); then FAD. 1.0.3.669 (client Pending issues, 20 Nov 2026):
            // from the FAD limit, COO (up to the COO limit) or CEO (above) approves after FAD.
            // 1.0.3.714 (ABH approval table, 16 Dec 2026): the workflow's own approvers stay (before, every step after the
            // first was replaced by FAD). FAD, and COO / CEO by amount, are only added when the workflow does not have them.
            SetAdvanceApprovers(employeeNo, reqNo, FromEntryNo, AmountApprover, FinalApprover, FinalRole);
            if SenderId <> '' then
                PortalWorkflow.FixSender(Database::"Imprest Header", reqNo, FromEntryNo, SenderId);
            Commit();

            TbApprovalEntry.Reset;
            TbApprovalEntry.SetRange("Record ID to Approve", RecordIdToApprove);
            TbApprovalEntry.SetRange("Table ID", Database::"Imprest Header");
            TbApprovalEntry.SetFilter(Status, '%1|%2', TbApprovalEntry.Status::Open, TbApprovalEntry.Status::Created);
            HasApprovalEntry := not TbApprovalEntry.IsEmpty;

            if (ImprestAfterApproval.Status <> ImprestAfterApproval.Status::"Pending Approval") and HasApprovalEntry then begin
                ImprestAfterApproval.Validate(Status, ImprestAfterApproval.Status::"Pending Approval");
                ImprestAfterApproval.Modify(false);
                Commit();
            end;

            if ImprestAfterApproval.Get(reqNo) then
                return_value := (ImprestAfterApproval.Status = ImprestAfterApproval.Status::"Pending Approval") and HasApprovalEntry;

            if not return_value then
                Error(
                    'Business Central did not create approval entries for advance payment %1. Enable the Advance Payment (Imprest) workflow, set Approver Type = Workflow User Group (Superior), and set Advance Payment Setup FAD/COO/CEO for amount steps. Requester: %2.',
                    reqNo, SenderId);

        end else begin
            Error('Requisition is no longer editable or it does not exist.');
        end;
    end;

    local procedure SetAdvanceApprovers(EmployeeNo: Code[20]; ReqNo: Code[20]; FromEntryNo: Integer; FadUserId: Code[50]; FinalApprover: Code[50]; FinalRole: Text[50])
    var
        Employee: Record "HR-Employee";
        Setup: Record "ABH Advance Payment Setup";
        PortalWorkflow: Codeunit "ABH Portal Workflow Approval";
        NeedsFad: Boolean;
        CeoApproves: Boolean;
    begin
        Setup.GetSetup();
        if Employee.Get(EmployeeNo) then;
        // The requests of FAD, BD and the COO go to the CEO only.
        NeedsFad := not (Employee."Approval Level" in
            [Employee."Approval Level"::FAD, Employee."Approval Level"::BD, Employee."Approval Level"::COO, Employee."Approval Level"::CEO]);

        PortalWorkflow.LabelLaterSteps(Database::"Imprest Header", ReqNo, FromEntryNo, 'Division Head');
        if Employee."Approval Level" = Employee."Approval Level"::Staff then
            PortalWorkflow.LabelFirstOpenApprover(Database::"Imprest Header", ReqNo, FromEntryNo, 'Superior')
        else
            PortalWorkflow.LabelFirstOpenApprover(Database::"Imprest Header", ReqNo, FromEntryNo, 'Division Head');

        if NeedsFad and not PortalWorkflow.HasApprover(Database::"Imprest Header", ReqNo, FromEntryNo, FadUserId) then
            PortalWorkflow.AppendApproverRole(Database::"Imprest Header", ReqNo, FromEntryNo, FadUserId, 'FAD');
        CeoApproves := PortalWorkflow.HasApprover(Database::"Imprest Header", ReqNo, FromEntryNo, Setup."CEO User ID");
        if (not NeedsFad) and (not CeoApproves) and (Employee."Approval Level" <> Employee."Approval Level"::CEO) then
            CeoApproves := PortalWorkflow.AppendApproverRole(Database::"Imprest Header", ReqNo, FromEntryNo, Setup."CEO User ID", 'CEO');
        if (FinalApprover <> '') and (not CeoApproves) then
            if not PortalWorkflow.HasApprover(Database::"Imprest Header", ReqNo, FromEntryNo, FinalApprover) then
                PortalWorkflow.AppendApproverRole(Database::"Imprest Header", ReqNo, FromEntryNo, FinalApprover, FinalRole);

        PortalWorkflow.LabelApprover(Database::"Imprest Header", ReqNo, FromEntryNo, Setup."FAD User ID", 'FAD');
        PortalWorkflow.LabelApprover(Database::"Imprest Header", ReqNo, FromEntryNo, Setup."COO User ID", 'COO');
        PortalWorkflow.LabelApprover(Database::"Imprest Header", ReqNo, FromEntryNo, Setup."CEO User ID", 'CEO');
    end;

    /// <summary>
    /// Amount steps after the Superior (Workflow User Group). 1.0.3.669 (client Pending issues, 20 Nov 2026): FAD
    /// approves every advance and is final below the FAD limit (ETB 50,000); up to the COO limit (ETB 100,000) COO
    /// approves after FAD, above it CEO approves after FAD.
    /// </summary>
    local procedure ResolveAdvancePaymentAmountApprover(ImprestHeader: Record "Imprest Header"; var AmountApprover: Code[50]; var AmountRole: Text[50]; var FinalApprover: Code[50]; var FinalRole: Text[50])
    var
        Setup: Record "ABH Advance Payment Setup";
        Amount: Decimal;
        MissingAmountApproverErr: Label 'Advance Payment Setup is missing the %1 user. Tell Me → Advance Payment Setup and set the FAD, COO and CEO User IDs (FAD approves every advance; from ETB %2 COO approves after FAD, above ETB %3 CEO approves after FAD).', Comment = '%1 = FAD/COO/CEO, %2 = FAD limit, %3 = COO limit';
    begin
        Setup.GetSetup();
        AmountApprover := Setup."FAD User ID";
        AmountRole := 'FAD';
        FinalApprover := '';
        FinalRole := '';

        Amount := ImprestHeader."Total Net Amount";
        if Amount <= 0 then
            Amount := ImprestHeader."Total Net Amount LCY";
        if Amount >= Setup."FAD Amount Limit (ETB)" then
            if Amount <= Setup."COO Amount Limit (ETB)" then begin
                FinalApprover := Setup."COO User ID";
                FinalRole := 'COO';
            end else begin
                FinalApprover := Setup."CEO User ID";
                FinalRole := 'CEO';
            end;
        if AmountApprover = '' then
            Error(MissingAmountApproverErr, AmountRole, Setup."FAD Amount Limit (ETB)", Setup."COO Amount Limit (ETB)");
        if (FinalRole <> '') and (FinalApprover = '') then
            Error(MissingAmountApproverErr, FinalRole, Setup."FAD Amount Limit (ETB)", Setup."COO Amount Limit (ETB)");
    end;

    procedure IsImprestLinesExists(reqNo: Code[100]) hasLines: Boolean
    begin
        hasLines := false;
        TbImprestRequisitionLines.Reset;
        TbImprestRequisitionLines.SetRange(TbImprestRequisitionLines.No, reqNo);
        if TbImprestRequisitionLines.FindFirst() then begin
            hasLines := true;
        end;
    end;

    procedure ImprestSurrenderHeader(myUserID: Code[30]; employeeNo: Code[30]; imprestNo: Code[30]; myAction: Text[100]; docNo: Code[30]; imprestIssueDocNo: Code[30]; receivedFrom: Code[50]; PVNo: Code[30]) return_value: Code[50]
    var
        AdvanceSettlementMgt: Codeunit "ABH Advance Settlement Mgt";
    begin
        return_value := '';
        if myAction = 'create' then begin
            TbCashOfficeSetup.Get;
            TbCashOfficeSetup.TestField("Imprest Surrender No");
            NextNo := CuNoSeriesMgt.GetNextNo(TbCashOfficeSetup."Imprest Surrender No", 0D, true);
            if imprestIssueDocNo = '' then
                Error('Select the imprest to surrender.');
            if not TbImprestRequisitionHeader.Get(imprestIssueDocNo) then
                Error('Imprest %1 was not found.', imprestIssueDocNo);
            // ESSP: only approved + paid Advance Payment; no duplicate open settlement.
            AdvanceSettlementMgt.EnsureCanSettle(imprestIssueDocNo, '');
            TbImprestSurrenderHeader.No := NextNo;
            TbImprestSurrenderHeader."Surrender Date" := Today;
            TbImprestSurrenderHeader."User ID" := myUserID;
            if employeeNo <> '' then
                TbImprestSurrenderHeader.Validate("Employee No", employeeNo);
            TbImprestSurrenderHeader."Imprest Surrender Type" := TbImprestRequisitionHeader."imprest TYpe";
            if TbImprestRequisitionHeader."Account No." <> '' then
                TbImprestSurrenderHeader."Account No." := TbImprestRequisitionHeader."Account No."
            else
                TbImprestSurrenderHeader."Account No." := imprestNo;
            TbImprestSurrenderHeader."Imprest Issue Doc. No" := imprestIssueDocNo;
            TbImprestSurrenderHeader."Received From" := receivedFrom;
            TbImprestSurrenderHeader."PV No" := PVNo;
            //TbImprestSurrenderHeader."Financial Period":=financialPeriod;
            if TbImprestSurrenderHeader.Insert(true) then begin
                Commit;
                TbImprestSurrenderHeader.Reset;
                TbImprestSurrenderHeader.SetRange(No, NextNo);
                if TbImprestSurrenderHeader.FindFirst then begin
                    TbImprestSurrenderHeader.Validate("Imprest Issue Doc. No");
                    TbImprestSurrenderHeader.Validate("PV No");
                    TbImprestSurrenderHeader.Modify;
                end;
            end;
            return_value := NextNo;
        end else begin
            TbImprestSurrenderHeader.Reset;
            TbImprestSurrenderHeader.SetRange(No, docNo);
            if TbImprestSurrenderHeader.FindFirst then begin
                if employeeNo <> '' then
                    TbImprestSurrenderHeader.Validate("Employee No", employeeNo);
                if imprestIssueDocNo <> '' then
                    if TbImprestRequisitionHeader.Get(imprestIssueDocNo) then begin
                        TbImprestSurrenderHeader."Imprest Surrender Type" := TbImprestRequisitionHeader."imprest TYpe";
                        if TbImprestRequisitionHeader."Account No." <> '' then
                            TbImprestSurrenderHeader."Account No." := TbImprestRequisitionHeader."Account No."
                        else
                            if imprestNo <> '' then
                                TbImprestSurrenderHeader."Account No." := imprestNo;
                        TbImprestSurrenderHeader."Imprest Issue Doc. No" := imprestIssueDocNo;
                    end;
                TbImprestSurrenderHeader.Validate("Imprest Issue Doc. No");
                TbImprestSurrenderHeader."Received From" := receivedFrom;
                TbImprestSurrenderHeader."PV No" := PVNo;
                TbImprestSurrenderHeader.Validate("PV No");
                //TbImprestSurrenderHeader."Financial Period":=financialPeriod;
                TbImprestSurrenderHeader.Validate("Financial Period");
                TbImprestSurrenderHeader.Modify(true);
                return_value := docNo;
            end;
        end;
    end;

    procedure ImprestSurrenderLine(docNo: Code[50]; lineNo: Integer; actualSpent: Decimal; cashReceiptNo: Code[30]; cashReceiptAmount: Decimal; accountNo: Code[30]) return_value: Boolean
    var
        AdvanceSettlementMgt: Codeunit "ABH Advance Settlement Mgt";
    begin
        return_value := false;
        TbImprestSurrenderLines.Reset;
        TbImprestSurrenderLines.SetRange("Surrender Doc No.", docNo);
        if accountNo <> '' then begin
            TbImprestSurrenderLines.SetRange("Account No:", accountNo);
            if not TbImprestSurrenderLines.FindFirst() then begin
                TbImprestSurrenderLines.SetRange("Account No:");
                TbImprestSurrenderLines.SetRange(TbImprestSurrenderLines."Entry No", lineNo);
                if not TbImprestSurrenderLines.FindFirst() then
                    Error('Imprest surrender line is no longer editable or it does not exist.');
            end;
        end else begin
            TbImprestSurrenderLines.SetRange(TbImprestSurrenderLines."Entry No", lineNo);
            if not TbImprestSurrenderLines.FindFirst() then
                Error('Imprest surrender line is no longer editable or it does not exist.');
        end;
        TbImprestSurrenderLines."Actual Spent" := actualSpent;
        TbImprestSurrenderLines."Cash Receipt No" := cashReceiptNo;
        TbImprestSurrenderLines."Cash Receipt Amount" := cashReceiptAmount;
        TbImprestSurrenderLines.Validate("Actual Spent");
        TbImprestSurrenderLines.Modify;
        if TbImprestSurrenderHeader.Get(docNo) then begin
            AdvanceSettlementMgt.RecalcSettlement(TbImprestSurrenderHeader);
            TbImprestSurrenderHeader.Modify(true);
        end;
        return_value := true;
    end;

    procedure DeletImprestSurrenderLine(accountNo: Code[50]; requisitionNo: Code[100]; LineNo: Integer) return_value: Boolean
    begin
        return_value := false;
        TbImprestSurrenderLines.Reset;
        TbImprestSurrenderLines.SetRange("Surrender Doc No.", requisitionNo);
        TbImprestSurrenderLines.SetRange(TbImprestSurrenderLines."Entry No", LineNo);
        TbImprestSurrenderLines.SetRange("Account No:", accountNo);
        if TbImprestSurrenderLines.FindFirst() then begin
            TbImprestSurrenderLines.Delete;
            return_value := true;
        end else begin
            Error('Imprest surrender details cannot be deleted or was not found');
        end;
    end;

    procedure RequestImprestSurrenderApproval(docNo: Code[100]) return_value: Boolean
    var
        ApprovalEntry: Record "Approval Entry";
        AdvanceSetup: Record "ABH Advance Payment Setup";
        AdvanceSettlementMgt: Codeunit "ABH Advance Settlement Mgt";
        PortalWorkflow: Codeunit "ABH Portal Workflow Approval";
        FromEntryNo: Integer;
        WorkflowOk: Boolean;
    begin
        return_value := false;
        TbImprestSurrenderHeader.Reset;
        TbImprestSurrenderHeader.SetRange(No, docNo);
        if not TbImprestSurrenderHeader.FindFirst() then
            Error('Imprest Surrender %1 was not found.', docNo);

        // ESSP Advance Settlement: balance / refund / additional claim / declaration before workflow.
        AdvanceSettlementMgt.ValidateForSubmit(TbImprestSurrenderHeader);
        TbImprestSurrenderHeader.Get(docNo);

        // 1.0.3.669 (client Pending issues, 20 Nov 2026): Option 1 (everything with a receipt) goes directly to
        // Finance; Option 2 (part without a receipt) is approved by the Line Manager, then FAD.
        if AdvanceSettlementMgt.GoesDirectlyToFinance(TbImprestSurrenderHeader) then begin
            AdvanceSettlementMgt.SendToFinance(TbImprestSurrenderHeader);
            exit(true);
        end;
        AdvanceSetup.GetSetup();
        if AdvanceSetup."FAD User ID" = '' then
            Error('Advance Payment Setup has no FAD User ID. An Option 2 settlement (part without a receipt) is approved by the Line Manager, then FAD: Tell Me → Advance Payment Setup.');

        VarVariant := TbImprestSurrenderHeader;
        if not CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then
            Error(
                'Imprest Surrender approval workflow is not enabled for %1.\\' +
                'Baby steps in Business Central: (1) Tell Me â†’ Workflows. (2) Create/enable a workflow for Imprest Surrender ' +
                '(event: Approval of a Imprest Surrender is requested). (3) User Setup â†’ set Approver ID for the requester. (4) Try Request Approval again.',
                docNo);

        FromEntryNo := PortalWorkflow.NextEntryNo();
        CuCustomApprovals.OnSendDocForApproval(VarVariant);
        Commit();
        // The workflow's first step is the Line Manager; FAD approves after it (no other steps).
        PortalWorkflow.LabelFirstOpenApprover(Database::"Imprest Surrender Header", CopyStr(docNo, 1, 20), FromEntryNo, 'Line Manager');
        PortalWorkflow.SetNextApproverRole(Database::"Imprest Surrender Header", CopyStr(docNo, 1, 20), FromEntryNo, AdvanceSetup."FAD User ID", 'FAD');
        Commit();

        if TbImprestSurrenderHeader.Get(docNo) then
            if TbImprestSurrenderHeader.Status = TbImprestSurrenderHeader.Status::"Pending Approval" then
                WorkflowOk := true;

        if not WorkflowOk then begin
            ApprovalEntry.Reset();
            ApprovalEntry.SetRange("Table ID", Database::"Imprest Surrender Header");
            ApprovalEntry.SetRange("Document No.", docNo);
            ApprovalEntry.SetRange(Status, ApprovalEntry.Status::Open);
            WorkflowOk := not ApprovalEntry.IsEmpty();
        end;

        if not WorkflowOk then
            Error(
                'Business Central did not create approval entries for Imprest Surrender %1.\\' +
                'Baby steps: enable the Imprest Surrender workflow, set Approver ID on User Setup for the surrender owner, then request approval again.',
                docNo);

        return_value := true;
    end;

    procedure CancelImprestSurrender(employeeNo: Code[100]; requisitionNo: Code[100]; tableID: Integer) return_value: Boolean
    var
        blnparam: Boolean;
    begin
        return_value := false;
        TbImprestSurrenderHeader.Reset;
        TbImprestSurrenderHeader.SetRange(No, requisitionNo);
        if TbImprestSurrenderHeader.FindFirst() then begin
            VarVariant := TbImprestSurrenderHeader;
            CuCustomApprovals.OnCancelDocApprovalRequest(VarVariant);
        end else begin
            Error('Imprest Surrender cannot be cancelled or was not found');
        end;
    end;

    // ------------------------------------------------------------------------------------------
    // ESSP Advance Settlement (Advance Surrender) — 1.0.3.636
    // ------------------------------------------------------------------------------------------

    procedure PortalAdvanceSettlementContext(employeeNo: Code[20]; surrenderNo: Code[20]) return_value: Text
    var
        AdvanceSettlementMgt: Codeunit "ABH Advance Settlement Mgt";
    begin
        exit(AdvanceSettlementMgt.ContextJson(employeeNo, surrenderNo));
    end;

    /// <summary>
    /// ESSP Advance Settlement (1.0.3.669): the settlement option. settlementOption 0 = Option 1 Full Settlement with
    /// Receipt, 1 = Option 2 Partial Settlement (With and Without Receipt). Returns the settlement context.
    /// </summary>
    procedure PortalAdvanceSettlementSaveOption(surrenderNo: Code[20]; settlementOption: Integer; receiptedAmount: Decimal; nonReceiptedAmount: Decimal; receiptNo: Text[50]) return_value: Text
    var
        AdvanceSettlementMgt: Codeunit "ABH Advance Settlement Mgt";
    begin
        AdvanceSettlementMgt.SaveSettlementOption(surrenderNo, settlementOption, receiptedAmount, nonReceiptedAmount, receiptNo);
        if not TbImprestSurrenderHeader.Get(surrenderNo) then
            Error('Advance Settlement %1 was not found.', surrenderNo);
        exit(AdvanceSettlementMgt.ContextJson(TbImprestSurrenderHeader."Employee No", surrenderNo));
    end;

    procedure PortalAdvanceSettlementSave(surrenderNo: Code[20]; refundDateText: Text[30]; refundPaymentReference: Text[100]; additionalClaimJustification: Text[250]; declarationConfirmed: Boolean; settlementRemarks: Text[250]) return_value: Text
    var
        AdvanceSettlementMgt: Codeunit "ABH Advance Settlement Mgt";
        RefundDate: Date;
    begin
        if not TbImprestSurrenderHeader.Get(surrenderNo) then
            Error('Advance Settlement %1 was not found.', surrenderNo);
        RefundDate := 0D;
        if refundDateText <> '' then
            if not Evaluate(RefundDate, refundDateText, 9) then
                if not Evaluate(RefundDate, refundDateText) then
                    Error('Enter the refund date as yyyy-MM-dd.');
        AdvanceSettlementMgt.ApplySettlementDetails(
            TbImprestSurrenderHeader, RefundDate, refundPaymentReference,
            additionalClaimJustification, declarationConfirmed, settlementRemarks);
        exit(AdvanceSettlementMgt.ContextJson(TbImprestSurrenderHeader."Employee No", surrenderNo));
    end;

    procedure PortalAdvanceSettlementAddExpense(surrenderNo: Code[20]; expenseCategory: Code[20]; expenseDescription: Text[250]; expenseAmount: Decimal) return_value: Integer
    var
        AdvanceSettlementMgt: Codeunit "ABH Advance Settlement Mgt";
    begin
        exit(AdvanceSettlementMgt.AddExpenseLine(surrenderNo, expenseCategory, expenseDescription, expenseAmount));
    end;

    /// <summary>ESSP Advance Settlement (1.0.3.663): create (entryNo 0) or change an expense entry, with its receipt / reference no.</summary>
    procedure PortalAdvanceSettlementSaveExpense(surrenderNo: Code[20]; entryNo: Integer; expenseCategory: Code[20]; expenseDescription: Text[250]; expenseAmount: Decimal; referenceNo: Text[50]) return_value: Integer
    var
        AdvanceSettlementMgt: Codeunit "ABH Advance Settlement Mgt";
    begin
        exit(AdvanceSettlementMgt.SaveExpenseLine(surrenderNo, entryNo, expenseCategory, expenseDescription, expenseAmount, referenceNo));
    end;

    /// <summary>ESSP Advance Settlement (1.0.3.663): remove an expense entry the employee added.</summary>
    procedure PortalAdvanceSettlementDeleteExpense(surrenderNo: Code[20]; entryNo: Integer) return_value: Boolean
    var
        AdvanceSettlementMgt: Codeunit "ABH Advance Settlement Mgt";
    begin
        AdvanceSettlementMgt.DeleteExpenseLine(surrenderNo, entryNo);
        exit(true);
    end;

    /// <summary>1.0.3.725: Reviewer returns an unposted settlement to its originating requester with a mandatory comment.</summary>
    procedure PortalAdvanceSettlementReturn(surrenderNo: Code[20]; commentText: Text[250]; actorUserID: Code[50]) return_value: Text
    var
        AdvanceSettlementMgt: Codeunit "ABH Advance Settlement Mgt";
    begin
        AdvanceSettlementMgt.ReturnToOriginator(surrenderNo, commentText, actorUserID);
        if not TbImprestSurrenderHeader.Get(surrenderNo) then
            Error('Advance Settlement %1 was not found.', surrenderNo);
        exit(AdvanceSettlementMgt.ContextJson(TbImprestSurrenderHeader."Employee No", surrenderNo));
    end;

    /// <summary>1.0.3.725: Record or update an individual receipt with 3% WHT (>20k Goods / >10k Services).</summary>
    procedure PortalAdvanceSettlementSaveReceipt(surrenderNo: Code[20]; entryNo: Integer; receiptNo: Text[50]; receiptDateText: Text[30]; vendorName: Text[100]; vendorTin: Code[20]; purchaseCategory: Integer; expenseDescription: Text[250]; grossAmount: Decimal) return_value: Integer
    var
        AdvanceSettlementMgt: Codeunit "ABH Advance Settlement Mgt";
        ParsedDate: Date;
    begin
        ParsedDate := 0D;
        if receiptDateText <> '' then
            if not Evaluate(ParsedDate, receiptDateText, 9) then
                Evaluate(ParsedDate, receiptDateText);
        exit(AdvanceSettlementMgt.SaveReceiptLine(surrenderNo, entryNo, receiptNo, ParsedDate, vendorName, vendorTin, purchaseCategory, expenseDescription, grossAmount));
    end;

    procedure PortalAdvanceSettlementDeleteReceipt(surrenderNo: Code[20]; entryNo: Integer) return_value: Boolean
    var
        AdvanceSettlementMgt: Codeunit "ABH Advance Settlement Mgt";
    begin
        AdvanceSettlementMgt.DeleteExpenseLine(surrenderNo, entryNo);
        exit(true);
    end;

    procedure PortalPvNextReferenceNo() return_value: Text
    var
        PvHeader: Record "Payments Header";
    begin
        exit(PvHeader.NextAutoPaymentReferenceNo(Today()));
    end;

    procedure PortalPvCooAcknowledge(pvNo: Code[20]; actorUserID: Code[50]; commentText: Text[250]) return_value: Boolean
    var
        PvHeader: Record "Payments Header";
    begin
        AssertPortalPvCooActor(actorUserID);
        if not PvHeader.Get(pvNo) then
            exit(false);
        if PvHeader.Posted or (PvHeader.Status = PvHeader.Status::Posted) then
            Error('Payment Voucher %1 is already posted.', pvNo);
        PvHeader."COO Initial Acknowledged" := true;
        PvHeader."COO Initial Ack. By" := actorUserID;
        PvHeader."COO Initial Ack. At" := CurrentDateTime();
        if commentText <> '' then
            PvHeader."COO Review Comment" := commentText;
        PvHeader.Modify(true);
        exit(true);
    end;

    procedure PortalPvCooFinalApprove(pvNo: Code[20]; actorUserID: Code[50]; commentText: Text[250]) return_value: Boolean
    var
        PvHeader: Record "Payments Header";
    begin
        AssertPortalPvCooActor(actorUserID);
        if not PvHeader.Get(pvNo) then
            exit(false);
        if PvHeader.Posted or (PvHeader.Status = PvHeader.Status::Posted) then
            Error('Payment Voucher %1 is already posted.', pvNo);
        if not PvHeader."COO Initial Acknowledged" then
            Error('Payment Voucher %1 requires Step 1 (COO Initial Acknowledgment) before final COO approval.', pvNo);
        PvHeader."COO Final Approved" := true;
        PvHeader."COO Final Approved By" := actorUserID;
        PvHeader."COO Final Approved At" := CurrentDateTime();
        if commentText <> '' then
            PvHeader."COO Review Comment" := commentText;
        if PvHeader.Status in [PvHeader.Status::Pending, PvHeader.Status::"Pending Approval"] then
            PvHeader.Status := PvHeader.Status::Approved;
        PvHeader.Modify(true);
        exit(true);
    end;

    procedure PortalPvCooAuthorizeRelease(pvNo: Code[20]; actorUserID: Code[50]; commentText: Text[250]) return_value: Boolean
    var
        PvHeader: Record "Payments Header";
    begin
        AssertPortalPvCooActor(actorUserID);
        if not PvHeader.Get(pvNo) then
            exit(false);
        if PvHeader.Posted or (PvHeader.Status = PvHeader.Status::Posted) then
            Error('Payment Voucher %1 is already posted.', pvNo);
        if not PvHeader."COO Final Approved" then
            Error('Payment Voucher %1 requires Step 3 (COO Final Approval) before payment release authorization.', pvNo);
        if PvHeader.Status <> PvHeader.Status::Approved then
            Error('Payment Voucher %1 must be Approved before COO payment release authorization (current status: %2).', pvNo, PvHeader.Status);
        PvHeader."COO Release Authorized" := true;
        PvHeader."COO Release Auth. By" := actorUserID;
        PvHeader."COO Release Auth. At" := CurrentDateTime();
        if commentText <> '' then
            PvHeader."COO Review Comment" := commentText;
        PvHeader.Modify(true);
        exit(true);
    end;

    local procedure AssertPortalPvCooActor(actorUserID: Code[50])
    var
        Setup: Record "ABH Local Proc Setup";
        LocalProc: Codeunit "ABH Local Procurement";
    begin
        if actorUserID = '' then
            Error('Actor User ID is required for COO payment authorizations.');
        if not Setup.Get() then
            Error('Local Procurement Setup is missing. Configure COO User ID before using COO payment authorizations.');
        if Setup."COO User ID" = '' then
            Error('COO User ID is not configured in Local Procurement Setup.');
        LocalProc.SetPortalActor(actorUserID);
        if not LocalProc.CurrentUserMatches(Setup."COO User ID") then begin
            LocalProc.ClearPortalActor();
            Error('Only the Chief Operating Officer (%1) can perform COO payment authorizations.', Setup."COO User ID");
        end;
        LocalProc.ClearPortalActor();
    end;

    // Start Petty Cash

    /*  procedure PettyCashHeader(myUserID: Code[30]; myAction: Text[100]; docNo: Code[30]; imprestIssueDocNo: Code[30]; receivedFrom: Code[50]; PVNo: Code[30]) return_value: Code[50]
     begin
         return_value := '';
         if myAction = 'create' then begin
             TbCashOfficeSetup.Get;
             TbCashOfficeSetup.TestField("Petty Cash Payments No");
             NextNo := CuNoSeriesMgt.GetNextNo(TbCashOfficeSetup."Petty Cash Payments No", 0D, true);
             PettyCashHeaderTbl."No." := NextNo;
             PettyCashHeaderTbl.Date := Today;
             PettyCashHeaderTbl."Payment Type" := PettyCashHeaderTbl."Payment Type"::"Petty Cash";
             TbImprestSurrenderHeader."Account No." := GetUserCustomerNo(myUserID, '');
             TbImprestSurrenderHeader."Imprest Issue Doc. No" := imprestIssueDocNo;
             TbImprestSurrenderHeader."Received From" := receivedFrom;
             TbImprestSurrenderHeader."PV No" := PVNo;
             //TbImprestSurrenderHeader."Financial Period":=financialPeriod;
             if TbImprestSurrenderHeader.Insert() then begin
                 Commit;
                 TbImprestSurrenderHeader.Reset;
                 TbImprestSurrenderHeader.SetRange(No, NextNo);
                 if TbImprestSurrenderHeader.FindFirst then begin
                     TbImprestSurrenderHeader.Validate("Imprest Issue Doc. No");
                     TbImprestSurrenderHeader.Validate("PV No");
                     TbImprestSurrenderHeader.Modify;
                 end;
             end;
             return_value := NextNo;
         end else begin
             TbImprestSurrenderHeader.Reset;
             TbImprestSurrenderHeader.SetRange(No, docNo);
             if TbImprestSurrenderHeader.FindFirst then begin
                 TbImprestSurrenderHeader."Imprest Issue Doc. No" := imprestIssueDocNo;
                 TbImprestSurrenderHeader.Validate("Imprest Issue Doc. No");
                 TbImprestSurrenderHeader."Received From" := receivedFrom;
                 TbImprestSurrenderHeader."PV No" := PVNo;
                 TbImprestSurrenderHeader.Validate("PV No");
                 //TbImprestSurrenderHeader."Financial Period":=financialPeriod;
                 TbImprestSurrenderHeader.Validate("Financial Period");
                 TbImprestSurrenderHeader.Modify(true);
                 return_value := docNo;
             end;
         end;
     end;

     procedure PettyCashLine(docNo: Code[50]; lineNo: Integer; actualSpent: Decimal; cashReceiptNo: Code[30]; cashReceiptAmount: Decimal) return_value: Boolean
     begin
         return_value := false;
         TbImprestSurrenderLines.Reset;
         TbImprestSurrenderLines.SetRange("Surrender Doc No.", docNo);
         TbImprestSurrenderLines.SetRange(TbImprestSurrenderLines."Entry No", lineNo);
         if TbImprestSurrenderLines.FindFirst() then begin
             TbImprestSurrenderLines."Actual Spent" := actualSpent;
             TbImprestSurrenderLines."Cash Receipt No" := cashReceiptNo;
             TbImprestSurrenderLines."Cash Receipt Amount" := cashReceiptAmount;
             TbImprestSurrenderLines.Validate("Actual Spent");
             TbImprestSurrenderLines.Modify;
             return_value := true;
         end else begin
             Error('Imprest surrender line is no longer editable or it does not exist.');
         end;
     end; */
    //
    procedure FnPettyCashHeader(myAction: Text; requiredDate: Date; staffNo: Code[30]; recId: Text; myUserId: Code[30]; narration: Text) returnValue: Text
    var
        dimensionSet: Text;
        PettyCashHeader: Record "Payments Header";
    begin
        returnValue := '';
        case myAction of
            'create':
                begin
                    TbCashOfficeSetup.Get();
                    TbCashOfficeSetup.TestField("Petty Cash Payments No");
                    NextNo := CuNoSeriesMgt.GetNextNo(TbCashOfficeSetup."Petty Cash Payments No", 0D, true);

                    PettyCashHeader.INIT;
                    PettyCashHeader."No." := NextNo;
                    PettyCashHeader.Date := requiredDate;
                    PettyCashHeader."Payment Type" := PettyCashHeader."Payment Type"::"Petty Cash";
                    PettyCashHeader.Validate("Payment Type");
                    PettyCashHeader."Employee No" := staffNo;
                    PettyCashHeader.VALIDATE("Employee No");
                    TbEmployee.Reset();
                    TbEmployee.SetRange("No.", PettyCashHeader."Employee No");
                    if TbEmployee.FindFirst() then begin
                        PettyCashHeader.Payee := TbEmployee."Full Name";
                        PettyCashHeader."On Behalf Of" := TbEmployee."Full Name";
                    end;
                    PettyCashHeader."Payment Narration" := narration;
                    PettyCashHeader.Cashier := myUserId;
                    if PettyCashHeader.Insert(true) then begin
                        // Payments Header.OnInsert runs as the SOAP service account
                        // and replaces Cashier with ADMIN. Restore the portal user so
                        // Approval User Setup resolves the employee's real approver.
                        PettyCashHeader.Cashier := myUserId;
                        PettyCashHeader.Modify(false);
                        returnValue := NextNo;
                    end;
                end;
            'edit':
                begin
                    PettyCashHeader.Reset();
                    PettyCashHeader.SetRange(PettyCashHeader."No.", recId);
                    PettyCashHeader.SetRange(PettyCashHeader.Status, PettyCashHeader.Status::Pending);
                    if PettyCashHeader.FindFirst() then begin
                        PettyCashHeader."Payment Type" := PettyCashHeader."Payment Type"::"Petty Cash";
                        PettyCashHeader.Date := requiredDate;
                        PettyCashHeader."Employee No" := staffNo;
                        PettyCashHeader.VALIDATE("Employee No");
                        TbEmployee.Reset();
                        TbEmployee.SetRange("No.", PettyCashHeader."Employee No");
                        if TbEmployee.FindFirst() then begin
                            PettyCashHeader.Payee := TbEmployee."Full Name";
                            PettyCashHeader."On Behalf Of" := TbEmployee."Full Name";
                        end;
                        PettyCashHeader."Payment Narration" := narration;
                        PettyCashHeader.Cashier := myUserId;
                        if PettyCashHeader.Modify(true) then
                            returnValue := PettyCashHeader."No.";
                    end;
                end;
            'delete':
                begin
                    PettyCashHeader.Reset();
                    PettyCashHeader.SetRange(PettyCashHeader.SystemId, recId);
                    PettyCashHeader.SetRange(PettyCashHeader.Status, PettyCashHeader.Status::Pending);
                    if PettyCashHeader.FindFirst() then begin
                        if PettyCashHeader.Delete(true) then
                            returnValue := 'success';
                    end;
                end;

        end;
    end;
    /// <summary>
    /// ESSP Petty Cash Request: Expense Category dropdown (not supplier/vendor Payment Types).
    /// Finance marks Receipts and Payment Types with Use for Petty Cash = Yes.
    /// </summary>
    procedure PortalPettyCashExpenseCategories() return_value: Text
    var
        PayType: Record "Receipts and Payment Types";
        Root: JsonObject;
        Categories: JsonArray;
        CategoryObj: JsonObject;
        MarkedCount: Integer;
    begin
        PayType.Reset();
        PayType.SetRange(Type, PayType.Type::Payment);
        PayType.SetRange(Blocked, false);
        PayType.SetRange("Use for Petty Cash", true);
        if PayType.FindSet() then
            repeat
                MarkedCount += 1;
                Clear(CategoryObj);
                CategoryObj.Add('code', PayType.Code);
                CategoryObj.Add('description', PayType.Description);
                CategoryObj.Add('glAccount', PayType."G/L Account");
                CategoryObj.Add('accountType', Format(PayType."Account Type"));
                CategoryObj.Add('directExpense', PayType."Direct Expense");
                Categories.Add(CategoryObj);
            until PayType.Next() = 0;

        // Fallback until Finance marks Use for Petty Cash: G/L direct expenses without WHT.
        if MarkedCount = 0 then begin
            PayType.Reset();
            PayType.SetRange(Type, PayType.Type::Payment);
            PayType.SetRange(Blocked, false);
            PayType.SetRange("Account Type", PayType."Account Type"::"G/L Account");
            PayType.SetRange("Direct Expense", true);
            PayType.SetRange("Withholding Tax Chargeable", PayType."Withholding Tax Chargeable"::No);
            if PayType.FindSet() then
                repeat
                    // Skip obvious vendor/supplier payment codes.
                    if not (StrPos(UpperCase(PayType.Code), 'VEND') > 0) and
                       not (StrPos(UpperCase(PayType.Code), 'SUPPLIER') > 0) and
                       not (StrPos(UpperCase(PayType.Description), 'VENDOR') > 0) and
                       not (StrPos(UpperCase(PayType.Description), 'SUPPLIER') > 0)
                    then begin
                        Clear(CategoryObj);
                        CategoryObj.Add('code', PayType.Code);
                        CategoryObj.Add('description', PayType.Description);
                        CategoryObj.Add('glAccount', PayType."G/L Account");
                        CategoryObj.Add('accountType', Format(PayType."Account Type"));
                        CategoryObj.Add('directExpense', PayType."Direct Expense");
                        Categories.Add(CategoryObj);
                    end;
                until PayType.Next() = 0;
        end;

        Root.Add('label', 'Expense Category');
        Root.Add('currencyDefault', 'ETB');
        Root.Add('categories', Categories);
        Root.Add('usingMarkedTypes', MarkedCount > 0);
        Root.WriteTo(return_value);
    end;

    local procedure AssertPettyCashExpenseType(TypeCode: Code[20])
    var
        PayType: Record "Receipts and Payment Types";
    begin
        if TypeCode = '' then
            Error('Expense Category is required for Petty Cash Request.');

        PayType.Reset();
        PayType.SetRange(Code, TypeCode);
        PayType.SetRange(Type, PayType.Type::Payment);
        if not PayType.FindFirst() then
            Error('Expense Category %1 was not found in Receipts and Payment Types.', TypeCode);
        if PayType.Blocked then
            Error('Expense Category %1 is blocked.', TypeCode);
        if PayType."Use for Petty Cash" then
            exit;
        // Allow legacy G/L direct expense until Finance marks types.
        if (PayType."Account Type" = PayType."Account Type"::"G/L Account") and PayType."Direct Expense" and
           (PayType."Withholding Tax Chargeable" = PayType."Withholding Tax Chargeable"::No) and
           (StrPos(UpperCase(PayType.Code), 'VEND') = 0) and (StrPos(UpperCase(PayType.Code), 'SUPPLIER') = 0)
        then
            exit;
        Error(
            'Code %1 is a payment type, not a Petty Cash expense category. Choose an Expense Category (Tell Me → Receipts and Payment Types → Use for Petty Cash), not Supplier/Vendor payment.',
            TypeCode);
    end;

    //TODO: Start Form Here
    procedure FnPettyCashLine(MyAction: Text; staffNo: Code[30]; myUserId: Code[30]; recId: Integer; LineNo: Integer; parentId: Code[30]; type: Code[20]; amount: Decimal) returnValue: Text
    var
        TbHeader: Record "Payments Header";
        TbRec: Record "Payment Line";
    begin
        returnValue := '';
        //
        TbHeader.reset;
        TbHeader.setrange("No.", parentId);
        TbHeader.setrange(TbHeader.Status, TbHeader.Status::Pending);
        IF NOT TbHeader.findfirst THEN
            ERROR('Document no %1 not found or is not editable.', parentId);
        //
        case myAction of
            'create':
                begin
                    AssertPettyCashExpenseType(type);
                    TbRec.INIT;
                    TbRec.No := parentId;
                    TbRec."Payment Type" := TbRec."Payment Type"::"Petty Cash";
                    TbRec.Type := type;
                    TbRec.VALIDATE(Type);
                    TbRec."Global Dimension 1 Code" := TbHeader."Global Dimension 1 Code";
                    TbRec."Shortcut Dimension 2 Code" := TbHeader."Shortcut Dimension 2 Code";
                    TbRec.Amount := amount;
                    TbRec.VALIDATE(Amount);
                    if TbRec."Net Amount" = 0 then begin
                        TbRec."Net Amount" := amount;
                        TbRec.VALIDATE("Net Amount");
                    end;
                    IF TbRec.insert(TRUE) THEN
                        returnValue := 'success';
                end;
            'edit':
                begin
                    AssertPettyCashExpenseType(type);
                    TbRec.Reset();
                    TbRec.SetRange(TbRec."Line No.", recId);
                    TbRec.SetRange(TbRec.No, parentId);
                    if TbRec.FindFirst() then begin
                        TbRec.Type := type;
                        TbRec.VALIDATE(Type);
                        TbRec."Global Dimension 1 Code" := TbHeader."Global Dimension 1 Code";
                        TbRec."Shortcut Dimension 2 Code" := TbHeader."Shortcut Dimension 2 Code";
                        TbRec.Amount := amount;
                        TbRec.VALIDATE(Amount);
                        if TbRec."Net Amount" = 0 then begin
                            TbRec."Net Amount" := amount;
                            TbRec.VALIDATE("Net Amount");
                        end;
                        if TbRec.Modify(true) then
                            returnValue := 'success';
                    end else
                        Error('Line not found');
                end;
            'delete':
                begin
                    TbRec.Reset();
                    TbRec.SetRange(TbRec."Line No.", recId);
                    TbRec.SetRange(TbRec.No, parentId);
                    if TbRec.FindFirst() then begin
                        if TbRec.Delete(true) then
                            returnValue := 'success';
                    end else
                        Error('Line not found');
                end;
        end;
    end;

    procedure RequestPettyCashApproval(docNo: Code[100]) return_value: Boolean
    var
        PettyCashAfterApproval: Record "Payments Header";
        PettyCashRecRef: RecordRef;
        RecordIdToApprove: RecordId;
        HasApprovalEntry: Boolean;
        RequesterUserID: Code[50];
        LineCount: Integer;
    begin
        return_value := false;
        PettyCashHeaderTbl.Reset;
        PettyCashHeaderTbl.SetRange(PettyCashHeaderTbl."No.", docNo);
        PettyCashHeaderTbl.SetRange("Payment Type", PettyCashHeaderTbl."Payment Type"::"Petty Cash");
        PettyCashHeaderTbl.SetRange(Status, PettyCashHeaderTbl.Status::Pending);
        if PettyCashHeaderTbl.FindFirst() then begin
            if DelChr(PettyCashHeaderTbl."Payment Narration", '<>', ' ') = '' then
                Error('Purpose of Request is required before submitting petty cash.');

            PettyCashLineTbl.Reset();
            PettyCashLineTbl.SetRange(No, docNo);
            LineCount := PettyCashLineTbl.Count();
            if LineCount = 0 then
                Error('Add at least one Petty Cash line with Expense Category and Amount before submit.');

            if not HasPortalDocumentAttachment(Database::"Payments Header", docNo) then
                Error('Attach at least one supporting document before requesting approval for petty cash.');

            // Repair drafts created before the Cashier fix above.
            if PettyCashHeaderTbl."Employee No" <> '' then begin
                TbUserSetup.Reset();
                TbUserSetup.SetRange("Employee No.", PettyCashHeaderTbl."Employee No");
                if TbUserSetup.FindFirst() then begin
                    RequesterUserID := TbUserSetup."User ID";
                    if (RequesterUserID <> '') and (PettyCashHeaderTbl.Cashier <> RequesterUserID) then begin
                        PettyCashHeaderTbl.Cashier := RequesterUserID;
                        PettyCashHeaderTbl.Modify(false);
                        Commit();
                    end;
                end;
            end;

            VarVariant := PettyCashHeaderTbl;
            if not CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then
                Error(
                    'Petty Cash approval workflow is not configured for %1.\\' +
                    'Baby steps in BC: (1) Tell Me → Workflows. (2) Enable a Payments / Petty Cash approval workflow ' +
                    '(event: Approval of a Payment is requested). (3) Add Event Condition Payment Type = Petty Cash if Payment Voucher uses the same event. ' +
                    '(4) User Setup → Approver ID for the requester. (5) Try Submit again.',
                    docNo);

            CuCustomApprovals.OnSendDocForApproval(VarVariant);
            Commit();

            if not PettyCashAfterApproval.Get(docNo) then
                Error('Petty cash %1 was not found after requesting approval.', docNo);

            PettyCashRecRef.GetTable(PettyCashAfterApproval);
            RecordIdToApprove := PettyCashRecRef.RecordId;
            if PettyCashAfterApproval.Cashier <> '' then begin
                FnUpdateApprovalEntries(docNo, PettyCashAfterApproval.Cashier, RecordIdToApprove);
                Commit();
            end;

            TbApprovalEntry.Reset();
            TbApprovalEntry.SetRange("Record ID to Approve", RecordIdToApprove);
            TbApprovalEntry.SetRange("Table ID", Database::"Payments Header");
            TbApprovalEntry.SetFilter(Status, '%1|%2', TbApprovalEntry.Status::Open, TbApprovalEntry.Status::Created);
            HasApprovalEntry := not TbApprovalEntry.IsEmpty;

            if (PettyCashAfterApproval.Status <> PettyCashAfterApproval.Status::"Pending Approval") and HasApprovalEntry then begin
                PettyCashAfterApproval.Validate(Status, PettyCashAfterApproval.Status::"Pending Approval");
                PettyCashAfterApproval.Modify(false);
                Commit();
            end;

            if PettyCashAfterApproval.Get(docNo) then
                return_value := (PettyCashAfterApproval.Status = PettyCashAfterApproval.Status::"Pending Approval") and HasApprovalEntry;

            if not return_value then
                Error(
                    'Business Central did not create approval entries for petty cash %1. Enable the Petty Cash workflow and confirm Approval User Setup has an approver for %2.',
                    docNo, PettyCashAfterApproval.Cashier);
        end else begin
            Error('Petty Cash cannot be sent for approval, is not a draft, or was not found');
        end;
    end;

    procedure CancelPettyCashRequest(requisitionNo: Code[100]; docNo: Code[100]) return_value: Boolean
    var
        blnparam: Boolean;
    begin
        return_value := false;
        if requisitionNo = '' then
            requisitionNo := docNo;
        PettyCashHeaderTbl.Reset;
        PettyCashHeaderTbl.SetRange("No.", requisitionNo);
        if PettyCashHeaderTbl.FindFirst() then begin
            VarVariant := PettyCashHeaderTbl;
            CuCustomApprovals.OnCancelDocApprovalRequest(VarVariant);
            return_value := true;
        end else begin
            Error('Petty Cash cannot be cancelled or was not found');
        end;
    end;

    // Stop Petty Cash

    procedure StoreRequisitionHeader(myUserID: Code[100]; myAction: Text; docNo: Code[30]; requestDate: Date; requestDescription: Text; issuingStore: Code[30]; justification: Text[250]; priority: Integer; storeRequisitionType: Integer) return_value: Code[50]
    begin
        return_value := '';
        TbStoreRequisition.Reset;
        if myAction = 'create' then begin
            TbCashOfficeSetup.Get;
            TbCashOfficeSetup.TestField("Stores Requisition No");
            NextNo := CuNoSeriesMgt.GetNextNo(TbCashOfficeSetup."Stores Requisition No", 0D, true);
            TbStoreRequisition.Init;
            TbStoreRequisition."No." := NextNo;
            TbStoreRequisition."User ID" := myUserID;
            TbStoreRequisition."Requester ID" := CopyStr(myUserID, 1, MaxStrLen(TbStoreRequisition."Requester ID"));
            TbStoreRequisition."Request date" := Today;
            TbStoreRequisition."Required Date" := requestDate;
            if (requestDate <> 0D) and (requestDate < Today) then
                Error('Required Date cannot be in the past.');
            TbStoreRequisition."Request Description" := requestDescription;
            if justification <> '' then
                TbStoreRequisition.Justification := justification;
            if (priority >= 0) and (priority <= 3) then
                TbStoreRequisition.Priority := priority;
            if (storeRequisitionType >= 0) and (storeRequisitionType <= 1) then
                TbStoreRequisition."Store Requisition Type" := storeRequisitionType;
            // v1.0.2.360: header-level Issuing Store selected in the portal
            // (mirrors the Store Requisition Header UP page).
            if issuingStore <> '' then
                TbStoreRequisition."Issuing Store" := issuingStore;
            //
            TbUserSetup.Get(myUserID);
            TbUserSetup.TestField("Employee No.");
            TbStoreRequisition."Employee No" := TbUserSetup."Employee No.";
            TbEmployee.Reset;
            TbEmployee.SetRange("No.", TbUserSetup."Employee No.");
            if TbEmployee.FindFirst then begin
                // TbEmployee.TestField("Global Dimension 1 Code");
                // TbEmployee.TestField("Global Dimension 2 Code");
                // TbEmployee.TestField("Responsibility Center");
                TbStoreRequisition.Validate("Global Dimension 1 Code", PortalStoreDivision(myUserID, TbEmployee."Global Dimension 1 Code", TbEmployee."Division Name"));
                TbStoreRequisition.Validate("Shortcut Dimension 2 Code", TbEmployee."Global Dimension 2 Code");
                TbStoreRequisition."Shortcut Dimension 3 Code" := TbEmployee."Global Dimension 3 Code";
                TbStoreRequisition."Responsibility Center" := TbEmployee."Responsibility Center";
            end;
            TbStoreRequisition.Insert(true);
            // The table OnInsert trigger runs under the SOAP service account and
            // replaces Requester ID/Employee No. with ADMIN. Restore the actual
            // portal requester after the trigger so BC workflow resolves the
            // employee's Approval User Setup instead of the service account.
            TbStoreRequisition."User ID" := myUserID;
            TbStoreRequisition."Requester ID" := CopyStr(myUserID, 1, MaxStrLen(TbStoreRequisition."Requester ID"));
            TbStoreRequisition."Employee No" := TbUserSetup."Employee No.";
            if TbEmployee."No." <> '' then begin
                TbStoreRequisition.Validate("Global Dimension 1 Code", PortalStoreDivision(myUserID, TbEmployee."Global Dimension 1 Code", TbEmployee."Division Name"));
                TbStoreRequisition.Validate("Shortcut Dimension 2 Code", TbEmployee."Global Dimension 2 Code");
            end;
            TbStoreRequisition.Modify(false);
            return_value := NextNo;
        end else begin
            TbStoreRequisition.SetRange("No.", docNo);
            TbStoreRequisition.SetRange("User ID", myUserID);
            TbStoreRequisition.SetRange(Status, TbStoreRequisition.Status::Open);
            if TbStoreRequisition.FindFirst() then begin
                TbStoreRequisition."Required Date" := requestDate;
                if (requestDate <> 0D) and (TbStoreRequisition."Request date" <> 0D) then
                    if requestDate < TbStoreRequisition."Request date" then
                        Error('Required Date cannot be before Request Date.');
                TbStoreRequisition."Request Description" := requestDescription;
                if justification <> '' then
                    TbStoreRequisition.Justification := justification;
                if (priority >= 0) and (priority <= 3) then
                    TbStoreRequisition.Priority := priority;
                if (storeRequisitionType >= 0) and (storeRequisitionType <= 1) then
                    TbStoreRequisition."Store Requisition Type" := storeRequisitionType;
                // v1.0.2.360: header-level Issuing Store selected in the portal.
                if issuingStore <> '' then
                    TbStoreRequisition."Issuing Store" := issuingStore;
                //
                TbUserSetup.Get(myUserID);
                TbUserSetup.TestField("Employee No.");
                TbStoreRequisition."User ID" := myUserID;
                TbStoreRequisition."Requester ID" := CopyStr(myUserID, 1, MaxStrLen(TbStoreRequisition."Requester ID"));
                TbStoreRequisition."Employee No" := TbUserSetup."Employee No.";
                TbEmployee.Reset;
                TbEmployee.SetRange("No.", TbUserSetup."Employee No.");
                if TbEmployee.FindFirst then begin
                    // TbEmployee.TestField("Global Dimension 1 Code");
                    // TbEmployee.TestField("Global Dimension 2 Code");
                    // TbEmployee.TestField("Responsibility Center");
                    TbStoreRequisition.Validate("Global Dimension 1 Code", PortalStoreDivision(myUserID, TbEmployee."Global Dimension 1 Code", TbEmployee."Division Name"));
                    TbStoreRequisition.Validate("Shortcut Dimension 2 Code", TbEmployee."Global Dimension 2 Code");
                    TbStoreRequisition."Shortcut Dimension 3 Code" := TbEmployee."Global Dimension 3 Code";
                    TbStoreRequisition."Responsibility Center" := TbEmployee."Responsibility Center";
                end;
                TbStoreRequisition.Modify;
                return_value := docNo;
            end else begin
                Error('Requisition is no longer editable or it does not exist.');
            end;
        end;
    end;

    /// <summary>
    /// Division for a portal store requisition, as on the BC Store Requisition card (Store Mgmt
    /// ResolveStoreDivision): User Setup first, never an old / inactive employee-card value when an
    /// active one can be found. Falls back to the employee card when nothing valid is found.
    /// </summary>
    local procedure PortalStoreDivision(UserIDCode: Code[100]; EmployeeDivision: Code[20]; EmployeeDivisionName: Text): Code[20]
    var
        StoreMgmt: Codeunit "Store Mgmt";
        Division: Code[20];
    begin
        Division := StoreMgmt.ResolveStoreDivision(CopyStr(UserIDCode, 1, 50), EmployeeDivision, EmployeeDivisionName);
        if Division <> '' then
            exit(Division);
        exit(EmployeeDivision);
    end;

    procedure StoreRequisitionLine("action": Text; lineNo: Integer; type: Integer; reqNo: Code[50]; itemNo: Code[100]; location: Code[30]; quantity: Decimal; description: Text[70]; unitOfMeasure: Code[20]; preferredBrandModel: Text[50]; remarks: Text[1000]) return_value: Boolean
    var
        ItemRec: Record Item;
        FARec: Record "Fixed Asset";
        resolvedItemNo: Code[20];
        lineDescription: Text[70];
        targetLineKey: Code[20];
    begin
        return_value := false;
        TbStoreRequisition.Get(reqNo);
        TbStoreRequisition.TestField(Status, TbStoreRequisition.Status::Open);
        resolvedItemNo := '';
        lineDescription := description;
        if itemNo <> '' then begin
            if type = 1 then begin
                if ItemRec.Get(CopyStr(itemNo, 1, MaxStrLen(ItemRec."No."))) then begin
                    resolvedItemNo := ItemRec."No.";
                    if lineDescription = '' then
                        lineDescription := CopyStr(ItemRec.Description, 1, MaxStrLen(lineDescription));
                end;
            end else
                if type = 2 then begin
                    if FARec.Get(CopyStr(itemNo, 1, MaxStrLen(FARec."No."))) then begin
                        resolvedItemNo := FARec."No.";
                        if lineDescription = '' then
                            lineDescription := CopyStr(FARec.Description, 1, MaxStrLen(lineDescription));
                    end;
                end;
            // Unknown codes are ignored â€” free-text name/description still saves.
            if (resolvedItemNo = '') and (lineDescription = '') then
                lineDescription := CopyStr(itemNo, 1, MaxStrLen(lineDescription));
        end;
        if lineDescription = '' then
            Error('Item / asset name is required when no valid BC item code is provided.');

        TbStoreRequisitionLine.Reset;
        if action = 'create' then begin
            TbStoreRequisitionLine.LockTable();
            TbStoreRequisitionLine.Reset;
            TbStoreRequisitionLine.SetRange("Requistion No", reqNo);
            if TbStoreRequisitionLine.FindLast then
                lineNo := TbStoreRequisitionLine."Line No." + 10000
            else
                lineNo := 10000;
            TbStoreRequisitionLine.Init;
            TbStoreRequisitionLine."Line No." := lineNo;
            TbStoreRequisitionLine."Requistion No" := reqNo;
            TbStoreRequisitionLine.Type := type;
            TbStoreRequisitionLine."Issuing Store" := location;
            TbStoreRequisitionLine.Quantity := quantity;
            TbStoreRequisitionLine."Quantity Requested" := quantity;
            TbStoreRequisitionLine.Description := lineDescription;
            if preferredBrandModel <> '' then
                TbStoreRequisitionLine."Description 2" := preferredBrandModel;
            if resolvedItemNo <> '' then begin
                TbStoreRequisitionLine."No." := resolvedItemNo;
                TbStoreRequisitionLine.Validate("No.");
                // Keep requestor free-text description when provided.
                if description <> '' then
                    TbStoreRequisitionLine.Description := description;
                if preferredBrandModel <> '' then
                    TbStoreRequisitionLine."Description 2" := preferredBrandModel;
            end else
                // The production table key is Requisition No. + No. Multiple
                // free-text portal lines therefore need a stable, unique key
                // until Store resolves each line to a real Item/Asset number.
                TbStoreRequisitionLine."No." := PortalStoreLineKey(lineNo);
            if unitOfMeasure <> '' then
                TbStoreRequisitionLine."Unit of Measure" := unitOfMeasure;
            TbStoreRequisitionLine.Remarks := remarks;
            TbStoreRequisitionLine.Validate(Quantity);
            TbStoreRequisitionLine.Validate("Quantity Requested");
            if unitOfMeasure <> '' then
                TbStoreRequisitionLine."Unit of Measure" := unitOfMeasure;
            TbStoreRequisitionLine.Insert(true);
            SyncPortalStoreRequestType(reqNo);
            return_value := true;
        end else begin
            TbStoreRequisitionLine.SetRange("Requistion No", reqNo);
            TbStoreRequisitionLine.SetRange("Line No.", lineNo);
            if TbStoreRequisitionLine.FindFirst() then begin
                targetLineKey := resolvedItemNo;
                if targetLineKey = '' then begin
                    targetLineKey := TbStoreRequisitionLine."No.";
                    if targetLineKey = '' then
                        targetLineKey := PortalStoreLineKey(lineNo);
                end;
                if targetLineKey <> TbStoreRequisitionLine."No." then
                    TbStoreRequisitionLine.Rename(reqNo, targetLineKey);

                TbStoreRequisitionLine."Requistion No" := reqNo;
                TbStoreRequisitionLine.Type := type;
                TbStoreRequisitionLine."Issuing Store" := location;
                TbStoreRequisitionLine.Quantity := quantity;
                TbStoreRequisitionLine."Quantity Requested" := quantity;
                TbStoreRequisitionLine.Description := lineDescription;
                if preferredBrandModel <> '' then
                    TbStoreRequisitionLine."Description 2" := preferredBrandModel;
                if resolvedItemNo <> '' then begin
                    TbStoreRequisitionLine."No." := resolvedItemNo;
                    TbStoreRequisitionLine.Validate("No.");
                    if description <> '' then
                        TbStoreRequisitionLine.Description := description;
                    if preferredBrandModel <> '' then
                        TbStoreRequisitionLine."Description 2" := preferredBrandModel;
                end;
                if unitOfMeasure <> '' then
                    TbStoreRequisitionLine."Unit of Measure" := unitOfMeasure;
                TbStoreRequisitionLine.Remarks := remarks;
                TbStoreRequisitionLine.Validate(Quantity);
                TbStoreRequisitionLine.Validate("Quantity Requested");
                if unitOfMeasure <> '' then
                    TbStoreRequisitionLine."Unit of Measure" := unitOfMeasure;
                TbStoreRequisitionLine.Modify(true);
                SyncPortalStoreRequestType(reqNo);
                return_value := true;
            end else begin
                Error('Store requisition line is no longer editable or it does not exist.');
            end;
        end;
    end;

    procedure DeleteStoreReqLine(lineNo: Integer; requisitionNo: Code[100]) return_value: Boolean
    begin
        return_value := false;
        TbStoreRequisitionLine.Reset;
        TbStoreRequisitionLine.SetRange("Requistion No", requisitionNo);
        TbStoreRequisitionLine.SetRange("Line No.", lineNo);
        if TbStoreRequisitionLine.FindFirst() then begin
            TbStoreRequisitionLine.Delete(true);
            SyncPortalStoreRequestType(requisitionNo);
            return_value := true;
        end else begin
            Error('Requisition line cannot be deleted or was not found');
        end;
    end;

    /// <summary>
    /// The portal picks Consumable / Fixed Asset on each line only. Keep the header Request Type
    /// in step with the requested lines (Fixed Asset when any line is a Fixed Asset, else
    /// Consumable) while the request is Open, so BC lists and reports match the lines.
    /// </summary>
    local procedure SyncPortalStoreRequestType(requisitionNo: Code[100])
    var
        ReqHeader: Record "Store Requistion Header";
        ReqLine: Record "Store Requistion Lines";
        HasFixedAsset: Boolean;
    begin
        if not ReqHeader.Get(CopyStr(requisitionNo, 1, MaxStrLen(ReqHeader."No."))) then
            exit;
        if ReqHeader.Status <> ReqHeader.Status::Open then
            exit;
        ReqLine.SetRange("Requistion No", ReqHeader."No.");
        ReqLine.SetFilter("ABH Line Role", '<>%1', ReqLine."ABH Line Role"::"Store Offer");
        ReqLine.SetRange(Type, ReqLine.Type::Asset);
        HasFixedAsset := not ReqLine.IsEmpty();
        if HasFixedAsset then begin
            if ReqHeader."Store Requisition Type" = ReqHeader."Store Requisition Type"::"Minor Asset" then
                exit;
            ReqHeader."Store Requisition Type" := ReqHeader."Store Requisition Type"::"Minor Asset";
        end else begin
            if ReqHeader."Store Requisition Type" = ReqHeader."Store Requisition Type"::Item then
                exit;
            ReqHeader."Store Requisition Type" := ReqHeader."Store Requisition Type"::Item;
        end;
        ReqHeader.Modify();
    end;

    procedure CancelStoreRequisition(employeeNo: Code[100]; requisitionNo: Code[100]; tableID: Integer) return_value: Boolean
    var
        StoreReqRecRef: RecordRef;
    begin
        return_value := false;
        if employeeNo = '' then
            Error('Employee No. is required to cancel a store requisition approval request.');
        TbStoreRequisition.Reset;
        TbStoreRequisition.SetRange("No.", requisitionNo);
        TbStoreRequisition.SetRange("Employee No", employeeNo);
        TbStoreRequisition.SetRange(Status, TbStoreRequisition.Status::"Pending Approval");
        if TbStoreRequisition.FindFirst() then begin
            VarVariant := TbStoreRequisition;
            CuCustomApprovals.OnCancelDocApprovalRequest(VarVariant);

            if not TbStoreRequisition.Get(requisitionNo) then
                Error('Store requisition %1 was not found after cancelling approval.', requisitionNo);

            // Some existing companies have the cancellation event enabled but
            // are missing one or both standard responses (Cancel all approval
            // requests / Open document). Reconcile both outcomes here so SSP
            // and BC cannot disagree or leave the request permanently pending.
            CancelActiveStoreApprovalEntries(TbStoreRequisition);
            if TbStoreRequisition.Status <> TbStoreRequisition.Status::Open then begin
                TbStoreRequisition.Status := TbStoreRequisition.Status::Open;
                TbStoreRequisition.Modify(true);
            end;

            StoreReqRecRef.GetTable(TbStoreRequisition);
            TbApprovalEntry.Reset();
            TbApprovalEntry.SetRange("Record ID to Approve", StoreReqRecRef.RecordId);
            TbApprovalEntry.SetRange("Table ID", Database::"Store Requistion Header");
            TbApprovalEntry.SetFilter(Status, '%1|%2', TbApprovalEntry.Status::Open, TbApprovalEntry.Status::Created);
            if not TbApprovalEntry.IsEmpty() then
                Error('Business Central still has active approval entries for store requisition %1.', requisitionNo);

            return_value := true;
        end else begin
            Error('Store requisition %1 was not found for employee %2 or is not pending approval.', requisitionNo, employeeNo);
        end;
    end;

    local procedure PortalStoreLineKey(lineNo: Integer): Code[20]
    begin
        exit(CopyStr('PORTAL-' + Format(lineNo), 1, 20));
    end;

    local procedure CancelActiveStoreApprovalEntries(var StoreReq: Record "Store Requistion Header")
    var
        ApprovalEntry: Record "Approval Entry";
        WorkflowStepInstance: Record "Workflow Step Instance";
        ApprovalsMgmt: Codeunit "Approvals Mgmt.";
        WorkflowManagement: Codeunit "Workflow Management";
        RecordRestrictionMgt: Codeunit "Record Restriction Mgt.";
        StoreReqRecRef: RecordRef;
        ActiveEntryNo: Integer;
        WorkflowInstanceId: Guid;
    begin
        StoreReqRecRef.GetTable(StoreReq);

        while FindActiveStoreApprovalEntry(StoreReq.RecordId, ApprovalEntry) do begin
            ActiveEntryNo := ApprovalEntry."Entry No.";
            WorkflowInstanceId := ApprovalEntry."Workflow Step Instance ID";

            if not IsNullGuid(WorkflowInstanceId) then begin
                WorkflowStepInstance.Reset();
                WorkflowStepInstance.SetRange(ID, WorkflowInstanceId);
                if WorkflowStepInstance.FindFirst() then begin
                    ApprovalsMgmt.CancelApprovalRequestsForRecord(StoreReqRecRef, WorkflowStepInstance);
                    WorkflowManagement.ArchiveWorkflowInstance(WorkflowStepInstance);
                end;
            end;

            // Preserve legacy/orphaned entries for audit while closing them so
            // they cannot continue to authorize a decision after cancellation.
            if ApprovalEntry.Get(ActiveEntryNo) and
               (ApprovalEntry.Status in [ApprovalEntry.Status::Open, ApprovalEntry.Status::Created])
            then begin
                ApprovalEntry.Validate(Status, ApprovalEntry.Status::Canceled);
                ApprovalEntry.Modify(true);
            end;
        end;

        RecordRestrictionMgt.AllowRecordUsage(StoreReq);
    end;

    local procedure FindActiveStoreApprovalEntry(StoreRecordId: RecordId; var ApprovalEntry: Record "Approval Entry"): Boolean
    begin
        ApprovalEntry.Reset();
        ApprovalEntry.SetRange("Table ID", Database::"Store Requistion Header");
        ApprovalEntry.SetRange("Record ID to Approve", StoreRecordId);
        ApprovalEntry.SetFilter(Status, '%1|%2', ApprovalEntry.Status::Open, ApprovalEntry.Status::Created);
        exit(ApprovalEntry.FindFirst());
    end;

    local procedure EnsurePortalStoreApprovalStarted(var StoreReq: Record "Store Requistion Header"; RequesterUserID: Code[50])
    var
        ApprovalEntry: Record "Approval Entry";
        UserSetupRec: Record "User Setup";
        Requester: Record "HR-Employee";
        Supervisor: Record "HR-Employee";
        StoreReqRecRef: RecordRef;
        ApproverUserID: Code[50];
    begin
        if not StoreReq.Get(StoreReq."No.") then
            exit;

        if (RequesterUserID <> '') and UserSetupRec.Get(RequesterUserID) then
            ApproverUserID := UserSetupRec."Approver ID";
        if ApproverUserID = '' then
            if Requester.Get(StoreReq."Employee No") then begin
                ApproverUserID := CopyStr(Requester."Supervisor User ID", 1, MaxStrLen(ApproverUserID));
                if (ApproverUserID = '') and (Requester."Supervisor No." <> '') then
                    if Supervisor.Get(Requester."Supervisor No.") then
                        ApproverUserID := CopyStr(Supervisor."User ID", 1, MaxStrLen(ApproverUserID));
            end;
        if ApproverUserID = '' then
            Error('Employee %1 has no approver. Set Approver ID for %2 in Approval User Setup, or set Supervisor on the Employee Card.', StoreReq."Employee No", RequesterUserID);

        if StoreReq.Status <> StoreReq.Status::"Pending Approval" then begin
            StoreReq.Validate(Status, StoreReq.Status::"Pending Approval");
            StoreReq.Modify(true);
        end;

        StoreReqRecRef.GetTable(StoreReq);
        ApprovalEntry.Reset();
        ApprovalEntry.SetRange("Table ID", Database::"Store Requistion Header");
        ApprovalEntry.SetRange("Record ID to Approve", StoreReqRecRef.RecordId);
        ApprovalEntry.SetFilter(Status, '%1|%2', ApprovalEntry.Status::Open, ApprovalEntry.Status::Created);
        if not ApprovalEntry.IsEmpty() then
            exit;

        ApprovalEntry.Init();
        ApprovalEntry."Table ID" := Database::"Store Requistion Header";
        ApprovalEntry."Document No." := StoreReq."No.";
        ApprovalEntry."Sequence No." := 1;
        ApprovalEntry."Sender ID" := RequesterUserID;
        ApprovalEntry."Approver ID" := ApproverUserID;
        ApprovalEntry.Status := ApprovalEntry.Status::Open;
        ApprovalEntry."Date-Time Sent for Approval" := CurrentDateTime;
        ApprovalEntry."Last Date-Time Modified" := CurrentDateTime;
        ApprovalEntry."Last Modified By User ID" := RequesterUserID;
        ApprovalEntry."Record ID to Approve" := StoreReqRecRef.RecordId;
        ApprovalEntry."Approval Type" := ApprovalEntry."Approval Type"::Approver;
        ApprovalEntry.Insert(true);
    end;

    procedure RequestStoreReqApproval(employeeNo: Code[100]; reqNo: Code[50]; tableID: Integer) return_value: Boolean
    var
        StoreReqAfterApproval: Record "Store Requistion Header";
        StoreReqRecRef: RecordRef;
        RecordIdToApprove: RecordId;
        HasApprovalEntry: Boolean;
        RequesterUserID: Code[50];
    begin
        return_value := false;
        if employeeNo = '' then
            Error('Employee No. is required to request store requisition approval.');
        if not IsStoreReqLinesExists(reqNo) then
            Error('You must add store requisition lines before sending the requisition for approval.');
        TbStoreRequisition.Reset;
        TbStoreRequisition.SetRange("No.", reqNo);
        TbStoreRequisition.SetRange("Employee No", employeeNo);
        TbStoreRequisition.SetRange(Status, TbStoreRequisition.Status::Open);
        if TbStoreRequisition.FindFirst() then begin
            // Repair older portal drafts that were stamped as ADMIN by the table
            // OnInsert trigger. Approval must be sent as the employee's mapped BC
            // user so the correct approver chain is selected.
            if employeeNo <> '' then begin
                TbUserSetup.Reset();
                TbUserSetup.SetRange("Employee No.", employeeNo);
                if TbUserSetup.FindFirst() then begin
                    RequesterUserID := TbUserSetup."User ID";
                    if RequesterUserID <> '' then begin
                        TbStoreRequisition."User ID" := CopyStr(RequesterUserID, 1, MaxStrLen(TbStoreRequisition."User ID"));
                        TbStoreRequisition."Requester ID" := CopyStr(RequesterUserID, 1, MaxStrLen(TbStoreRequisition."Requester ID"));
                    end;
                    TbStoreRequisition."Employee No" := CopyStr(employeeNo, 1, MaxStrLen(TbStoreRequisition."Employee No"));
                    TbStoreRequisition.Modify(false);
                end;
            end;

            if TbStoreRequisition.Justification = '' then
                Error('Purpose / Justification is required.');
            if TbStoreRequisition."Required Date" = 0D then
                Error('Required Date is required.');
            // Supporting documents are optional for store requisitions (UAT / meeting decision).
            if RequesterUserID = '' then
                RequesterUserID := TbStoreRequisition."User ID";
            VarVariant := TbStoreRequisition;
            if not CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then
                Error('Business Central approval workflow is not configured for store requisition %1.', reqNo);

            CuCustomApprovals.OnSendDocForApproval(VarVariant);

            if not StoreReqAfterApproval.Get(reqNo) then
                Error('Store requisition %1 was not found after requesting approval.', reqNo);

            StoreReqRecRef.GetTable(StoreReqAfterApproval);
            RecordIdToApprove := StoreReqRecRef.RecordId;
            FnUpdateApprovalEntries(reqNo, RequesterUserID, RecordIdToApprove);
            TbApprovalEntry.Reset();
            TbApprovalEntry.SetRange("Record ID to Approve", RecordIdToApprove);
            TbApprovalEntry.SetRange("Table ID", Database::"Store Requistion Header");
            TbApprovalEntry.SetFilter(Status, '%1|%2', TbApprovalEntry.Status::Open, TbApprovalEntry.Status::Created);
            HasApprovalEntry := not TbApprovalEntry.IsEmpty;

            return_value :=
                HasApprovalEntry and
                (StoreReqAfterApproval.Status = StoreReqAfterApproval.Status::"Pending Approval");
            if not return_value then
                EnsurePortalStoreApprovalStarted(StoreReqAfterApproval, RequesterUserID);
            return_value := true;
        end else begin
            Error('Requisition is no longer editable or it does not exist.');
        end;
    end;

    procedure IsStoreReqLinesExists(reqNo: Code[100]) hasLines: Boolean
    begin
        hasLines := false;
        TbStoreRequisitionLine.Reset;
        TbStoreRequisitionLine.SetRange(TbStoreRequisitionLine."Requistion No", reqNo);
        if TbStoreRequisitionLine.FindFirst() then begin
            hasLines := true;
        end;
    end;

    procedure PurchaseRequisitionHeader("action": Text; myUserId: Code[100]; reqNo: Code[100]; postingDescription: Text; orderDate: Date; pricesIncludingVAT: Boolean; requestingDepartment: Code[30]; priority: Integer; purchaseRequestType: Integer; projectCode: Code[10]; justification: Text[250]; currencyCode: Code[10]; technicalRequirement: Text[250]; otherRequirements: Text[250]; scopeOfWork: Text[250]) return_value: Code[50]
    var
        DimValue: Record "Dimension Value";
        Currency: Record Currency;
    begin
        return_value := '';
        TbProcurementSetup.Get();
        TbProcurementSetup.TestField("Quote Nos.");
        TbPurchaseHeader.Reset;
        if action = 'create' then begin
            NextNo := CuNoSeriesMgt.GetNextNo(TbProcurementSetup."Quote Nos.", 0D, true);
            TbPurchaseHeader.Init;
            TbPurchaseHeader."Document Type" := TbPurchaseHeader."Document Type"::Quote;
            TbPurchaseHeader."Document Type 2" := TbPurchaseHeader."Document Type 2"::Requisition;
            TbPurchaseHeader.DocApprovalType := TbPurchaseHeader.DocApprovalType::Requisition;
            TbPurchaseHeader."No." := NextNo;
            // Assign fields without Validate before Insert â€” Validate on Dimension/
            // Currency/Vendor can Get(Document Type, No.) and fail with
            // "Purchase Header does not exist" because the row is not saved yet.
            TbPurchaseHeader."Assigned User ID" := myUserId;
            TbPurchaseHeader."Requested Receipt Date" := orderDate;
            TbPurchaseHeader."Order Date" := Today;
            TbPurchaseHeader."Document Date" := Today;
            if (orderDate <> 0D) and (orderDate < Today) then
                Error('Required Date cannot be earlier than the request date.');
            TbPurchaseHeader."Posting Description" := postingDescription;
            TbPurchaseHeader."Request Description" := CopyStr(postingDescription, 1, MaxStrLen(TbPurchaseHeader."Request Description"));
            if justification <> '' then
                TbPurchaseHeader.Justification := justification
            else
                TbPurchaseHeader.Justification := CopyStr(postingDescription, 1, MaxStrLen(TbPurchaseHeader.Justification));
            if (priority >= 0) and (priority <= 3) then
                TbPurchaseHeader.Priority := priority;
            if (purchaseRequestType >= 0) and (purchaseRequestType <= 4) then
                TbPurchaseHeader."Purchase Request Type" := purchaseRequestType;
            if projectCode <> '' then begin
                TbPurchaseHeader."Budget Type" := TbPurchaseHeader."Budget Type"::Project;
                TbPurchaseHeader."Project Code" := projectCode;
            end else begin
                TbPurchaseHeader."Budget Type" := TbPurchaseHeader."Budget Type"::"Non-Project";
                Clear(TbPurchaseHeader."Project Code");
            end;
            if currencyCode <> '' then begin
                Currency.Reset();
                if Currency.Get(currencyCode) then
                    TbPurchaseHeader."Currency Code" := currencyCode;
            end;
            TbPurchaseHeader."Technical Requirement" := technicalRequirement;
            TbPurchaseHeader."Other Requirements" := otherRequirements;
            TbPurchaseHeader."Scope of Work" := scopeOfWork;
            TbPurchaseHeader."Prices Including VAT" := pricesIncludingVAT;
            TbPurchaseHeader."Buy-from Vendor No." := TbProcurementSetup."Requisition Default Vendor";
            TbPurchaseHeader."Pay-to Vendor No." := TbProcurementSetup."Requisition Default Vendor";

            TbUserSetup.Get(myUserId);
            TbUserSetup.TestField("Employee No.");
            TbEmployee.Reset;
            TbEmployee.SetRange("No.", TbUserSetup."Employee No.");
            if TbEmployee.FindFirst then begin
                TbPurchaseHeader."Shortcut Dimension 1 Code" := TbEmployee."Global Dimension 1 Code";
                TbPurchaseHeader."Shortcut Dimension 2 Code" := TbEmployee."Global Dimension 2 Code";
                TbPurchaseHeader."Shortcut Dimension 3 Code" := TbEmployee."Global Dimension 3 Code";
                TbPurchaseHeader.Department := TbEmployee."Global Dimension 2 Code";
                TbPurchaseHeader."Employee No." := TbEmployee."No.";
                TbPurchaseHeader."Responsibility Center" := TbEmployee."Responsibility Center";
                TbPurchaseHeader."Requestor Name" := CopyStr(TbEmployee."Full Name", 1, MaxStrLen(TbPurchaseHeader."Requestor Name"));
            end;
            if requestingDepartment <> '' then begin
                TbPurchaseHeader.Department := CopyStr(requestingDepartment, 1, MaxStrLen(TbPurchaseHeader.Department));
                DimValue.Reset();
                DimValue.SetRange(Code, TbPurchaseHeader.Department);
                DimValue.SetFilter("Dimension Code", '%1|%2', 'DEPARTMENT', 'DEPART/DIST');
                if not DimValue.FindFirst() then begin
                    DimValue.Reset();
                    DimValue.SetRange("Global Dimension No.", 2);
                    DimValue.SetRange(Code, TbPurchaseHeader.Department);
                end;
                if DimValue.FindFirst() then
                    TbPurchaseHeader."Shortcut Dimension 2 Code" := DimValue.Code;
            end;

            TbPurchaseHeader.Insert(true);

            // OnAfterInsert stamps Assigned User ID with the SOAP service account.
            // Restore the portal requester and apply Validates now that the row exists.
            if TbPurchaseHeader.Get(TbPurchaseHeader."Document Type"::Quote, TbPurchaseHeader."No.") then begin
                TbPurchaseHeader."Assigned User ID" := myUserId;
                TbPurchaseHeader."Employee No." := TbUserSetup."Employee No.";
                if TbEmployee."No." <> '' then
                    TbPurchaseHeader."Requestor Name" := CopyStr(TbEmployee."Full Name", 1, MaxStrLen(TbPurchaseHeader."Requestor Name"));
                if requestingDepartment <> '' then
                    TbPurchaseHeader.Department := CopyStr(requestingDepartment, 1, MaxStrLen(TbPurchaseHeader.Department));
                if TbPurchaseHeader."Shortcut Dimension 2 Code" <> '' then
                    TbPurchaseHeader.Validate("Shortcut Dimension 2 Code", TbPurchaseHeader."Shortcut Dimension 2 Code");
                if (TbPurchaseHeader."Currency Code" <> '') and Currency.Get(TbPurchaseHeader."Currency Code") then
                    TbPurchaseHeader.Validate("Currency Code", TbPurchaseHeader."Currency Code");
                TbPurchaseHeader.Modify(true);
            end;
            return_value := TbPurchaseHeader."No.";
        end else begin
            TbPurchaseHeader.Reset;
            TbPurchaseHeader.SetRange("No.", reqNo);
            TbPurchaseHeader.SetRange("Document Type", TbPurchaseHeader."Document Type"::Quote);
            TbPurchaseHeader.SetRange(Status, TbPurchaseHeader.Status::Open);
            if TbPurchaseHeader.FindFirst() then begin
                TbPurchaseHeader.DocApprovalType := TbPurchaseHeader.DocApprovalType::Requisition;
                TbPurchaseHeader."Document Type 2" := TbPurchaseHeader."Document Type 2"::Requisition;
                TbPurchaseHeader."Assigned User ID" := myUserId;
                TbPurchaseHeader."Requested Receipt Date" := orderDate;
                if (orderDate <> 0D) and (TbPurchaseHeader."Document Date" <> 0D) then
                    if orderDate < TbPurchaseHeader."Document Date" then
                        Error('Required Date cannot be earlier than the request date.');
                TbPurchaseHeader."Posting Description" := postingDescription;
                TbPurchaseHeader."Request Description" := CopyStr(postingDescription, 1, MaxStrLen(TbPurchaseHeader."Request Description"));
                if justification <> '' then
                    TbPurchaseHeader.Justification := justification
                else
                    TbPurchaseHeader.Justification := CopyStr(postingDescription, 1, MaxStrLen(TbPurchaseHeader.Justification));
                if (priority >= 0) and (priority <= 3) then
                    TbPurchaseHeader.Priority := priority;
                if (purchaseRequestType >= 0) and (purchaseRequestType <= 4) then
                    TbPurchaseHeader."Purchase Request Type" := purchaseRequestType;
                if projectCode <> '' then begin
                    TbPurchaseHeader."Budget Type" := TbPurchaseHeader."Budget Type"::Project;
                    TbPurchaseHeader."Project Code" := projectCode;
                end else begin
                    TbPurchaseHeader."Budget Type" := TbPurchaseHeader."Budget Type"::"Non-Project";
                    Clear(TbPurchaseHeader."Project Code");
                end;
                if currencyCode <> '' then begin
                    Currency.Reset();
                    if Currency.Get(currencyCode) then
                        TbPurchaseHeader.Validate("Currency Code", currencyCode);
                end;
                TbPurchaseHeader."Technical Requirement" := technicalRequirement;
                TbPurchaseHeader."Other Requirements" := otherRequirements;
                TbPurchaseHeader."Scope of Work" := scopeOfWork;
                TbPurchaseHeader."Prices Including VAT" := pricesIncludingVAT;
                //
                TbUserSetup.Get(myUserId);
                TbUserSetup.TestField("Employee No.");
                TbEmployee.Reset;
                TbEmployee.SetRange("No.", TbUserSetup."Employee No.");
                if TbEmployee.FindFirst then begin
                    TbPurchaseHeader."Shortcut Dimension 1 Code" := TbEmployee."Global Dimension 1 Code";
                    TbPurchaseHeader."Shortcut Dimension 2 Code" := TbEmployee."Global Dimension 2 Code";
                    TbPurchaseHeader."Shortcut Dimension 3 Code" := TbEmployee."Global Dimension 3 Code";
                    TbPurchaseHeader.Department := TbEmployee."Global Dimension 2 Code";
                    TbPurchaseHeader."Employee No." := TbEmployee."No.";
                    TbPurchaseHeader."Responsibility Center" := TbEmployee."Responsibility Center";
                    TbPurchaseHeader."Requestor Name" := CopyStr(TbEmployee."Full Name", 1, MaxStrLen(TbPurchaseHeader."Requestor Name"));
                end;
                // Portal requestingDepartment maps to Purchase Header.Department (ABH).
                // Assign without Dimension Value Validate â€” see create branch.
                if requestingDepartment <> '' then begin
                    TbPurchaseHeader.Department := CopyStr(requestingDepartment, 1, MaxStrLen(TbPurchaseHeader.Department));
                    DimValue.Reset();
                    DimValue.SetRange(Code, TbPurchaseHeader.Department);
                    DimValue.SetFilter("Dimension Code", '%1|%2', 'DEPARTMENT', 'DEPART/DIST');
                    if not DimValue.FindFirst() then begin
                        DimValue.Reset();
                        DimValue.SetRange("Global Dimension No.", 2);
                        DimValue.SetRange(Code, TbPurchaseHeader.Department);
                    end;
                    if DimValue.FindFirst() then
                        TbPurchaseHeader.Validate("Shortcut Dimension 2 Code", DimValue.Code);
                end;
                TbPurchaseHeader.Modify(true);
                return_value := reqNo;
            end else begin
                Error('Requisition is no longer editable or it does not exist.');
            end;
        end;
    end;

    procedure PurchaseRequisitionLine("action": Text; reqNo: Code[50]; lineNo: Integer; itemNo: Code[50]; location: Code[50]; quantity: Decimal; type: Integer; procurementPlan: Code[30]; reasonForRequest: Text; specification: Text; itemName: Text[100]; unitOfMeasure: Code[10]; estimatedUnitPrice: Decimal; preferredBrandModel: Text[50]; suggestedSupplier: Text[100]; remarks: Text[100]; category: Text[50]; requiredDate: Date) return_value: Boolean
    var
        effectiveSpecification: Text;
        effectiveDescription: Text;
        ItemRec: Record Item;
        FARec: Record "Fixed Asset";
        GLRec: Record "G/L Account";
        resolvedNo: Code[20];
    begin
        return_value := false;
        effectiveSpecification := specification;
        if effectiveSpecification = '' then
            effectiveSpecification := reasonForRequest;
        effectiveDescription := itemName;

        // Only stamp Purchase Line."No." when the code exists in the matching master.
        // Portal Item/Service Code is optional free text â€” unknown codes must not Validate.
        resolvedNo := '';
        if itemNo <> '' then begin
            case type of
                1:
                    if GLRec.Get(CopyStr(itemNo, 1, MaxStrLen(GLRec."No."))) then begin
                        resolvedNo := GLRec."No.";
                        if effectiveDescription = '' then
                            effectiveDescription := GLRec.Name;
                    end;
                2:
                    if ItemRec.Get(CopyStr(itemNo, 1, MaxStrLen(ItemRec."No."))) then begin
                        resolvedNo := ItemRec."No.";
                        if effectiveDescription = '' then
                            effectiveDescription := ItemRec.Description;
                    end;
                4:
                    if FARec.Get(CopyStr(itemNo, 1, MaxStrLen(FARec."No."))) then begin
                        resolvedNo := FARec."No.";
                        if effectiveDescription = '' then
                            effectiveDescription := FARec.Description;
                    end;
            end;
            if (resolvedNo = '') and (effectiveDescription = '') then
                effectiveDescription := CopyStr(itemNo, 1, MaxStrLen(TbPurchaseLine.Description));
        end;
        if effectiveDescription = '' then
            Error('Item / service name is required when no valid BC item, service, or asset code is provided.');

        TbPurchaseLine.Reset;
        // If the portal asks to edit a line that was already deleted, create a new line
        // instead of failing â€” common after Delete then Save on a stale edit form.
        if (action <> 'create') and (lineNo <> 0) then begin
            TbPurchaseLine.SetRange("Document No.", reqNo);
            TbPurchaseLine.SetRange("Line No.", lineNo);
            if not TbPurchaseLine.FindFirst() then
                action := 'create';
            TbPurchaseLine.Reset;
        end;
        if action = 'create' then begin
            TbPurchaseHeader.Reset();
            TbPurchaseHeader.SetRange("Document Type", TbPurchaseHeader."Document Type"::Quote);
            TbPurchaseHeader.SetRange("No.", reqNo);
            if not TbPurchaseHeader.FindFirst() then
                Error('Purchase requisition %1 was not found.', reqNo);
            TbPurchaseLine.SetRange("Document Type", TbPurchaseHeader."Document Type");
            TbPurchaseLine.SetRange("Document No.", reqNo);
            if TbPurchaseLine.FindLast then
                lineNo := TbPurchaseLine."Line No." + 10000
            else
                lineNo := 10000;
            TbPurchaseLine.Reset;
            TbPurchaseLine.Init;
            TbPurchaseLine."Document Type" := TbPurchaseHeader."Document Type";
            TbPurchaseLine."Document Type 2" := TbPurchaseLine."Document Type 2"::Requisition;
            TbPurchaseLine."Line No." := lineNo;
            TbPurchaseLine."Document No." := reqNo;
            if resolvedNo <> '' then begin
                TbPurchaseLine.Validate(Type, type);
                TbPurchaseLine.Validate("No.", resolvedNo);
            end else begin
                // BC requires No. for Item / G/L / FA lines. Free-text portal
                // requests (optional unknown codes) use Comment type so Description
                // / specification / estimate can still be saved for procurement.
                TbPurchaseLine.Validate(Type, TbPurchaseLine.Type::" ");
                Clear(TbPurchaseLine."No.");
            end;
            TbPurchaseLine."Shortcut Dimension 1 Code" := TbPurchaseHeader."Shortcut Dimension 1 Code";
            TbPurchaseLine."Shortcut Dimension 2 Code" := TbPurchaseHeader."Shortcut Dimension 2 Code";
            TbPurchaseLine."Location Code" := location;
            TbPurchaseLine.Quantity := quantity;
            TbPurchaseLine."Request Summary" := CopyStr(effectiveSpecification, 1, MaxStrLen(TbPurchaseLine."Request Summary"));
            // Comment (free-text) lines must not carry Direct Unit Cost â€” BC tax/VAT
            // calc then fails with "Tax Amount Line does not exist" on approval.
            if (resolvedNo <> '') and (estimatedUnitPrice > 0) then begin
                TbPurchaseLine."Direct Unit Cost" := estimatedUnitPrice;
                TbPurchaseLine.Validate("Direct Unit Cost");
            end;
            if category <> '' then
                TbPurchaseLine."Request Category" := CopyStr(category, 1, MaxStrLen(TbPurchaseLine."Request Category"));
                TbPurchaseLine."Portal Category" := CopyStr(category, 1, MaxStrLen(TbPurchaseLine."Portal Category"));
            if requiredDate <> 0D then
                TbPurchaseLine."Expected Receipt Date" := requiredDate;
            if preferredBrandModel <> '' then begin
                TbPurchaseLine."Preferred Brand Model" := preferredBrandModel;
                TbPurchaseLine."RFQ Remarks" := CopyStr(preferredBrandModel, 1, MaxStrLen(TbPurchaseLine."RFQ Remarks"));
            end;
            if suggestedSupplier <> '' then
                TbPurchaseLine."Suggested Supplier" := suggestedSupplier;
            TbPurchaseLine."Extended Description" := CopyStr(remarks, 1, MaxStrLen(TbPurchaseLine."Extended Description"));
            TbPurchaseLine.Description := CopyStr(effectiveDescription, 1, MaxStrLen(TbPurchaseLine.Description));
            TbPurchaseLine."Portal Line Description" := CopyStr(reasonForRequest, 1, MaxStrLen(TbPurchaseLine."Portal Line Description"));
            TbPurchaseLine."Portal Estimated Unit Price" := estimatedUnitPrice;
            TbPurchaseLine."Portal Remarks" := CopyStr(remarks, 1, MaxStrLen(TbPurchaseLine."Portal Remarks"));
            // Preserve portal Type/Code/UOM for Comment (free-text) lines â€” BC Type is blank.
            TbPurchaseLine."Portal Line Type" := type;
            if itemNo <> '' then
                TbPurchaseLine."Portal Item Code" := CopyStr(itemNo, 1, MaxStrLen(TbPurchaseLine."Portal Item Code"))
            else
                if resolvedNo <> '' then
                    TbPurchaseLine."Portal Item Code" := CopyStr(resolvedNo, 1, MaxStrLen(TbPurchaseLine."Portal Item Code"));
            if unitOfMeasure <> '' then begin
                TbPurchaseLine."Unit of Measure Code" := unitOfMeasure;
                TbPurchaseLine."Portal Unit of Measure" := CopyStr(unitOfMeasure, 1, MaxStrLen(TbPurchaseLine."Portal Unit of Measure"));
            end;
            TbPurchaseLine.Validate(Quantity);
            if unitOfMeasure <> '' then begin
                TbPurchaseLine."Unit of Measure Code" := unitOfMeasure;
                TbPurchaseLine."Portal Unit of Measure" := CopyStr(unitOfMeasure, 1, MaxStrLen(TbPurchaseLine."Portal Unit of Measure"));
            end;
            TbPurchaseLine.Insert(true);
            // Re-stamp requestor text / portal display fields after insert triggers.
            // Validate(Quantity) can clear Description / Category / UOM / dates on Comment lines.
            TbPurchaseLine.Description := CopyStr(effectiveDescription, 1, MaxStrLen(TbPurchaseLine.Description));
            TbPurchaseLine."Portal Line Description" := CopyStr(reasonForRequest, 1, MaxStrLen(TbPurchaseLine."Portal Line Description"));
            TbPurchaseLine."Portal Estimated Unit Price" := estimatedUnitPrice;
            TbPurchaseLine."Portal Remarks" := CopyStr(remarks, 1, MaxStrLen(TbPurchaseLine."Portal Remarks"));
            if effectiveSpecification <> '' then
                TbPurchaseLine."Request Summary" := CopyStr(effectiveSpecification, 1, MaxStrLen(TbPurchaseLine."Request Summary"));
            if category <> '' then
                TbPurchaseLine."Request Category" := CopyStr(category, 1, MaxStrLen(TbPurchaseLine."Request Category"));
                TbPurchaseLine."Portal Category" := CopyStr(category, 1, MaxStrLen(TbPurchaseLine."Portal Category"));
            if requiredDate <> 0D then
                TbPurchaseLine."Expected Receipt Date" := requiredDate;
            if preferredBrandModel <> '' then begin
                TbPurchaseLine."Preferred Brand Model" := preferredBrandModel;
                TbPurchaseLine."RFQ Remarks" := CopyStr(preferredBrandModel, 1, MaxStrLen(TbPurchaseLine."RFQ Remarks"));
            end;
            if suggestedSupplier <> '' then
                TbPurchaseLine."Suggested Supplier" := suggestedSupplier;
            TbPurchaseLine."Extended Description" := CopyStr(remarks, 1, MaxStrLen(TbPurchaseLine."Extended Description"));
            TbPurchaseLine."Portal Line Type" := type;
            if itemNo <> '' then
                TbPurchaseLine."Portal Item Code" := CopyStr(itemNo, 1, MaxStrLen(TbPurchaseLine."Portal Item Code"))
            else
                if resolvedNo <> '' then
                    TbPurchaseLine."Portal Item Code" := CopyStr(resolvedNo, 1, MaxStrLen(TbPurchaseLine."Portal Item Code"));
            if unitOfMeasure <> '' then begin
                TbPurchaseLine."Unit of Measure Code" := unitOfMeasure;
                TbPurchaseLine."Portal Unit of Measure" := CopyStr(unitOfMeasure, 1, MaxStrLen(TbPurchaseLine."Portal Unit of Measure"));
            end;
            TbPurchaseLine.Modify(true);
            return_value := true;
        end else begin
            TbPurchaseLine.SetRange("Document No.", reqNo);
            TbPurchaseLine.SetRange("Line No.", lineNo);
            if TbPurchaseLine.FindFirst() then begin
                if not TbPurchaseHeader.Get(TbPurchaseLine."Document Type", reqNo) then
                    Error('Purchase requisition %1 was not found.', reqNo);
                if resolvedNo <> '' then begin
                    TbPurchaseLine.Validate(Type, type);
                    TbPurchaseLine.Validate("No.", resolvedNo);
                end else begin
                    TbPurchaseLine.Validate(Type, TbPurchaseLine.Type::" ");
                    Clear(TbPurchaseLine."No.");
                end;
                TbPurchaseLine."Shortcut Dimension 1 Code" := TbPurchaseHeader."Shortcut Dimension 1 Code";
                TbPurchaseLine."Shortcut Dimension 2 Code" := TbPurchaseHeader."Shortcut Dimension 2 Code";
                TbPurchaseLine."Location Code" := location;
                TbPurchaseLine.Quantity := quantity;
                TbPurchaseLine."Request Summary" := CopyStr(effectiveSpecification, 1, MaxStrLen(TbPurchaseLine."Request Summary"));
                if (resolvedNo <> '') and (estimatedUnitPrice > 0) then begin
                    TbPurchaseLine."Direct Unit Cost" := estimatedUnitPrice;
                    TbPurchaseLine.Validate("Direct Unit Cost");
                end else
                    if resolvedNo = '' then begin
                        TbPurchaseLine."Direct Unit Cost" := 0;
                        TbPurchaseLine.Amount := 0;
                        TbPurchaseLine."Amount Including VAT" := 0;
                        TbPurchaseLine."Line Amount" := 0;
                    end;
                if category <> '' then
                    TbPurchaseLine."Request Category" := CopyStr(category, 1, MaxStrLen(TbPurchaseLine."Request Category"));
                    TbPurchaseLine."Portal Category" := CopyStr(category, 1, MaxStrLen(TbPurchaseLine."Portal Category"));
                if requiredDate <> 0D then
                    TbPurchaseLine."Expected Receipt Date" := requiredDate;
                if preferredBrandModel <> '' then begin
                    TbPurchaseLine."Preferred Brand Model" := preferredBrandModel;
                    TbPurchaseLine."RFQ Remarks" := CopyStr(preferredBrandModel, 1, MaxStrLen(TbPurchaseLine."RFQ Remarks"));
                end;
                if suggestedSupplier <> '' then
                    TbPurchaseLine."Suggested Supplier" := suggestedSupplier;
                TbPurchaseLine."Extended Description" := CopyStr(remarks, 1, MaxStrLen(TbPurchaseLine."Extended Description"));
                TbPurchaseLine.Description := CopyStr(effectiveDescription, 1, MaxStrLen(TbPurchaseLine.Description));
                TbPurchaseLine."Portal Line Description" := CopyStr(reasonForRequest, 1, MaxStrLen(TbPurchaseLine."Portal Line Description"));
                TbPurchaseLine."Portal Estimated Unit Price" := estimatedUnitPrice;
                TbPurchaseLine."Portal Remarks" := CopyStr(remarks, 1, MaxStrLen(TbPurchaseLine."Portal Remarks"));
                TbPurchaseLine."Portal Line Type" := type;
                if itemNo <> '' then
                    TbPurchaseLine."Portal Item Code" := CopyStr(itemNo, 1, MaxStrLen(TbPurchaseLine."Portal Item Code"))
                else
                    if resolvedNo <> '' then
                        TbPurchaseLine."Portal Item Code" := CopyStr(resolvedNo, 1, MaxStrLen(TbPurchaseLine."Portal Item Code"))
                    else
                        Clear(TbPurchaseLine."Portal Item Code");
                if unitOfMeasure <> '' then begin
                    TbPurchaseLine."Unit of Measure Code" := unitOfMeasure;
                    TbPurchaseLine."Portal Unit of Measure" := CopyStr(unitOfMeasure, 1, MaxStrLen(TbPurchaseLine."Portal Unit of Measure"));
                end;
                TbPurchaseLine.Validate(Quantity);
                // Validate(Quantity) can clear Description / portal text on Comment lines â€”
                // re-stamp the same way the create path does after Insert.
                TbPurchaseLine.Description := CopyStr(effectiveDescription, 1, MaxStrLen(TbPurchaseLine.Description));
                TbPurchaseLine."Portal Line Description" := CopyStr(reasonForRequest, 1, MaxStrLen(TbPurchaseLine."Portal Line Description"));
                TbPurchaseLine."Portal Estimated Unit Price" := estimatedUnitPrice;
                TbPurchaseLine."Portal Remarks" := CopyStr(remarks, 1, MaxStrLen(TbPurchaseLine."Portal Remarks"));
                if effectiveSpecification <> '' then
                    TbPurchaseLine."Request Summary" := CopyStr(effectiveSpecification, 1, MaxStrLen(TbPurchaseLine."Request Summary"));
                TbPurchaseLine."Preferred Brand Model" := preferredBrandModel;
                if preferredBrandModel <> '' then
                    TbPurchaseLine."RFQ Remarks" := CopyStr(preferredBrandModel, 1, MaxStrLen(TbPurchaseLine."RFQ Remarks"));
                TbPurchaseLine."Suggested Supplier" := suggestedSupplier;
                TbPurchaseLine."Extended Description" := CopyStr(remarks, 1, MaxStrLen(TbPurchaseLine."Extended Description"));
                if category <> '' then
                    TbPurchaseLine."Request Category" := CopyStr(category, 1, MaxStrLen(TbPurchaseLine."Request Category"));
                    TbPurchaseLine."Portal Category" := CopyStr(category, 1, MaxStrLen(TbPurchaseLine."Portal Category"));
                if requiredDate <> 0D then
                    TbPurchaseLine."Expected Receipt Date" := requiredDate;
                TbPurchaseLine."Portal Line Type" := type;
                if itemNo <> '' then
                    TbPurchaseLine."Portal Item Code" := CopyStr(itemNo, 1, MaxStrLen(TbPurchaseLine."Portal Item Code"))
                else
                    if resolvedNo <> '' then
                        TbPurchaseLine."Portal Item Code" := CopyStr(resolvedNo, 1, MaxStrLen(TbPurchaseLine."Portal Item Code"))
                    else
                        Clear(TbPurchaseLine."Portal Item Code");
                if unitOfMeasure <> '' then begin
                    TbPurchaseLine."Unit of Measure Code" := unitOfMeasure;
                    TbPurchaseLine."Portal Unit of Measure" := CopyStr(unitOfMeasure, 1, MaxStrLen(TbPurchaseLine."Portal Unit of Measure"));
                end;
                if (resolvedNo <> '') and (estimatedUnitPrice > 0) then begin
                    TbPurchaseLine."Direct Unit Cost" := estimatedUnitPrice;
                    TbPurchaseLine.Validate("Direct Unit Cost");
                end else
                    if resolvedNo = '' then begin
                        TbPurchaseLine."Direct Unit Cost" := 0;
                        TbPurchaseLine.Amount := 0;
                        TbPurchaseLine."Amount Including VAT" := 0;
                        TbPurchaseLine."Line Amount" := 0;
                    end;
                TbPurchaseLine.Modify(true);
                return_value := true;
            end else begin
                Error('Requisition line is no longer editable or it does not exist.');
            end;
        end;
    end;

    procedure DeletePurchaseReqLine(lineNo: Integer; requisitionNo: Code[100]) return_value: Boolean
    begin
        return_value := false;
        TbPurchaseLine.Reset;
        TbPurchaseLine.SetRange("Document No.", requisitionNo);
        TbPurchaseLine.SetRange("Line No.", lineNo);
        if TbPurchaseLine.FindFirst() then begin
            TbPurchaseLine.Delete;
            return_value := true;
        end else begin
            Error('Requisition line cannot be deleted or was not found');
        end;
    end;

    procedure CancelPurchaseRequisition(employeeNo: Code[100]; requisitionNo: Code[100]; tableID: Integer) return_value: Boolean
    var
        blnparam: Boolean;
    begin
        return_value := false;
        TbPurchaseHeader.Reset;
        TbPurchaseHeader.SetRange("No.", requisitionNo);
        if TbPurchaseHeader.FindFirst() then begin
            // Purchase requisitions use Felix's custom requisition workflow event,
            // not the standard purchase-document approval event.
            VarVariant := TbPurchaseHeader;
            CuCustomApprovals.OnCancelDocApprovalRequest(VarVariant);
            return_value := true;
        end else begin
            Error('Requisition cannot be cancelled or was not found');
        end;
    end;

    local procedure NormalizePurchaseReqCommentLines(reqNo: Code[50])
    var
        PurchaseLine: Record "Purchase Line";
        PurchaseHeader: Record "Purchase Header";
        EstimateNote: Text[250];
    begin
        // Free-text Comment lines with Direct Unit Cost trip BC Tax Amount Line
        // Get during OnSendDocForApproval. Zero amounts; keep estimate in text.
        if not PurchaseHeader.Get(PurchaseHeader."Document Type"::Quote, reqNo) then
            exit;
        PurchaseLine.Reset();
        PurchaseLine.SetRange("Document Type", PurchaseHeader."Document Type");
        PurchaseLine.SetRange("Document No.", reqNo);
        PurchaseLine.SetRange(Type, PurchaseLine.Type::" ");
        if PurchaseLine.FindSet(true) then
            repeat
                if PurchaseLine."Direct Unit Cost" <> 0 then begin
                    EstimateNote :=
                        CopyStr(
                            StrSubstNo('Est. unit %1. %2', PurchaseLine."Direct Unit Cost", PurchaseLine."Extended Description"),
                            1,
                            MaxStrLen(PurchaseLine."Extended Description"));
                    PurchaseLine."Extended Description" := EstimateNote;
                    PurchaseLine."Direct Unit Cost" := 0;
                    PurchaseLine."Unit Cost (LCY)" := 0;
                    PurchaseLine.Amount := 0;
                    PurchaseLine."Amount Including VAT" := 0;
                    PurchaseLine."Line Amount" := 0;
                    PurchaseLine."VAT Base Amount" := 0;
                    PurchaseLine."VAT %" := 0;
                    Clear(PurchaseLine."Tax Area Code");
                    Clear(PurchaseLine."Tax Group Code");
                    PurchaseLine.Modify(true);
                end;
            until PurchaseLine.Next() = 0;
    end;

    procedure RequestPurchaseReqApproval(employeeNo: Code[100]; reqNo: Code[50]; tableID: Integer) return_value: Boolean
    var
        PurchaseAfterApproval: Record "Purchase Header";
        PurchaseRecRef: RecordRef;
        RecordIdToApprove: RecordId;
        HasApprovalEntry: Boolean;
        PurchaseDocumentType: Enum "Purchase Document Type";
        RequesterUserID: Code[50];
    begin
        return_value := false;
        if not IsPurchaseReqLinesExists(reqNo) then
            Error('You must add purchase requisition lines before sending the requisition for approval.');
        ValidatePurchaseReqLinesForApproval(reqNo);
        NormalizePurchaseReqCommentLines(reqNo);
        TbPurchaseHeader.Reset;
        TbPurchaseHeader.SetRange("Document Type", TbPurchaseHeader."Document Type"::Quote);
        TbPurchaseHeader.SetRange("No.", reqNo);
        if TbPurchaseHeader.FindFirst() then begin
            PurchaseDocumentType := TbPurchaseHeader."Document Type";

            // Repair old portal drafts whose assigned user is blank or the SOAP
            // service account, using the employee's User Setup mapping.
            // Do not overwrite store-officer ownership on store-originated LPRs:
            // Employee No. drives the approval chain; Assigned User ID stays the portal actor.
            if employeeNo <> '' then begin
                TbUserSetup.Reset();
                TbUserSetup.SetRange("Employee No.", employeeNo);
                if TbUserSetup.FindFirst() then begin
                    RequesterUserID := TbUserSetup."User ID";
                    if (RequesterUserID <> '') and
                       ((TbPurchaseHeader."Assigned User ID" = '') or
                        (TbPurchaseHeader."Assigned User ID" = 'ADMIN')) then begin
                        TbPurchaseHeader.Validate("Assigned User ID", RequesterUserID);
                        TbPurchaseHeader.Modify(true);
                        Commit();
                    end;
                end;
            end;

            if TbPurchaseHeader.Justification = '' then
                Error('Purpose / Justification is required.');
            if TbPurchaseHeader."Requested Receipt Date" = 0D then
                Error('Required Date is required.');
            if (TbPurchaseHeader."Budget Type" = TbPurchaseHeader."Budget Type"::Project) and
               (TbPurchaseHeader."Project Code" = '')
            then
                Error('Project Name / Project Code is required when Budget Type is Project.');
            if TbPurchaseHeader.Department = '' then
                Error('Department is required.');
            if TbPurchaseHeader."Shortcut Dimension 1 Code" = '' then
                Error('Division (Shortcut Dimension 1) is required. Refresh the employee card dimensions before approval.');
            if TbPurchaseHeader."Shortcut Dimension 2 Code" = '' then
                Error('Department (Shortcut Dimension 2) is required. Refresh the employee card dimensions before approval.');
            if TbPurchaseHeader.Department <> TbPurchaseHeader."Shortcut Dimension 2 Code" then
                Error(
                    'Department %1 does not match Shortcut Dimension 2 %2. Refresh the employee card dimensions before approval.',
                    TbPurchaseHeader.Department,
                    TbPurchaseHeader."Shortcut Dimension 2 Code");
            if RequesterUserID = '' then
                RequesterUserID := TbPurchaseHeader."Assigned User ID";
            VarVariant := TbPurchaseHeader;
            if not CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then
                Error('Business Central approval workflow is not configured for purchase requisition %1.', reqNo);

            CuCustomApprovals.OnSendDocForApproval(VarVariant);
            Commit();

            if not PurchaseAfterApproval.Get(PurchaseDocumentType, reqNo) then
                Error('Purchase requisition %1 was not found after requesting approval.', reqNo);

            PurchaseRecRef.GetTable(PurchaseAfterApproval);
            RecordIdToApprove := PurchaseRecRef.RecordId;
            FnUpdateApprovalEntries(reqNo, RequesterUserID, RecordIdToApprove);
            Commit();
            TbApprovalEntry.Reset();
            TbApprovalEntry.SetRange("Record ID to Approve", RecordIdToApprove);
            TbApprovalEntry.SetRange("Table ID", Database::"Purchase Header");
            TbApprovalEntry.SetFilter(Status, '%1|%2', TbApprovalEntry.Status::Open, TbApprovalEntry.Status::Created);
            HasApprovalEntry := not TbApprovalEntry.IsEmpty;

            if PurchaseAfterApproval.Get(PurchaseDocumentType, reqNo) then
                return_value := (PurchaseAfterApproval.Status = PurchaseAfterApproval.Status::"Pending Approval") and HasApprovalEntry;

            if not return_value then
                Error(
                    'Business Central did not fully start the workflow for purchase requisition %1. Configure the Purchase Requisition workflow to set Pending Approval and create the required approval entries/approvers.',
                    reqNo);
        end else begin
            Error('Requisition is no longer editable or it does not exist.');
        end;
    end;

    local procedure ValidatePurchaseReqLinesForApproval(reqNo: Code[50])
    var
        PurchaseLine: Record "Purchase Line";
    begin
        PurchaseLine.Reset();
        PurchaseLine.SetRange("Document Type", PurchaseLine."Document Type"::Quote);
        PurchaseLine.SetRange("Document No.", reqNo);
        if not PurchaseLine.FindSet() then
            Error('You must add purchase requisition lines before sending the requisition for approval.');

        repeat
            if PurchaseLine.Quantity <= 0 then
                Error('Purchase line %1 must have a quantity greater than zero.', PurchaseLine."Line No.");
            if DelChr(PurchaseLine.Description, '=', ' ') = '' then
                Error('Item / service name is required on purchase line %1.', PurchaseLine."Line No.");
            if DelChr(PurchaseLine."Portal Line Description", '=', ' ') = '' then
                Error('Description is required on purchase line %1.', PurchaseLine."Line No.");
            if DelChr(PurchaseLine."Request Summary", '=', ' ') = '' then
                Error('Specification is required on purchase line %1.', PurchaseLine."Line No.");
            if (PurchaseLine."Unit of Measure Code" = '') and (PurchaseLine."Portal Unit of Measure" = '') then
                Error('Unit of Measure is required on purchase line %1.', PurchaseLine."Line No.");
            if (DelChr(PurchaseLine."Request Category", '=', ' ') = '') and
               (DelChr(PurchaseLine."Portal Category", '=', ' ') = '')
            then
                Error('Category is required on purchase line %1.', PurchaseLine."Line No.");
        until PurchaseLine.Next() = 0;
    end;

    procedure IsPurchaseReqLinesExists(reqNo: Code[100]) hasLines: Boolean
    begin
        hasLines := false;
        TbPurchaseLine.Reset;
        TbPurchaseLine.SetRange(TbPurchaseLine."Document Type", TbPurchaseLine."Document Type"::Quote);
        TbPurchaseLine.SetRange(TbPurchaseLine."Document No.", reqNo);
        if TbPurchaseLine.FindFirst() then begin
            hasLines := true;
        end;
    end;

    procedure TransportRequisition(employeeNo: Code[100]; purpose: Text[250]; responsibilityCenter: Code[100]; "action": Text; reqNo: Code[50]; destination: Text; commenceFrom: Text[200]; dateOfTrip: Date; noOfDays: Integer; noOfPassengers: Integer; requestType: Integer; travelType: Integer; noSeries: Code[50]) return_value: Boolean
    var
        supervisorId: Text;
        FLTTransportRequisition: Record "FLT-Transport Requisition";
    begin
        return_value := FALSE;
        FLTTransportRequisition.RESET;
        IF action = 'create' THEN BEGIN
            FLTTransportRequisition.INIT;
            NextNo := CuNoSeriesMgt.GetNextNo(noSeries, 0D, TRUE);
            TbEmployee.RESET;
            TbEmployee.SETRANGE(TbEmployee."No.", employeeNo);

            IF TbEmployee.FINDFIRST THEN BEGIN
                FLTTransportRequisition."Requested By" := TbEmployee."User ID";
                FLTTransportRequisition.Department := TbEmployee."Department Code";
                FLTTransportRequisition.Name := TbEmployee."Full Name";
                TbUserSetup.RESET;
                TbUserSetup.SETRANGE(TbUserSetup."User ID", TbEmployee."User ID");
                IF TbUserSetup.FINDFIRST THEN BEGIN
                    supervisorId := TbUserSetup."Approver ID";
                END;
            END;
            FLTTransportRequisition."Transport Requisition No" := NextNo;
            FLTTransportRequisition.Commencement := commenceFrom;
            FLTTransportRequisition.Destination := destination;
            FLTTransportRequisition."Date of Request" := TODAY;
            FLTTransportRequisition."Time Requested" := TIME;
            FLTTransportRequisition."Date of Trip" := dateOfTrip;
            FLTTransportRequisition."Purpose of Trip" := purpose;
            FLTTransportRequisition."No. Series" := noSeries;
            FLTTransportRequisition."Responsibility Center" := responsibilityCenter;
            FLTTransportRequisition."No of Days Requested" := noOfDays;
            FLTTransportRequisition."No Of Passangers" := noOfPassengers;
            FLTTransportRequisition."Vehicle Type" := requestType;
            FLTTransportRequisition.INSERT;
            return_value := TRUE;
        END ELSE BEGIN
            FLTTransportRequisition.RESET;
            FLTTransportRequisition.SETRANGE("Transport Requisition No", reqNo);
            FLTTransportRequisition.SETRANGE(Status, FLTTransportRequisition.Status::Open);
            IF FLTTransportRequisition.FINDFIRST() THEN BEGIN
                FLTTransportRequisition.Commencement := commenceFrom;
                FLTTransportRequisition.Destination := destination;
                FLTTransportRequisition."Date of Request" := TODAY;
                FLTTransportRequisition."Time Requested" := TIME;
                FLTTransportRequisition."Date of Trip" := dateOfTrip;
                FLTTransportRequisition."Vehicle Type" := requestType;
                FLTTransportRequisition."Purpose of Trip" := purpose;
                FLTTransportRequisition."No. Series" := noSeries;
                FLTTransportRequisition."Responsibility Center" := responsibilityCenter;
                FLTTransportRequisition."No of Days Requested" := noOfDays;
                FLTTransportRequisition."No Of Passangers" := noOfPassengers;
                FLTTransportRequisition.MODIFY();
                return_value := TRUE;
            END ELSE BEGIN
                ERROR('Requisition is no longer editable or it does not exist.');
            END;
        END;

    end;

    procedure TransportRequisitionPassenger(myAction: Text; recId: Text; transportNo: Code[30]; passengerType: Text; employeeNo: Code[30]; externalPassName: Text; externalPassOrganization: Text) return_value: Boolean
    var
        FLTExternalPassengers: Record "FLT-External Passengers";
        FLTTravelRequisitionStaff: Record "FLT-Travel Requisition Staff";
    begin
        case myAction of
            'create':
                begin
                    if passengerType = 'Staff' then begin
                        // Save Employee Passenger
                        FLTTravelRequisitionStaff.Init();
                        FLTTravelRequisitionStaff.No := employeeNo;
                        FLTTravelRequisitionStaff.Validate(No);
                        FLTTravelRequisitionStaff."Req No" := transportNo;
                        if FLTTravelRequisitionStaff.insert(true) then
                            return_value := true;
                    end else begin
                        // Save External Passenger
                        FLTExternalPassengers.Init();
                        FLTExternalPassengers."Transport No." := transportNo;
                        FLTExternalPassengers."Passenger Names" := externalPassName;
                        FLTExternalPassengers."Passenger Organization" := ExternalPassOrganization;
                        if FLTExternalPassengers.Insert(true) then
                            return_value := true;
                    end;
                end;
            'delete':
                begin
                    if passengerType = 'Staff' then begin
                        // delete from Employee Staff pass
                        FLTTravelRequisitionStaff.Reset();
                        FLTTravelRequisitionStaff.SetRange(SystemId, recId);
                        if FLTTravelRequisitionStaff.FindFirst() then begin
                            FLTTravelRequisitionStaff.Delete();
                            return_value := true;
                        end;
                    end else begin
                        // delete from Externall  pass
                        FLTExternalPassengers.Reset();
                        FLTExternalPassengers.SetRange(SystemId, recId);
                        if FLTExternalPassengers.FindFirst() then begin
                            FLTExternalPassengers.Delete();
                            return_value := true;
                        end;
                    end;
                end;

        end;
    end;

    procedure CancelTransportRequisition(employeeNo: Code[100]; requisitionNo: Code[100]; tableID: Integer) return_value: Boolean
    var
        blnparam: Boolean;
    begin
        return_value := FALSE;
        TbTransportRequisition.RESET;
        TbTransportRequisition.SETRANGE("Transport Requisition No", requisitionNo);
        //TbTransportRequisition.SETRANGE("Requested By",employeeNo);
        IF TbTransportRequisition.FINDFIRST() THEN BEGIN
            VarVariant := TbTransportRequisition;
            IF CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) THEN BEGIN
                CuCustomApprovals.OnCancelDocApprovalRequest(VarVariant);
                return_value := TRUE;
            END;
        END ELSE BEGIN
            ERROR('Requisition cannot be cancelled or was not found');
        END;

    end;

    procedure RequestTransportReqApproval(employeeNo: Code[100]; reqNo: Code[50]; tableID: Integer) return_value: Boolean
    begin
        return_value := FALSE;
        TbTransportRequisition.RESET;
        TbTransportRequisition.SETRANGE("Transport Requisition No", reqNo);
        IF TbTransportRequisition.FINDFIRST() THEN BEGIN

            VarVariant := TbTransportRequisition;
            if CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then begin
                CuCustomApprovals.OnSendDocForApproval(VarVariant);
                return_value := TRUE;
            end;
        END ELSE BEGIN
            ERROR('Requisition is no longer editable or it does not exist.');
        END;

    end;

    local procedure BindPortalAttachmentSource(docNo: Code[100]; tableID: Integer; var FromRecRef: RecordRef): Boolean
    var
        HrPolicyDocument: Record "Hr Document Downloads";
        ProfileChangeRequest: Record "ABH Profile Change Request";
    begin
        case tableID of
            50885:
                begin
                    TbStaffClaimHeader.Reset;
                    TbStaffClaimHeader.SetRange("No.", docNo);
                    if not TbStaffClaimHeader.FindFirst() then
                        exit(false);
                    FromRecRef.GetTable(TbStaffClaimHeader);
                    exit(true);
                end;
            50532:
                begin
                    HRLeaveApplication.Reset;
                    HRLeaveApplication.SetRange("Application Code", docNo);
                    if not HRLeaveApplication.FindFirst() then
                        exit(false);
                    FromRecRef.GetTable(HRLeaveApplication);
                    exit(true);
                end;
            50891:
                begin
                    TbImprestRequisitionHeader.Reset;
                    TbImprestRequisitionHeader.SetRange("No.", docNo);
                    if not TbImprestRequisitionHeader.FindFirst() then
                        exit(false);
                    FromRecRef.GetTable(TbImprestRequisitionHeader);
                    exit(true);
                end;
            50884:
                begin
                    TbImprestSurrenderHeader.Reset;
                    TbImprestSurrenderHeader.SetRange(No, docNo);
                    if not TbImprestSurrenderHeader.FindFirst() then
                        exit(false);
                    FromRecRef.GetTable(TbImprestSurrenderHeader);
                    exit(true);
                end;
            50887:
                begin
                    PettyCashHeaderTbl.Reset;
                    PettyCashHeaderTbl.SetRange("No.", docNo);
                    if not PettyCashHeaderTbl.FindFirst() then
                        exit(false);
                    FromRecRef.GetTable(PettyCashHeaderTbl);
                    exit(true);
                end;
            50575:
                begin
                    TbStoreRequisition.Reset;
                    TbStoreRequisition.SetRange("No.", docNo);
                    if not TbStoreRequisition.FindFirst() then
                        exit(false);
                    FromRecRef.GetTable(TbStoreRequisition);
                    exit(true);
                end;
            38, 52121800:
                begin
                    TbPurchaseHeader.Reset;
                    TbPurchaseHeader.SetRange("No.", docNo);
                    TbPurchaseHeader.SetRange("Document Type", TbPurchaseHeader."Document Type"::Quote);
                    if not TbPurchaseHeader.FindFirst() then begin
                        TbPurchaseHeader.Reset;
                        TbPurchaseHeader.SetRange("No.", docNo);
                        if not TbPurchaseHeader.FindFirst() then
                            exit(false);
                    end;
                    FromRecRef.GetTable(TbPurchaseHeader);
                    exit(true);
                end;
            Database::"Hr Document Downloads":
                begin
                    HrPolicyDocument.Reset();
                    HrPolicyDocument.SetRange("Document No", docNo);
                    if not HrPolicyDocument.FindFirst() then
                        exit(false);
                    FromRecRef.GetTable(HrPolicyDocument);
                    exit(true);
                end;
            Database::"ABH Profile Change Request":
                begin
                    // Supporting documents of an employee's profile changes (1.0.3.609): drafts only.
                    if not ProfileChangeRequest.Get(docNo) then
                        exit(false);
                    if ProfileChangeRequest.Status <> ProfileChangeRequest.Status::Open then
                        exit(false);
                    FromRecRef.GetTable(ProfileChangeRequest);
                    exit(true);
                end;
            Database::"ABH FP Request":
                exit(BindForeignProcAttachment(docNo, FromRecRef));
        end;
        exit(false);
    end;

    procedure UploadDocumentAttachment(docNo: Code[100]; docNo2: Code[100]; fileName: Text[250]; file: BigText; tableID: Integer; description: Text[250]) return_value: Boolean
    var
        FromRecRef: RecordRef;
        CuFileManagement: Codeunit "File Management";
        Bytes: dotnet Array;
        Convert: dotnet Convert;
        MemoryStream: dotnet MemoryStream;
    begin
        return_value := false;
        if fileName = '' then
            Error('File name cannot be blank');
        if not BindPortalAttachmentSource(docNo, tableID, FromRecRef) then
            Error('Related table or record for attached file was not found');

        Clear(TbDocumentAttachment);
        TbDocumentAttachment.Init();
        TbDocumentAttachment.Validate("File Extension", CuFileManagement.GetExtension(fileName));
        TbDocumentAttachment.Validate("File Name", CopyStr(CuFileManagement.GetFileNameWithoutExtension(fileName), 1, MaxStrLen(fileName)));
        TbDocumentAttachment.Validate("Table ID", FromRecRef.Number);
        TbDocumentAttachment.Validate("No.", docNo);
        if description <> '' then
            TbDocumentAttachment."Document Description" := CopyStr(description, 1, MaxStrLen(TbDocumentAttachment."Document Description"));
        if FromRecRef.Number = Database::"Purchase Header" then
            TbDocumentAttachment."Document Type" := TbPurchaseHeader."Document Type";
        Bytes := Convert.FromBase64String(file);
        MemoryStream := MemoryStream.MemoryStream(Bytes);
        TbDocumentAttachment."Document Reference ID".ImportStream(MemoryStream, '', fileName);
        TbDocumentAttachment.Insert(true);
        return_value := true;
        if CuFileManagement.DeleteServerFile(fileName) then;
    end;

    procedure DeleteDocumentAttachment(docNo: Code[100]; docID: Integer) return_value: Boolean
    var
        FromRecRef: RecordRef;
        CuFileManagement: Codeunit "File Management";
        Bytes: dotnet Array;
        Convert: dotnet Convert;
        MemoryStream: dotnet MemoryStream;
        Ostream: OutStream;
        isTableFound: Boolean;
        RecordRef1: RecordRef;
        RecordRef2: RecordRef;
        RecordID: RecordID;
        FieldRef: FieldRef;
    begin
        return_value := false;
        TbDocumentAttachment.Reset();
        // TbDocumentAttachment.SetRange("Table ID", tableID);
        TbDocumentAttachment.SetRange("No.", docNo);
        TbDocumentAttachment.SetRange(ID, docID);
        if TbDocumentAttachment.FindFirst() then begin
            if TbDocumentAttachment."Document Reference ID".Hasvalue then begin
                Clear(TbDocumentAttachment."Document Reference ID");
                TbDocumentAttachment.Modify(true);
            end;
            TbDocumentAttachment.Delete(true);
            return_value := true;
        end;
    end;

    procedure CreateHrPolicyDocument(description: Text[150]; category: Text[50]; publish: Boolean; fileName: Text[250]; file: BigText) return_value: Text[30]
    var
        HrPolicyDocument: Record "Hr Document Downloads";
    begin
        if description = '' then
            Error('Document title cannot be blank.');
        if fileName = '' then
            Error('Document file name cannot be blank.');

        HrPolicyDocument.Init();
        case LowerCase(category) of
            'contract':
                HrPolicyDocument."Document Category" := HrPolicyDocument."Document Category"::Contract;
            'pin':
                HrPolicyDocument."Document Category" := HrPolicyDocument."Document Category"::PIN;
            'exit form':
                HrPolicyDocument."Document Category" := HrPolicyDocument."Document Category"::"Exit Form";
            'form', 'hr form':
                HrPolicyDocument."Document Category" := HrPolicyDocument."Document Category"::"HR Form";
            else
                HrPolicyDocument."Document Category" := HrPolicyDocument."Document Category"::"Policy Document";
        end;
        HrPolicyDocument."Document Description" := description;
        HrPolicyDocument.Publish := publish;
        HrPolicyDocument.Insert(true);

        if not UploadDocumentAttachment(
            HrPolicyDocument."Document No",
            HrPolicyDocument."Document No",
            fileName,
            file,
            Database::"Hr Document Downloads",
            description)
        then
            Error('The HR document attachment could not be stored.');

        return_value := HrPolicyDocument."Document No";
    end;

    /// <summary>
    /// 1.0.3.689 (ESSP tracker 6 Dec 2026): HR Policies & Forms - add one more file (e.g. the Amharic version, an
    /// annex or a fillable form) to an existing HR document. Returns the attachment ID (for DeleteDocumentAttachment).
    /// </summary>
    procedure AddHrPolicyDocumentFile(docNo: Code[30]; fileName: Text[250]; file: BigText; description: Text[250]) return_value: Integer
    var
        HrPolicyDocument: Record "Hr Document Downloads";
        PolicyAttachment: Record "Document Attachment";
    begin
        if not HrPolicyDocument.Get(docNo) then
            Error('HR document %1 was not found.', docNo);
        if fileName = '' then
            Error('Document file name cannot be blank.');
        if description = '' then
            description := HrPolicyDocument."Document Description";

        if not UploadDocumentAttachment(docNo, docNo, fileName, file, Database::"Hr Document Downloads", description) then
            Error('The HR document attachment could not be stored.');

        PolicyAttachment.SetRange("Table ID", Database::"Hr Document Downloads");
        PolicyAttachment.SetRange("No.", docNo);
        if PolicyAttachment.FindLast() then
            return_value := PolicyAttachment.ID;
    end;

    /// <summary>1.0.3.689: change the title, category or publish flag of an HR document (files unchanged).</summary>
    procedure UpdateHrPolicyDocument(docNo: Code[30]; description: Text[150]; category: Text[50]; publish: Boolean) return_value: Boolean
    var
        HrPolicyDocument: Record "Hr Document Downloads";
    begin
        if not HrPolicyDocument.Get(docNo) then
            Error('HR document %1 was not found.', docNo);
        if description <> '' then
            HrPolicyDocument."Document Description" := description;
        case LowerCase(category) of
            '':
                ;
            'contract':
                HrPolicyDocument."Document Category" := HrPolicyDocument."Document Category"::Contract;
            'pin':
                HrPolicyDocument."Document Category" := HrPolicyDocument."Document Category"::PIN;
            'exit form':
                HrPolicyDocument."Document Category" := HrPolicyDocument."Document Category"::"Exit Form";
            'form', 'hr form':
                HrPolicyDocument."Document Category" := HrPolicyDocument."Document Category"::"HR Form";
            else
                HrPolicyDocument."Document Category" := HrPolicyDocument."Document Category"::"Policy Document";
        end;
        HrPolicyDocument.Publish := publish;
        HrPolicyDocument.Modify(true);
        return_value := true;
    end;

    procedure DeleteHrPolicyDocument(docNo: Code[30]) return_value: Boolean
    var
        HrPolicyDocument: Record "Hr Document Downloads";
        PolicyAttachment: Record "Document Attachment";
    begin
        return_value := false;
        if not HrPolicyDocument.Get(docNo) then
            exit(false);

        PolicyAttachment.Reset();
        PolicyAttachment.SetRange("Table ID", Database::"Hr Document Downloads");
        PolicyAttachment.SetRange("No.", docNo);
        if not PolicyAttachment.IsEmpty() then
            PolicyAttachment.DeleteAll(true);

        HrPolicyDocument.Delete(true);
        return_value := true;
    end;

    procedure GetStaffName(staffNo: Code[100]) name: Text[250]
    begin
        TbEmployee.Reset;
        TbEmployee.SetRange(TbEmployee."No.", staffNo);

        if TbEmployee.FindFirst then begin
            name := TbEmployee."First Name" + ' ' + TbEmployee."Middle Name" + ' ' + TbEmployee."Last Name";
        end;
    end;

    procedure UpdatePassword(staffNo: Code[50]; password: Text[200]) inserted: Boolean
    begin
        inserted := false;
        TbEmployee.Reset;
        TbEmployee.SetRange(TbEmployee."No.", staffNo);
        if TbEmployee.FindFirst then begin
            TbEmployee."Portal Password" := password;
            // Clear the temporary default password once the user sets their own hash so inactive users cannot bypass Status checks.
            TbEmployee.Password := '';
            TbEmployee."Token Expired?" := true;
            TbEmployee."Changed Password" := true;
            TbEmployee.Modify;
            inserted := true;
        end;
    end;

    procedure UpdatePasswordToken(password_token: Code[20]; staffNo: Code[50]) updated: Boolean
    begin
        updated := false;
        TbEmployee.Reset;
        TbEmployee.SetRange("No.", staffNo);
        if TbEmployee.FindFirst then begin
            TbEmployee."Reset Token" := password_token;
            TbEmployee."Token Expired?" := false;
            TbEmployee.Modify;
            updated := true;
        end;
    end;

    procedure SendEmail(receiver: Text[250]; subject: Text[250]; message: Text) returnValue: Boolean
    var
        EmailAccount: Record "Email Account" temporary;
        EmailScenario: Codeunit "Email Scenario";
        CuEmailMessage: Codeunit "Email Message";
        CuEmail: Codeunit Email;
        HRSetup: Record "HR Setup";
        EmailRecipients: List of [Text];
    begin
        returnValue := false;
        if receiver = '' then
            exit(false);
        if not HRSetup.Get() then
            Error('HR Setup is missing, so the password reset email cannot be sent.');
        if not HRSetup."Enable Emails" then
            Error('Email is switched off. In Business Central, open HR Setup and turn on Enable Emails.');
        if not EmailScenario.GetDefaultEmailAccount(EmailAccount) then
            Error('No default email account is set up in Business Central. Set one under Email Accounts, then try again.');

        EmailRecipients := receiver.Split(';');
        CuEmailMessage.Create(EmailRecipients, subject, message, true);
        // Enqueue only inserts an Email Outbox row and returns true. The Email
        // Dispatcher job on this server is not running, so the portal reported
        // "email sent" and the message never left Business Central. Send on the
        // default account so SMTP finishes before this web-service call returns.
        if not CuEmail.Send(CuEmailMessage, EmailAccount."Account Id", EmailAccount.Connector) then
            Error('The default email account did not send the message. In Business Central, open Email Outbox and the default email account, then try again.');
        returnValue := true;
    end;

    procedure RequestDocumentApproval(docNo: Code[100]; docNoFieldId: Integer; tableID: Integer) return_value: Boolean
    var
        FromRecRef: RecordRef;
        RecordRef1: RecordRef;
        RecordRef2: RecordRef;
        RecordID: RecordID;
        FieldRef: FieldRef;
    begin
        return_value := false;
        /*RecordRef1.OPEN(tableID);
        FieldRef := RecordRef1.FIELD(docNoFieldId);
        FieldRef.VALUE := docNo;
        IF RecordRef1.FIND('=') THEN BEGIN
          RecordRef2:=RecordRef1;
          VarVariant := RecordRef2;
          IF CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) THEN
              CuCustomApprovals.OnSendDocForApproval(VarVariant);
        END ELSE BEGIN
          ERROR('Related table or record was not found');
        END;*/

    end;

    procedure GenerateLeaveStatement(employeeNo: Code[100]; filenameFromApp: Text[200]; leaveType: Code[50]) return_value: Text
    var
        HRLeaveAllocation: Record "HR Leave Allocation";
        MyRecordRef: RecordRef;
        TbTempBlob: Codeunit "Temp Blob";
        Base64Convert: Codeunit "Base64 Convert";
        MyOutstream: OutStream;
        MyInstream: InStream;
    begin
        return_value := '';

        HRLeaveAllocation.Reset();
        HRLeaveAllocation.SetRange("No.", employeeNo);
        HRLeaveAllocation.SetRange("Leave Type", leaveType);
        if not HRLeaveAllocation.FindFirst() then
            Error('No data found');

        MyRecordRef.GetTable(HRLeaveAllocation);

        TbTempBlob.CreateOutStream(MyOutstream);
        RpLeaveStatement.SetTableView(HRLeaveAllocation); // Assuming RpLeaveStatement is your report var
        RpLeaveStatement.SaveAs('', ReportFormat::Pdf, MyOutstream, MyRecordRef);

        if not TbTempBlob.HasValue() then
            Error('Failed to generate PDF');

        TbTempBlob.CreateInStream(MyInstream);
        return_value := Base64Convert.ToBase64(MyInstream);
    end;

    procedure ClaimRequisitionHeader(myUserID: Code[30]; "action": Text; reqNo: Code[50]; staffNo: Code[30]; claimDescription: Text; claimDate: Date; department: Code[20]) return_value: Code[50]
    var
        custNo: Code[50];
    begin
        return_value := '';
        TbStaffClaimHeader.Reset;
        if action = 'create' then begin
            TbCashOfficeSetup.Get;
            TbCashOfficeSetup.TestField("Staff Claim No");
            NextNo := CuNoSeriesMgt.GetNextNo(TbCashOfficeSetup."Staff Claim No", 0D, true);
            //
            TbStaffClaimHeader.Init;
            TbStaffClaimHeader."No." := NextNo;
            TbStaffClaimHeader.Cashier := myUserID;
            TbStaffClaimHeader."Employee No" := staffNo;
            TbStaffClaimHeader.Validate("Employee No");
            // Resolve the claim account from the actual employee first. The
            // portal SOAP service user can be different from the requester and
            // must not leave the Customer/Imprest account blank.
            TbStaffClaimHeader."Account No." := GetUserCustomerNo(myUserID, staffNo);
            TbStaffClaimHeader."Account Type" := TbStaffClaimHeader."account type"::Customer;
            TbStaffClaimHeader.Validate("Account No.");
            TbStaffClaimHeader.Purpose := claimDescription;
            if claimDate <> 0D then
                TbStaffClaimHeader."Date" := claimDate;
            //
            TbEmployee.Reset;
            TbEmployee.SetRange("No.", staffNo);
            if TbEmployee.FindFirst then begin
                // TbEmployee.TestField("Global Dimension 1 Code");
                // TbEmployee.TestField("Global Dimension 2 Code");
                // TbEmployee.TestField("Responsibility Center");
                TbStaffClaimHeader."Global Dimension 1 Code" := TbEmployee."Global Dimension 1 Code";
                TbStaffClaimHeader."Shortcut Dimension 2 Code" := TbEmployee."Global Dimension 2 Code";
                TbStaffClaimHeader."Shortcut Dimension 3 Code" := TbEmployee."Global Dimension 3 Code";
                TbStaffClaimHeader."Responsibility Center" := TbEmployee."Responsibility Center";
            end;
            if department <> '' then
                TbStaffClaimHeader."Shortcut Dimension 2 Code" := department;
            TbStaffClaimHeader.Insert(true);
            return_value := NextNo;
        end else begin
            TbStaffClaimHeader.SetRange("No.", reqNo);
            TbStaffClaimHeader.SetRange("Employee No", staffNo);
            TbStaffClaimHeader.SetRange(Status, TbStaffClaimHeader.Status::Pending);
            if TbStaffClaimHeader.FindFirst() then begin
                TbStaffClaimHeader."Employee No" := staffNo;
                TbStaffClaimHeader.Validate("Employee No");
                TbStaffClaimHeader."Account No." := GetUserCustomerNo(myUserID, staffNo);
                TbStaffClaimHeader."Account Type" := TbStaffClaimHeader."account type"::Customer;
                TbStaffClaimHeader.Validate("Account No.");
                TbStaffClaimHeader.Purpose := claimDescription;
                if claimDate <> 0D then
                    TbStaffClaimHeader."Date" := claimDate;
                //
                TbEmployee.Reset;
                TbEmployee.SetRange("No.", staffNo);
                if TbEmployee.FindFirst then begin
                    // TbEmployee.TestField("Global Dimension 1 Code");
                    // TbEmployee.TestField("Global Dimension 2 Code");
                    // TbEmployee.TestField("Responsibility Center");
                    TbStaffClaimHeader."Global Dimension 1 Code" := TbEmployee."Global Dimension 1 Code";
                    TbStaffClaimHeader."Shortcut Dimension 2 Code" := TbEmployee."Global Dimension 2 Code";
                    TbStaffClaimHeader."Responsibility Center" := TbEmployee."Responsibility Center";
                end;
                if department <> '' then
                    TbStaffClaimHeader."Shortcut Dimension 2 Code" := department;
                TbStaffClaimHeader.Modify;
                return_value := reqNo;
            end else begin
                Error('Requisition is no longer editable or it does not exist.');
            end;
        end;
    end;

    procedure FetchMedicalClaimAmount(medicalAmount: Decimal; hospitalCategory: Integer) returnValue: Text
    begin
        // Legacy portal signature (no employee/budget). Policy default 80% of receipt.
        exit(FetchMedicalClaimAmountPolicy('', medicalAmount, hospitalCategory, 1, ''));
    end;

    /// <summary>
    /// ABH Medical Claim & Reimbursement Policy:
    /// company pays min(accepted receipt x refund %, remaining Self/Dependant budget).
    /// patient: 1 = Self, 2 = Dependant (same as ClaimRequisitionLine).
    /// </summary>
    procedure FetchMedicalClaimAmountPolicy(employeeNo: Code[20]; medicalAmount: Decimal; hospitalCategory: Integer; patient: Integer; dependant: Code[100]) returnValue: Text
    var
        MedicalClaimMgt: Codeunit "Medical Claim Management";
        ResponseObj: JsonObject;
        AvailableBalance: Decimal;
    begin
        TbStaffClaimLines.Init();
        TbStaffClaimLines.IsMedicalClaim := true;
        TbStaffClaimLines."Medical Amount" := medicalAmount;
        TbStaffClaimLines."Hospital Category" := hospitalCategory;
        TbStaffClaimLines."Staff No" := employeeNo;

        if patient = 2 then begin
            TbStaffClaimLines.Patient := TbStaffClaimLines.Patient::Dependant;
            TbStaffClaimLines.Dependant := dependant;
        end else
            TbStaffClaimLines.Patient := TbStaffClaimLines.Patient::Self;

        if (employeeNo <> '') and (medicalAmount > 0) then begin
            MedicalClaimMgt.ValidateMedicalAmount(TbStaffClaimLines);
            AvailableBalance := TbStaffClaimLines."Medical Allocation";
        end else begin
            MedicalClaimMgt.CalculateMedicalRefund(TbStaffClaimLines);
            AvailableBalance := 0;
        end;

        TbStaffClaimLines.Amount := TbStaffClaimLines."Amount to refund";

        ResponseObj.Add('Amount', TbStaffClaimLines.Amount);
        ResponseObj.Add('AmountToRefund', TbStaffClaimLines."Amount to refund");
        ResponseObj.Add('MedicalAmount', medicalAmount);
        ResponseObj.Add('AvailableBalance', AvailableBalance);
        ResponseObj.Add('RemainingBalance', TbStaffClaimLines."Medical Claim Bal");
        ResponseObj.Add('EmployeeContribution', Round(medicalAmount - TbStaffClaimLines."Amount to refund", 0.01));

        returnValue := Format(ResponseObj);
    end;

    // UAT 25/07/2026: employeeNo added because the portal has always sent it with the line.

    procedure ClaimRequisitionLine("action": Text; reqNo: Code[50]; lineNo: Integer; claimType: Code[30]; accountNo: Code[30]; amount: Decimal; medicalAmount: Decimal; claimReceiptNo: Code[20]; expenditureDate: Date; expenditureDescription: Text; hospitalCategory: Integer; patient: Integer; relationship: Integer; dependant: Code[100]) return_value: Integer
    begin
        return_value := 0;
        TbStaffClaimHeader.Reset;
        if action = 'create' then begin
            TbStaffClaimLines.Reset();
            TbStaffClaimLines.SetRange(No, reqNo);
            if TbStaffClaimLines.FindLast then
                lineNo := TbStaffClaimLines."Line No." + 1
            else
                lineNo := 1;

            TbStaffClaimLines.Reset;
            TbStaffClaimLines.Init;
            TbStaffClaimLines.No := reqNo;
            TbStaffClaimLines."Line No." := lineNo;
            TbStaffClaimLines."Advance Type" := claimType;
            if TbStaffClaimLines."Advance Type" = 'MEDICAL' then begin
                ApplyMedicalClaimLineDetails(TbStaffClaimLines, reqNo, hospitalCategory, patient, relationship, dependant);
                TbStaffClaimLines.Validate("Hospital Category");
            end;
            TbStaffClaimLines."Account No:" := accountNo;
            TbStaffClaimLines.Validate("Account No:");
            if TbStaffClaimLines."Advance Type" = 'MEDICAL' then begin
                // Policy: Amount to pay = min(receipt x %, remaining budget). Do not trust portal amount.
                TbStaffClaimLines.Validate("Medical Amount", medicalAmount);
                TbStaffClaimLines.Amount := TbStaffClaimLines."Amount to refund";
            end else begin
                TbStaffClaimLines."Medical Amount" := medicalAmount;
                TbStaffClaimLines.Amount := amount;
            end;
            TbStaffClaimLines."Claim Receipt No" := claimReceiptNo;
            TbStaffClaimLines."Expenditure Date" := expenditureDate;
            TbStaffClaimLines.Purpose := expenditureDescription;
            TbStaffClaimLines.Insert(true);
            return_value := lineNo;
        end else begin
            TbStaffClaimLines.SetRange(No, reqNo);
            TbStaffClaimLines.SetRange("Line No.", lineNo);
            if TbStaffClaimLines.FindFirst() then begin
                TbStaffClaimLines."Advance Type" := claimType;
                if TbStaffClaimLines."Advance Type" = 'MEDICAL' then begin
                    ApplyMedicalClaimLineDetails(TbStaffClaimLines, reqNo, hospitalCategory, patient, relationship, dependant);
                    TbStaffClaimLines.Validate("Hospital Category");
                    TbStaffClaimLines.Validate("Medical Amount", medicalAmount);
                    TbStaffClaimLines.Amount := TbStaffClaimLines."Amount to refund";
                end else begin
                    TbStaffClaimLines."Medical Amount" := medicalAmount;
                    TbStaffClaimLines.Amount := amount;
                end;
                TbStaffClaimLines."Account No:" := accountNo;
                TbStaffClaimLines.Validate("Account No:");
                TbStaffClaimLines."Claim Receipt No" := claimReceiptNo;
                TbStaffClaimLines."Expenditure Date" := expenditureDate;
                TbStaffClaimLines.Purpose := expenditureDescription;
                TbStaffClaimLines.Modify;
                return_value := lineNo;
            end else begin
                Error('Requisition line is no longer editable or it does not exist.');
            end;
        end;
    end;

    local procedure ApplyMedicalClaimLineDetails(var ClaimLine: Record "Staff Claim Lines"; ReqNo: Code[50]; HospitalCategory: Integer; Patient: Integer; Relationship: Integer; Dependant: Code[100])
    var
        MedicalClaimMgt: Codeunit "Medical Claim Management";
    begin
        ClaimLine.IsMedicalClaim := true;
        ClaimLine."Hospital Category" := HospitalCategory;
        TbStaffClaimHeader.Reset();
        TbStaffClaimHeader.SetRange("No.", ReqNo);
        if not TbStaffClaimHeader.FindFirst() then
            Error('Medical claim %1 was not found.', ReqNo);
        TbStaffClaimHeader.TestField("Employee No");
        ClaimLine."Staff No" := TbStaffClaimHeader."Employee No";
        MedicalClaimMgt.MarkAsMedicalClaim(ReqNo);

        if Patient = 2 then begin
            ClaimLine.Validate(Patient, ClaimLine.Patient::Dependant);
            if Relationship <> 0 then
                ClaimLine.Validate(Relationship, Relationship);
        end else
            ClaimLine.Validate(Patient, ClaimLine.Patient::Self);

        if Dependant <> '' then
            ClaimLine.Validate(Dependant, Dependant)
        else
            if Patient = 2 then
                ClaimLine.TestField(Dependant);
    end;

    procedure DeleteClaimLine(lineNo: Integer; requisitionNo: Code[100]) return_value: Boolean
    begin
        return_value := false;
        TbStaffClaimLines.Reset;
        TbStaffClaimLines.SetRange(No, requisitionNo);
        TbStaffClaimLines.SetRange("Line No.", lineNo);
        if TbStaffClaimLines.FindFirst() then begin
            TbStaffClaimLines.Delete;
            return_value := true;
        end else begin
            Error('Requisition line cannot be deleted or was not found');
        end;
    end;

    procedure CancelClaimRequisition(employeeNo: Code[100]; requisitionNo: Code[100]; tableID: Integer) return_value: Boolean
    begin
        return_value := false;
        TbStaffClaimHeader.Reset;
        TbStaffClaimHeader.SetRange("No.", requisitionNo);
        TbStaffClaimHeader.SetRange("Employee No", employeeNo);
        TbStaffClaimHeader.SetRange(Status, TbStaffClaimHeader.Status::"Pending Approval");
        if TbStaffClaimHeader.FindFirst() then begin
            VarVariant := TbStaffClaimHeader;
            CuCustomApprovals.OnCancelDocApprovalRequest(VarVariant);
            Commit();
            return_value := true;
        end else begin
            Error('Staff claim approval request cannot be cancelled because the claim was not found or is not pending approval.');
        end;
    end;

    procedure RequestClaimApproval(employeeNo: Code[100]; reqNo: Code[50]) return_value: Boolean
    var
        ClaimAfterApproval: Record "Staff Claims Header";
        MedicalClaimMgt: Codeunit "Medical Claim Management";
        PortalWorkflow: Codeunit "ABH Portal Workflow Approval";
        ClaimRecRef: RecordRef;
        RecordIdToApprove: RecordId;
        WorkflowWasEnabled: Boolean;
        HasApprovalEntry: Boolean;
        FromEntryNo: Integer;
        IsMedicalClaim: Boolean;
    begin
        return_value := false;
        if not IsClaimLinesExists(reqNo) then
            Error('You must add claim lines before sending a claim for approval.');
        if not HasPortalDocumentAttachment(Database::"Staff Claims Header", reqNo) then
            Error('Attach at least one supporting document before requesting approval for a claim.');
        // Medical Claim policy: cap each receipt by the Self / Dependants budget left now.
        MedicalClaimMgt.RevalidateMedicalLines(reqNo);
        IsMedicalClaim := MedicalClaimMgt.ClaimHasMedicalLines(reqNo);
        if IsMedicalClaim then
            MedicalClaimMgt.MarkAsMedicalClaim(reqNo);
        TbStaffClaimHeader.Reset;
        TbStaffClaimHeader.SetRange("No.", reqNo);
        TbStaffClaimHeader.SetRange("Employee No", employeeNo);
        TbStaffClaimHeader.SetRange(Status, TbStaffClaimHeader.Status::Pending);
        if TbStaffClaimHeader.FindFirst() then begin
            VarVariant := TbStaffClaimHeader;

            WorkflowWasEnabled := CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant);
            if not WorkflowWasEnabled then
                if IsMedicalClaim then
                    Error('Business Central approval workflow is not configured for medical claim %1.', reqNo)
                else
                    Error('Business Central approval workflow is not configured for staff claim %1.', reqNo);
            MedicalClaimMgt.TestClaimApproverSetup();

            FromEntryNo := PortalWorkflow.NextEntryNo();
            CuCustomApprovals.OnSendDocForApproval(VarVariant);

            Commit();

            if not ClaimAfterApproval.Get(reqNo) then
                if IsMedicalClaim then
                    Error('Medical claim %1 was not found after requesting approval.', reqNo)
                else
                    Error('Staff claim %1 was not found after requesting approval.', reqNo);

            // Medical Claim (separate from Staff Claim): force HR → Finance.
            if IsMedicalClaim then begin
                MedicalClaimMgt.ApplyMedicalClaimApprovers(ClaimAfterApproval, FromEntryNo);
                Commit();
            end else begin
                // 1.0.3.689 (ESSP tracker 6 Dec 2026): Staff Claim also HR then Finance.
                MedicalClaimMgt.ApplyStaffClaimApprovers(ClaimAfterApproval, FromEntryNo);
                Commit();
            end;

            ClaimRecRef.GetTable(ClaimAfterApproval);
            RecordIdToApprove := ClaimRecRef.RecordId;

            if ClaimAfterApproval.Cashier <> '' then begin
                FnUpdateApprovalEntries(reqNo, ClaimAfterApproval.Cashier, RecordIdToApprove);
                Commit();
            end;

            TbApprovalEntry.Reset;
            TbApprovalEntry.SetRange("Record ID to Approve", RecordIdToApprove);
            TbApprovalEntry.SetRange("Table ID", Database::"Staff Claims Header");
            TbApprovalEntry.SetFilter(Status, '%1|%2', TbApprovalEntry.Status::Open, TbApprovalEntry.Status::Created);
            HasApprovalEntry := not TbApprovalEntry.IsEmpty;

            if (ClaimAfterApproval.Status <> ClaimAfterApproval.Status::"Pending Approval") and HasApprovalEntry then begin
                ClaimAfterApproval.Validate(Status, ClaimAfterApproval.Status::"Pending Approval");
                ClaimAfterApproval.Modify();
                Commit();
            end;

            if ClaimAfterApproval.Get(reqNo) then
                return_value := (ClaimAfterApproval.Status = ClaimAfterApproval.Status::"Pending Approval") and HasApprovalEntry;

            if not return_value then
                if IsMedicalClaim then
                    Error('Business Central did not create approval entries for medical claim %1. Enable the claim approval workflow and set HR + Finance on PR Medical Setup.', reqNo)
                else
                    Error('Business Central did not create approval entries for staff claim %1. Enable the Staff Claim approval workflow and confirm Approval User Setup has an approver for %2.', reqNo, ClaimAfterApproval.Cashier);
        end else begin
            Error('Requisition is no longer editable or it does not exist.');
        end;
    end;

    procedure IsClaimLinesExists(reqNo: Code[100]) hasLines: Boolean
    begin
        hasLines := false;
        TbStaffClaimLines.Reset;
        TbStaffClaimLines.SetRange(TbStaffClaimLines.No, reqNo);
        if TbStaffClaimLines.FindFirst() then begin
            hasLines := true;
        end;
    end;

    local procedure GetUserCustomerNo(myUserID: Code[30]; employeeNo: Code[50]) customerNo: Code[50]
    begin
        customerNo := '';
        if employeeNo <> '' then begin
            TbUserSetup.Reset;
            TbUserSetup.SetRange("Employee No.", employeeNo);
            if TbUserSetup.FindFirst() then
                customerNo := TbUserSetup."Imprest Account";

            if customerNo = '' then begin
                TbEmployee.Reset;
                TbEmployee.SetRange("No.", employeeNo);
                if TbEmployee.FindFirst() then
                    customerNo := TbEmployee."Customer No";
            end;
        end;
        if (customerNo = '') and (myUserID <> '') then begin
            TbUserSetup.Reset;
            TbUserSetup.SetRange("User ID", myUserID);
            if TbUserSetup.FindFirst() then
                customerNo := TbUserSetup."Imprest Account";
        end;
    end;

    procedure GetDocumentAttachment(docNo: Code[100]; attachmentID: Integer; tableID: Integer) BaseImage: Text
    var
        FromRecRef: RecordRef;
        CuFileManagement: Codeunit "File Management";
        Bytes: dotnet Array;
        Convert: dotnet Convert;
        MemoryStream: dotnet MemoryStream;
        Ostream: OutStream;
        isTableFound: Boolean;
        RecordRef1: RecordRef;
        RecordRef2: RecordRef;
        RecordID: RecordID;
        FieldRef: FieldRef;
        tableFound: Boolean;
        imageID: Guid;
        Istream: InStream;
    begin
        TbDocumentAttachment.Reset();
        TbDocumentAttachment.SetRange("No.", docNo);
        TbDocumentAttachment.SetRange(ID, attachmentID);
        if tableID <> 0 then
            TbDocumentAttachment.SetRange("Table ID", tableID);
        if not TbDocumentAttachment.FindFirst() then begin
            TbDocumentAttachment.Reset();
            TbDocumentAttachment.SetRange("No.", docNo);
            TbDocumentAttachment.SetRange(ID, attachmentID);
            if (tableID = 52121800) or (tableID = 38) then
                TbDocumentAttachment.SetRange("Table ID", Database::"Purchase Header");
        end;
        if TbDocumentAttachment.FindFirst() then begin
            if TbDocumentAttachment."Document Reference ID".Hasvalue then begin
                imageID := TbDocumentAttachment."Document Reference ID".MediaId;
                if TbTenantMedia.Get(imageID) then begin
                    TbTenantMedia.CalcFields(Content);
                    TbTenantMedia.Content.CreateInstream(Istream);
                    MemoryStream := MemoryStream.MemoryStream();
                    CopyStream(MemoryStream, Istream);
                    Bytes := MemoryStream.GetBuffer();
                    BaseImage := Convert.ToBase64String(Bytes);
                end;
            end;
        end;
    end;

    procedure GetPassportPhoto(no: Code[20]; userType: Text) BaseImage: Text
    var
        ToFile: Text;
        IStream: InStream;
        Bytes: dotnet Array;
        Convert: dotnet Convert;
        MemoryStream: dotnet MemoryStream;
    begin
        if userType = 'staff' then begin
            TbEmployee.Reset;
            TbEmployee.SetRange(TbEmployee."No.", no);

            if TbEmployee.FindFirst then begin
                if TbEmployee.Picture.Hasvalue then begin
                    TbEmployee.CalcFields(Picture);
                    TbEmployee.Picture.CreateInstream(IStream);
                    MemoryStream := MemoryStream.MemoryStream();
                    CopyStream(MemoryStream, IStream);
                    Bytes := MemoryStream.GetBuffer();
                    BaseImage := Convert.ToBase64String(Bytes);
                end;
            end;
        end;
    end;

    procedure FnMemoHeader(DocNo: Code[30]; toWho: Text; from: Text; subject: Text; dimension1: Code[20]; dimension2: Code[20]; body: Text[250]; body2: Text[250]; body3: Text[250]; activityDate: Date; MyAction: Text; MyUserID: Code[30]) return: Code[20]
    begin
        /*return:='';
        TbMemoHeader.RESET;
        CASE MyAction OF
          'create':
          BEGIN
            TbMemoHeader.INIT;
            TbProcurementSetup.GET;
            TbProcurementSetup.TESTFIELD("Memo Nos");
            NextNo:=FORMAT(DATE2DMY(TODAY,3))+'/'+CuNoSeriesMgt.GetNextNo(TbProcurementSetup."Memo Nos",TODAY,TRUE);
            TbMemoHeader."Memo No" := NextNo;
            TbMemoHeader."To:":= toWho;
            TbMemoHeader."From:":= from;
            TbMemoHeader.Subject:= subject;
            TbMemoHeader."Global Dimension 1 Code":= dimension1;
             TbMemoHeader."Global Dimension 2 Code":= dimension2;
            TbMemoHeader.Body:= body;
            TbMemoHeader."body 2":= body2;
            TbMemoHeader."body 3":= body3;
            TbMemoHeader."User ID":= MyUserID;
            TbMemoHeader."Activity Date":= activityDate;
            IF TbMemoHeader.INSERT(TRUE) THEN
              return:=NextNo;
          END;
          'edit':
          BEGIN
            TbMemoHeader.RESET;
            TbMemoHeader.SETRANGE("Memo No",DocNo);
            TbMemoHeader.SETRANGE(Status,TbMemoHeader.Status::Open);
            IF TbMemoHeader.FINDFIRST THEN BEGIN
              TbMemoHeader."To:":= toWho;
              TbMemoHeader."From:":= from;
              TbMemoHeader.Subject:= subject;
              TbMemoHeader."Global Dimension 1 Code":= dimension1;
              TbMemoHeader."Global Dimension 2 Code":= dimension2;
              TbMemoHeader.Body:= body;
              TbMemoHeader."body 2":= body2;
              TbMemoHeader."body 3":= body3;
              TbMemoHeader."Activity Date":= activityDate;
              IF TbMemoHeader.MODIFY THEN
                return:=DocNo;
            END;
          END;
        END;*/

    end;

    procedure FnMemoLine(docNo: Code[30]; lineNo: Integer; expenseCode: Code[30]; MyAction: Text) return: Boolean
    begin
        /*return:=FALSE;
        TbMemoLine.RESET;
        CASE MyAction OF
          'create':
          BEGIN
            TbMemoLine.RESET;
            IF TbMemoLine.FINDLAST THEN lineNo:= TbMemoLine."Line No"+1 ELSE lineNo:=1;
            TbMemoLine.INIT;
            TbMemoLine."Memo No" := docNo;
            TbMemoLine."Line No":= lineNo;
            TbMemoLine."Expense Code":= expenseCode;
            TbMemoLine.VALIDATE("Expense Code");
            {TbMemoLine.Quantity:= quantity;
            TbMemoLine.VALIDATE(Quantity);
            TbMemoLine."No of Attendees":= amount;
            TbMemoLine.VALIDATE("No of Attendees");
            TbMemoLine."Total Amount":= noOfDays;
            TbMemoLine.VALIDATE("Total Amount");}
            IF TbMemoLine.INSERT(TRUE) THEN
              return:=TRUE;
          END;
          'edit':
          BEGIN
            TbMemoLine.RESET;
            TbMemoLine.SETRANGE("Memo No",docNo);
            TbMemoLine.SETRANGE("Line No",lineNo);
            IF TbMemoLine.FINDFIRST THEN BEGIN
              TbMemoLine."Expense Code":= expenseCode;
              TbMemoLine.VALIDATE("Expense Code");
              {TbMemoLine.Quantity:= quantity;
              TbMemoLine.VALIDATE(Quantity);
              TbMemoLine."No of Attendees":= amount;
              TbMemoLine.VALIDATE("No of Attendees");
              TbMemoLine."Total Amount":= noOfDays;
              TbMemoLine.VALIDATE("Total Amount");}
              IF TbMemoLine.MODIFY(TRUE) THEN
                return:=TRUE;
            END;
          END;
           'delete':
          BEGIN
            TbMemoLine.RESET;
            TbMemoLine.SETRANGE("Memo No",docNo);
            TbMemoLine.SETRANGE("Line No",lineNo);
            IF TbMemoLine.FINDFIRST THEN BEGIN
              IF TbMemoLine.DELETE THEN
                return:=TRUE;
            END;
           END;
        END;*/

    end;

    procedure MemoApprovalAction(UserNo: Code[100]; MemoNo: Code[50]; MyAction: Text) return_value: Boolean
    begin
        /*return_value:=FALSE;
        TbMemoHeader.RESET;
        TbMemoHeader.SETRANGE("Memo No",MemoNo);
        TbMemoHeader.SETRANGE("User ID",UserNo);
        IF TbMemoHeader.FINDFIRST() THEN BEGIN
          IF MyAction = 'RequestApproval' THEN BEGIN
            CuCustomApprovals.OnSendMemoForApproval(TbMemoHeader);
            return_value:=TRUE;
            COMMIT;
            FnUpdateApprovalEntries(MemoNo,TbMemoHeader."User ID",TbMemoHeader.RECORDID);
          END
          ELSE IF MyAction = 'CancelApproval' THEN BEGIN
            CuCustomApprovals.OnCancelMemoApprovalRequest(TbMemoHeader);
            return_value:=TRUE;
          END;
        END ELSE BEGIN
          ERROR('TbMemoHeader is no longer editable or it does not exist.');
        END;*/

    end;

    local procedure FnUpdateApprovalEntries(DocID: Code[30]; ToUserID: Code[30]; RecID: RecordID)
    begin
        TbApprovalEntry.Reset;
        TbApprovalEntry.SetRange(TbApprovalEntry."Document No.", DocID);
        TbApprovalEntry.SetRange("Table ID", RecID.TableNo);
        TbApprovalEntry.SetFilter(TbApprovalEntry."Sender ID", '%1|%2', 'ADMIN', UserId);
        TbApprovalEntry.SetFilter(TbApprovalEntry.Status, '%1|%2', TbApprovalEntry.Status::Open, TbApprovalEntry.Status::Created);
        if TbApprovalEntry.FindSet then begin
            repeat
                TbApprovalEntry."Sender ID" := ToUserID;
                TbApprovalEntry.Modify;
            until TbApprovalEntry.Next = 0;
        end;
    end;

    procedure FnMemoLineAttendees(memoNo: Code[30]; expenseCode: Code[30]; type: Integer; idNoOrStaffNo: Code[30]; Name: Text; Amount: Decimal; NoOfDays: Integer; MyAction: Text) return: Boolean
    begin
        /*return:=FALSE;
        CASE MyAction OF
          'create':
          BEGIN
            TbPerdiemStaff.RESET;
            TbPerdiemStaff.INIT;
            TbPerdiemStaff."Memo No" := memoNo;
            TbPerdiemStaff."Expense Code":= expenseCode;
            TbPerdiemStaff.Type:= type;
            TbPerdiemStaff."ID No/Staff No":= idNoOrStaffNo;
            TbPerdiemStaff.Name:= Name;
            TbPerdiemStaff.Amount:= Amount;
            TbPerdiemStaff."No of Days":= NoOfDays;
            TbPerdiemStaff.VALIDATE("No of Days");
            IF TbPerdiemStaff.INSERT(TRUE) THEN
              return:=TRUE;
          END;
          'delete':
          BEGIN
            TbPerdiemStaff.RESET;
            TbPerdiemStaff.SETRANGE("Memo No",memoNo);
            TbPerdiemStaff.SETRANGE("Expense Code",expenseCode);
            TbPerdiemStaff.SETRANGE(Type,type);
            TbPerdiemStaff.SETRANGE("ID No/Staff No",idNoOrStaffNo);
            IF TbPerdiemStaff.FINDFIRST THEN BEGIN
              IF TbPerdiemStaff.DELETE THEN
                return:=TRUE;
            END;
           END;
        END;*/

    end;

    procedure GenerateMemoReport(employeeNo: Code[100]; memoNo: Code[30]; filenameFromApp: Text[200]; myUserID: Code[30]) return_value: Text
    var
        MyRecordRef: RecordRef;
        MyOutstream: OutStream;
        TbTempBlob: Codeunit "Temp Blob";
        FileName2: Text;
        Convert: dotnet Convert;
        IOFile: dotnet File;
        base64txt: Text;
    begin
        /*return_value:='';
        TbGeneralSetup.GET;
        FILESPATH := TbGeneralSetup."Portal Reports File Path";
        filename := FILESPATH + filenameFromApp;
        FileName2 := FILESPATH +'-Encr-'+ filenameFromApp;
        IF EXISTS(filename) THEN
            ERASE(filename);
          TbMemoHeader.RESET;
          TbMemoHeader.SETFILTER(TbMemoHeader."Memo No",'=%1', memoNo);
          IF TbMemoHeader.FINDFIRST() THEN BEGIN
            RpMemo.SETTABLEVIEW(TbMemoHeader);
          END ELSE BEGIN
            ERROR('Memo not found');
          END;
          MyRecordRef.GETTABLE(TbMemoHeader);
          TbTempBlob.Blob.CREATEOUTSTREAM(MyOutstream);
          RpMemo.SAVEAS(filename, REPORTFORMAT::Pdf, MyOutstream, MyRecordRef);
          return_value := TbTempBlob.ToBase64String();
          IF EXISTS(filename) THEN
            ERASE(filename);*/

    end;

    procedure FnPVHeader(MyUserID: Code[30]; MyAction: Text; DocNo: Code[30]; dimension1: Code[30]; dimension2: Code[30]; responsibilityCenter: Code[30]; applyToDocType: Integer; applyToDocNo: Code[30]; payMode: Integer; chequeType: Integer; chequeNo: Code[10]; chequeAmount: Decimal; paymentType: Integer; payingBankAccount: Code[30]; paymentTo: Code[10]; paymentNarration: Code[20]) return: Code[20]
    begin
        return := '';
        TbPVHeader.Reset;
        case MyAction of
            'create':
                begin
                    TbPVHeader.Init;
                    TbCashOfficeSetup.Get;
                    TbCashOfficeSetup.TestField("Normal Payments No");
                    NextNo := CuNoSeriesMgt.GetNextNo(TbCashOfficeSetup."Normal Payments No", Today, true);
                    TbPVHeader."No." := NextNo;
                    TbPVHeader.Cashier := MyUserID;
                    TbPVHeader.Date := Today;
                    TbPVHeader."Payment Type" := TbPVHeader."payment type"::Normal;
                    TbPVHeader."Global Dimension 1 Code" := dimension1;
                    TbPVHeader."Shortcut Dimension 2 Code" := dimension2;
                    TbPVHeader."Responsibility Center" := responsibilityCenter;
                    TbPVHeader."Apply to Document Type" := applyToDocType;
                    TbPVHeader."Apply to Document No" := applyToDocNo;
                    TbPVHeader."Pay Mode" := payMode;
                    TbPVHeader."Cheque Type" := chequeType;
                    TbPVHeader."Cheque No." := chequeNo;
                    TbPVHeader."Paid Amount" := chequeAmount;
                    TbPVHeader."Payment Type" := paymentType;
                    TbPVHeader."Paying Bank Account" := payingBankAccount;
                    TbPVHeader.Validate("Paying Bank Account");
                    TbPVHeader.Payee := paymentTo;
                    TbPVHeader."Payment Narration" := paymentNarration;
                    if TbPVHeader.Insert(true) then
                        return := NextNo;
                end;
            'edit':
                begin
                    TbPVHeader.Reset;
                    TbPVHeader.SetRange("No.", DocNo);
                    TbPVHeader.SetRange(TbPVHeader.Status, TbPVHeader.Status::Pending);
                    if TbPVHeader.FindFirst then begin
                        TbPVHeader."Payment Type" := TbPVHeader."payment type"::Normal;
                        TbPVHeader."Global Dimension 1 Code" := dimension1;
                        TbPVHeader."Shortcut Dimension 2 Code" := dimension2;
                        TbPVHeader."Responsibility Center" := responsibilityCenter;
                        TbPVHeader."Apply to Document Type" := applyToDocType;
                        TbPVHeader."Apply to Document No" := applyToDocNo;
                        TbPVHeader."Pay Mode" := payMode;
                        TbPVHeader."Cheque Type" := chequeType;
                        TbPVHeader."Cheque No." := chequeNo;
                        TbPVHeader."Paid Amount" := chequeAmount;
                        TbPVHeader."Payment Type" := paymentType;
                        TbPVHeader."Paying Bank Account" := payingBankAccount;
                        TbPVHeader.Validate("Paying Bank Account");
                        TbPVHeader.Payee := paymentTo;
                        TbPVHeader."Payment Narration" := paymentNarration;
                        if TbPVHeader.Modify(true) then
                            return := DocNo;
                    end else
                        Error('Error: Either the document was not found or it is no longer editable');
                end;
        end;
    end;

    procedure FnPVLine(myAction: Text; docNo: Code[30]; lineNo: Integer; type: Code[30]; accountType: Integer; accountNo: Code[30]; amount: Decimal; vatWithHoldCode: Code[20]; withHoldTaxCode: Code[20]) return: Boolean
    begin
        return := false;
        TbPVLine.Reset;
        case myAction of
            'create':
                begin
                    TbPVLine.Reset;
                    if TbPVLine.FindLast then lineNo := TbPVLine."Line No." + 1 else lineNo := 1;
                    TbPVLine.Init;
                    TbPVLine.No := docNo;
                    TbPVLine."Line No." := lineNo;
                    TbPVLine."Account Type" := accountType;
                    TbPVLine."Account No." := accountNo;
                    TbPVLine.Validate("Account No.");
                    TbPVLine.Amount := amount;
                    TbPVLine."VAT Withheld Code" := vatWithHoldCode;
                    TbPVLine.Validate("VAT Withheld Code");
                    TbPVLine."Withholding Tax Code" := withHoldTaxCode;
                    TbPVLine.Validate("Withholding Tax Code");
                    if TbPVLine.Insert(true) then
                        return := true;
                end;
            'edit':
                begin
                    TbPVLine.Reset;
                    TbPVLine.SetRange(No, docNo);
                    TbPVLine.SetRange("Line No.", lineNo);
                    if TbPVLine.FindFirst then begin
                        TbPVLine."Account Type" := accountType;
                        TbPVLine."Account No." := accountNo;
                        TbPVLine.Validate("Account No.");
                        TbPVLine.Amount := amount;
                        TbPVLine."VAT Withheld Code" := vatWithHoldCode;
                        TbPVLine.Validate("VAT Withheld Code");
                        TbPVLine."Withholding Tax Code" := withHoldTaxCode;
                        TbPVLine.Validate("Withholding Tax Code");
                        if TbPVLine.Modify(true) then
                            return := true;
                    end;
                end;
            'delete':
                begin
                    TbPVLine.Reset;
                    TbPVLine.SetRange(No, docNo);
                    TbPVLine.SetRange("Line No.", lineNo);
                    if TbPVLine.FindFirst then begin
                        if TbPVLine.Delete then
                            return := true;
                    end;
                end;
        end;
    end;

    procedure PVApprovalAction(docNo: Code[50]; MyAction: Text) return_value: Boolean
    begin
        return_value := false;
        TbPVHeader.Reset;
        TbPVHeader.SetRange("No.", docNo);
        if TbPVHeader.FindFirst() then begin
            if MyAction = 'RequestApproval' then begin
                VarVariant := TbPVHeader;
                CuCustomApprovals.OnSendDocForApproval(VarVariant);
                return_value := true;
                Commit;
                FnUpdateApprovalEntries(docNo, TbPVHeader.Cashier, TbPVHeader.RecordId);
            end
            else if MyAction = 'CancelApproval' then begin
                VarVariant := TbPVHeader;
                CuCustomApprovals.OnCancelDocApprovalRequest(VarVariant);
                return_value := true;
            end;
        end else begin
            Error('PV header is no longer editable or it does not exist.');
        end;
    end;

    procedure GeneratePVReport(docNo: Code[30]; filenameFromApp: Text[200]; myUserID: Code[30]) return_value: Text
    var
        MyRecordRef: RecordRef;
        MyOutstream: OutStream;
        MyInstream: InStream;
        TbTempBlob: Codeunit "Temp Blob";
        Base64Convert: Codeunit "Base64 Convert";
    begin
        return_value := '';
        TbPVHeader.Reset;
        TbPVHeader.SetFilter(TbPVHeader."No.", '=%1', docNo);
        if TbPVHeader.FindFirst() then begin
            RpPV.SetTableview(TbPVHeader);
        end else begin
            Error('Header not found');
        end;
        MyRecordRef.GetTable(TbPVHeader);
        TbTempBlob.CreateOutStream(MyOutstream);
        RpPV.SaveAs('', ReportFormat::Pdf, MyOutstream, MyRecordRef);
        if not TbTempBlob.HasValue() then
            Error('Failed to generate Payment Voucher PDF for %1.', docNo);
        TbTempBlob.CreateInStream(MyInstream);
        return_value := Base64Convert.ToBase64(MyInstream);
    end;

    local procedure FnGetCurrentLeavePeriod() return_value: Code[30]
    begin
        TbLeavePeriod.Reset;
        TbLeavePeriod.SetRange(TbLeavePeriod.Current, true);
        if TbLeavePeriod.FindLast then begin
            return_value := TbLeavePeriod.Code
        end;
    end;

    procedure FnPayrollMasterRollReport(year: Integer; month: Integer; postingGroup: Code[30]; filenameFromApp: Text) return_value: Text
    var
        MyInstream: InStream;
        Base64Convert: Codeunit "Base64 Convert";
    begin
        TbPaPerTrans.Reset;
        TbPaPerTrans.SetRange("Payroll Period", Dmy2date(1, month, year));
        TbPaPerTrans.SetRange("Period Month", month);
        TbPaPerTrans.SetRange("Period Year", year);
        if TbPaPerTrans.FindSet then begin
            RpMasterRoll.SetTableview(TbPaPerTrans);
            MyRecordRef.GetTable(TbPaPerTrans);
            TbTempBlob.CreateOutStream(MyOutstream);
            RpMasterRoll.SaveAs('', ReportFormat::Pdf, MyOutstream, MyRecordRef);
            if not TbTempBlob.HasValue() then
                Error('Failed to generate Payroll Master Roll PDF for %1.', Dmy2date(1, month, year));
            TbTempBlob.CreateInStream(MyInstream);
            return_value := Base64Convert.ToBase64(MyInstream);
        end else
            Error('No payaroll data found for period %1', Dmy2date(1, month, year));
    end;

    procedure FnTrainingRequest(MyUserID: Code[30]; MyAction: Text; DocNo: Code[30]; trainingCourseCode: Code[30]; purpose: Text; employeeNo: Code[30]) return: Code[20]
    begin
        return := '';
        TbTrainingHe.Reset;
        case MyAction of
            'create':
                begin
                    if TbTrainingHe.FindLast then NextNo := IncStr(TbTrainingHe."Application No") else NextNo := 'TAP-00001';
                    TbTrainingHe.Init;
                    TbTrainingHe."Application No" := NextNo;
                    TbTrainingHe."User ID" := MyUserID;
                    TbTrainingHe."Application Date" := Today;
                    TbTrainingHe."Course Title" := trainingCourseCode;
                    TbTrainingHe.Validate("Course Title");
                    TbTrainingHe."Purpose of Training" := purpose;
                    if TbTrainingHe.Insert(true) then begin
                        TbTrainingParticipant.Init;
                        TbTrainingParticipant."Training Code" := NextNo;
                        TbTrainingParticipant."Employee Code" := employeeNo;
                        TbTrainingParticipant.Validate("Employee Code");
                        TbTrainingParticipant.Insert(true);
                        return := NextNo;
                    end;
                end;
            'edit':
                begin
                    TbTrainingHe.SetRange("Application No", DocNo);
                    TbTrainingHe.SetRange(TbTrainingHe.Status, TbTrainingHe.Status::New);
                    if TbTrainingHe.FindFirst then begin
                        TbTrainingHe."Application Date" := Today;
                        TbTrainingHe."Course Title" := trainingCourseCode;
                        TbTrainingHe.Validate("Course Title");
                        TbTrainingHe."Purpose of Training" := purpose;
                        if TbTrainingHe.Modify(true) then
                            return := DocNo;
                    end else
                        Error('Error: Either the document was not found or it is no longer editable');
                end;
        end;
    end;

    procedure TrainingApproval(docNo: Code[50]; MyAction: Text) return_value: Boolean
    begin
        return_value := false;
        TbTrainingHe.Reset;
        TbTrainingHe.SetRange("Application No", docNo);
        if TbTrainingHe.FindFirst() then begin
            if MyAction = 'requestApproval' then begin
                VarVariant := TbTrainingHe;
                CuCustomApprovals.OnSendDocForApproval(VarVariant);
                return_value := true;
                Commit;
                FnUpdateApprovalEntries(docNo, TbTrainingHe."User ID", TbTrainingHe.RecordId);
            end
            else if MyAction = 'cancelApproval' then begin
                VarVariant := TbTrainingHe;
                CuCustomApprovals.OnCancelDocApprovalRequest(VarVariant);
                return_value := true;
            end;
        end else begin
            Error('Training header is no longer editable or it does not exist.');
        end;
    end;

    // TODO: Staff Portal: IMplement Attendance Management? Check in and Checkout using location coodinates and time

    // procedure FnCheckinCheckout(employeeNo: Code[30]; type: Text; myUserID: Code[50]; location: Text) return_value: Text
    // var
    //     reportingTime: Time;
    //     newTime: Time;
    //     closingTime: Time;
    //     timeDifference: Integer;
    //     TbHrAtteLedg: Record attendance;
    //     TbHrAtteLedg2: Record UnknownRecord52202935;
    // begin
    //     //
    //     return_value := '';
    //     reportingTime := 083000T;
    //     closingTime := 170000T;
    //     //
    //     TbHrAtteLedg2.Reset();
    //     TbHrAtteLedg2.SetRange(TbHrAtteLedg2."Staff No.", employeeNo);
    //     TbHrAtteLedg2.SetRange(TbHrAtteLedg2."Transaction Date", Today);
    //     if not TbHrAtteLedg2.FindFirst() then begin
    //         if (type = 'checkout') then
    //             Error('You cannot checkout before checking in.');
    //         TbHRSetup.Get();
    //         TbHRSetup.TestField(TbHRSetup."Staff Register Nos");
    //         NextNo := CuNoSeriesMgt.GetNextNo(TbHRSetup."Staff Register Nos", Today, true);
    //         TbHrAtteLedg."Visit No." := NextNo;
    //         TbHrAtteLedg."Staff No." := employeeNo;
    //         TbHrAtteLedg.Validate("Staff No.");
    //         TbHrAtteLedg."Transaction Date" := Today;
    //         //TbHrAtteLedg."login date time" := CurrentDateTime;
    //         TbHrAtteLedg."Time In" := Time;
    //         TbHrAtteLedg."Time Out" := 0T;
    //         TbHrAtteLedg."Hours Worked" := 0;
    //         TbHrAtteLedg."Signed in by" := myUserID;
    //         timeDifference := ROUND((TbHrAtteLedg."Time In" - reportingTime) / 60000, 1, '=');
    //         if timeDifference > 0 then
    //             return_value := 'Signed in late by ' + Format(timeDifference) + ' minutes'
    //         else
    //             return_value := 'Signed in on time';
    //         TbHrAtteLedg."Location Coordinates" := location;
    //         TbHrAtteLedg."Sign in Comments" := return_value;
    //         TbHrAtteLedg.Insert(true);
    //         return_value := 'Signed in successfully - ' + return_value;
    //     end else begin
    //         if (type = 'checkin') then
    //             Error('You have already signed in at %1', TbHrAtteLedg2."Time In");
    //         if (type = 'checkout') and (TbHrAtteLedg2."Time In" = 0T) then
    //             Error('You cannot sign out before signing in.');
    //         if (type = 'checkout') and (TbHrAtteLedg2."Time Out" <> 0T) then
    //             Error('You have already signed out at %1', TbHrAtteLedg2."Time Out");
    //         TbHrAtteLedg2.Validate("Staff No.");
    //         TbHrAtteLedg2."Transaction Date" := Today;
    //         TbHrAtteLedg2."Time Out" := Time;
    //         TbHrAtteLedg2.Validate("Time Out");
    //         TbHrAtteLedg2."Signed Out By" := myUserID;
    //         timeDifference := ROUND((TbHrAtteLedg2."Time Out" - closingTime) / 60000, 1, '=');
    //         if timeDifference < 0 then
    //             return_value := 'You have signed out early by ' + Format(timeDifference) + ' minutes'
    //         else
    //             return_value := 'Signed out on time';
    //         TbHrAtteLedg2."Location Coordinates" := location;
    //         TbHrAtteLedg2."Sign out Comments" := return_value;
    //         TbHrAtteLedg2.Modify(true);
    //         return_value := 'Signed out successfully - ' + return_value;
    //     end;
    // end;

    procedure FnGetLeaveDetails(empNo: Code[30]; startDate: Date; endDate: Date; leaveType: Code[30]) returValue: Text
    begin
        TbHRLeaveRequisition.Reset;
        TbHRLeaveRequisition.Init;
        TbHRLeaveRequisition."Leave Type" := leaveType;
        TbHRLeaveRequisition."Employee No." := empNo;
        TbHRLeaveRequisition."Start Date" := startDate;
        TbHRLeaveRequisition."End Date" := endDate;
        TbHRLeaveRequisition.Validate("End Date");
        returValue := Format(TbHRLeaveRequisition."Return Date") + '##' + Format(TbHRLeaveRequisition."Days Applied");
    end;

    /// Returns the employee-card job title and related profile fields so the
    /// self-service portal displays the actual BC designation instead of a
    /// generic role label such as Staff.
    procedure GetEmployeeProfileDetails(employeeNo: Code[30]) return_value: Text
    var
        ProfileReader: Codeunit "Portal Employee Profile";
    begin
        exit(ProfileReader.GetDetails(employeeNo));
    end;

    procedure FnGetEmployeeProfile(employeeNo: Code[30]) return_value: Text
    var
        HREmployee: Record "HR-Employee";
    begin
        return_value := '';
        if not HREmployee.Get(employeeNo) then
            exit;

        // Keep legacy #key=value contract for the portal fallback path.
        // Prefer caption text for options; blank/0D dates stay empty so the UI can hide them.
        return_value :=
          'JobTitle=' + HREmployee."Job Title" +
          '#JobID=' + HREmployee."Job ID" +
          '#JobGrade=' + HREmployee."Job Group" +
          '#CustomerNo=' + HREmployee."Customer No" +
          '#FullName=' + HREmployee."Full Name" +
          '#FirstName=' + HREmployee."First Name" +
          '#MiddleName=' + HREmployee."Middle Name" +
          '#LastName=' + HREmployee."Last Name" +
          '#Gender=' + Format(HREmployee.Gender) +
          '#MaritalStatus=' + Format(HREmployee."Marital Status") +
          '#Status=' + Format(HREmployee.Status) +
          '#IsHOD=' + Format(HREmployee."Is HOD") +
          '#ICTOfficer=' + Format(HREmployee."ICT Officer") +
          '#IDNumber=' + HREmployee."ID Number" +
          '#DateOfBirth=' + PortalProfileDate(HREmployee."Date Of Birth") +
          '#Citizenship=' + HREmployee.Citizenship +
          '#CountryCode=' + HREmployee."Country Code" +
          '#CellPhoneNumber=' + HREmployee."Cell Phone Number" +
          '#CellularPhoneNumber=' + HREmployee."Cellular Phone Number" +
          '#HomePhoneNumber=' + HREmployee."Home Phone Number" +
          '#WorkPhoneNumber=' + HREmployee."Work Phone Number" +
          '#Extension=' + HREmployee."Ext." +
          '#CompanyEMail=' + HREmployee."Company E-Mail" +
          '#EMail=' + HREmployee."E-Mail" +
          '#PostalAddress=' + HREmployee."Postal Address" +
          '#PostalAddress2=' + HREmployee."Postal Address2" +
          '#PostalAddress3=' + HREmployee."Postal Address3" +
          '#ResidentialAddress=' + HREmployee."Residential Address" +
          '#ResidentialAddress2=' + HREmployee."Residential Address2" +
          '#ResidentialAddress3=' + HREmployee."Residential Address3" +
          '#City=' + HREmployee.City +
          '#PostCode=' + HREmployee."Post Code" +
          '#DivisionName=' + HREmployee."Division Name" +
          '#GlobalDimension1Code=' + HREmployee."Global Dimension 1 Code" +
          '#GlobalDimension1Name=' + HREmployee."Global Dimension 1 Name" +
          '#GlobalDimension2Code=' + HREmployee."Global Dimension 2 Code" +
          '#GlobalDimension2Name=' + HREmployee."Global Dimension 2 Name" +
          '#DepartmentCode=' + HREmployee."Department Code" +
          '#SectorName=' + HREmployee."Sector Name" +
          '#DistrictName=' + HREmployee."District Name" +
          '#BranchDisplayName=' + HREmployee."Branch- Name" +
          '#ResponsibilityCenter=' + HREmployee."Responsibility Center" +
          '#WorkStation=' + HREmployee."Work Station" +
          '#Office=' + HREmployee.Office +
          '#SupervisorNo=' + HREmployee."Supervisor No." +
          '#SupervisorName=' + HREmployee."Name Of Manager" +
          '#AnnualLeaveBalance=' + Format(HREmployee."Annual Leave balance") +
          '#DateOfJoining=' + PortalProfileDate(HREmployee."Date Of Joining the Company") +
          '#EndOfProbation=' + PortalProfileDate(HREmployee."End Of Probation Date") +
          '#ContractEnd=' + PortalProfileDate(HREmployee."Contract End Date") +
          '#EndOfContract=' + PortalProfileDate(HREmployee."End of Contract Date") +
          '#DateOfLeaving=' + PortalProfileDate(HREmployee."Date Of Leaving the Company") +
          '#PensionSchemeJoin=' + PortalProfileDate(HREmployee."Pension Scheme Join Date") +
          '#MedicalSchemeJoin=' + PortalProfileDate(HREmployee."Medical Scheme Join Date") +
          '#ContractType=' + HREmployee."Contract Type" +
          '#EmployeeContractType=' + Format(HREmployee."Employee Contract Type") +
          '#EmployeeType=' + Format(HREmployee."Employee Type") +
          '#OnProbation=' + Format(HREmployee."On Probation") +
          '#ContractDuration=' + Format(HREmployee."Contract Duration") +
          '#NoticePeriod=' + HREmployee."Notice Period" +
          '#ActingJob=' + HREmployee."Acting job" +
          '#ActingJobStartDate=' + PortalProfileDate(HREmployee."Acting job Start Date") +
          '#ActingJobExpiryDate=' + PortalProfileDate(HREmployee."Acting job Expiry Date") +
          '#TemporaryJob=' + HREmployee."Temporary Job" +
          '#TemporaryJobExpiryDate=' + PortalProfileDate(HREmployee."Temporary job Expiry Date");
    end;

    local procedure PortalProfileDate(Value: Date): Text
    begin
        if Value = 0D then
            exit('');
        exit(Format(Value, 0, 9));
    end;

    procedure GetLeaveDates(empNo: Code[30]; leaveType: code[30]; startDate: Date; noOfDays: Decimal) return_value: text
    begin
        exit(CalculatePortalLeaveDates(empNo, leaveType, startDate, noOfDays, 0));
    end;

    procedure GetPortalLeaveDates(empNo: Code[30]; leaveType: Code[30]; startDate: Date; noOfDays: Decimal; whetherIsHalfDay: Integer) return_value: Text
    begin
        if not (whetherIsHalfDay in [0, 1, 2]) then
            Error('Half-day selection must be Normal, Morning, or Evening.');

        exit(CalculatePortalLeaveDates(empNo, leaveType, startDate, noOfDays, whetherIsHalfDay));
    end;

    local procedure CalculatePortalLeaveDates(empNo: Code[30]; leaveType: Code[30]; startDate: Date; noOfDays: Decimal; whetherIsHalfDay: Integer) return_value: Text
    var
        LeaveTypeSetup: Record "Leave Types";
        returnDate: Date;
        endDate2: Date;
        cursorDate: Date;
        remainingDays: Decimal;
        dayCapacity: Decimal;
        endsAtMidday: Boolean;
        returnPeriod: Text[20];
        guard: Integer;
    begin
        return_value := '';
        if startDate = 0D then
            Error('Start Date is required.');
        if noOfDays <= 0 then
            Error('Applied Days must be greater than zero.');
        if not LeaveTypeSetup.Get(leaveType) then
            Error('Leave Type %1 was not found.', leaveType);
        if PortalLeaveDateWeight(startDate, LeaveTypeSetup) = 0 then
            Error('The Start Date must be a working day.');

        remainingDays := noOfDays;
        cursorDate := startDate;
        repeat
            guard += 1;
            if guard > 3660 then
                Error('Could not calculate leave dates. Check the active leave calendar.');

            dayCapacity := PortalLeaveDateWeight(cursorDate, LeaveTypeSetup);
            if dayCapacity > 0 then begin
                endDate2 := cursorDate;
                if remainingDays < dayCapacity then begin
                    remainingDays := 0;
                    endsAtMidday := true;
                end else begin
                    remainingDays -= dayCapacity;
                    endsAtMidday := false;
                end;
            end;
            if remainingDays > 0 then
                cursorDate += 1;
        until remainingDays <= 0;

        // Leave that finishes mid-weekday (remaining < day capacity) returns the same afternoon:
        // fractional days, a Morning half-day, or whole days that cross a half-day Saturday.
        // Evening half-day and leave that uses its whole last day return on the next working day.
        // Examples: Fri + 2 days = Fri (1) + Sat (0.5) + Mon morning (0.5): End Monday, Return
        // Monday afternoon. Mon + 5.5 days: End Saturday, Return Monday. Fri + 1 day: Return Saturday.
        if endsAtMidday and (whetherIsHalfDay <> 2) then begin
            returnDate := endDate2;
            returnPeriod := 'Afternoon';
        end else begin
            returnDate := PortalNextWorkingDate(endDate2);
            returnPeriod := 'Morning';
        end;

        return_value :=
          'EndDate=' + Format(endDate2) +
          '#ReturnDate=' + Format(returnDate) +
          '#ReturnPeriod=' + returnPeriod;
    end;

    local procedure PortalLeaveDateWeight(leaveDate: Date; var LeaveTypeSetup: Record "Leave Types"): Decimal
    var
        dayOfWeek: Integer;
    begin
        if LeaveTypeSetup."Inclusive of Non Working Days" then
            exit(1);

        if PortalLeaveCalendarNonWorking(leaveDate) then begin
            if LeaveTypeSetup."Inclusive of Holidays" then
                exit(1);
            exit(0);
        end;

        dayOfWeek := Date2DWY(leaveDate, 1);
        // ABH: Saturday is half a working day (Operations feedback, Nov 2026 - 1.0.3.647),
        // so a leave period that covers a Saturday uses 0.5 leave day for it - the same rule
        // as HR Leave Application.DetermineLeaveReturnDate and EXT Leave Mgt.DayValue.
        // A leave type that is Inclusive of Saturday counts it as a full day.
        if dayOfWeek = 6 then begin
            if LeaveTypeSetup."Inclusive of Saturday" then
                exit(1);
            exit(0.5);
        end;
        if dayOfWeek = 7 then begin
            if LeaveTypeSetup."Inclusive of Sunday" then
                exit(1);
            exit(0);
        end;

        exit(1);
    end;

    local procedure PortalLeaveCalendarNonWorking(leaveDate: Date): Boolean
    var
        LeaveCalendar: Record "HR Leave Calendar.";
        LeaveCalendarLine: Record "HR Leave Calendar Lines";
    begin
        LeaveCalendar.Reset();
        LeaveCalendar.SetRange(Current, true);
        if not LeaveCalendar.FindFirst() then
            exit(false);

        LeaveCalendarLine.Reset();
        LeaveCalendarLine.SetRange(Code, LeaveCalendar.Code);
        LeaveCalendarLine.SetRange(Date, leaveDate);
        if LeaveCalendarLine.FindFirst() then
            exit(LeaveCalendarLine."Non Working");

        exit(false);
    end;

    local procedure PortalNextWorkingDate(fromDate: Date): Date
    var
        nextDate: Date;
        guard: Integer;
    begin
        nextDate := fromDate + 1;
        while PortalWorkingDayCapacity(nextDate) = 0 do begin
            nextDate += 1;
            guard += 1;
            if guard > 366 then
                Error('Could not find the next working day. Check the active leave calendar.');
        end;
        exit(nextDate);
    end;

    local procedure PortalWorkingDayCapacity(workingDate: Date): Decimal
    var
        dayOfWeek: Integer;
    begin
        if PortalLeaveCalendarNonWorking(workingDate) then
            exit(0);

        dayOfWeek := Date2DWY(workingDate, 1);
        if dayOfWeek = 7 then
            exit(0);
        // ABH: Saturday is half a working day, so the employee can return on a Saturday morning.
        if dayOfWeek = 6 then
            exit(0.5);

        exit(1);
    end;

    // TODO: Staff Portal: Appraisal and performance type?
    /*  procedure FnAppraisalEmployeeRating(docNo: Code[30]; "area": Code[50]; measure: Text; employeeRating: Decimal; employeeComments: Text) return: Boolean
     begin
         return := false;
         TbAppraisalScore.Reset;
         TbAppraisalScore.SetRange("Appraisal No", docNo);
         TbAppraisalScore.SetRange("Key Result Area", area);
         TbAppraisalScore.SetRange("Performance Measure", measure);
         if TbAppraisalScore.FindFirst then begin
             TbAppraisalScore."Employee Rating" := employeeRating;
             TbAppraisalScore.Validate("Employee Rating");
             TbAppraisalScore."Employee Comments" := employeeComments;
             TbAppraisalScore.Modify;
             return := true;
         end;
     end;

     procedure FnAppraisalSupervisorRating(docNo: Code[30]; "area": Code[50]; measure: Text; supervisorRating: Decimal; supervisorComments: Text) return: Boolean
     begin
         return := false;
         TbAppraisalScore.Reset;
         TbAppraisalScore.SetRange("Appraisal No", docNo);
         TbAppraisalScore.SetRange("Key Result Area", area);
         TbAppraisalScore.SetRange("Performance Measure", measure);
         if TbAppraisalScore.FindFirst then begin
             TbAppraisalScore."Supervisor Rating" := supervisorRating;
             TbAppraisalScore.Validate("Supervisor Rating");
             TbAppraisalScore."Supervisor Comments" := supervisorComments;
             TbAppraisalScore.Modify;
             return := true;
         end;
     end;

     procedure FnAppraisalSubmit(docNo: Code[30]; employeeNo: Code[30]) return: Boolean
     begin
         return := false;
         TbAppraisalHe.Reset;
         TbAppraisalHe.SetRange("Appraisal No", docNo);
         if TbAppraisalHe.FindFirst then begin
             if TbAppraisalHe."Employee No" = employeeNo then
                 TbAppraisalHe.Status := TbAppraisalHe.Status::"Pending Approval";
             if TbAppraisalHe.Supervisor = employeeNo then
                 TbAppraisalHe.Status := TbAppraisalHe.Status::Closed;
             TbAppraisalHe.Modify;
             return := true;
         end;
     end;
  */
    procedure FnAttachment("action": Text; attachmentID: Integer; accountNo: Code[30]; description: Text[250]; b64File: Text; fileName: Text; TableID: Integer) return_value: Boolean
    var
        FromRecRef: RecordRef;
        Bytes: dotnet Array;
        Convert: dotnet Convert;
        MemoryStream: dotnet MemoryStream;
        Ostream: OutStream;
        FileManagement: Codeunit "File Management";
    begin
        return_value := false;
        DocumentAttachment.Reset;
        case action of
            'insert':
                begin
                    Clear(DocumentAttachment);
                    DocumentAttachment.Init;
                    DocumentAttachment.Validate("File Extension", FileManagement.GetExtension(fileName));
                    DocumentAttachment.Validate("File Name", CopyStr(FileManagement.GetFileNameWithoutExtension(fileName), 1, MaxStrLen(fileName)));
                    DocumentAttachment.Validate("Table ID", TableID);
                    DocumentAttachment.Validate("No.", accountNo);

                    Bytes := Convert.FromBase64String(b64File);
                    MemoryStream := MemoryStream.MemoryStream(Bytes);
                    DocumentAttachment."Document Reference ID".ImportStream(MemoryStream, '', fileName);
                    DocumentAttachment.Insert(true);
                    if FileManagement.DeleteServerFile(fileName) then
                        return_value := true;
                end;
            'delete':
                begin
                    DocumentAttachment.SetRange("Table ID", TableID);
                    DocumentAttachment.SetRange("No.", accountNo);
                    DocumentAttachment.SetRange(ID, attachmentID);
                    if DocumentAttachment.FindFirst then begin
                        DocumentAttachment.Delete;
                        return_value := true;
                    end;
                end;
        end;
        exit(return_value);
    end;

    procedure FnCheckinCheckout(employeeNo: Code[30]; type: Text; myUserID: Code[50]; location: Text) return_value: Text
    var
        TbHrAtteLedg2: Record "HR Attendance Ledger";
        TbHrAtteLedg: Record "HR Attendance Ledger";
        reportingTime: Time;
        reportingGraceTime: Time;
        closingTime: Time;
        closingGraceTime: Time;
        automaticClosingTime: Time;
        timeDifference: Integer;
    begin
        return_value := '';
        reportingTime := 083000T;
        reportingGraceTime := 085000T;
        closingTime := 173000T;
        closingGraceTime := 172000T;
        automaticClosingTime := 190000T;
        if (type = 'checkin') and (Time >= automaticClosingTime) then
            Error('Check-in is not available after the automatic 7:00 PM sign-out time.');
        //
        TbHrAtteLedg2.RESET();
        TbHrAtteLedg2.SETRANGE(TbHrAtteLedg2."Staff No.", employeeNo);
        TbHrAtteLedg2.SETRANGE(TbHrAtteLedg2.Date, TODAY);
        IF NOT TbHrAtteLedg2.FINDFIRST() THEN BEGIN
            IF (type = 'checkout') THEN BEGIN
                // Close a prior-day open session when the employee forgot to sign out.
                TbHrAtteLedg.RESET();
                TbHrAtteLedg.SETRANGE("Staff No.", employeeNo);
                TbHrAtteLedg.SETFILTER("Time Out", '%1', 0T);
                TbHrAtteLedg.SETFILTER("Time In", '<>%1', 0T);
                IF TbHrAtteLedg.FINDLAST() THEN BEGIN
                    TbHrAtteLedg.VALIDATE("Staff No.");
                    IF TbHrAtteLedg."Time In" > automaticClosingTime THEN
                        TbHrAtteLedg."Time Out" := 235959T
                    ELSE
                        TbHrAtteLedg."Time Out" := automaticClosingTime;
                    TbHrAtteLedg.VALIDATE("Time Out");
                    return_value := 'Closed open session from ' + FORMAT(TbHrAtteLedg.Date);
                    IF TbHrAtteLedg.Date <> TODAY THEN
                        return_value += ' (signed out on ' + FORMAT(TODAY) + ')';
                    TbHrAtteLedg."Location Coordinates" := location;
                    TbHrAtteLedg."Sign out Comments" := return_value;
                    TbHrAtteLedg.MODIFY(TRUE);
                    return_value := 'Signed out successfully - ' + return_value;
                    EXIT(return_value);
                END;
                ERROR('You cannot checkout before checking in.');
            END;
            TbHRSetup.GET();
            TbHRSetup.TESTFIELD(TbHRSetup."Attendance Nos");
            NextNo := CuNoSeriesMgt.GetNextNo(TbHRSetup."Attendance Nos", TODAY, TRUE);
            TbHrAtteLedg."No." := NextNo;
            TbHrAtteLedg."Staff No." := employeeNo;
            TbHrAtteLedg.VALIDATE("Staff No.");
            TbHrAtteLedg.Date := TODAY;
            TbHrAtteLedg."login date time" := CurrentDateTime;
            TbHrAtteLedg."Time In" := TIME;
            TbHrAtteLedg."Time Out" := 0T;
            TbHrAtteLedg."Hours Worked" := 0;
            // TbHrAtteLedg."Signed in by" := myUserID;
            timeDifference := ROUND((TbHrAtteLedg."Time In" - reportingTime) / 60000, 1, '=');
            IF TbHrAtteLedg."Time In" > reportingGraceTime THEN
                return_value := 'Signed in late by ' + FORMAT(timeDifference) + ' minutes'
            ELSE IF TbHrAtteLedg."Time In" > reportingTime THEN
                return_value := 'Signed in within the 8:50 AM grace period'
            ELSE
                return_value := 'Signed in on time';
            TbHrAtteLedg."Location Coordinates" := location;
            TbHrAtteLedg."Sign in Comments" := return_value;
            TbHrAtteLedg.INSERT(TRUE);
            return_value := 'Signed in successfully - ' + return_value;
        END ELSE BEGIN
            IF (type = 'checkin') THEN
                ERROR('You have already signed in at %1', TbHrAtteLedg2."Time In");
            IF (type = 'checkout') AND (TbHrAtteLedg2."Time In" = 0T) THEN
                ERROR('You cannot sign out before signing in.');
            IF (type = 'checkout') AND (TbHrAtteLedg2."Time Out" <> 0T) THEN
                ERROR('You have already signed out at %1', TbHrAtteLedg2."Time Out");
            TbHrAtteLedg2.VALIDATE("Staff No.");
            TbHrAtteLedg2.Date := TODAY;
            TbHrAtteLedg2."Time Out" := TIME;
            TbHrAtteLedg2.VALIDATE("Time Out");
            // TbHrAtteLedg2."Signed Out By" := myUserID;
            timeDifference := ROUND((closingTime - TbHrAtteLedg2."Time Out") / 60000, 1, '=');
            IF TbHrAtteLedg2."Time Out" < closingGraceTime THEN
                return_value := 'You have signed out early by ' + FORMAT(timeDifference) + ' minutes'
            ELSE IF TbHrAtteLedg2."Time Out" < closingTime THEN
                return_value := 'Signed out within the 5:20 PM grace period'
            ELSE
                return_value := 'Signed out on time';
            TbHrAtteLedg2."Location Coordinates" := location;
            TbHrAtteLedg2."Sign out Comments" := return_value;
            // TbHrAtteLedg2.l
            TbHrAtteLedg2.MODIFY(TRUE);
            return_value := 'Signed out successfully - ' + return_value;
        END;

    end;

    procedure RunAttendanceAutoSignOut() return_value: Integer
    var
        AttendanceLedger: Record "HR Attendance Ledger";
        AutomaticClosingTime: Time;
    begin
        return_value := 0;
        AutomaticClosingTime := 190000T;
        if Time < AutomaticClosingTime then
            exit(return_value);

        AttendanceLedger.Reset();
        AttendanceLedger.SetFilter(Date, '<=%1', Today);
        AttendanceLedger.SetFilter("Time In", '<>%1', 0T);
        AttendanceLedger.SetRange("Time Out", 0T);
        if AttendanceLedger.FindSet(true) then
            repeat
                if AttendanceLedger."Time In" > AutomaticClosingTime then
                    AttendanceLedger."Time Out" := 235959T
                else
                    AttendanceLedger."Time Out" := AutomaticClosingTime;
                AttendanceLedger.Validate("Time Out");
                AttendanceLedger."Sign out Comments" := 'Automatically signed out at 7:00 PM';
                AttendanceLedger.Modify(true);
                return_value += 1;
            until AttendanceLedger.Next() = 0;
    end;

    procedure FnGetDocumentAttachmentBase64(docNo: Code[30]; tableID: Integer) BaseImage: Text;
    var
        FromRecRef: RecordRef;
        CuFileManagement: Codeunit "File Management";
        Bytes: DotNet Array;
        Convert: DotNet Convert;
        MemoryStream: DotNet MemoryStream;
        Ostream: OutStream;
        isTableFound: Boolean;
        MyInStream: InStream;
        tableFound: Boolean;
        imageID: GUID;
        Istream: InStream;
        CuTempBlob: Codeunit "Temp Blob";
        TbDocumentAttachment: record "Document Attachment";
        TbTenantMedia: Record "Tenant Media";
    begin
        TbHRSetup.Get();
        TbHRSetup.TestField("Portal Reports File Path");

        FILESPATH := TbHRSetup."Portal Reports File Path";

        DocumentAttachment.RESET();
        DocumentAttachment.SETRANGE("Table ID", tableID);
        // DocumentAttachment.SetRange(Current, true);
        DocumentAttachment.SETRANGE("No.", docNo);
        if DocumentAttachment.FINDFIRST() then begin
            /*  if DocumentAttachment."Document Reference ID".HASVALUE then begin
                 imageID := TbDocumentAttachment."Document Reference ID".MEDIAID;
                 if TbTenantMedia.GET(imageID) then begin
                     TbTenantMedia.CALCFIELDS(Content);
                     TbTenantMedia.Content.CREATEINSTREAM(Istream);
                     MemoryStream := MemoryStream.MemoryStream();
                     COPYSTREAM(MemoryStream, Istream);
                     Bytes := MemoryStream.GetBuffer();
                     BaseImage := Convert.ToBase64String(Bytes);
                 end;
             end; */
            if DocumentAttachment."Document Reference ID".HasValue then begin
                // DocumentAttachment.CalcFields("Document Reference ID");
                CuTempBlob.CreateOutStream(MyOutstream);
                DocumentAttachment."Document Reference ID".ExportStream(MyOutstream);

                FileName := FILESPATH + DocumentAttachment."File Name" + DocumentAttachment."File Extension";

                // CuFileManagement.BLOBImportFromServerFile(CuTempBlob, FileName);
                CuTempBlob.CreateInStream(MyInStream);
                MemoryStream := MemoryStream.MemoryStream();
                COPYSTREAM(MemoryStream, MyInStream);
                Bytes := MemoryStream.GetBuffer();
                BaseImage := Convert.ToBase64String(Bytes);
                IF EXISTS(filename) THEN
                    ERASE(filename);
            end;
        end;

    end;

    procedure FnSalaryAdvanceHeader(staffNo: Code[30]; purpose: Text; myAction: Text; recId: Text; percentageSalary: Decimal) return_value: Text
    var
        StaffAdvanceHeader: Record "Staff Advance Header";
        StaffAdvanceLines: Record "Staff Advance Lines";
        Emp: Record "HR-Employee";
        AdvanceHolder: Code[20];
    begin
        return_value := '';
        case myAction of
            'create':
                begin
                    AdvanceHolder := ResolveSalaryAdvanceHolder(staffNo);
                    StaffAdvanceHeader.Init();
                    StaffAdvanceHeader."Staff ID" := CopyStr(staffNo, 1, MaxStrLen(StaffAdvanceHeader."Staff ID"));
                    StaffAdvanceHeader."Account Type" := StaffAdvanceHeader."Account Type"::Customer;
                    StaffAdvanceHeader."Customer No" := AdvanceHolder;
                    StaffAdvanceHeader.Validate("Account No.", AdvanceHolder);
                    StaffAdvanceHeader.Date := WorkDate();
                    StaffAdvanceHeader.Purpose := purpose;
                    // Imprest pattern: set account before Insert, force again after OnInsert.
                    if not StaffAdvanceHeader.Insert(true) then
                        Error('SALADV: could not insert salary advance for employee %1 (holder %2).', staffNo, AdvanceHolder);

                    StaffAdvanceHeader."Staff ID" := CopyStr(staffNo, 1, MaxStrLen(StaffAdvanceHeader."Staff ID"));
                    StaffAdvanceHeader."Account Type" := StaffAdvanceHeader."Account Type"::Customer;
                    StaffAdvanceHeader."Customer No" := AdvanceHolder;
                    StaffAdvanceHeader.Validate("Account No.", AdvanceHolder);
                    if Emp.Get(CopyStr(staffNo, 1, MaxStrLen(Emp."No."))) then begin
                        if (StaffAdvanceHeader."Global Dimension 1 Code" = '') and (Emp."Global Dimension 1 Code" <> '') then
                            StaffAdvanceHeader.Validate("Global Dimension 1 Code", Emp."Global Dimension 1 Code");
                        if (StaffAdvanceHeader."Shortcut Dimension 2 Code" = '') and (Emp."Global Dimension 2 Code" <> '') then
                            StaffAdvanceHeader.Validate("Shortcut Dimension 2 Code", Emp."Global Dimension 2 Code");
                    end;
                    if StaffAdvanceHeader.Date = 0D then
                        StaffAdvanceHeader.Date := WorkDate();
                    StaffAdvanceHeader.Purpose := purpose;
                    StaffAdvanceHeader.Modify(true);

                    if StaffAdvanceHeader."Account No." = '' then
                        Error('SALADV: Account No. is still blank after insert for employee %1. Holder should be %2.', staffNo, AdvanceHolder);

                    StaffAdvanceLines.Init();
                    StaffAdvanceLines.No := StaffAdvanceHeader."No.";
                    StaffAdvanceLines."Advance Holder" := AdvanceHolder;
                    StaffAdvanceLines."Advance Type" := 'SALARY';
                    // Sets G/L from Receipts/Payment Types when Finance configured it; otherwise
                    // leaves Account No blank so the portal draft still creates.
                    StaffAdvanceLines.Validate("Advance Type");
                    StaffAdvanceLines."Date Taken" := StaffAdvanceHeader.Date;
                    StaffAdvanceLines."Percentage of Salary" := percentageSalary;
                    StaffAdvanceLines.Validate("Percentage of Salary");
                    StaffAdvanceLines.Purpose := purpose;
                    StaffAdvanceLines.Insert(true);
                    return_value := StaffAdvanceHeader."No.";
                end;
            'edit':
                begin
                    StaffAdvanceHeader.Reset();
                    StaffAdvanceHeader.SetRange(SystemId, recId);
                    if StaffAdvanceHeader.FindFirst() then begin
                        StaffAdvanceHeader.Purpose := Purpose;
                        if Emp.Get(StaffAdvanceHeader."Staff ID") then begin
                            if (StaffAdvanceHeader."Global Dimension 1 Code" = '') and (Emp."Global Dimension 1 Code" <> '') then
                                StaffAdvanceHeader.Validate("Global Dimension 1 Code", Emp."Global Dimension 1 Code");
                            if (StaffAdvanceHeader."Shortcut Dimension 2 Code" = '') and (Emp."Global Dimension 2 Code" <> '') then
                                StaffAdvanceHeader.Validate("Shortcut Dimension 2 Code", Emp."Global Dimension 2 Code");
                        end;

                        StaffAdvanceLines.Reset();
                        StaffAdvanceLines.SetRange("Advance Type", 'SALARY');
                        StaffAdvanceLines.SetRange(No, StaffAdvanceHeader."No.");
                        if StaffAdvanceLines.FindFirst() then begin
                            StaffAdvanceLines."Percentage of Salary" := percentageSalary;
                            StaffAdvanceLines.Validate("Percentage of Salary");
                            StaffAdvanceLines.Purpose := purpose;
                            StaffAdvanceLines.Modify();
                            if StaffAdvanceHeader.Modify(true) then
                                return_value := StaffAdvanceHeader."No.";
                        end;
                    end;
                end;
        end;
    end;

    /// <summary>
    /// The customer that holds a staff member's salary advance: the employee's Customer No.,
    /// else a customer linked by Staff No., else the User Setup Imprest Account (as for imprest).
    /// Each problem gets its own message naming the employee and the customer.
    /// </summary>
    local procedure ResolveSalaryAdvanceHolder(staffNo: Code[30]): Code[20]
    var
        AdvEmployee: Record "HR-Employee";
        AdvCustomer: Record Customer;
        AdvUserSetup: Record "User Setup";
        HolderNo: Code[30];
    begin
        if staffNo = '' then
            Error('The portal did not send a staff number for the salary advance. Sign out of the portal, sign in again and retry.');
        if not AdvEmployee.Get(staffNo) then
            Error('Employee %1 was not found in Business Central. Contact HR.', staffNo);
        if AdvEmployee.Status <> AdvEmployee.Status::Active then
            Error('Employee %1 is %2 on the HR employee card. Only active employees can request a salary advance. Contact HR.', staffNo, AdvEmployee.Status);

        HolderNo := AdvEmployee."Customer No";
        if HolderNo = '' then begin
            AdvCustomer.SetRange("Staff No.", staffNo);
            if AdvCustomer.FindFirst() then
                HolderNo := AdvCustomer."No.";
        end;
        if HolderNo = '' then begin
            AdvUserSetup.SetRange("Employee No.", staffNo);
            if AdvUserSetup.FindFirst() then
                HolderNo := AdvUserSetup."Imprest Account";
        end;
        if HolderNo = '' then
            Error('Employee %1 has no Customer No. on the HR employee card, and no customer has Staff No. %1. HR must set the Customer No. before a salary advance can be created.', staffNo);
        if StrLen(HolderNo) > 20 then
            Error('Customer No. %1 on employee %2 is longer than 20 characters. HR must correct it on the employee card.', HolderNo, staffNo);

        AdvCustomer.Reset();
        if not AdvCustomer.Get(HolderNo) then
            Error('Employee %1 has Customer No. %2, but customer %2 does not exist in Business Central. Finance must create customer %2 (or HR must correct the Customer No.).', staffNo, HolderNo);
        if AdvCustomer.Blocked <> AdvCustomer.Blocked::" " then
            Error('Customer %1 (employee %2) is blocked (%3). Finance must unblock it before a salary advance can be created.', HolderNo, staffNo, AdvCustomer.Blocked);
        if AdvCustomer."Customer Posting Group" = '' then
            Error('Customer %1 (employee %2) has no Customer Posting Group. Finance must set it on the customer card before a salary advance can be created.', HolderNo, staffNo);
        exit(CopyStr(HolderNo, 1, 20));
    end;

    /// <summary>ESSP Staff Salary Advance (1.0.3.652): employee facts and policy limits for the form.</summary>
    procedure PortalSalaryAdvanceContext(employeeNo: Code[20]; docNo: Code[20]) return_value: Text
    var
        SalaryAdvanceMgt: Codeunit "ABH Salary Advance Mgt";
    begin
        exit(SalaryAdvanceMgt.ContextJson(employeeNo, docNo));
    end;

    /// <summary>ESSP Staff Salary Advance (1.0.3.652): save the form on the employee's draft salary advance.</summary>
    procedure PortalSalaryAdvanceDetails(employeeNo: Code[20]; docNo: Code[20]; detailsJson: Text) return_value: Text
    var
        SalaryAdvanceMgt: Codeunit "ABH Salary Advance Mgt";
    begin
        exit(SalaryAdvanceMgt.SaveDetails(employeeNo, docNo, detailsJson));
    end;

    procedure FnSalaryAdvanceApprovalAction(docNo: Code[30]; action: Text) return_value: Boolean
    var
        StaffAdvanceHeader: Record "Staff Advance Header";
        SalaryAdvanceMgt: Codeunit "ABH Salary Advance Mgt";
    begin
        return_value := false;

        StaffAdvanceHeader.Reset;
        StaffAdvanceHeader.SetRange(StaffAdvanceHeader."No.", docNo);
        if StaffAdvanceHeader.FindFirst() then begin
            // 1.0.3.689 (ESSP tracker 6 Dec 2026): Line Manager → HR Manager → CFO, and a clear error
            // (not a silent false) when the Staff Advance workflow is not enabled.
            if action = 'request' then begin
                SalaryAdvanceMgt.SendForApproval(StaffAdvanceHeader);
                return_value := true;
            end;

            if action = 'cancel' then begin
                VarVariant := StaffAdvanceHeader;
                if not CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then
                    Error('Salary advance %1 cannot be cancelled: no Business Central approval workflow is Enabled for Staff Advance.', docNo);
                CuCustomApprovals.OnCancelDocApprovalRequest(VarVariant);
                return_value := true;
            end;
        end else begin
            Error('Adavance Request was not found');
        end;
    end;

    procedure FnGetEmployeeLeaveBalances(employeeNo: Code[30]) return_value: Text
    var
        HREmployee: Record "HR-Employee";
        LeaveEntitlement: Decimal;
        CarryForward: Decimal;
        TotalAvailableLeaveBalance: Decimal;
        LeaveAccruedToDate: Decimal;
        TotalLeaveTakenToDate: Decimal;
        AvailableLeaveBalance: Decimal;
        AccruedDays: Decimal;
        CarryForwardBalance: Decimal;
    begin
        if not HREmployee.Get(employeeNo) then
            Error('Employee %1 was not found.', employeeNo);

        CalculatePortalAnnualLeaveMetrics(
            HREmployee,
            LeaveEntitlement,
            CarryForward,
            TotalAvailableLeaveBalance,
            LeaveAccruedToDate,
            TotalLeaveTakenToDate,
            AvailableLeaveBalance,
            AccruedDays,
            CarryForwardBalance);

        // Keep every legacy key and append explicit employee-facing metrics. Older
        // portals continue to read AnnualLeaveBalance/EarnedLeaveDays; updated portals
        // use AvailableLeaveBalance as the only annual-leave application limit.
        return_value :=
          StrSubstNo(
            'AnnualLeaveBalance=%1#LeaveBalance=%2#EarnedLeaveDays=%3#AccruedDays=%4#CarryForwardBalance=%5#LeaveEntitlement=%6#CarryForward=%7#TotalAvailableLeaveBalance=%1#LeaveAccruedToDate=%3#TotalLeaveTakenToDate=%8#AvailableLeaveBalance=%2',
            Format(TotalAvailableLeaveBalance, 0, 9),
            Format(AvailableLeaveBalance, 0, 9),
            Format(LeaveAccruedToDate, 0, 9),
            Format(AccruedDays, 0, 9),
            Format(CarryForwardBalance, 0, 9),
            Format(LeaveEntitlement, 0, 9),
            Format(CarryForward, 0, 9),
            Format(TotalLeaveTakenToDate, 0, 9));
        exit(return_value);
    end;

    procedure FnGetEmployeeMedicalBalances(employeeNo: Code[30]) return_value: Text
    var
        HREmployee: Record "HR-Employee";
        MedicalClaimMgt: Codeunit "Medical Claim Management";
        Result: JsonObject;
    begin
        if not HREmployee.Get(employeeNo) then
            Error('Employee %1 was not found.', employeeNo);

        // 1.0.3.638: available = allocation - posted claims - submitted claims (policy section 4),
        // plus the allocation / used breakdown. 'self' and 'dependant' keep their meaning.
        if MedicalClaimMgt.MedicalBudgetJson(HREmployee."No.", Result) then begin
            Result.WriteTo(return_value);
            exit(return_value);
        end;

        HREmployee.CalcFields("medical Claim balance-Self", "Medical Claim Balance-Dependant");
        Result.Add('self', HREmployee."medical Claim balance-Self");
        Result.Add('dependant', HREmployee."Medical Claim Balance-Dependant");
        Result.WriteTo(return_value);
        exit(return_value);
    end;

    /// <summary>
    /// Portal medical claim: list registered dependants for the employee with eligibility flags
    /// (Spouse / Father / Mother / Child under 18 with birth certificate).
    /// </summary>
    procedure FnGetMedicalClaimDependants(employeeNo: Code[30]) return_value: Text
    var
        HREmployee: Record "HR-Employee";
        MedicalClaimMgt: Codeunit "Medical Claim Management";
        Dependants: JsonArray;
        Wrapper: JsonObject;
    begin
        if not HREmployee.Get(employeeNo) then
            Error('Employee %1 was not found.', employeeNo);

        MedicalClaimMgt.EligibleMedicalDependantsJson(HREmployee."No.", Dependants);
        Wrapper.Add('employeeNo', HREmployee."No.");
        Wrapper.Add('dependants', Dependants);
        Wrapper.WriteTo(return_value);
    end;

    procedure GetLeaveBalance(employeeNo: Code[20]; leaveType: Code[30]) return_value: Text
    var
        Employee: Record "HR-Employee";
        LeaveTypeSetup: Record "Leave Types";
        HRLeaveCal: Record "HR Leave Calendar.";
        HRLeaveAlloc: Record "HR Leave Allocation";
        ExtLeaveMgt: Codeunit "EXT Leave Mgt";
        Result: JsonObject;
        ResultText: Text;
        AllocatedDays: Decimal;
        ReimbursedDays: Decimal;
        CarryForwardBalance: Decimal;
        CurrentTotalLeaveTaken: Decimal;
        CurrentLeaveBalance: Decimal;
        AnnualCardBalance: Decimal;
        AnnualLeaveEntitlement: Decimal;
        AnnualCarryForward: Decimal;
        AnnualLeaveAccruedToDate: Decimal;
        AnnualTotalLeaveTakenToDate: Decimal;
        AnnualAvailableLeaveBalance: Decimal;
        AnnualAccruedDays: Decimal;
        AnnualCarryForwardBalance: Decimal;
        IsAnnual: Boolean;
        IsExtHandled: Boolean;
    begin
        Employee.Get(employeeNo);
        CalculatePortalAnnualLeaveMetrics(
            Employee,
            AnnualLeaveEntitlement,
            AnnualCarryForward,
            AnnualCardBalance,
            AnnualLeaveAccruedToDate,
            AnnualTotalLeaveTakenToDate,
            AnnualAvailableLeaveBalance,
            AnnualAccruedDays,
            AnnualCarryForwardBalance);
        IsAnnual := false;
        if LeaveTypeSetup.Get(leaveType) then
            IsAnnual := LeaveTypeSetup.Annual or
              (UpperCase(LeaveTypeSetup.Code) = 'ANNUAL') or
              (UpperCase(LeaveTypeSetup.Code) = '0001') or
              (StrPos(UpperCase(LeaveTypeSetup.Description), 'ANNUAL') > 0);

        HRLeaveCal.SetRange(Current, true);
        if HRLeaveCal.FindFirst() then begin
            if HRLeaveCal.Count > 1 then
                Error('There are currently %1 Active Leave Calendars. Please ensure one calendar is Active.', HRLeaveCal.Count);

            if not IsAnnual then
                IsExtHandled := ExtLeaveMgt.GetLeaveTypeSummary(
                    employeeNo,
                    leaveType,
                    HRLeaveCal.Code,
                    AllocatedDays,
                    CarryForwardBalance,
                    CurrentTotalLeaveTaken,
                    ReimbursedDays,
                    CurrentLeaveBalance);

            if not IsExtHandled then begin
                HRLeaveAlloc.SetRange("No.", employeeNo);
                HRLeaveAlloc.SetRange("Calendar Code", HRLeaveCal.Code);
                HRLeaveAlloc.SetRange("Entry Type", HRLeaveAlloc."Entry Type"::"Negative Adjustment");
                HRLeaveAlloc.SetRange("Leave Type", leaveType);
                HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."Posting Type"::Normal);
                if HRLeaveAlloc.FindSet() then begin
                    HRLeaveAlloc.CalcSums("No. Of days");
                    CurrentTotalLeaveTaken := HRLeaveAlloc."No. Of days" * -1;
                end;

                HRLeaveAlloc.Reset();
                HRLeaveAlloc.SetRange("No.", employeeNo);
                HRLeaveAlloc.SetRange("Calendar Code", HRLeaveCal.Code);
                HRLeaveAlloc.SetRange("Leave Type", leaveType);
                HRLeaveAlloc.SetRange("Entry Type", HRLeaveAlloc."Entry Type"::"Positive Adjustment");
                HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."Posting Type"::Reimbursement);
                if HRLeaveAlloc.FindSet() then begin
                    HRLeaveAlloc.CalcSums("No. Of days");
                    ReimbursedDays := HRLeaveAlloc."No. Of days";
                end;

                HRLeaveAlloc.Reset();
                HRLeaveAlloc.SetRange("No.", employeeNo);
                HRLeaveAlloc.SetRange("Calendar Code", HRLeaveCal.Code);
                HRLeaveAlloc.SetRange("Entry Type", HRLeaveAlloc."Entry Type"::"Positive Adjustment");
                HRLeaveAlloc.SetRange("Leave Type", leaveType);
                HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."Posting Type"::Normal);
                if HRLeaveAlloc.FindSet() then begin
                    HRLeaveAlloc.CalcSums("No. Of days");
                    AllocatedDays := HRLeaveAlloc."No. Of days";
                end;

                HRLeaveAlloc.Reset();
                HRLeaveAlloc.SetRange("No.", employeeNo);
                HRLeaveAlloc.SetRange("Calendar Code", HRLeaveCal.Code);
                HRLeaveAlloc.SetRange("Leave Type", leaveType);
                HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."Posting Type"::"Carry Forward");
                if HRLeaveAlloc.FindSet() then begin
                    HRLeaveAlloc.CalcSums("No. Of days");
                    CarryForwardBalance := HRLeaveAlloc."No. Of days";
                end;
            end;
        end;

        // ABH production leave application flow uses Leave Type.Days when HR has not
        // generated a positive allocation row (notably Sick and other special types).
        // Returning zero here made the portal disagree with the BC application itself.
        if (AllocatedDays = 0) and (LeaveTypeSetup.Days > 0) then
            AllocatedDays := LeaveTypeSetup.Days;

        if IsAnnual then begin
            AllocatedDays := AnnualLeaveEntitlement;
            CarryForwardBalance := AnnualCarryForward;
            CurrentTotalLeaveTaken := AnnualTotalLeaveTakenToDate;
            CurrentLeaveBalance := AnnualAvailableLeaveBalance;
        end else if not IsExtHandled then
            CurrentLeaveBalance :=
              (AllocatedDays + ReimbursedDays + CarryForwardBalance) - CurrentTotalLeaveTaken;

        Result.Add('employeeNo', employeeNo);
        Result.Add('leaveType', leaveType);
        Result.Add('isAnnualLeave', IsAnnual);
        Result.Add('activeCalendarCode', HRLeaveCal.Code);
        Result.Add('allocatedDays', AllocatedDays);
        Result.Add('reimbursedDays', ReimbursedDays);
        Result.Add('carryForwardBalanceForType', CarryForwardBalance);
        Result.Add('currentTotalLeaveTaken', CurrentTotalLeaveTaken);
        Result.Add('currentLeaveBalance', CurrentLeaveBalance);
        Result.Add('cardAnnualLeaveBalance', AnnualCardBalance);
        Result.Add('accruedDays', AnnualAccruedDays);
        Result.Add('earnedLeaveDays', AnnualLeaveAccruedToDate);
        Result.Add('leaveAccruedToDate', AnnualLeaveAccruedToDate);
        Result.Add('carryForwardBalance', AnnualCarryForwardBalance);
        if IsAnnual then begin
            Result.Add('leaveEntitlement', AnnualLeaveEntitlement);
            Result.Add('carryForward', AnnualCarryForward);
            Result.Add('totalLeaveTakenToDate', AnnualTotalLeaveTakenToDate);
        end else begin
            Result.Add('leaveEntitlement', AllocatedDays);
            Result.Add('carryForward', CarryForwardBalance);
            Result.Add('totalLeaveTakenToDate', CurrentTotalLeaveTaken);
        end;
        Result.Add('totalAvailableLeaveBalance', AnnualCardBalance);
        // Type-specific available balance. Never reuse the annual card figure for
        // Sick/Paternity/etc. â€” that made every leave type show ~23.8 days.
        Result.Add('availableLeaveBalance', CurrentLeaveBalance);
        Result.Add('applicationLimit', CurrentLeaveBalance);
        Result.Add('annualAvailableLeaveBalance', AnnualAvailableLeaveBalance);
        if LeaveTypeSetup.Get(leaveType) then begin
            Result.Add('setupDays', LeaveTypeSetup.Days);
            Result.Add('unlimitedDays', LeaveTypeSetup."Unlimited Days");
        end;
        Result.WriteTo(ResultText);
        return_value := ResultText;
        exit(return_value);
    end;

    local procedure ApplyPortalLeaveFields(var LeaveApp: Record "HR Leave Application"; employeeNo: Code[100]; leaveType: Code[30]; reason: Text[250]; daysApplied: Decimal; startDate: DateTime; endDate: DateTime; returnDate: DateTime; reliever: Code[30]; isRequestLeaveAllowance: Boolean; isHalfDayLeave: Boolean; myUserID: Code[30]; familyMember: Text[30]; deliveryDate: DateTime)
    begin
        AssertPortalLeaveEligibility(employeeNo, leaveType, Dt2Date(startDate));
        LeaveApp."Employee No." := employeeNo;
        LeaveApp.Validate("Employee No.");
        LeaveApp."User ID" := myUserID;
        LeaveApp."Leave Type" := leaveType;
        LeaveApp.Validate("Leave Type");
        LeaveApp."Reason for leave" := CopyStr(reason, 1, MaxStrLen(LeaveApp."Reason for leave"));

        // Maternity leave derives its dates from Delivery Date, mourning leave derives its
        // entitled days from Family Member via Mourning Leave Setup. Both stay untouched
        // for every other leave type.
        if Dt2Date(deliveryDate) <> 0D then begin
            LeaveApp."Delivery Date" := Dt2Date(deliveryDate);
            LeaveApp.Validate("Delivery Date");
        end;
        if familyMember <> '' then
            if Evaluate(LeaveApp."Family Member", familyMember) then
                LeaveApp.Validate("Family Member");

        // Clear Days Applied before Start Date validation so table OnValidate cannot
        // reject via the broken earned-days calculation on an empty draft.
        Clear(LeaveApp."Days Applied");
        LeaveApp."Start Date" := Dt2Date(startDate);
        LeaveApp.Validate("Start Date");

        if Dt2Date(deliveryDate) = 0D then begin
            if Dt2Date(endDate) = 0D then
                Error('End Date is required. Recalculate the leave dates and try again.');
            LeaveApp."End Date" := Dt2Date(endDate);
        end else
            if (LeaveApp."End Date" = 0D) and (Dt2Date(endDate) <> 0D) then
                LeaveApp."End Date" := Dt2Date(endDate);

        ApplyPortalReturnDate(LeaveApp, returnDate, LeaveApp."End Date");
        if isHalfDayLeave then
            LeaveApp."Days Applied" := 0.5
        else
            LeaveApp."Days Applied" := daysApplied;

        AssertNoPortalLeaveDateOverlap(LeaveApp);
        PortalValidateDaysApplied(LeaveApp);
        LeaveApp.Reliever := reliever;
        LeaveApp.Validate(Reliever);
        LeaveApp."Request Leave Allowance" := isRequestLeaveAllowance;
    end;

    local procedure AssertPortalLeaveEligibility(employeeNo: Code[100]; leaveType: Code[30]; startDate: Date)
    var
        Employee: Record "HR-Employee";
    begin
        if not Employee.Get(employeeNo) then
            Error('Employee %1 was not found.', employeeNo);

        if PortalLeaveIsMarriage(leaveType) and
           (Employee."Marital Status" = Employee."Marital Status"::Married)
        then
            Error('Marriage leave is not available because the Employee Card is already marked Married.');

        if PortalLeaveIsSick(leaveType) and
           ((startDate < Today) or (startDate > Today + 1))
        then
            Error('Sick leave can only start today or tomorrow.');
    end;

    local procedure PortalLeaveIsMarriage(leaveType: Code[30]): Boolean
    var
        LeaveTypeSetup: Record "Leave Types";
        SearchText: Text;
    begin
        SearchText := UpperCase(leaveType);
        if LeaveTypeSetup.Get(leaveType) then
            SearchText += ' ' + UpperCase(LeaveTypeSetup.Description);
        exit((StrPos(SearchText, 'MARRIAGE') > 0) or (StrPos(SearchText, 'WEDDING') > 0));
    end;

    local procedure PortalLeaveIsSick(leaveType: Code[30]): Boolean
    var
        LeaveTypeSetup: Record "Leave Types";
        SearchText: Text;
    begin
        SearchText := UpperCase(leaveType);
        if LeaveTypeSetup.Get(leaveType) then
            SearchText += ' ' + UpperCase(LeaveTypeSetup.Description);
        exit(
            (StrPos(SearchText, 'SICK') > 0) or
            (StrPos(SearchText, 'MEDICAL') > 0) or
            (StrPos(SearchText, 'ILLNESS') > 0) or
            (StrPos(SearchText, 'HOSPITAL') > 0));
    end;

    local procedure AssertNoPortalLeaveDateOverlap(var LeaveApp: Record "HR Leave Application")
    var
        ExistingLeave: Record "HR Leave Application";
        ExistingEndDate: Date;
    begin
        if (LeaveApp."Start Date" = 0D) or (LeaveApp."End Date" = 0D) then
            exit;

        ExistingLeave.Reset();
        ExistingLeave.SetRange("Employee No.", LeaveApp."Employee No.");
        ExistingLeave.SetFilter(
            Status,
            '%1|%2|%3',
            ExistingLeave.Status::Open,
            ExistingLeave.Status::"Pending Approval",
            ExistingLeave.Status::Approved);
        ExistingLeave.SetFilter("Application Code", '<>%1', LeaveApp."Application Code");
        if ExistingLeave.FindSet() then
            repeat
                ExistingEndDate := ExistingLeave."End Date";
                if ExistingEndDate = 0D then
                    ExistingEndDate := ExistingLeave."Start Date";
                if (LeaveApp."Start Date" <= ExistingEndDate) and
                   (LeaveApp."End Date" >= ExistingLeave."Start Date")
                then
                    Error(
                        'These dates overlap leave application %1 (%2 to %3).',
                        ExistingLeave."Application Code",
                        ExistingLeave."Start Date",
                        ExistingEndDate);
            until ExistingLeave.Next() = 0;
    end;

    local procedure PortalValidateDaysApplied(var LeaveApp: Record "HR Leave Application")
    var
        HRLeaveCal: Record "HR Leave Calendar.";
        HRLeaveAlloc: Record "HR Leave Allocation";
        LeaveTypes: Record "Leave Types";
        HREmployee: Record "HR-Employee";
        ExtLeaveMgt: Codeunit "EXT Leave Mgt";
        LeaveEntitlement: Decimal;
        CarryForward: Decimal;
        TotalAvailableLeaveBalance: Decimal;
        LeaveAccruedToDate: Decimal;
        TotalLeaveTakenToDate: Decimal;
        AvailableLeaveBalance: Decimal;
        AccruedDays: Decimal;
        CarryForwardBalance: Decimal;
        IsAnnualLeave: Boolean;
        IsExtHandled: Boolean;
    begin
        LeaveApp.TestField("Leave Type");

        Clear(LeaveApp."Reimbursed Days");
        Clear(LeaveApp."Allocated Days");
        Clear(LeaveApp."Carry Forward Balance");
        Clear(LeaveApp."Current Leave Balance");
        Clear(LeaveApp."Current Total Leave Taken");

        HRLeaveCal.Reset();
        HRLeaveCal.SetRange(Current, true);
        if not HRLeaveCal.FindFirst() then
            Error('No Leave Calendar Exists');
        if HRLeaveCal.Count > 1 then
            Error('No active calendar exists');

        if LeaveTypes.Get(LeaveApp."Leave Type") then
            IsAnnualLeave := LeaveTypes.Annual or
                (UpperCase(LeaveTypes.Code) = 'ANNUAL') or
                (UpperCase(LeaveTypes.Code) = '0001') or
                (StrPos(UpperCase(LeaveTypes.Description), 'ANNUAL') > 0);

        if not IsAnnualLeave then
            IsExtHandled := ExtLeaveMgt.GetLeaveTypeSummary(
                CopyStr(LeaveApp."Employee No.", 1, 20),
                LeaveApp."Leave Type",
                HRLeaveCal.Code,
                LeaveApp."Allocated Days",
                LeaveApp."Carry Forward Balance",
                LeaveApp."Current Total Leave Taken",
                LeaveApp."Reimbursed Days",
                LeaveApp."Current Leave Balance");

        if not IsExtHandled then begin
            HRLeaveAlloc.Reset();
            HRLeaveAlloc.SetRange("No.", LeaveApp."Employee No.");
            HRLeaveAlloc.SetRange("Entry Type", HRLeaveAlloc."Entry Type"::"Negative Adjustment");
            HRLeaveAlloc.SetRange("Leave Type", LeaveApp."Leave Type");
            HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."Posting Type"::Normal);
            if HRLeaveAlloc.FindSet() then begin
                HRLeaveAlloc.CalcSums("No. Of days");
                LeaveApp."Current Total Leave Taken" := (HRLeaveAlloc."No. Of days") * -1;
            end;

            HRLeaveAlloc.Reset();
            HRLeaveAlloc.SetRange("No.", LeaveApp."Employee No.");
            HRLeaveAlloc.SetRange("Leave Type", LeaveApp."Leave Type");
            HRLeaveAlloc.SetRange("Entry Type", HRLeaveAlloc."Entry Type"::"Positive Adjustment");
            HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."Posting Type"::Reimbursement);
            if HRLeaveAlloc.FindSet() then begin
                HRLeaveAlloc.CalcSums("No. Of days");
                LeaveApp."Reimbursed Days" := HRLeaveAlloc."No. Of days";
            end;

            HRLeaveAlloc.Reset();
            HRLeaveAlloc.SetRange("No.", LeaveApp."Employee No.");
            HRLeaveAlloc.SetRange("Entry Type", HRLeaveAlloc."Entry Type"::"Positive Adjustment");
            HRLeaveAlloc.SetRange("Leave Type", LeaveApp."Leave Type");
            HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."Posting Type"::Normal);
            if HRLeaveAlloc.FindSet() then begin
                HRLeaveAlloc.CalcSums("No. Of days");
                LeaveApp."Allocated Days" := HRLeaveAlloc."No. Of days";
            end;

            HRLeaveAlloc.Reset();
            HRLeaveAlloc.SetRange("No.", LeaveApp."Employee No.");
            HRLeaveAlloc.SetRange("Leave Type", LeaveApp."Leave Type");
            HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."Posting Type"::"Carry Forward");
            if HRLeaveAlloc.FindSet() then begin
                HRLeaveAlloc.CalcSums("No. Of days");
                LeaveApp."Carry Forward Balance" := HRLeaveAlloc."No. Of days";
            end;

            if (LeaveApp."Allocated Days" = 0) and (LeaveTypes.Days > 0) then
                LeaveApp."Allocated Days" := LeaveTypes.Days;
        end;

        if IsAnnualLeave then begin
            if not HREmployee.Get(LeaveApp."Employee No.") then
                Error('Employee %1 was not found.', LeaveApp."Employee No.");
            CalculatePortalAnnualLeaveMetrics(
                HREmployee,
                LeaveEntitlement,
                CarryForward,
                TotalAvailableLeaveBalance,
                LeaveAccruedToDate,
                TotalLeaveTakenToDate,
                AvailableLeaveBalance,
                AccruedDays,
                CarryForwardBalance);
            LeaveApp."Allocated Days" := LeaveEntitlement;
            LeaveApp."Carry Forward" := CarryForward;
            LeaveApp."Carry Forward Balance" := CarryForwardBalance;
            LeaveApp."Current Total Leave Taken" := TotalLeaveTakenToDate;
            LeaveApp."Earned Leave Days" := LeaveAccruedToDate;
            // This is intentionally the accrued/application balance, not the
            // employee's larger full-year Total Available Leave Balance.
            LeaveApp."Current Leave Balance" := AvailableLeaveBalance;
        end else if not IsExtHandled then
            LeaveApp."Current Leave Balance" :=
                (LeaveApp."Allocated Days" + LeaveApp."Reimbursed Days" + LeaveApp."Carry Forward Balance") -
                LeaveApp."Current Total Leave Taken";

        if (not LeaveTypes."Unlimited Days") and (LeaveApp."Current Leave Balance" < LeaveApp."Days Applied") then
            Error('Your current leave balance is less than days applied');

        LeaveApp."Application Date" := Today;
    end;

    local procedure CalculatePortalAnnualLeaveBalance(var HREmployee: Record "HR-Employee"): Decimal
    var
        LeaveEntitlement: Decimal;
        CarryForward: Decimal;
        TotalAvailableLeaveBalance: Decimal;
        LeaveAccruedToDate: Decimal;
        TotalLeaveTakenToDate: Decimal;
        AvailableLeaveBalance: Decimal;
        AccruedDays: Decimal;
        CarryForwardBalance: Decimal;
    begin
        CalculatePortalAnnualLeaveMetrics(
            HREmployee,
            LeaveEntitlement,
            CarryForward,
            TotalAvailableLeaveBalance,
            LeaveAccruedToDate,
            TotalLeaveTakenToDate,
            AvailableLeaveBalance,
            AccruedDays,
            CarryForwardBalance);
        exit(TotalAvailableLeaveBalance);
    end;

    local procedure CalculatePortalAnnualLeaveMetrics(
        var HREmployee: Record "HR-Employee";
        var LeaveEntitlement: Decimal;
        var CarryForward: Decimal;
        var TotalAvailableLeaveBalance: Decimal;
        var LeaveAccruedToDate: Decimal;
        var TotalLeaveTakenToDate: Decimal;
        var AvailableLeaveBalance: Decimal;
        var AccruedDays: Decimal;
        var CarryForwardBalance: Decimal)
    var
        ExtEmp: Record "EXT External Employee";
        ExtLeaveMgt: Codeunit "EXT Leave Mgt";
        YearBalance: Decimal;
    begin
        if ExtEmp.Get(HREmployee."No.") then begin
            ExtLeaveMgt.GetAnnualSummary(
                ExtEmp,
                LeaveEntitlement,
                CarryForward,
                AccruedDays,
                TotalLeaveTakenToDate,
                AvailableLeaveBalance,
                YearBalance);
            CarryForwardBalance := CarryForward;
            LeaveAccruedToDate := CarryForward + AccruedDays;
            if LeaveAccruedToDate < 0 then
                LeaveAccruedToDate := 0;
            TotalAvailableLeaveBalance := LeaveEntitlement + CarryForward;
            if TotalAvailableLeaveBalance < 0 then
                TotalAvailableLeaveBalance := 0;
            if AvailableLeaveBalance < 0 then
                AvailableLeaveBalance := 0;
            exit;
        end;

        // Read the same fields used by the ABH Employee Card. FlowFields are
        // recalculated here so SOAP does not depend on somebody opening the card.
        HREmployee.CalcFields("Current HR Calender");
        HREmployee.CalcFields(
            "Leave Allocation",
            "Carry forward",
            "Carry forward Balance",
            "Total Leave Taken");

        LeaveEntitlement := HREmployee."Leave Allocation";
        CarryForward := HREmployee."Carry forward";
        CarryForwardBalance := HREmployee."Carry forward Balance";
        TotalLeaveTakenToDate := Abs(HREmployee."Total Leave Taken");

        // Accrued Days = (Leave Entitlement / 365) Ã— No of Worked Days.
        // Fall back to the employee card Earned Leave Days when worked days are blank.
        if (LeaveEntitlement > 0) and (HREmployee."No of Worked Days" > 0) then
            AccruedDays := Round((LeaveEntitlement / 365) * HREmployee."No of Worked Days", 0.01)
        else
            AccruedDays := HREmployee."Earned Leave Days";

        // Annual Leave balance = Entitlement + Carry Forward (gross, before taken).
        TotalAvailableLeaveBalance := LeaveEntitlement + CarryForward;
        if TotalAvailableLeaveBalance < 0 then
            TotalAvailableLeaveBalance := 0;

        // Leave Accrued To-Date = Carry Forward + Accrued Days (gross carry, not CF Balance).
        LeaveAccruedToDate := CarryForward + AccruedDays;
        if LeaveAccruedToDate < 0 then
            LeaveAccruedToDate := 0;

        // Available / remain balance = Leave Accrued To-Date âˆ’ Leave Taken To-Date.
        AvailableLeaveBalance := LeaveAccruedToDate - TotalLeaveTakenToDate;
        if AvailableLeaveBalance < 0 then
            AvailableLeaveBalance := 0;
    end;

    procedure GetPurchaseProcurementProcess(requestNo: Code[50]) return_value: Text
    var
        ProcurementMgt: Codeunit "Portal Procurement Mgt.";
    begin
        exit(ProcurementMgt.GetProcess(requestNo));
    end;

    procedure UpdatePurchaseProcurementProcess(requestNo: Code[50]; actionCode: Text[50]; linkedDocumentNo: Code[50]; actionComment: Text[250]; actorUserID: Code[100]; actorJobTitle: Text[100]) return_value: Text
    var
        ProcurementMgt: Codeunit "Portal Procurement Mgt.";
    begin
        exit(ProcurementMgt.UpdateProcess(requestNo, actionCode, linkedDocumentNo, actionComment, actorUserID, actorJobTitle));
    end;

    procedure GetStoreRequisitionProcess(requestNo: Code[50]) return_value: Text
    var
        ProcurementMgt: Codeunit "Portal Procurement Mgt.";
    begin
        exit(ProcurementMgt.GetStoreProcess(requestNo));
    end;

    procedure UpdateStoreRequisitionProcess(requestNo: Code[50]; actionCode: Text[50]; linkedDocumentNo: Code[50]; actionComment: Text[250]; actorUserID: Code[100]; actorJobTitle: Text[100]) return_value: Text
    var
        ProcurementMgt: Codeunit "Portal Procurement Mgt.";
    begin
        exit(ProcurementMgt.UpdateStoreProcess(requestNo, actionCode, linkedDocumentNo, actionComment, actorUserID, actorJobTitle));
    end;

    /// <summary>
    /// Store Manager: Start Local Purchase (LPR) with the BC card prompts — source (LOCAL / FOREIGN),
    /// project (blank = non-project) and officer (PROCUREMENT / PROJECT, blank = follows the project).
    /// </summary>
    procedure StartPortalStoreLpr(requestNo: Code[50]; projectNo: Code[50]; actionComment: Text[250]; actorUserID: Code[100]; actorJobTitle: Text[100]; procurementSource: Text[30]; officerType: Text[30]) return_value: Text
    var
        ProcurementMgt: Codeunit "Portal Procurement Mgt.";
    begin
        exit(ProcurementMgt.StartStoreLpr(requestNo, projectNo, actionComment, actorUserID, actorJobTitle, procurementSource, officerType));
    end;

    /// <summary>
    /// Officer and approver user IDs from ABH Local Proc Setup, for the portal Start LPR prompts.
    /// </summary>
    procedure PortalLprOfficers() return_value: Text
    var
        Setup: Record "ABH Local Proc Setup";
        Root: JsonObject;
        JsonText: Text;
    begin
        if not Setup.Get('SETUP') then
            Clear(Setup);
        Root.Add('procurementOfficer', Setup."Procurement User ID");
        Root.Add('projectProcurementOfficer', Setup."Project Procurement User ID");
        Root.Add('operationsManager', Setup."Operations Manager User ID");
        Root.Add('fad', Setup."FAD User ID");
        Root.WriteTo(JsonText);
        return_value := JsonText;
    end;

    /// <summary>
    /// Local Purchase (LPR→RFQ→PO→pay) actions for the Self-Service Portal.
    /// actionCode examples: APPROVE_LPR_FAD, CONVERT_TO_RFQ, UPSERT_VENDOR_QUOTE, AUTO_SELECT_WINNER,
    /// SEND_TO_TECHNICAL, SEND_FOR_FAD_APPROVAL, SUBMIT_TECHNICAL_REVIEW, SELECT_WINNER_FAD,
    /// APPROVE_WINNER_FAD_FINAL, CREATE_PO, APPROVE_PO_FINANCE_CHECKER, APPROVE_PO_FAD,
    /// PREPARE_LOCAL_RECEIVE, CREATE_LOCAL_INVOICE, VERIFY_PO_GRN_INVOICE, APPROVE_PAYMENT_CEO,
    /// CLOSE_LPR_AFTER_PAYMENT, FIX_LOCAL_CURRENCY.
    /// </summary>
    procedure PortalLocalPurchaseAction(documentNo: Code[50]; actionCode: Text[50]; linkedDocumentNo: Code[50]; actionComment: Text[250]; actorUserID: Code[100]; payloadJson: Text) return_value: Text
    var
        ProcurementMgt: Codeunit "Portal Procurement Mgt.";
    begin
        exit(ProcurementMgt.RunLocalPurchaseAction(documentNo, actionCode, linkedDocumentNo, actionComment, actorUserID, payloadJson));
    end;

    procedure PortalListVendorQuotes(rfqNo: Code[50]) return_value: Text
    var
        ProcurementMgt: Codeunit "Portal Procurement Mgt.";
    begin
        exit(ProcurementMgt.ListVendorQuotes(rfqNo));
    end;

    procedure PortalLocalPurchaseChain(documentNo: Code[50]) return_value: Text
    var
        ProcurementMgt: Codeunit "Portal Procurement Mgt.";
    begin
        exit(ProcurementMgt.GetLocalPurchaseChain(documentNo));
    end;
    procedure PortalLocalPurchaseRoles(actorUserID: Code[100]) return_value: Text
    var
        ProcurementMgt: Codeunit "Portal Procurement Mgt.";
    begin
        exit(ProcurementMgt.GetLocalPurchaseRoles(actorUserID));
    end;

    procedure PortalLprProjects() return_value: Text
    var
        ProcurementMgt: Codeunit "Portal Procurement Mgt.";
    begin
        exit(ProcurementMgt.ListLprProjects());
    end;

    procedure PortalLprBankAccounts() return_value: Text
    var
        ProcurementMgt: Codeunit "Portal Procurement Mgt.";
    begin
        exit(ProcurementMgt.ListLprBankAccounts());
    end;

    procedure PortalLprVendors() return_value: Text
    var
        ProcurementMgt: Codeunit "Portal Procurement Mgt.";
    begin
        exit(ProcurementMgt.ListLprVendors());
    end;

    /// <summary>
    /// 1.0.3.613: stores for the Store Manager's Assign Store (storeCode, name, locationCode). ASSIGN_STORE takes
    /// the locationCode.
    /// </summary>
    procedure PortalLprReceivingStores() return_value: Text
    var
        ProcurementMgt: Codeunit "Portal Procurement Mgt.";
    begin
        exit(ProcurementMgt.ListReceivingStores());
    end;

    /// <summary>
    /// Store Manager's lists for item setup in Assign Store (categories, sub-categories, VAT, FA posting groups).
    /// </summary>
    procedure PortalReceiveItemOptions() return_value: Text
    var
        ProcurementMgt: Codeunit "Portal Procurement Mgt.";
    begin
        exit(ProcurementMgt.ListReceiveItemOptions());
    end;

    /// <summary>
    /// Payment terms, payment methods and shipment methods for the Purchase Order form in the portal
    /// (UPDATE_PO_HEADER paymentTermsCode / paymentMethodCode / shipmentMethodCode).
    /// </summary>
    procedure PortalLprPaymentOptions() return_value: Text
    var
        ProcurementMgt: Codeunit "Portal Procurement Mgt.";
    begin
        exit(ProcurementMgt.ListLprPaymentOptions());
    end;

    /// <summary>
    /// Local Purchase documents as PDF (base64): VENDOR_RFQ or RFQ_ANALYSIS for a Local RFQ, PO for a Local Purchase Order.
    /// </summary>
    procedure PortalLocalPurchasePdf(documentNo: Code[50]; documentKind: Text[30]) return_value: Text
    var
        ProcurementMgt: Codeunit "Portal Procurement Mgt.";
    begin
        exit(ProcurementMgt.LocalPurchasePdf(documentNo, documentKind));
    end;

    procedure PortalAttachVendorQuoteFile(rfqNo: Code[50]; lineNo: Integer; fileName: Text[250]; fileBase64: BigText; description: Text[250]) return_value: Text
    var
        ProcurementMgt: Codeunit "Portal Procurement Mgt.";
        ContentText: Text;
    begin
        fileBase64.GetSubText(ContentText, 1);
        exit(ProcurementMgt.AttachVendorQuoteFile(rfqNo, lineNo, fileName, ContentText, description));
    end;

    procedure CreateIctHelpdeskTicket(
        employeeNo: Code[20];
        dim1: Code[20];
        dim2: Code[20];
        priorityCode: Text[20];
        requestType: Text[50];
        subject: Text[150];
        description: Text[250];
        contactPhone: Text[50];
        contactEmail: Text[80];
        locationBranch: Text[100];
        requiredDate: Date;
        attachmentName: Text[250]
    ) return_value: Text
    var
        IctMgt: Codeunit "Portal ICT Helpdesk Mgt.";
        Hrset: Record "HR Setup";
        TicketNo: Code[20];
        Parsed: JsonObject;
        Token: JsonToken;
    begin
        return_value := IctMgt.CreateTicket(
            employeeNo, dim1, dim2, priorityCode, requestType, subject, description,
            contactPhone, contactEmail, locationBranch, requiredDate, attachmentName);
        if Parsed.ReadFrom(return_value) then
            if Parsed.Get('no', Token) then
                TicketNo := CopyStr(Token.AsValue().AsText(), 1, MaxStrLen(TicketNo));
        if (TicketNo <> '') and Hrset.Get() then
            if Hrset."ICT Email" <> '' then
                SendEmail(
                    Hrset."ICT Email",
                    CopyStr('ICT Helpdesk ' + TicketNo, 1, 50),
                    CopyStr('Ticket ' + TicketNo + ' (' + requestType + ') â€” ' + subject + '. Priority: ' + priorityCode + '.', 1, 1000));
    end;

    procedure GetIctHelpdeskTicket(docNo: Code[20]) return_value: Text
    var
        IctMgt: Codeunit "Portal ICT Helpdesk Mgt.";
    begin
        exit(IctMgt.GetTicket(docNo));
    end;

    procedure ListIctHelpdeskTickets(employeeNo: Code[20]; ictView: Boolean) return_value: Text
    var
        IctMgt: Codeunit "Portal ICT Helpdesk Mgt.";
    begin
        exit(IctMgt.ListTickets(employeeNo, ictView));
    end;

    procedure UpdateIctHelpdeskTicket(
        docNo: Code[20];
        actorEmployeeNo: Code[20];
        trackingStatus: Code[30];
        assignee: Code[20];
        ictTeam: Text[100];
        expectedResolve: Date;
        actionTaken: Text[250];
        rootCause: Text[250];
        resolutionRemarks: Text[250];
        closureReason: Text[150];
        satisfaction: Integer;
        userClosingRemarks: Text[250]
    ) return_value: Text
    var
        IctMgt: Codeunit "Portal ICT Helpdesk Mgt.";
    begin
        exit(IctMgt.UpdateTicket(
            docNo, actorEmployeeNo, trackingStatus, assignee, ictTeam, expectedResolve,
            actionTaken, rootCause, resolutionRemarks, closureReason, satisfaction, userClosingRemarks));
    end;

    procedure CancelIctHelpdeskTicket(docNo: Code[20]; cancelRemarks: Text[250]) return_value: Text
    var
        IctMgt: Codeunit "Portal ICT Helpdesk Mgt.";
    begin
        exit(IctMgt.CancelTicket(docNo, cancelRemarks));
    end;

    procedure ConfirmIctHelpdeskTicket(docNo: Code[20]; remarks: Text[250]; satisfaction: Integer) return_value: Text
    var
        IctMgt: Codeunit "Portal ICT Helpdesk Mgt.";
    begin
        exit(IctMgt.ConfirmTicket(docNo, remarks, satisfaction));
    end;

    procedure ListIctHelpdeskRequestTypes() return_value: Text
    var
        IctMgt: Codeunit "Portal ICT Helpdesk Mgt.";
    begin
        exit(IctMgt.ListRequestTypes());
    end;

    procedure ListIctHelpdeskOfficers() return_value: Text
    var
        IctMgt: Codeunit "Portal ICT Helpdesk Mgt.";
    begin
        exit(IctMgt.ListIctOfficers());
    end;

    local procedure ApplyPortalReturnDate(var LeaveApp: Record "HR Leave Application"; returnDate: DateTime; endDate: Date)
    var
        portalReturn: Date;
    begin
        if endDate = 0D then
            exit;

        portalReturn := Dt2Date(returnDate);
        if portalReturn = 0D then
            portalReturn := PortalNextWorkingDate(endDate);
        if portalReturn < endDate then
            Error('Return Date cannot be before End Date. Recalculate the leave dates and try again.');
        LeaveApp."Return Date" := portalReturn;
    end;

    procedure AcceptPortalRevisedItem(requestNo: Code[20]; actorUserID: Code[50]) return_value: Boolean
    var
        ReqHeader: Record "Store Requistion Header";
        StoreMgmt: Codeunit "Store Mgmt";
    begin
        if not ReqHeader.Get(requestNo) then
            Error('Store requisition %1 was not found.', requestNo);
        return_value := StoreMgmt.AcceptRevisedItemForPortal(ReqHeader, actorUserID);
    end;

    procedure DeclinePortalRevisedItem(requestNo: Code[20]; actorUserID: Code[50]) return_value: Boolean
    var
        ReqHeader: Record "Store Requistion Header";
        StoreMgmt: Codeunit "Store Mgmt";
    begin
        if not ReqHeader.Get(requestNo) then
            Error('Store requisition %1 was not found.', requestNo);
        StoreMgmt.DeclineRevisedItemForPortal(ReqHeader, actorUserID);
        return_value := true;
    end;

    /// <summary>
    /// Storekeeper: Submit to Store Manager (the store offer line must already exist).
    /// </summary>
    procedure PreparePortalStoreIssue(requestNo: Code[20]; actorUserID: Code[50]) return_value: Boolean
    var
        ReqHeader: Record "Store Requistion Header";
        StoreMgmt: Codeunit "Store Mgmt";
    begin
        if not ReqHeader.Get(requestNo) then
            Error('Store requisition %1 was not found.', requestNo);
        StoreMgmt.PrepareIssueForManagerForPortal(ReqHeader, actorUserID);
        return_value := true;
    end;

    /// <summary>
    /// Store manager: Accept Item (Store Manager). No voucher is created yet.
    /// </summary>
    procedure AcceptPortalStoreIssue(requestNo: Code[20]; actorUserID: Code[50]) return_value: Boolean
    var
        ReqHeader: Record "Store Requistion Header";
        StoreMgmt: Codeunit "Store Mgmt";
    begin
        if not ReqHeader.Get(requestNo) then
            Error('Store requisition %1 was not found.', requestNo);
        StoreMgmt.AcceptIssueAsManagerForPortal(ReqHeader, actorUserID);
        return_value := true;
    end;

    /// <summary>
    /// Requester: Confirm Receipt after the item is In Transit.
    /// </summary>
    procedure ConfirmPortalStoreReceipt(requestNo: Code[20]; actorUserID: Code[50]) return_value: Boolean
    var
        ReqHeader: Record "Store Requistion Header";
        StoreMgmt: Codeunit "Store Mgmt";
    begin
        if not ReqHeader.Get(requestNo) then
            Error('Store requisition %1 was not found.', requestNo);
        StoreMgmt.ConfirmReceiptForPortal(ReqHeader, actorUserID);
        return_value := true;
    end;

    /// <summary>
    /// Store portal features in this BC app, so the portal shows only what BC can do.
    /// </summary>
    procedure PortalStoreFeatures() return_value: Text
    var
        Root: JsonObject;
        Features: JsonArray;
        JsonText: Text;
    begin
        Features.Add('storeList');
        Features.Add('unitsOfMeasure');
        Features.Add('storeHandOff');
        Features.Add('storeOffers');
        Features.Add('startLprOptions');
        Features.Add('storeDocuments');
        Features.Add('storeRoles');
        Root.Add('features', Features);
        Root.WriteTo(JsonText);
        return_value := JsonText;
    end;

    /// <summary>
    /// Store Manager / Store Keeper roles of a portal user, from Warehouse Employees and the store cards.
    /// </summary>
    procedure PortalStoreRoles(actorUserID: Code[50]) return_value: Text
    var
        StoreMgmt: Codeunit "Store Mgmt";
    begin
        return_value := StoreMgmt.GetPortalStoreRoles(actorUserID);
    end;

    /// <summary>
    /// Storekeeper: the store's items (in stock first) for Add Item to Issue; a search looks at every item.
    /// </summary>
    procedure PortalStoreOfferItems(requestNo: Code[20]; actorUserID: Code[50]; searchText: Text[50]) return_value: Text
    var
        ReqHeader: Record "Store Requistion Header";
        StoreMgmt: Codeunit "Store Mgmt";
    begin
        if not ReqHeader.Get(requestNo) then
            Error('Store requisition %1 was not found.', requestNo);
        return_value := StoreMgmt.ListStoreOfferItemsForPortal(ReqHeader, actorUserID, searchText, 200);
    end;

    /// <summary>
    /// Storekeeper: Add Item to Issue (Store Offer line). Returns the new line number.
    /// </summary>
    procedure AddPortalStoreOffer(requestNo: Code[20]; actorUserID: Code[50]; itemNo: Code[20]; quantity: Decimal) return_value: Integer
    var
        ReqHeader: Record "Store Requistion Header";
        StoreMgmt: Codeunit "Store Mgmt";
    begin
        if not ReqHeader.Get(requestNo) then
            Error('Store requisition %1 was not found.', requestNo);
        return_value := StoreMgmt.AddStoreOfferForPortal(ReqHeader, actorUserID, itemNo, quantity);
    end;

    /// <summary>
    /// Storekeeper: remove a Store Offer line before the store manager accepts it.
    /// </summary>
    procedure RemovePortalStoreOffer(requestNo: Code[20]; actorUserID: Code[50]; lineNo: Integer) return_value: Boolean
    var
        ReqHeader: Record "Store Requistion Header";
        StoreMgmt: Codeunit "Store Mgmt";
    begin
        if not ReqHeader.Get(requestNo) then
            Error('Store requisition %1 was not found.', requestNo);
        StoreMgmt.RemoveStoreOfferForPortal(ReqHeader, actorUserID, lineNo);
        return_value := true;
    end;

    /// <summary>
    /// Storekeeper: Offer Another Item after the requester declined.
    /// </summary>
    procedure OfferAnotherPortalStoreItem(requestNo: Code[20]; actorUserID: Code[50]) return_value: Boolean
    var
        ReqHeader: Record "Store Requistion Header";
        StoreMgmt: Codeunit "Store Mgmt";
    begin
        if not ReqHeader.Get(requestNo) then
            Error('Store requisition %1 was not found.', requestNo);
        StoreMgmt.OfferAnotherItemForPortal(ReqHeader, actorUserID);
        return_value := true;
    end;

    /// <summary>
    /// Storekeeper: Close Request after the requester declined (no GIV).
    /// </summary>
    procedure ClosePortalStoreRequest(requestNo: Code[20]; actorUserID: Code[50]) return_value: Boolean
    var
        ReqHeader: Record "Store Requistion Header";
        StoreMgmt: Codeunit "Store Mgmt";
    begin
        if not ReqHeader.Get(requestNo) then
            Error('Store requisition %1 was not found.', requestNo);
        StoreMgmt.CloseDeclinedRequestForPortal(ReqHeader, actorUserID);
        return_value := true;
    end;

    /// <summary>
    /// Requester: store, Is Project and project code on an Open store requisition.
    /// </summary>
    procedure SetPortalStoreRequisitionDetails(requestNo: Code[20]; actorUserID: Code[50]; storeCode: Code[20]; isProject: Boolean; projectCode: Code[20]) return_value: Boolean
    var
        ReqHeader: Record "Store Requistion Header";
        StoreMgmt: Codeunit "Store Mgmt";
    begin
        if not ReqHeader.Get(requestNo) then
            Error('Store requisition %1 was not found.', requestNo);
        StoreMgmt.SetStoreAndProjectForPortal(ReqHeader, actorUserID, storeCode, isProject, projectCode);
        return_value := true;
    end;

    /// <summary>
    /// Stores a requester may pick (same filter as the Store lookup on the request).
    /// </summary>
    procedure PortalStoreList() return_value: Text
    var
        Store: Record "ABH Store";
        Root: JsonObject;
        Arr: JsonArray;
        Row: JsonObject;
        JsonText: Text;
    begin
        Store.SetRange(Active, true);
        Store.SetRange(Blocked, false);
        Store.SetRange("Allow Issue", true);
        Store.SetFilter("Location Code", '<>%1', '');
        if Store.FindSet() then
            repeat
                Clear(Row);
                Row.Add('code', Store.Code);
                Row.Add('name', Store.Name);
                Row.Add('locationCode', Store."Location Code");
                Row.Add('centralStore', Store."Central Store");
                Row.Add('defaultIssueStore', Store."Default Issue Store");
                Arr.Add(Row);
            until Store.Next() = 0;
        Root.Add('stores', Arr);
        Root.WriteTo(JsonText);
        return_value := JsonText;
    end;

    /// <summary>
    /// Units of measure for store requisition lines (same list as the UOM lookup).
    /// </summary>
    procedure PortalUnitsOfMeasure() return_value: Text
    var
        UnitOfMeasure: Record "Unit of Measure";
        Root: JsonObject;
        Arr: JsonArray;
        Row: JsonObject;
        JsonText: Text;
    begin
        if UnitOfMeasure.FindSet() then
            repeat
                Clear(Row);
                Row.Add('code', UnitOfMeasure.Code);
                Row.Add('description', UnitOfMeasure.Description);
                Arr.Add(Row);
            until UnitOfMeasure.Next() = 0;
        Root.Add('unitsOfMeasure', Arr);
        Root.WriteTo(JsonText);
        return_value := JsonText;
    end;

    /// <summary>
    /// Base64 PDF of the Item Borrowing Form (BORROWING) or the Store Issuance Voucher (GIV).
    /// </summary>
    procedure PortalStoreRequisitionPdf(requestNo: Code[20]; documentKind: Text[30]) return_value: Text
    var
        ReqHeader: Record "Store Requistion Header";
        BorrowingForm: Report "ABH Item Borrowing Form";
        StoreIssue: Report "Store Issue";
        TempBlob: Codeunit "Temp Blob";
        Base64Convert: Codeunit "Base64 Convert";
        HeaderRef: RecordRef;
        PdfOutStream: OutStream;
        PdfInStream: InStream;
    begin
        if not ReqHeader.Get(requestNo) then
            Error('Store requisition %1 was not found.', requestNo);
        ReqHeader.SetRecFilter();
        HeaderRef.GetTable(ReqHeader);
        TempBlob.CreateOutStream(PdfOutStream);
        case UpperCase(documentKind) of
            'BORROWING':
                begin
                    BorrowingForm.SetTableView(ReqHeader);
                    BorrowingForm.SaveAs('', ReportFormat::Pdf, PdfOutStream, HeaderRef);
                end;
            'GIV':
                begin
                    if ReqHeader."Store Issue No" = '' then
                        Error('Store requisition %1 has no GIV number yet.', requestNo);
                    StoreIssue.SetTableView(ReqHeader);
                    StoreIssue.SaveAs('', ReportFormat::Pdf, PdfOutStream, HeaderRef);
                end;
            else
                Error('Unknown store document %1. Use BORROWING or GIV.', documentKind);
        end;
        if not TempBlob.HasValue() then
            Error('Business Central did not produce the %1 PDF for store requisition %2.', documentKind, requestNo);
        TempBlob.CreateInStream(PdfInStream);
        return_value := Base64Convert.ToBase64(PdfInStream);
    end;

    // ------------------------------------------------------------------------------------------
    // Staff Overtime Stage 1 — Work authorization (Superior → FAD). Sheet only after Stage 2.
    // ------------------------------------------------------------------------------------------

    procedure PortalOvertimeContext(employeeNo: Code[20]; requesterUserId: Code[50]) return_value: Text
    var
        OvertimeRequestMgt: Codeunit "ABH Overtime Request Mgt";
    begin
        exit(OvertimeRequestMgt.ContextJson(employeeNo, requesterUserId));
    end;

    procedure PortalOvertimeList(employeeNo: Code[20]) return_value: Text
    var
        OvertimeRequestMgt: Codeunit "ABH Overtime Request Mgt";
    begin
        exit(OvertimeRequestMgt.ListJson(employeeNo));
    end;

    procedure PortalOvertimeByNo(requestNo: Code[20]) return_value: Text
    var
        OvertimeRequestMgt: Codeunit "ABH Overtime Request Mgt";
    begin
        exit(OvertimeRequestMgt.RequestByNoJson(requestNo));
    end;

    procedure PortalOvertimeSave(employeeNo: Code[20]; requesterUserId: Code[50]; requestNo: Code[20]; detailsJson: Text; submitRequest: Boolean) return_value: Text
    var
        OvertimeRequestMgt: Codeunit "ABH Overtime Request Mgt";
    begin
        exit(OvertimeRequestMgt.SaveRequest(employeeNo, requesterUserId, requestNo, detailsJson, submitRequest));
    end;

    procedure PortalOvertimeWithdraw(employeeNo: Code[20]; requestNo: Code[20]) return_value: Text
    var
        OvertimeRequestMgt: Codeunit "ABH Overtime Request Mgt";
    begin
        exit(OvertimeRequestMgt.WithdrawRequest(employeeNo, requestNo));
    end;

    procedure PortalOvertimeDelete(employeeNo: Code[20]; requestNo: Code[20]) return_value: Boolean
    var
        OvertimeRequestMgt: Codeunit "ABH Overtime Request Mgt";
    begin
        exit(OvertimeRequestMgt.DeleteRequest(employeeNo, requestNo));
    end;

    procedure PortalOvertimeApprovals(approverUserIds: Text; scope: Text[20]) return_value: Text
    var
        OvertimeRequestMgt: Codeunit "ABH Overtime Request Mgt";
    begin
        exit(OvertimeRequestMgt.ApprovalsJson(approverUserIds, scope));
    end;

    procedure PortalOvertimeDecide(approverUserIds: Text; requestNo: Code[20]; approve: Boolean; remarks: Text[250]) return_value: Text
    var
        OvertimeRequestMgt: Codeunit "ABH Overtime Request Mgt";
    begin
        exit(OvertimeRequestMgt.DecideRequest(approverUserIds, requestNo, approve, remarks));
    end;

    // ------------------------------------------------------------------------------------------
    // Staff Overtime Stage 2 — Payment Request (Superior). Hours → overtime sheet on approve.
    // ------------------------------------------------------------------------------------------

    /// <summary>1.0.3.654: the approver sends the overtime request (Stage 1) back to the employee for correction.</summary>
    procedure PortalOvertimeSendBack(approverUserIds: Text; requestNo: Code[20]; remarks: Text[250]) return_value: Text
    var
        OvertimeRequestMgt: Codeunit "ABH Overtime Request Mgt";
    begin
        exit(OvertimeRequestMgt.SendBackRequest(approverUserIds, requestNo, remarks));
    end;

    /// <summary>1.0.3.654: the approver sends the overtime payment request (Stage 2) back to the employee for correction.</summary>
    procedure PortalOTPaymentSendBack(approverUserIds: Text; paymentNo: Code[20]; remarks: Text[250]) return_value: Text
    var
        PaymentMgt: Codeunit "ABH OT Payment Request Mgt";
    begin
        exit(PaymentMgt.SendBackPayment(approverUserIds, paymentNo, remarks));
    end;

    procedure PortalOTPaymentContext(employeeNo: Code[20]; requesterUserId: Code[50]; otRequestNo: Code[20]) return_value: Text
    var
        PaymentMgt: Codeunit "ABH OT Payment Request Mgt";
    begin
        exit(PaymentMgt.ContextJson(employeeNo, requesterUserId, otRequestNo));
    end;

    procedure PortalOTPaymentList(employeeNo: Code[20]) return_value: Text
    var
        PaymentMgt: Codeunit "ABH OT Payment Request Mgt";
    begin
        exit(PaymentMgt.ListJson(employeeNo));
    end;

    procedure PortalOTPaymentByNo(paymentNo: Code[20]) return_value: Text
    var
        PaymentMgt: Codeunit "ABH OT Payment Request Mgt";
    begin
        exit(PaymentMgt.PaymentByNoJson(paymentNo));
    end;

    procedure PortalOTPaymentSave(employeeNo: Code[20]; requesterUserId: Code[50]; paymentNo: Code[20]; detailsJson: Text; submitRequest: Boolean) return_value: Text
    var
        PaymentMgt: Codeunit "ABH OT Payment Request Mgt";
    begin
        exit(PaymentMgt.SavePayment(employeeNo, requesterUserId, paymentNo, detailsJson, submitRequest));
    end;

    procedure PortalOTPaymentWithdraw(employeeNo: Code[20]; paymentNo: Code[20]) return_value: Text
    var
        PaymentMgt: Codeunit "ABH OT Payment Request Mgt";
    begin
        exit(PaymentMgt.WithdrawPayment(employeeNo, paymentNo));
    end;

    procedure PortalOTPaymentDelete(employeeNo: Code[20]; paymentNo: Code[20]) return_value: Boolean
    var
        PaymentMgt: Codeunit "ABH OT Payment Request Mgt";
    begin
        exit(PaymentMgt.DeletePayment(employeeNo, paymentNo));
    end;

    procedure PortalOTPaymentApprovals(approverUserIds: Text; scope: Text[20]) return_value: Text
    var
        PaymentMgt: Codeunit "ABH OT Payment Request Mgt";
    begin
        exit(PaymentMgt.ApprovalsJson(approverUserIds, scope));
    end;

    procedure PortalOTPaymentDecide(approverUserIds: Text; paymentNo: Code[20]; approve: Boolean; remarks: Text[250]) return_value: Text
    var
        PaymentMgt: Codeunit "ABH OT Payment Request Mgt";
    begin
        exit(PaymentMgt.DecidePayment(approverUserIds, paymentNo, approve, remarks));
    end;

    // ------------------------------------------------------------------------------------------
    // Employee profile changes (1.0.3.609): the employee edits their profile, HR verifies it, the
    // approved changes are written to the employee. JSON in and out; see "ABH Profile Change Mgt".
    // ------------------------------------------------------------------------------------------

    procedure PortalProfileEditContext(employeeNo: Code[20]; requesterUserId: Code[50]) return_value: Text
    var
        ProfileChangeMgt: Codeunit "ABH Profile Change Mgt";
    begin
        exit(ProfileChangeMgt.EditContextJson(employeeNo, requesterUserId));
    end;

    procedure PortalProfileChangeSave(employeeNo: Code[20]; requesterUserId: Code[50]; changesJson: Text; note: Text[250]; submitRequest: Boolean) return_value: Text
    var
        ProfileChangeMgt: Codeunit "ABH Profile Change Mgt";
    begin
        exit(ProfileChangeMgt.SaveChanges(employeeNo, requesterUserId, changesJson, note, submitRequest));
    end;

    procedure PortalProfileChangeDraft(employeeNo: Code[20]; requesterUserId: Code[50]) return_value: Text
    var
        ProfileChangeMgt: Codeunit "ABH Profile Change Mgt";
    begin
        exit(ProfileChangeMgt.EnsureDraft(employeeNo, requesterUserId));
    end;

    procedure PortalProfileChangeWithdraw(employeeNo: Code[20]; requestNo: Code[20]) return_value: Text
    var
        ProfileChangeMgt: Codeunit "ABH Profile Change Mgt";
    begin
        exit(ProfileChangeMgt.WithdrawRequest(employeeNo, requestNo));
    end;

    procedure PortalProfileChangeDiscard(employeeNo: Code[20]; requestNo: Code[20]) return_value: Boolean
    var
        ProfileChangeMgt: Codeunit "ABH Profile Change Mgt";
    begin
        exit(ProfileChangeMgt.DiscardDraft(employeeNo, requestNo));
    end;

    procedure PortalProfileChangeList(employeeNo: Code[20]) return_value: Text
    var
        ProfileChangeMgt: Codeunit "ABH Profile Change Mgt";
    begin
        exit(ProfileChangeMgt.ListJson(employeeNo));
    end;

    procedure PortalProfileChangeByNo(requestNo: Code[20]) return_value: Text
    var
        ProfileChangeMgt: Codeunit "ABH Profile Change Mgt";
    begin
        exit(ProfileChangeMgt.RequestByNoJson(requestNo));
    end;

    procedure PortalProfileChangeApprovals(approverUserIds: Text; scope: Text[20]) return_value: Text
    var
        ProfileChangeMgt: Codeunit "ABH Profile Change Mgt";
    begin
        exit(ProfileChangeMgt.ApprovalsJson(approverUserIds, scope));
    end;

    procedure PortalProfileChangeDecide(approverUserIds: Text; requestNo: Code[20]; approve: Boolean; remarks: Text[250]) return_value: Text
    var
        ProfileChangeMgt: Codeunit "ABH Profile Change Mgt";
    begin
        exit(ProfileChangeMgt.DecideRequest(approverUserIds, requestNo, approve, remarks));
    end;

    local procedure BindForeignProcAttachment(docNo: Code[100]; var FromRecRef: RecordRef): Boolean
    var
        FprReq: Record "ABH FP Request";
    begin
        if not FprReq.Get(CopyStr(docNo, 1, 20)) then
            exit(false);
        FromRecRef.GetTable(FprReq);
        exit(true);
    end;

    procedure PortalForeignProcWorkspace(actorUserID: Code[100]) return_value: Text
    var
        ForeignProcMgt: Codeunit "ABH Foreign Procurement Mgt";
    begin
        exit(ForeignProcMgt.GetWorkspaceJson(actorUserID));
    end;

    procedure PortalForeignProcDetail(fprNo: Code[20]; actorUserID: Code[100]) return_value: Text
    var
        ForeignProcMgt: Codeunit "ABH Foreign Procurement Mgt";
    begin
        exit(ForeignProcMgt.GetDetailJson(fprNo, actorUserID));
    end;

    procedure PortalForeignProcAction(fprNo: Code[20]; actionCode: Text[50]; actionComment: Text[250]; actorUserID: Code[100]; payloadJson: Text) return_value: Text
    var
        ForeignProcMgt: Codeunit "ABH Foreign Procurement Mgt";
    begin
        exit(ForeignProcMgt.RunPortalAction(fprNo, actionCode, actionComment, actorUserID, payloadJson));
    end;
}
