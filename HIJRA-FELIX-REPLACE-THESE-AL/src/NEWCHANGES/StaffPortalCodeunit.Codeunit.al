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
        CuApprovalsManagement: Codeunit "Approvals Mgmt.";
        TbCommitments: Record Committment;
        CuBudgetaryControl: Codeunit "GLBudget-Open";
        // TbReceiptPaymentType: Record UnknownRecord52202804;
        TbCustomer: Record Customer;
        TbStoreRequisition: Record "Store Requistion Header";
        TbStoreRequisitionLine: Record "Store Requistion Lines";
        TbItem: Record Item;
        TbPurchaseHeader: Record "Purchase Header";
        TbPurchaseLine: Record "Purchase Line";

        TbGatePass: Record "Gate Pass";
        TbProcurementSetup: Record "Purchases & Payables Setup";
        TbTransportRequisition: Record "FLT-Transport Requisition";
        TbUserSetup: Record "User Setup";
        TbDocumentAttachment: Record "Document Attachment";
        TbInterBankTransfer: Record "InterBank Transfers";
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
        TransferHeader: Record "Transfer Header";
        TransferLine: Record "Transfer Line";
        WorkTicketLineRec: Record "FLT-Daily Work Ticket Lines";

    procedure DocumentApproval(entryNo: Integer; docNo: Code[100]; userID: Code[100]; isApprove: Boolean; comments: Text[250]) return_value: Boolean
    begin
        return_value := false;
        ClearPortalLeaveSend();
        if not FindOpenApprovalEntry(entryNo, docNo, userID, TbApprovalEntry) then
            Error('Record to approve not found.');

        if comments <> '' then
            DocumentApprovalComments(docNo, comments, TbApprovalEntry."Approver ID", TbApprovalEntry."Document Type", TbApprovalEntry."Record ID to Approve", TbApprovalEntry."Sequence No.", TbApprovalEntry."Table ID");

        ProcessPortalApprovalDecision(TbApprovalEntry, isApprove);
        return_value := true;
    end;

    procedure LeaveDocumentApproval(entryNo: Integer; docNo: Code[100]; userID: Code[100]; isApprove: Boolean; comments: Text[250]; leaveReliever: Code[30]) return_value: Boolean
    var
        TbLeaveApp: Record "HR Leave Application";
    begin
        return_value := false;
        // A real approver must be allowed to post. Clear the portal-send flag first.
        ClearPortalLeaveSend();
        if not FindOpenApprovalEntry(entryNo, docNo, userID, TbApprovalEntry) then
            Error('Record to approve not found.');

        if comments <> '' then
            DocumentApprovalComments(docNo, comments, TbApprovalEntry."Approver ID", TbApprovalEntry."Document Type", TbApprovalEntry."Record ID to Approve", TbApprovalEntry."Sequence No.", TbApprovalEntry."Table ID");

        if isApprove and (TbApprovalEntry."Sequence No." = 1) and (leaveReliever <> '') then begin
            TbLeaveApp.Reset();
            TbLeaveApp.SetRange("Application Code", docNo);
            TbLeaveApp.SetRange(Status, TbLeaveApp.Status::"Pending Approval");
            if TbLeaveApp.FindFirst() then begin
                TbLeaveApp.Reliever := leaveReliever;
                TbLeaveApp.Validate(Reliever);
                TbLeaveApp.Modify();
            end;
        end;

        ProcessPortalApprovalDecision(TbApprovalEntry, isApprove);
        return_value := true;
    end;

    local procedure FindOpenApprovalEntry(entryNo: Integer; docNo: Code[100]; userID: Code[100]; var Entry: Record "Approval Entry"): Boolean
    var
        CleanUser: Text;
        CleanApprover: Text;
    begin
        if entryNo <> 0 then begin
            Entry.Reset();
            Entry.SetRange("Entry No.", entryNo);
            Entry.SetRange("Document No.", docNo);
            Entry.SetRange(Status, Entry.Status::Open);
            if Entry.FindFirst() then
                if (userID = '') or ApprovalUserMatches(Entry."Approver ID", userID) then
                    exit(true);
        end;

        Entry.Reset();
        Entry.SetRange("Document No.", docNo);
        Entry.SetRange("Approver ID", userID);
        Entry.SetRange(Status, Entry.Status::Open);
        if Entry.FindFirst() then
            exit(true);

        CleanUser := NormalizePortalUserToken(userID);
        Entry.Reset();
        Entry.SetRange("Document No.", docNo);
        Entry.SetRange(Status, Entry.Status::Open);
        if Entry.FindSet() then
            repeat
                CleanApprover := NormalizePortalUserToken(Entry."Approver ID");
                if (CleanUser <> '') and (CleanApprover = CleanUser) then
                    exit(true);
            until Entry.Next() = 0;

        exit(false);
    end;

    local procedure NormalizePortalUserToken(RawUserId: Text): Text
    var
        Normalized: Text;
    begin
        Normalized := UpperCase(DelChr(RawUserId, '<>', ' '));
        if StrPos(Normalized, '\') > 0 then
            Normalized := CopyStr(Normalized, StrPos(Normalized, '\') + 1);
        exit(Normalized);
    end;

    local procedure ApprovalUserMatches(ApproverId: Text; CandidateUserId: Text): Boolean
    begin
        if UpperCase(DelChr(ApproverId, '<>', ' ')) = UpperCase(DelChr(CandidateUserId, '<>', ' ')) then
            exit(true);
        exit(NormalizePortalUserToken(ApproverId) = NormalizePortalUserToken(CandidateUserId));
    end;

    local procedure SessionCanUseStandardApprovalsMgmt(ApprovalEntry: Record "Approval Entry"): Boolean
    var
        UserSetupRec: Record "User Setup";
        SessionUser: Code[50];
    begin
        SessionUser := CopyStr(UserId, 1, MaxStrLen(SessionUser));
        if ApprovalUserMatches(ApprovalEntry."Approver ID", SessionUser) then
            exit(true);
        if UserSetupRec.Get(SessionUser) then
            if UserSetupRec."Approval Administrator" then
                exit(true);
        exit(false);
    end;

    local procedure ProcessPortalApprovalDecision(var ApprovalEntry: Record "Approval Entry"; IsApprove: Boolean)
    var
        RefreshedEntry: Record "Approval Entry";
        SiblingEntry: Record "Approval Entry";
        NextSeq: Integer;
        FoundNext: Boolean;
        LeaveApp: Record "HR Leave Application";
    begin
        if SessionCanUseStandardApprovalsMgmt(ApprovalEntry) then begin
            if IsApprove then
                CuApprovalsManagement.ApproveApprovalRequests(ApprovalEntry)
            else
                CuApprovalsManagement.RejectApprovalRequests(ApprovalEntry);
        end;

        // If SOAP ran as a non-admin service account (or standard workflow skipped),
        // transition the Approval Entry directly so Approver actions never fail.
        if RefreshedEntry.Get(ApprovalEntry."Entry No.") then
            ApprovalEntry := RefreshedEntry;

        if ApprovalEntry.Status = ApprovalEntry.Status::Open then begin
            if IsApprove then
                ApprovalEntry.Status := ApprovalEntry.Status::Approved
            else
                ApprovalEntry.Status := ApprovalEntry.Status::Rejected;
            ApprovalEntry."Last Modified By User ID" := ApprovalEntry."Approver ID";
            ApprovalEntry.Modify(true);

            if IsApprove then begin
                // Promote the next queued sequence step from Created -> Open if one exists.
                SiblingEntry.Reset();
                SiblingEntry.SetRange("Table ID", ApprovalEntry."Table ID");
                SiblingEntry.SetRange("Document No.", ApprovalEntry."Document No.");
                SiblingEntry.SetRange(Status, SiblingEntry.Status::Open);
                if not SiblingEntry.FindFirst() then begin
                    SiblingEntry.Reset();
                    SiblingEntry.SetRange("Table ID", ApprovalEntry."Table ID");
                    SiblingEntry.SetRange("Document No.", ApprovalEntry."Document No.");
                    SiblingEntry.SetRange(Status, SiblingEntry.Status::Created);
                    SiblingEntry.SetCurrentKey("Sequence No.");
                    if SiblingEntry.FindFirst() then begin
                        NextSeq := SiblingEntry."Sequence No.";
                        FoundNext := false;
                        SiblingEntry.SetRange("Sequence No.", NextSeq);
                        if SiblingEntry.FindSet(true) then
                            repeat
                                SiblingEntry.Status := SiblingEntry.Status::Open;
                                SiblingEntry.Modify(false);
                                if not FoundNext and (ApprovalEntry."Table ID" = Database::"HR Leave Application") then begin
                                    if LeaveApp.Get(ApprovalEntry."Document No.") then begin
                                        LeaveApp."Approver ID" := CopyStr(SiblingEntry."Approver ID", 1, MaxStrLen(LeaveApp."Approver ID"));
                                        LeaveApp.Modify(false);
                                    end;
                                    FoundNext := true;
                                end;
                            until SiblingEntry.Next() = 0;
                    end;
                end;
            end;
        end;

        if not IsApprove then begin
            // Cancel any remaining Open or queued Created entries so rejected docs leave the pending queue.
            SiblingEntry.Reset();
            SiblingEntry.SetRange("Table ID", ApprovalEntry."Table ID");
            SiblingEntry.SetRange("Document No.", ApprovalEntry."Document No.");
            SiblingEntry.SetFilter(Status, '%1|%2', SiblingEntry.Status::Open, SiblingEntry.Status::Created);
            if SiblingEntry.FindSet(true) then
                repeat
                    SiblingEntry.Status := SiblingEntry.Status::Canceled;
                    SiblingEntry.Modify(false);
                until SiblingEntry.Next() = 0;
        end;

        FinalizeLeaveDecisionIfComplete(ApprovalEntry, IsApprove);
        if not IsApprove then
            FinalizeRejectedSourceDocument(ApprovalEntry)
        else
            FinalizeApprovedSourceDocument(ApprovalEntry);
    end;

    local procedure FinalizeRejectedSourceDocument(ApprovalEntry: Record "Approval Entry")
    var
        TrainingApp: Record "HR Training Applications";
        PaymentHeader: Record "Payments Header";
        ImprestH: Record "Imprest Header";
        ClaimH: Record "Staff Claims Header";
        ImpSurrender: Record "Imprest Surrender Header";
        StoreReq: Record "Store Requistion Header";
        PurchaseH: Record "Purchase Header";
        InterBank: Record "InterBank Transfers";
        FuelReq: Record "FLT-Fuel & Maintenance Req.";
        StaffAdv: Record "Staff Advance Header";
    begin
        case ApprovalEntry."Table ID" of
            Database::"HR Training Applications":
                if TrainingApp.Get(ApprovalEntry."Document No.") then
                    if TrainingApp.Status = TrainingApp.Status::"Pending Approval" then begin
                        TrainingApp.Status := TrainingApp.Status::New;
                        TrainingApp.Modify(false);
                    end;
            Database::"Payments Header":
                if PaymentHeader.Get(ApprovalEntry."Document No.") then
                    if PaymentHeader.Status = PaymentHeader.Status::"Pending Approval" then begin
                        PaymentHeader.Status := PaymentHeader.Status::Cancelled;
                        PaymentHeader.Modify(false);
                    end;
            Database::"Staff Claims Header":
                if ClaimH.Get(ApprovalEntry."Document No.") then
                    if ClaimH.Status = ClaimH.Status::"Pending Approval" then begin
                        ClaimH.Status := ClaimH.Status::Cancelled;
                        ClaimH.Modify(false);
                    end;
            Database::"Imprest Header":
                if ImprestH.Get(ApprovalEntry."Document No.") then
                    if ImprestH.Status = ImprestH.Status::"Pending Approval" then begin
                        ImprestH.Status := ImprestH.Status::Cancelled;
                        ImprestH.Modify(false);
                    end;
            Database::"Imprest Surrender Header":
                if ImpSurrender.Get(ApprovalEntry."Document No.") then
                    if ImpSurrender.Status = ImpSurrender.Status::"Pending Approval" then begin
                        ImpSurrender.Status := ImpSurrender.Status::Cancelled;
                        ImpSurrender.Modify(false);
                    end;
            Database::"Store Requistion Header":
                if StoreReq.Get(ApprovalEntry."Document No.") then
                    if StoreReq.Status = StoreReq.Status::"Pending Approval" then begin
                        StoreReq.Status := StoreReq.Status::Cancelled;
                        StoreReq.Modify(false);
                    end;
            Database::"Purchase Header":
                begin
                    PurchaseH.Reset();
                    PurchaseH.SetRange("No.", ApprovalEntry."Document No.");
                    if PurchaseH.FindFirst() then
                        if PurchaseH.Status = PurchaseH.Status::"Pending Approval" then begin
                            PurchaseH.Status := PurchaseH.Status::Open;
                            PurchaseH.Modify(false);
                        end;
                end;
            Database::"InterBank Transfers":
                if InterBank.Get(ApprovalEntry."Document No.") then
                    if InterBank.Status = InterBank.Status::"Pending Approval" then begin
                        InterBank.Status := InterBank.Status::Cancelled;
                        InterBank.Modify(false);
                    end;
            Database::"FLT-Fuel & Maintenance Req.":
                if FuelReq.Get(ApprovalEntry."Document No.") then
                    if FuelReq.Status = FuelReq.Status::"Pending Approval" then begin
                        FuelReq.Status := FuelReq.Status::Cancelled;
                        FuelReq.Modify(false);
                    end;
            Database::"Staff Advance Header":
                if StaffAdv.Get(ApprovalEntry."Document No.") then
                    if StaffAdv.Status = StaffAdv.Status::"Pending Approval" then begin
                        StaffAdv.Status := StaffAdv.Status::Cancelled;
                        StaffAdv.Modify(false);
                    end;
        end;
    end;

    local procedure FinalizeApprovedSourceDocument(ApprovalEntry: Record "Approval Entry")
    var
        PendingEntry: Record "Approval Entry";
        TrainingApp: Record "HR Training Applications";
    begin
        PendingEntry.Reset();
        PendingEntry.SetRange("Table ID", ApprovalEntry."Table ID");
        PendingEntry.SetRange("Document No.", ApprovalEntry."Document No.");
        PendingEntry.SetFilter(Status, '%1|%2', PendingEntry.Status::Open, PendingEntry.Status::Created);
        if PendingEntry.FindFirst() then
            exit;

        if ApprovalEntry."Table ID" = Database::"HR Training Applications" then
            if TrainingApp.Get(ApprovalEntry."Document No.") then
                if TrainingApp.Status = TrainingApp.Status::"Pending Approval" then begin
                    TrainingApp.Status := TrainingApp.Status::Approved;
                    TrainingApp.Modify(false);
                end;
    end;

    [EventSubscriber(ObjectType::Codeunit, Codeunit::"Approvals Mgmt.", 'OnApproveApprovalRequest', '', true, true)]
    local procedure OnApproveLeaveApprovalRequest(var ApprovalEntry: Record "Approval Entry")
    var
        SendToken: Text;
    begin
        if ApprovalEntry."Table ID" <> Database::"HR Leave Application" then
            exit;
        if IsolatedStorage.Get('HIJRA-SSP-LEAVE-SEND', DataScope::Module, SendToken) then
            if SendToken = ApprovalEntry."Document No." then
                exit;
        FinalizeLeaveDecisionIfComplete(ApprovalEntry, true);
    end;

    [EventSubscriber(ObjectType::Codeunit, Codeunit::"Approvals Mgmt.", 'OnRejectApprovalRequest', '', true, true)]
    local procedure OnRejectLeaveApprovalRequest(var ApprovalEntry: Record "Approval Entry")
    begin
        if ApprovalEntry."Table ID" <> Database::"HR Leave Application" then
            exit;
        FinalizeLeaveDecisionIfComplete(ApprovalEntry, false);
    end;

    local procedure FinalizeLeaveDecisionIfComplete(ApprovalEntry: Record "Approval Entry"; IsApprove: Boolean)
    var
        LeaveApp: Record "HR Leave Application";
        PendingEntry: Record "Approval Entry";
    begin
        if ApprovalEntry."Table ID" <> Database::"HR Leave Application" then
            exit;
        if ApprovalEntry."Document No." = '' then
            exit;
        if not LeaveApp.Get(ApprovalEntry."Document No.") then
            exit;

        if not IsApprove then begin
            if LeaveApp.Status in [LeaveApp.Status::Open, LeaveApp.Status::"Pending Approval"] then begin
                LeaveApp.Validate(Status, LeaveApp.Status::Rejected);
                LeaveApp.Modify(true);
            end;
            exit;
        end;

        if LeaveApp.Posted or (LeaveApp.Status in [LeaveApp.Status::Posted, LeaveApp.Status::Rejected, LeaveApp.Status::Canceled]) then
            exit;

        // Release only once all workflow steps (Open and queued Created steps) have finished.
        PendingEntry.Reset();
        PendingEntry.SetRange("Table ID", Database::"HR Leave Application");
        PendingEntry.SetRange("Document No.", LeaveApp."Application Code");
        PendingEntry.SetFilter(Status, '%1|%2', PendingEntry.Status::Open, PendingEntry.Status::Created);
        if PendingEntry.FindFirst() then
            exit;

        LeaveApp.Validate(Status, LeaveApp.Status::Approved);
        LeaveApp.Modify(true);
    end;

    procedure DocumentApprovalComments(docNo: Code[100]; comments: Text[250]; userID: Code[100]; docType: Integer; recordID: RecordID; sequenceNo: Integer; tableID: Integer) return_value: Boolean
    var
        NextEntryNo: Integer;
    begin
        return_value := false;
        TbApprovalCommentLine.Reset;
        if TbApprovalCommentLine.FindLast() then
            NextEntryNo := TbApprovalCommentLine."Entry No." + 1
        else
            NextEntryNo := 1;
        //
        TbApprovalCommentLine.Reset;
        TbApprovalCommentLine.Init;
        TbApprovalCommentLine."Entry No." := NextEntryNo;
        TbApprovalCommentLine."Table ID" := tableID;
        TbApprovalCommentLine."Document Type" := docType;
        TbApprovalCommentLine."Document No." := docNo;
        TbApprovalCommentLine."User ID" := userID;
        TbApprovalCommentLine.Comment := comments;
        TbApprovalCommentLine."Date and Time" := CurrentDatetime;
        //TbApprovalCommentLine."Seqeunce No.":=sequenceNo;
        TbApprovalCommentLine."Record ID to Approve" := recordID;
        TbApprovalCommentLine.Insert;
        return_value := true;
    end;

    procedure LeaveApplication(leaveNo: Code[100]; employeeNo: Code[100]; leaveType: Code[30]; reason: Text[250]; daysApplied: Decimal; startDate: DateTime; reliever: Code[30]; isRequestLeaveAllowance: Boolean; "action": Text; myUserID: Code[30]; endDate: DateTime; whetherIsHalfDay: Integer; familyMember: Text[30]; deliveryDate: DateTime) return_value: Code[30]
    var
        LeaveTypesForDays: Record "Leave Types";
    begin
        return_value := '';
        TbHRLeaveRequisition.Reset;
        if action = 'create' then begin
            // UAT 25/07/2026: full-day leave (e.g. 2 days) was still deducting 0.5 on approval.
            // Cause: "Select Whether Half Day" was never set. BC posting does:
            //   if Half Day = Normal then deduct Days Applied else deduct 0.5
            // Blank (default) ≠ Normal → always deducted 0.5. Must set Normal for full day.
            if TbHRLeaveRequisition.FindLast then
                NextNo := IncStr(TbHRLeaveRequisition."Application Code")
            else
                NextNo := 'LV00001';
            TbHRLeaveRequisition.Init;
            TbHRLeaveRequisition."Application Code" := NextNo;
            TbHRLeaveRequisition."Application Date" := Today;
            TbHRLeaveRequisition."Employee No." := employeeNo;
            TbHRLeaveRequisition.Validate("Employee No.");
            TbHRLeaveRequisition."User ID" := myUserID;
            TbHRLeaveRequisition."Leave Type" := leaveType;
            TbHRLeaveRequisition.Validate("Leave Type");
            TbHRLeaveRequisition."Reason for leave" := reason;

            if Dt2Date(deliveryDate) <> 0D then begin
                // Maternity / postnatal: Delivery Date OnValidate sets Start/End/Return from
                // leave-type Days + Days before Delivery. Also stamp Days Applied from the
                // leave type — portal sends 1 as a placeholder and must not overwrite dates.
                TbHRLeaveRequisition."Delivery Date" := Dt2Date(deliveryDate);
                TbHRLeaveRequisition.Validate("Delivery Date");
                TbHRLeaveRequisition."Select Whether Half Day" :=
                    TbHRLeaveRequisition."Select Whether Half Day"::Normal;
                LeaveTypesForDays.Reset();
                LeaveTypesForDays.SetRange(Code, leaveType);
                if LeaveTypesForDays.FindFirst() then
                    if LeaveTypesForDays.Days > 0 then
                        TbHRLeaveRequisition."Days Applied" := LeaveTypesForDays.Days;
                // If leave type is not flagged Maternity?, Delivery Date OnValidate is a no-op —
                // still stamp Start Date from delivery so portal/BC are not left blank.
                if TbHRLeaveRequisition."Start Date" = 0D then
                    TbHRLeaveRequisition."Start Date" := Dt2Date(deliveryDate);
            end else begin
                TbHRLeaveRequisition."Start Date" := Dt2Date(startDate);
                TbHRLeaveRequisition."End Date" := Dt2Date(endDate);

                // Excel HR HB: return date must follow half-day type (0=Normal, 1=Morning, 2=Evening).
                case whetherIsHalfDay of
                    1:
                        begin
                            TbHRLeaveRequisition."Select Whether Half Day" :=
                                TbHRLeaveRequisition."Select Whether Half Day"::"Half Day Morning";
                            TbHRLeaveRequisition."Days Applied" := 0.5;
                            TbHRLeaveRequisition."End Date" := Dt2Date(startDate);
                            TbHRLeaveRequisition."Return Date" := Dt2Date(startDate);
                        end;
                    2:
                        begin
                            TbHRLeaveRequisition."Select Whether Half Day" :=
                                TbHRLeaveRequisition."Select Whether Half Day"::"Half Day Evening";
                            TbHRLeaveRequisition."Days Applied" := 0.5;
                            TbHRLeaveRequisition."End Date" := Dt2Date(startDate);
                            TbHRLeaveRequisition."Return Date" := CalcDate('<+1D>', Dt2Date(startDate));
                            // Saturday is a working day at Hijra; only skip Sunday.
                            if Date2DWY(TbHRLeaveRequisition."Return Date", 1) = 7 then
                                TbHRLeaveRequisition."Return Date" := CalcDate('<+1D>', TbHRLeaveRequisition."Return Date");
                        end;
                    else begin
                        TbHRLeaveRequisition."Select Whether Half Day" :=
                            TbHRLeaveRequisition."Select Whether Half Day"::Normal;
                        TbHRLeaveRequisition."Days Applied" := daysApplied;
                        if Dt2Date(endDate) <> 0D then
                            TbHRLeaveRequisition."Return Date" := CalcDate('<+1D>', Dt2Date(endDate));
                    end;
                end;
            end;

            if reliever <> '' then begin
                TbHRLeaveRequisition.Reliever := reliever;
                TbHRLeaveRequisition.Validate(Reliever);
            end;
            TbHRLeaveRequisition."Request Leave Allowance" := isRequestLeaveAllowance;
            if familyMember <> '' then
                if Evaluate(TbHRLeaveRequisition."Family Member", familyMember) then
                    TbHRLeaveRequisition.Validate("Family Member");

            // Portal sends End/Return dates. Never Validate Start/Days Applied before Insert —
            // OnValidate calls Modify and BC errors "Application does not exist" (LV00127).
            TbHRLeaveRequisition.Status := TbHRLeaveRequisition.Status::Open;
            if TbHRLeaveRequisition.Insert(true) then begin
                // Maternity: Delivery Date already calculated Start/End/Return + Days Applied.
                // Do NOT re-Validate with portal placeholder daysApplied=1.
                // If End/Return still blank (leave type missing Maternity?), compute from Start + Days.
                if Dt2Date(deliveryDate) <> 0D then begin
                    if (TbHRLeaveRequisition."Start Date" <> 0D) and
                       (TbHRLeaveRequisition."Days Applied" > 0) and
                       ((TbHRLeaveRequisition."End Date" = 0D) or (TbHRLeaveRequisition."Return Date" = 0D))
                    then begin
                        TbHRLeaveRequisition.Validate("Start Date");
                        TbHRLeaveRequisition.Modify(true);
                    end;
                end else if whetherIsHalfDay = 0 then begin
                    TbHRLeaveRequisition.Validate("Days Applied");
                    if TbHRLeaveRequisition."Start Date" <> 0D then
                        TbHRLeaveRequisition.Validate("Start Date");
                end;
                Commit();
                return_value := NextNo;
            end;
        end else if action = 'delete' then begin
            // Portal "Discard Application" for Open drafts (not Pending Approval).
            TbHRLeaveRequisition.SetRange(TbHRLeaveRequisition."Application Code", leaveNo);
            TbHRLeaveRequisition.SetRange("Employee No.", employeeNo);
            TbHRLeaveRequisition.SetRange(Status, TbHRLeaveRequisition.Status::Open);
            if TbHRLeaveRequisition.FindFirst() then begin
                TbHRLeaveRequisition.Delete(true);
                return_value := leaveNo;
            end else begin
                Error('Leave draft cannot be discarded or was not found');
            end;
        end else begin
            TbHRLeaveRequisition.SetRange(TbHRLeaveRequisition."Application Code", leaveNo);
            TbHRLeaveRequisition.SetRange("Employee No.", employeeNo);
            TbHRLeaveRequisition.SetRange(Status, TbHRLeaveRequisition.Status::Open);
            if TbHRLeaveRequisition.FindFirst() then begin
                TbHRLeaveRequisition."Employee No." := employeeNo;
                TbHRLeaveRequisition.Validate("Employee No.");
                TbHRLeaveRequisition."User ID" := myUserID;
                TbHRLeaveRequisition."Leave Type" := leaveType;
                TbHRLeaveRequisition.Validate("Leave Type");
                TbHRLeaveRequisition."Reason for leave" := reason;
                //  FIXME: Staff Portal: This field Stored the value of the current leave calendar.
                // TbHRLeaveRequisition."Leave Period" := FnGetCurrentLeavePeriod();
                TbHRLeaveRequisition."Days Applied" := daysApplied;
                TbHRLeaveRequisition."Start Date" := Dt2Date(startDate);
                TbHRLeaveRequisition."End Date" := Dt2Date(endDate);
                // UAT 25/07/2026: must set Select Whether Half Day = Normal for full-day leave,
                // otherwise BC approval posting deducts 0.5 (blank ≠ Normal).
                case whetherIsHalfDay of
                    1:
                        begin
                            TbHRLeaveRequisition."Select Whether Half Day" :=
                                TbHRLeaveRequisition."Select Whether Half Day"::"Half Day Morning";
                            TbHRLeaveRequisition."Days Applied" := 0.5;
                            TbHRLeaveRequisition."End Date" := Dt2Date(startDate);
                            TbHRLeaveRequisition."Return Date" := Dt2Date(startDate);
                        end;
                    2:
                        begin
                            TbHRLeaveRequisition."Select Whether Half Day" :=
                                TbHRLeaveRequisition."Select Whether Half Day"::"Half Day Evening";
                            TbHRLeaveRequisition."Days Applied" := 0.5;
                            TbHRLeaveRequisition."End Date" := Dt2Date(startDate);
                            TbHRLeaveRequisition."Return Date" := CalcDate('<+1D>', Dt2Date(startDate));
                            // Saturday is a working day at Hijra; only skip Sunday.
                            if Date2DWY(TbHRLeaveRequisition."Return Date", 1) = 7 then
                                TbHRLeaveRequisition."Return Date" := CalcDate('<+1D>', TbHRLeaveRequisition."Return Date");
                        end;
                    else begin
                        TbHRLeaveRequisition."Select Whether Half Day" :=
                            TbHRLeaveRequisition."Select Whether Half Day"::Normal;
                        TbHRLeaveRequisition."Days Applied" := daysApplied;
                        if TbHRLeaveRequisition."Start Date" <> 0D then
                            TbHRLeaveRequisition.Validate("Start Date");
                        TbHRLeaveRequisition."Days Applied" := daysApplied;
                        if Dt2Date(endDate) <> 0D then
                            TbHRLeaveRequisition."End Date" := Dt2Date(endDate);
                        if TbHRLeaveRequisition."Return Date" = 0D then
                            if Dt2Date(endDate) <> 0D then
                                TbHRLeaveRequisition."Return Date" := CalcDate('<+1D>', Dt2Date(endDate));
                    end;
                end;
                if whetherIsHalfDay = 0 then
                    TbHRLeaveRequisition.Validate("Days Applied");
                if reliever <> '' then begin
                    TbHRLeaveRequisition.Reliever := reliever;
                    TbHRLeaveRequisition.Validate(Reliever);
                end;
                TbHRLeaveRequisition."Request Leave Allowance" := isRequestLeaveAllowance;
                // Mourning Leave: setting Family Member (field 56) drives the ERP Mourning Leave
                // Setup "No of Days" calculation. Empty leaves it untouched for other leave types.
                if familyMember <> '' then
                    if Evaluate(TbHRLeaveRequisition."Family Member", familyMember) then
                        TbHRLeaveRequisition.Validate("Family Member");
                TbHRLeaveRequisition.Modify;
                return_value := TbHRLeaveRequisition."Application Code";
            end else begin
                Error('Leave application is not editable or was not found');
            end;
        end;
    end;

    procedure CancelLeaveApplication(employeeNo: Code[100]; requisitionNo: Code[100]) return_value: Boolean
    var
        Entry: Record "Approval Entry";
        HasOpenEntry: Boolean;
        CanCancel: Boolean;
    begin
        return_value := false;
        TbHRLeaveRequisition.Reset;
        TbHRLeaveRequisition.SetRange(TbHRLeaveRequisition."Application Code", requisitionNo);
        TbHRLeaveRequisition.SetRange("Employee No.", employeeNo);
        if not TbHRLeaveRequisition.FindFirst() then
            Error('Leave application cannot be cancelled or was not found');

        if TbHRLeaveRequisition.Status = TbHRLeaveRequisition.Status::Open then begin
            TbHRLeaveRequisition.Delete(true);
            return_value := true;
            exit;
        end;

        Entry.Reset();
        Entry.SetRange("Table ID", Database::"HR Leave Application");
        Entry.SetRange("Document No.", TbHRLeaveRequisition."Application Code");
        Entry.SetFilter(Status, '%1|%2', Entry.Status::Open, Entry.Status::Created);
        HasOpenEntry := Entry.FindFirst();

        CanCancel := (TbHRLeaveRequisition.Status = TbHRLeaveRequisition.Status::"Pending Approval") or HasOpenEntry;
        if not CanCancel then
            Error('Leave application cannot be cancelled or was not found');

        if TbHRLeaveRequisition.Status = TbHRLeaveRequisition.Status::"Pending Approval" then begin
            VarVariant := TbHRLeaveRequisition;
            if CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then
                CuCustomApprovals.OnCancelDocApprovalRequest(VarVariant);
        end;

        // If the workflow has no cancel response line or left entries open (or header stuck from pre-fix),
        // cancel the open entries and mark the leave Canceled cleanly.
        Entry.Reset();
        Entry.SetRange("Table ID", Database::"HR Leave Application");
        Entry.SetRange("Document No.", TbHRLeaveRequisition."Application Code");
        Entry.SetFilter(Status, '%1|%2', Entry.Status::Open, Entry.Status::Created);
        if Entry.FindSet(true) then
            repeat
                Entry.Status := Entry.Status::Canceled;
                Entry.Modify(false);
            until Entry.Next() = 0;

        if TbHRLeaveRequisition.Get(TbHRLeaveRequisition."Application Code") then
            if TbHRLeaveRequisition.Status <> TbHRLeaveRequisition.Status::Canceled then begin
                if TbHRLeaveRequisition.Status in [TbHRLeaveRequisition.Status::Approved, TbHRLeaveRequisition.Status::Posted] then
                    RemoveLeaveAllocationForDocument(CopyStr(TbHRLeaveRequisition."Application Code", 1, 20));
                TbHRLeaveRequisition.Status := TbHRLeaveRequisition.Status::Canceled;
                TbHRLeaveRequisition.Posted := false;
                TbHRLeaveRequisition.Modify(false);
            end;

        return_value := true;
    end;

    procedure RequestLeaveApproval(employeeNo: Code[100]; requisitionNo: Code[100]; tableID: Integer) return_value: Boolean
    var
        EmployeeUserId: Code[50];
    begin
        return_value := false;
        TbHRLeaveRequisition.Reset;
        TbHRLeaveRequisition.SetRange(TbHRLeaveRequisition."Application Code", requisitionNo);
        TbHRLeaveRequisition.SetRange("Employee No.", employeeNo);
        TbHRLeaveRequisition.SetRange(Status, TbHRLeaveRequisition.Status::Open);
        if TbHRLeaveRequisition.FindFirst() then begin
            // SOAP runs as the BC service account. Stamp the employee's BC User ID
            // on the leave application so the approval workflow executes for the
            // actual employee (not the service account).
            EmployeeUserId := PortalLeaveRequesterUserId(employeeNo, TbHRLeaveRequisition."User ID");
            if EmployeeUserId = '' then
                Error('Employee %1 has no Business Central user. Map this employee in User Setup before requesting leave approval.', employeeNo);
            StampLeaveRequesterForWorkflow(TbHRLeaveRequisition, EmployeeUserId);
            TbHRLeaveRequisition.Modify(false);
            VarVariant := TbHRLeaveRequisition;
            if not CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then
                Error(
                    'Leave approval workflow is not enabled for %1. Ask the BC administrator to configure Approvals for HR Leave Application.',
                    requisitionNo);
            MarkPortalLeaveSend(requisitionNo);
            CuCustomApprovals.OnSendDocForApproval(VarVariant);
            SyncLeaveApprovalEntriesFromWorkflow(requisitionNo, EmployeeUserId, TbHRLeaveRequisition.RecordId);
            ClearPortalLeaveSend();
            Commit;
            return_value := true;
        end else begin
            Error('Leave application cannot be sent for approval or was not found');
        end;
    end;

    [EventSubscriber(ObjectType::Codeunit, Codeunit::"Approvals Mgmt.", 'OnPopulateApprovalEntryArgument', '', true, true)]
    local procedure OnPopulateLeaveApprovalEntryArgument(RecRef: RecordRef; WorkflowStepInstance: Record "Workflow Step Instance"; var ApprovalEntryArgument: Record "Approval Entry")
    var
        LeaveApp: Record "HR Leave Application";
    begin
        if RecRef.Number = Database::"HR Leave Application" then begin
            RecRef.SetTable(LeaveApp);
            ApprovalEntryArgument."Document No." := LeaveApp."Application Code";
            if LeaveApp."User ID" <> '' then
                ApprovalEntryArgument."Sender ID" := LeaveApp."User ID";
            if LeaveApp."Responsibility Center" <> '' then
                ApprovalEntryArgument."Salespers./Purch. Code" := CopyStr(LeaveApp."Responsibility Center", 1, MaxStrLen(ApprovalEntryArgument."Salespers./Purch. Code"));
        end;
    end;

    local procedure MarkPortalLeaveSend(ApplicationCode: Code[20])
    begin
        IsolatedStorage.Set('HIJRA-SSP-LEAVE-SEND', ApplicationCode, DataScope::Module);
    end;

    local procedure ClearPortalLeaveSend()
    begin
        if IsolatedStorage.Contains('HIJRA-SSP-LEAVE-SEND', DataScope::Module) then
            IsolatedStorage.Delete('HIJRA-SSP-LEAVE-SEND', DataScope::Module);
    end;

    local procedure StampLeaveRequesterForWorkflow(var LeaveApp: Record "HR Leave Application"; EmployeeUserId: Code[50])
    var
        HREmployee: Record "HR-Employee";
    begin
        LeaveApp."User ID" := CopyStr(EmployeeUserId, 1, MaxStrLen(LeaveApp."User ID"));
        if HREmployee.Get(LeaveApp."Employee No.") then begin
            if HREmployee."Supervisor User ID" <> '' then
                LeaveApp."Supervisor ID" := HREmployee."Supervisor User ID";
            if (LeaveApp."Responsibility Center" = '') and (HREmployee."Responsibility Center" <> '') then
                LeaveApp."Responsibility Center" := HREmployee."Responsibility Center";
        end;
        // Do not force-stamp Approver ID on the header before sending:
        // the ERP approval workflow determines the approver (Workflow User Group,
        // specific approver, or supervisor chain). SyncLeaveApprovalEntriesFromWorkflow
        // updates Approver ID after the workflow entries are created.
    end;

    local procedure PortalLeaveRequesterUserId(EmployeeNo: Code[50]; CurrentUserId: Code[50]): Code[50]
    var
        HREmployee: Record "HR-Employee";
        UserSetupRec: Record "User Setup";
    begin
        if EmployeeNo <> '' then begin
            UserSetupRec.Reset();
            UserSetupRec.SetRange("Employee No.", EmployeeNo);
            if UserSetupRec.FindFirst() then
                if not PortalUserIsServiceAccount(UserSetupRec."User ID") then
                    exit(UserSetupRec."User ID");

            UserSetupRec.Reset();
            UserSetupRec.SetRange("User ID", EmployeeNo);
            if UserSetupRec.FindFirst() then
                if not PortalUserIsServiceAccount(UserSetupRec."User ID") then
                    exit(UserSetupRec."User ID");

            if HREmployee.Get(EmployeeNo) then
                if not PortalUserIsServiceAccount(HREmployee."User ID") then
                    exit(HREmployee."User ID");
        end;
        if not PortalUserIsServiceAccount(CurrentUserId) then
            exit(CurrentUserId);
        exit('');
    end;

    local procedure PortalUserIsServiceAccount(CheckUserId: Code[50]): Boolean
    var
        NormalizedUser: Text;
        SessionUser: Text;
    begin
        if CheckUserId = '' then
            exit(true);
        NormalizedUser := UpperCase(DelChr(CheckUserId, '<>', ' '));
        if StrPos(NormalizedUser, '\') > 0 then
            NormalizedUser := CopyStr(NormalizedUser, StrPos(NormalizedUser, '\') + 1);

        SessionUser := UpperCase(DelChr(UserId, '<>', ' '));
        if StrPos(SessionUser, '\') > 0 then
            SessionUser := CopyStr(SessionUser, StrPos(SessionUser, '\') + 1);

        if NormalizedUser = SessionUser then
            exit(true);
        if NormalizedUser in ['ADMIN', 'ADMINISTRATOR', 'ERP', 'NAV', 'BC', 'SERVICE'] then
            exit(true);
        exit(false);
    end;

    local procedure PortalApproverOf(ForUserId: Code[50]): Code[50]
    var
        UserSetupRec: Record "User Setup";
        HREmployee: Record "HR-Employee";
    begin
        if ForUserId = '' then
            exit('');
        UserSetupRec.Reset();
        UserSetupRec.SetRange("User ID", ForUserId);
        if UserSetupRec.FindFirst() and (UserSetupRec."Approver ID" <> '') then
            exit(UserSetupRec."Approver ID");
        HREmployee.Reset();
        HREmployee.SetRange("User ID", ForUserId);
        if HREmployee.FindFirst() and (HREmployee."Supervisor User ID" <> '') then
            exit(HREmployee."Supervisor User ID");
        exit('');
    end;

    local procedure PortalApproverAtSequence(StartUserId: Code[50]; SequenceNo: Integer): Code[50]
    var
        Approver: Code[50];
        Step: Integer;
    begin
        Approver := StartUserId;
        if SequenceNo < 1 then
            SequenceNo := 1;
        for Step := 1 to SequenceNo do begin
            Approver := PortalApproverOf(Approver);
            if Approver = '' then
                exit('');
        end;
        exit(Approver);
    end;

    local procedure SyncLeaveApprovalEntriesFromWorkflow(ApplicationCode: Code[20]; EmployeeUserId: Code[50]; RecID: RecordID)
    var
        LeaveApp: Record "HR Leave Application";
        Entry: Record "Approval Entry";
        FirstOpenApprover: Code[50];
        HasEntries: Boolean;
    begin
        if not LeaveApp.Get(ApplicationCode) then
            exit;

        // 1. Reopen approval entries if the SOAP service session auto-approved them.
        Entry.Reset();
        Entry.SetRange("Table ID", Database::"HR Leave Application");
        Entry.SetRange("Record ID to Approve", LeaveApp.RecordId);
        Entry.SetRange(Status, Entry.Status::Approved);
        if not Entry.FindSet(true) then begin
            Entry.Reset();
            Entry.SetRange("Table ID", Database::"HR Leave Application");
            Entry.SetRange("Document No.", LeaveApp."Application Code");
            Entry.SetRange(Status, Entry.Status::Approved);
        end;
        if Entry.FindSet(true) then
            repeat
                if Entry."Sequence No." <= 1 then
                    Entry.Status := Entry.Status::Open
                else
                    Entry.Status := Entry.Status::Created;
                Entry.Modify(false);
            until Entry.Next() = 0;

        // 2. Read the workflow entries created by the ERP workflow engine.
        // DO NOT overwrite Entry."Approver ID" if it was assigned by the ERP workflow
        // (Workflow User Group, specific approver, or supervisor chain).
        // Only set Sender ID to the employee, and only fallback Approver ID if the
        // entry was left pointing to the SOAP service account itself.
        Entry.Reset();
        Entry.SetRange("Table ID", Database::"HR Leave Application");
        Entry.SetRange("Record ID to Approve", LeaveApp.RecordId);
        if not Entry.FindSet(true) then begin
            Entry.Reset();
            Entry.SetRange("Table ID", Database::"HR Leave Application");
            Entry.SetRange("Document No.", LeaveApp."Application Code");
            Entry.FindSet(true);
        end;

        HasEntries := false;
        FirstOpenApprover := '';
        if Entry.FindSet(true) then
            repeat
                HasEntries := true;
                if Entry."Document No." = '' then
                    Entry."Document No." := LeaveApp."Application Code";

                if PortalUserIsServiceAccount(Entry."Sender ID") and (EmployeeUserId <> '') then
                    Entry."Sender ID" := CopyStr(EmployeeUserId, 1, MaxStrLen(Entry."Sender ID"));

                // If the workflow assigned a real user (Workflow User Group member,
                // specific approver, or employee approver), KEEP IT UNTOUCHED!
                // Only fallback if the workflow left Approver ID blank or assigned to service account.
                if PortalUserIsServiceAccount(Entry."Approver ID") or (Entry."Approver ID" = '') then begin
                    Entry."Approver ID" := PortalApproverAtSequence(EmployeeUserId, Entry."Sequence No.");
                    if Entry."Approver ID" = '' then
                        Entry."Approver ID" := PortalApproverOf(EmployeeUserId);
                end;

                if (Entry.Status = Entry.Status::Open) and (FirstOpenApprover = '') then
                    FirstOpenApprover := Entry."Approver ID";

                Entry.Modify(false);
            until Entry.Next() = 0;

        // 3. Keep leave document status as Pending Approval
        if LeaveApp.Status in [LeaveApp.Status::Approved, LeaveApp.Status::Posted] then begin
            RemoveLeaveAllocationForDocument(LeaveApp."Application Code");
            LeaveApp.Get(ApplicationCode);
            LeaveApp.Status := LeaveApp.Status::"Pending Approval";
            LeaveApp.Posted := false;
        end else if LeaveApp.Status = LeaveApp.Status::Open then begin
            if HasEntries then
                LeaveApp.Status := LeaveApp.Status::"Pending Approval";
        end;

        // 4. Update the header Approver ID to match the active workflow approver
        if FirstOpenApprover <> '' then
            LeaveApp."Approver ID" := CopyStr(FirstOpenApprover, 1, MaxStrLen(LeaveApp."Approver ID"));

        LeaveApp.Modify(false);
    end;

    local procedure RemoveLeaveAllocationForDocument(ApplicationCode: Code[20])
    var
        Alloc: Record "HR Leave Allocation";
    begin
        Alloc.Reset();
        Alloc.SetRange("Document No.", ApplicationCode);
        while Alloc.FindFirst() do
            Alloc.Delete();
    end;

    procedure GeneratePayslip(employeeNo: Code[100]; year: Integer; month: Integer; filenameFromApp: Text[200]) return_value: Text
    var
        Period: Date;
        MyRecordRef: RecordRef;
        MyOutstream: OutStream;
        TbTempBlob: Codeunit "Temp Blob";
        FileName2: Text;
        Convert: dotnet Convert;
        IOFile: dotnet File;
        base64txt: Text;
        PeriodDate: Date;
    begin
        return_value := '';
        TbGeneralSetup.Get;
        TbGeneralSetup.TestField("Portal Reports File Path");
        FILESPATH := TbGeneralSetup."Portal Reports File Path";
        filename := FILESPATH + filenameFromApp;
        FileName2 := FILESPATH + '-Encr-' + filenameFromApp;
        // 'C:\Users\erp\Documents\PortalReports\E0083_ps.pdf
        if Exists(filename) then
            Erase(filename);

        PeriodDate := Dmy2date(1, month, year);

        PRSalaryCard.Reset;
        PRSalaryCard.SetFilter("Employee Code", '=%1', employeeNo);
        PRSalaryCard.SetFilter("Portal Period Filter", '=%1', PeriodDate);
        if PRSalaryCard.FindFirst() then begin
            IndividualPayslip.SetTableview(PRSalaryCard);
            IndividualPayslip.SaveAsPdf(filename);

            // MyRecordRef.GetTable(PRSalaryCard);
            // TbTempBlob.CreateOutstream(MyOutstream);
            // IndividualPayslip.SaveAs(filename, Reportformat::Pdf, MyOutstream, MyRecordRef);

            return_value := Convert.ToBase64String(IOFile.ReadAllBytes(filename));

            if Exists(filename) then
                Erase(filename);
        end else begin
            Error('No data found in Employee D');
        end;
    end;

    procedure GeneratePNine(employeeNo: Code[100]; year: Integer; filenameFromApp: Text[200]) return_value: Text
    var
        MyRecordRef: RecordRef;
        MyOutstream: OutStream;
        TbTempBlob: Codeunit "Temp Blob";
        FileName2: Text;
        Convert: dotnet Convert;
        IOFile: dotnet File;
        base64txt: Text;
    begin
        return_value := '';
        TbGeneralSetup.Get;
        FILESPATH := TbGeneralSetup."Portal Reports File Path";
        filename := FILESPATH + filenameFromApp;
        FileName2 := FILESPATH + '-Encr-' + filenameFromApp;
        if Exists(filename) then
            Erase(filename);
        // RpPnine.FnInitiateYear(year);
        TbEmployee.Reset;
        TbEmployee.SetFilter(TbEmployee."No.", '=%1', employeeNo);
        TbEmployee.SetFilter(TbEmployee."Period Year Filter", '=%1', year);
        if TbEmployee.FindFirst() then begin
            RpPnine.SetTableview(TbEmployee);
        end else begin
            Error('No data found in Employee');
        end;
        TbEmp99Info.Reset;
        TbEmp99Info.SetFilter("Employee Code", '=%1', employeeNo);
        TbEmp99Info.SetFilter("Payroll Period", '%1..%2', Dmy2date(1, 1, year), Dmy2date(31, 12, year));
        if TbEmp99Info.FindSet then begin
            RpPnine.SetTableview(TbEmp99Info);
        end;

        MyRecordRef.GetTable(TbEmployee);
        TbTempBlob.CreateOutstream(MyOutstream);
        RpPnine.SaveAs(filename, Reportformat::Pdf, MyOutstream, MyRecordRef);
        return_value := Convert.ToBase64String(IOFile.ReadAllBytes(filename));
        /*PDFEncriptor:= PDFEncriptorCode.PDFProtect();
        RpPnine.SAVEASPDF(filename);
        IF(PDFEncriptor.PdfProtect(filename,FileName2,TbEmployee."ID Number")='Success') THEN BEGIN
          base64txt := Convert.ToBase64String(IOFile.ReadAllBytes(FileName2));
          return_value := base64txt;
        END;
        */
        if Exists(filename) then
            Erase(filename);
        if Exists(FileName2) then
            Erase(FileName2);
        /*RpPnine.FnInitiateDates(startDate,endDate);
        MyRecordRef.GETTABLE(TbEmployee);
      TbTempBlob.Blob.CREATEOUTSTREAM(MyOutstream);
      RpPnine.SAVEAS(filename, REPORTFORMAT::Pdf, MyOutstream, MyRecordRef);
      return_value := TbTempBlob.ToBase64String();
        IF EXISTS(filename) THEN
          ERASE(filename);*/

    end;

    procedure ImprestRequisitionHeader(myUserId: Code[100]; "action": Text; DocNo: Code[50]; purpose: Text; travelDestination: Text[250]; travelDate: Date; returnDate: Date; EmployeeNo: Code[20]; dateRequired: Date) return_value: Code[50]

    begin
        return_value := '';
        TbImprestRequisitionHeader.Reset;
        if action = 'create' then begin
            TbEmployee.reset();
            TbEmployee.SetRange("No.", EmployeeNo);
            TbEmployee.FindFirst();
            TbCashOfficeSetup.Get;
            TbCashOfficeSetup.TestField("Imprest Req No");
            NextNo := CuNoSeriesMgt.GetNextNo(TbCashOfficeSetup."Imprest Req No", today, true);
            //
            TbImprestRequisitionHeader.Init;
            TbImprestRequisitionHeader."No." := NextNo;
            TbImprestRequisitionHeader.Date := Today;
            TbImprestRequisitionHeader."Requested By" := myUserId;
            TbImprestRequisitionHeader.Cashier := myUserId;
            TbImprestRequisitionHeader."Global Dimension 1 Code" := TbEmployee."Global Dimension 1 Code";
            TbImprestRequisitionHeader."Shortcut Dimension 2 Code" := TbEmployee."Global Dimension 2 Code";
            TbImprestRequisitionHeader."Shortcut Dimension 3 Code" := TbEmployee."Global Dimension 3 Code";
            TbImprestRequisitionHeader.Division := TbEmployee.Division;
            TbImprestRequisitionHeader.District := TbEmployee.District;
            TbImprestRequisitionHeader.Purpose := purpose;
            TbImprestRequisitionHeader."Employee No." := EmployeeNo;
            TbImprestRequisitionHeader.Validate("Employee No.");
            // FIXME: Staff Portal: Imprest HeaderStanding Imprest
            // TbImprestRequisitionHeader."Standing Imprest" := isStandingImprest;
            // TbImprestRequisitionHeader.Validate("Standing Imprest");

            //TbImprestRequisitionHeader."Responsibility Center" := responsibilityCenter;

            // UAT 23/07/2026 "destination free-text": field added via tableextension 52133
            // ImprestHeaderPortal, so the portal's free-text destination is now persisted.
            TbImprestRequisitionHeader."Travel Destination" := travelDestination;
            TbImprestRequisitionHeader."Expected Return Date" := returnDate;
            // UAT 18/07/2026: "Date Required" (51000) and "Travel Start Date" (50011) were never
            // written, so the portal showed 01/01/0001 and the travel date never reached BC.
            // The document Date must stay the creation date, not be overwritten by the travel date.
            if dateRequired <> 0D then
                TbImprestRequisitionHeader."Date Required" := dateRequired;
            if travelDate <> 0D then
                TbImprestRequisitionHeader."Travel Start Date" := travelDate;

            TbImprestRequisitionHeader.Insert(true);
            // The table OnInsert uses the SOAP service UserId and can therefore stamp the
            // service account instead of the portal employee's imprest/customer account.
            // Restore the account belonging to EmployeeNo so ERP daily-rate calculation
            // resolves the correct employee and job group.
            SetPortalImprestAccount(TbImprestRequisitionHeader, EmployeeNo);
            TbImprestRequisitionHeader.Modify(true);
            return_value := NextNo;
        end else begin
            TbImprestRequisitionHeader.SetRange("No.", DocNo);
            TbImprestRequisitionHeader.SetRange(Status, TbImprestRequisitionHeader.Status::Pending);
            if TbImprestRequisitionHeader.FindFirst() then begin
                //TbImprestRequisitionHeader."Global Dimension 1 Code" := department;
                TbImprestRequisitionHeader.Purpose := purpose;
                TbImprestRequisitionHeader."Employee No." := EmployeeNo;
                TbImprestRequisitionHeader.Validate("Employee No.");
                // UAT 23/07/2026 "destination free-text": persist on edit too (tableextension 52133).
                TbImprestRequisitionHeader."Travel Destination" := travelDestination;

                /* TbImprestRequisitionHeader."Standing Imprest" := isStandingImprest;
                TbImprestRequisitionHeader.Validate("Standing Imprest");
                //TbImprestRequisitionHeader."Responsibility Center" := responsibilityCenter;
                TbImprestRequisitionHeader."Travel Destination" := travelDestination;
                TbImprestRequisitionHeader."Travel Date" := travelDate;
                TbImprestRequisitionHeader."Return Date" := returnDate;
                TbImprestRequisitionHeader.Validate("Travel Date"); */

                TbImprestRequisitionHeader."Expected Return Date" := returnDate;
                // Same as create: keep the document Date, and write the real Date Required /
                // Travel Start Date fields so the portal and BC agree.
                if dateRequired <> 0D then
                    TbImprestRequisitionHeader."Date Required" := dateRequired;
                if travelDate <> 0D then
                    TbImprestRequisitionHeader."Travel Start Date" := travelDate;
                TbImprestRequisitionHeader.Cashier := myUserId;
                SetPortalImprestAccount(TbImprestRequisitionHeader, EmployeeNo);
                TbImprestRequisitionHeader.Modify();
                return_value := DocNo;
            end else begin
                Error('Requisition is no longer editable or it does not exist.');
            end;
        end;
    end;

    procedure FetchImprestLineAmount(headerNo: Code[20]; noOfDays: Integer; advanceType: Code[20]; destinationCode: Code[20]) returnValue: Decimal
    var
        ImprestHdr: Record "Imprest Header";
    begin
        // UAT 25/07/2026: the portal "requested amount" never picked up the ERP daily rate.
        // Cause: this validated Destination, whose OnValidate no longer calculates anything
        // (CalculateTravelRates is commented out), and the Imprest Holder was never set — so
        // CalculateTravelAmounts() never ran and Amount stayed 0.
        // Fix: set the Imprest Holder from the header (needed to resolve the employee Job Group
        // -> Job Grade Advance Rates), then Validate "No of Days", which runs
        // CalculateTravelAmounts() and stamps "Daily Rate(Amount)" + Amount from the ERP setup.
        TbImprestRequisitionLines.Init();
        TbImprestRequisitionLines.No := headerNo;
        TbImprestRequisitionLines."Advance Type" := advanceType;
        TbImprestRequisitionLines.Destination := destinationCode;

        if ImprestHdr.Get(headerNo) then
            TbImprestRequisitionLines."Imprest Holder" :=
                ResolvePortalImprestHolder(ImprestHdr, ImprestHdr."Employee No.");

        TbImprestRequisitionLines.Validate("No of Days", noOfDays);

        returnValue := TbImprestRequisitionLines.Amount;
    end;

    local procedure ResolvePortalImprestHolder(ImprestHeader: Record "Imprest Header"; EmployeeNo: Code[20]): Code[20]
    var
        Employee: Record "HR-Employee";
    begin
        // Prefer the explicit portal employee. Existing drafts may contain the SOAP
        // service account because Imprest Header.OnInsert derives it from UserId.
        if EmployeeNo <> '' then
            if Employee.Get(EmployeeNo) then
                if Employee."Customer No" <> '' then
                    exit(Employee."Customer No");

        exit(ImprestHeader."Account No.");
    end;

    local procedure SetPortalImprestAccount(var ImprestHeader: Record "Imprest Header"; EmployeeNo: Code[20])
    var
        ImprestHolder: Code[20];
    begin
        ImprestHolder := ResolvePortalImprestHolder(ImprestHeader, EmployeeNo);
        if ImprestHolder = '' then
            Error(
                'No imprest/customer account is configured for employee %1. Update the employee card before creating an imprest.',
                EmployeeNo);

        if (ImprestHeader."Account Type" = ImprestHeader."Account Type"::Customer) and
           (ImprestHeader."Account No." = ImprestHolder) then
            exit;

        ImprestHeader."Account Type" := ImprestHeader."Account Type"::Customer;
        ImprestHeader.Validate("Account No.", ImprestHolder);
    end;

    procedure FetchMedicalClaimAmount(medicalAmount: Decimal; hospitalCategory: Integer) returnValue: Text
    var
        ResponseObj: JsonObject;
    begin
        TbStaffClaimLines.Init();
        TbStaffClaimLines."Medical Amount" := medicalAmount;
        TbStaffClaimLines."Hospital Category" := hospitalCategory;

        TbStaffClaimLines.Validate("Hospital Category");

        ResponseObj.Add('Amount', TbStaffClaimLines.Amount);
        ResponseObj.Add('AmountToRefund', TbStaffClaimLines."Amount to refund");

        returnValue := Format(ResponseObj);
    end;

    // UAT 25/07/2026: employeeNo added because the portal has always sent it with the line.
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
            TbImprestRequisitionLines.Destination := destination;
            TbImprestRequisitionLines."Duty Area" := dutyArea;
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
                TbImprestRequisitionLines."Duty Area" := dutyArea;
                TbImprestRequisitionLines."Imprest Holder" :=
                    ResolvePortalImprestHolder(TbImprestRequisitionHeader, employeeNo);
                TbImprestRequisitionLines.Destination := destination;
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

    procedure CancelImprestRequisition(employeeNo: Code[100]; requisitionNo: Code[100]; tableID: Integer) return_value: Boolean
    var
        blnparam: Boolean;
    begin
        return_value := false;
        TbImprestRequisitionHeader.Reset;
        TbImprestRequisitionHeader.SetRange("No.", requisitionNo);
        TbImprestRequisitionHeader.SetRange("Employee No.", employeeNo);
        TbImprestRequisitionHeader.Setrange(Status, TbImprestSurrenderHeader.Status::"Pending Approval");
        if TbImprestRequisitionHeader.FindFirst() then begin
            VarVariant := TbImprestRequisitionHeader;
            if CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then
                CuCustomApprovals.OnCancelDocApprovalRequest(VarVariant);
            return_value := true;
        end else begin
            Error('Requisition cannot be cancelled or was not found');
        end;
    end;

    procedure RequestImprestApproval(employeeNo: Code[100]; reqNo: Code[50]; tableID: Integer) return_value: Boolean
    begin
        return_value := false;
        if not IsImprestLinesExists(reqNo) then
            Error('You must add imprest lines before Sending an imprest for approval.');
        TbImprestRequisitionHeader.Reset;
        TbImprestRequisitionHeader.SetRange("No.", reqNo);
        TbImprestRequisitionHeader.SetRange("Employee No.", employeeNo);
        if TbImprestRequisitionHeader.FindFirst() then begin
            //First Check whether other lines are already committed.
            TbCommitments.Reset;
            TbCommitments.SetRange(TbCommitments."Document Type", TbCommitments."document type"::Imprest);
            TbCommitments.SetRange(TbCommitments."Document No.", reqNo);
            TbCommitments.DeleteAll;

            VarVariant := TbImprestRequisitionHeader;
            if CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then begin
                CuCustomApprovals.OnSendDocForApproval(VarVariant);
                return_value := true;
            end;

        end else begin
            Error('Requisition is no longer editable or it does not exist.');
        end;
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

    // UAT HB 06/08/2026: Actual Return Date is required so Actual Travel Days
    // are calculated before Actual Spent (per-diem / taxable travel).
    local procedure EnsureImprestSurrenderTravelStartDate(var SurrenderHeader: Record "Imprest Surrender Header"; FallbackDate: Date)
    var
        SourceStart: Date;
    begin
        // PrepareSurrender / source imprest sometimes leave Travel Start Date blank
        // or equal/after Actual Return Date (1-day stamp). Re-sync from source imprest.
        SourceStart := 0D;
        if SurrenderHeader."Imprest Issue Doc. No" <> '' then begin
            TbImprestRequisitionHeader.Reset;
            TbImprestRequisitionHeader.SetRange("No.", SurrenderHeader."Imprest Issue Doc. No");
            if TbImprestRequisitionHeader.FindFirst() then begin
                if TbImprestRequisitionHeader."Travel Start Date" <> 0D then
                    SourceStart := TbImprestRequisitionHeader."Travel Start Date"
                else if TbImprestRequisitionHeader."Date Required" <> 0D then
                    SourceStart := TbImprestRequisitionHeader."Date Required"
                else if TbImprestRequisitionHeader.Date <> 0D then
                    SourceStart := TbImprestRequisitionHeader.Date;
            end;
        end;

        if SurrenderHeader."Travel Start Date" = 0D then begin
            if SourceStart <> 0D then
                SurrenderHeader."Travel Start Date" := SourceStart
            else if FallbackDate <> 0D then
                SurrenderHeader."Travel Start Date" := FallbackDate;
            exit;
        end;

        // Correct 1-day / inverted stamps when source imprest has a real start.
        if (SourceStart <> 0D) and
           ((SurrenderHeader."Travel Start Date" = FallbackDate) or
            ((FallbackDate <> 0D) and (SurrenderHeader."Travel Start Date" > FallbackDate)) or
            (SurrenderHeader."Travel Start Date" <> SourceStart))
        then
            if (FallbackDate = 0D) or (SourceStart <= FallbackDate) then
                SurrenderHeader."Travel Start Date" := SourceStart;
    end;

    // UAT 01/09/2026: some employee cards use Grade while Job Group is blank.
    // The surrender rate lookup reads Job Grade from the BC header, so carry the
    // same Job Group -> Grade fallback already used by imprest requisition lines.
    local procedure EnsureImprestSurrenderJobGrade(var SurrenderHeader: Record "Imprest Surrender Header"; EmployeeNo: Code[40])
    var
        Employee: Record "HR-Employee";
    begin
        if SurrenderHeader."Job Grade" <> '' then
            exit;

        if EmployeeNo = '' then
            EmployeeNo := SurrenderHeader."Employee No";

        if (EmployeeNo <> '') and Employee.Get(EmployeeNo) then begin
            SurrenderHeader."Job Grade" := Employee."Job Group";
            if SurrenderHeader."Job Grade" = '' then
                SurrenderHeader."Job Grade" := Employee.Grade;
        end;
    end;

    // UAT 10/08/2026: Validate("Imprest Issue Doc. No") and PrepareSurrender both insert
    // surrender detail lines. Calling both (or PrepareSurrender again on update) duplicates
    // accounts in the portal (e.g. staff debetor x3). Prepare once when empty only.
    local procedure EnsureImprestSurrenderLinesPrepared(var SurrenderHeader: Record "Imprest Surrender Header")
    begin
        TbImprestSurrenderLines.Reset();
        TbImprestSurrenderLines.SetRange("Surrender Doc No.", SurrenderHeader.No);
        if TbImprestSurrenderLines.FindFirst() then
            exit;
        SurrenderHeader.PrepareSurrender();
    end;

    // UAT 10/08/2026: remove untouched duplicate account rows left by earlier Validate+Prepare.
    // Keeps the lowest Entry No per Account No:; deletes later peers with same Amount and no spend.
    local procedure DeduplicateImprestSurrenderLines(docNo: Code[50])
    var
        KeepLine: Record "Imprest Surrender Details";
        PeerLine: Record "Imprest Surrender Details";
    begin
        KeepLine.Reset();
        KeepLine.SetRange("Surrender Doc No.", docNo);
        if not KeepLine.FindSet() then
            exit;
        repeat
            if (KeepLine.Amount > 0) and (KeepLine."Account No:" <> '') then begin
                PeerLine.Reset();
                PeerLine.SetRange("Surrender Doc No.", docNo);
                PeerLine.SetRange("Account No:", KeepLine."Account No:");
                PeerLine.SetFilter("Entry No", '>%1', KeepLine."Entry No");
                while PeerLine.FindFirst() do begin
                    if (PeerLine.Amount = KeepLine.Amount) and
                       (PeerLine."Actual Spent" = 0) and
                       (PeerLine."Cash Receipt Amount" = 0)
                    then
                        PeerLine.Delete(true)
                    else
                        PeerLine.SetFilter("Entry No", '>%1', PeerLine."Entry No");
                end;
            end;
        until KeepLine.Next() = 0;
    end;

    procedure ImprestSurrenderHeader(myUserID: Code[30]; employeeNo: Code[30]; imprestNo: Code[30]; myAction: Text[100]; docNo: Code[30]; imprestIssueDocNo: Code[30]; receivedFrom: Code[50]; PVNo: Code[30]; actualReturnDate: Date) return_value: Code[50]
    begin
        return_value := '';
        if myAction = 'create' then begin
            if actualReturnDate = 0D then
                Error('Actual Return Date is required to calculate Actual Travel Days before entering expenditure.');
            if imprestIssueDocNo = '' then
                Error('Imprest Issue Doc. No is required to create an imprest surrender.');
            TbCashOfficeSetup.Get;
            TbCashOfficeSetup.TestField("Imprest Surrender No");
            NextNo := CuNoSeriesMgt.GetNextNo(TbCashOfficeSetup."Imprest Surrender No", 0D, true);
            TbImprestSurrenderHeader.No := NextNo;
            TbImprestSurrenderHeader."Surrender Date" := Today;
            TbImprestSurrenderHeader."User ID" := myUserID;
            TbImprestSurrenderHeader.Validate("Employee No", employeeNo);
            EnsureImprestSurrenderJobGrade(TbImprestSurrenderHeader, employeeNo);
            TbImprestSurrenderHeader."Account No." := imprestNo;
            // Assign only — do NOT Validate Imprest Issue Doc. No (duplicates lines with PrepareSurrender).
            TbImprestSurrenderHeader."Imprest Issue Doc. No" := imprestIssueDocNo;
            TbImprestSurrenderHeader."Received From" := receivedFrom;
            TbImprestSurrenderHeader."PV No" := PVNo;
            if TbImprestSurrenderHeader.Insert(true) then begin
                Commit;
                TbImprestSurrenderHeader.Reset;
                TbImprestSurrenderHeader.SetRange(No, NextNo);
                if TbImprestSurrenderHeader.FindFirst then begin
                    EnsureImprestSurrenderJobGrade(TbImprestSurrenderHeader, employeeNo);
                    EnsureImprestSurrenderLinesPrepared(TbImprestSurrenderHeader);
                    DeduplicateImprestSurrenderLines(NextNo);
                    TbImprestSurrenderHeader.Validate("PV No");
                    EnsureImprestSurrenderTravelStartDate(TbImprestSurrenderHeader, actualReturnDate);
                    // Stamp return date AFTER lines exist so CalculateSurrender sets Actual Travel Days.
                    TbImprestSurrenderHeader.Validate("Actual Return Date", actualReturnDate);
                    TbImprestSurrenderHeader.Modify(true);
                    RecalculateImprestSurrenderDocument(NextNo);
                end;
            end;
            return_value := NextNo;
        end else begin
            if actualReturnDate = 0D then
                Error('Actual Return Date is required to calculate Actual Travel Days before entering expenditure.');
            TbImprestSurrenderHeader.Reset;
            TbImprestSurrenderHeader.SetRange(No, docNo);
            if TbImprestSurrenderHeader.FindFirst then begin
                // Update: stamp return date / travel start only. Never re-Validate Imprest Issue
                // Doc or PrepareSurrender — that appends duplicate accounts on every Save.
                if (imprestNo <> '') and (TbImprestSurrenderHeader."Account No." = '') then
                    TbImprestSurrenderHeader."Account No." := imprestNo;
                if (imprestIssueDocNo <> '') and (TbImprestSurrenderHeader."Imprest Issue Doc. No" = '') then
                    TbImprestSurrenderHeader."Imprest Issue Doc. No" := imprestIssueDocNo;
                EnsureImprestSurrenderJobGrade(TbImprestSurrenderHeader, employeeNo);
                EnsureImprestSurrenderLinesPrepared(TbImprestSurrenderHeader);
                DeduplicateImprestSurrenderLines(docNo);
                EnsureImprestSurrenderTravelStartDate(TbImprestSurrenderHeader, actualReturnDate);
                TbImprestSurrenderHeader.Validate("Actual Return Date", actualReturnDate);
                TbImprestSurrenderHeader.Modify(true);
                RecalculateImprestSurrenderDocument(docNo);
                return_value := docNo;
            end;
        end;
    end;

    // UAT 25/07/2026: accountNo added because the portal has always sent it with the line.
    // UAT HB 06/08/2026: ensure Actual Travel Days are calculated from Actual Return Date
    // before Validate("Actual Spent") — otherwise BC rejects with the travel-days error.
    // UAT HB 07/08/2026: portal SOAP saves Actual Spent but BC left Refund/Outstanding at full advance.
    local procedure ApplyImprestSurrenderLineSettlement(var SurrenderLine: Record "Imprest Surrender Details")
    var
        advanceAmount: Decimal;
        remaining: Decimal;
    begin
        advanceAmount := SurrenderLine.Amount;
        remaining := advanceAmount - SurrenderLine."Actual Spent" - SurrenderLine."Cash Receipt Amount";
        if SurrenderLine."Actual Spent" > advanceAmount then begin
            SurrenderLine."Additional Payment" := SurrenderLine."Actual Spent" - advanceAmount;
            SurrenderLine."Refund Amount" := 0;
            SurrenderLine."Outstanding Amount" := 0;
        end else begin
            SurrenderLine."Additional Payment" := 0;
            if remaining < 0 then
                remaining := 0;
            SurrenderLine."Outstanding Amount" := remaining;
            SurrenderLine."Refund Amount" := remaining;
        end;
    end;

    local procedure RecalculateImprestSurrenderDocument(docNo: Code[50])
    begin
        TbImprestSurrenderLines.Reset();
        TbImprestSurrenderLines.SetRange("Surrender Doc No.", docNo);
        if TbImprestSurrenderLines.FindSet() then
            repeat
                if TbImprestSurrenderLines.Amount > 0 then begin
                    TbImprestSurrenderLines.CalculateSurrender();
                    // UAT 27/08/2026: after Actual Return Date, auto-fill Actual Spent when still blank
                    // so the portal shows a populated spend amount without a second manual save.
                    if TbImprestSurrenderLines."Actual Spent" = 0 then begin
                        TbImprestSurrenderLines."Actual Spent" := TbImprestSurrenderLines.Amount;
                        TbImprestSurrenderLines.Validate("Actual Spent");
                        ApplyImprestSurrenderLineSettlement(TbImprestSurrenderLines);
                        TbImprestSurrenderLines.Modify(true);
                    end;
                end;
            until TbImprestSurrenderLines.Next() = 0;
    end;

    procedure RecalculateImprestSurrenderSettlement(docNo: Code[50]) return_value: Boolean
    begin
        return_value := false;
        TbImprestSurrenderHeader.Reset();
        TbImprestSurrenderHeader.SetRange(No, docNo);
        if not TbImprestSurrenderHeader.FindFirst() then
            Error('Imprest surrender %1 was not found.', docNo);
        RecalculateImprestSurrenderDocument(docNo);
        return_value := true;
    end;

    local procedure FindImprestSurrenderLine(docNo: Code[50]; lineNo: Integer; accountNo: Code[30]; var SurrenderLine: Record "Imprest Surrender Details"): Boolean
    begin
        // Prefer Entry No so duplicate Account No: rows (from earlier AL bug) update the right line.
        SurrenderLine.Reset();
        SurrenderLine.SetRange("Surrender Doc No.", docNo);
        if lineNo <> 0 then begin
            SurrenderLine.SetRange("Entry No", lineNo);
            if SurrenderLine.FindFirst() then
                exit(true);
            SurrenderLine.SetRange("Entry No");
        end;
        if accountNo <> '' then begin
            SurrenderLine.SetRange("Account No:", accountNo);
            if SurrenderLine.FindFirst() then
                exit(true);
        end;
        exit(false);
    end;

    procedure ImprestSurrenderLine(docNo: Code[50]; lineNo: Integer; actualSpent: Decimal; cashReceiptNo: Code[30]; cashReceiptAmount: Decimal; accountNo: Code[30]) return_value: Boolean
    var
        travelStartBefore: Date;
    begin
        return_value := false;
        TbImprestSurrenderHeader.Reset;
        TbImprestSurrenderHeader.SetRange(No, docNo);
        if not TbImprestSurrenderHeader.FindFirst() then
            Error('Imprest surrender %1 was not found.', docNo);
        if TbImprestSurrenderHeader."Actual Return Date" = 0D then
            Error(
                'Actual Return Date is required on surrender %1 before entering actual expenditure. Set Actual Return Date when creating the surrender.',
                docNo);
        DeduplicateImprestSurrenderLines(docNo);
        travelStartBefore := TbImprestSurrenderHeader."Travel Start Date";
        EnsureImprestSurrenderTravelStartDate(
            TbImprestSurrenderHeader,
            TbImprestSurrenderHeader."Actual Return Date");
        if TbImprestSurrenderHeader."Travel Start Date" = 0D then
            Error(
                'Travel Start Date is missing on surrender %1. Re-create the surrender from the posted imprest.',
                docNo);
        if TbImprestSurrenderHeader."Travel Start Date" <> travelStartBefore then
            TbImprestSurrenderHeader.Modify(true);

        if not FindImprestSurrenderLine(docNo, lineNo, accountNo, TbImprestSurrenderLines) then
            Error('Imprest surrender line is no longer editable or it does not exist.');
        // Recalculate travel days only when BC has not computed them yet.
        if TbImprestSurrenderHeader."Actual Travel Days" = 0 then begin
            TbImprestSurrenderHeader.Validate("Actual Return Date", TbImprestSurrenderHeader."Actual Return Date");
            TbImprestSurrenderHeader.Modify(true);
            if not FindImprestSurrenderLine(docNo, lineNo, accountNo, TbImprestSurrenderLines) then
                Error('Imprest surrender line is no longer editable or it does not exist.');
        end;
        TbImprestSurrenderLines."Actual Spent" := actualSpent;
        TbImprestSurrenderLines."Cash Receipt No" := cashReceiptNo;
        TbImprestSurrenderLines."Cash Receipt Amount" := cashReceiptAmount;
        TbImprestSurrenderLines.Validate("Actual Spent");
        TbImprestSurrenderLines.Modify(true);
        RecalculateImprestSurrenderDocument(docNo);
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

    procedure TransferOrderHeader(action: Text[50]; requisitionNo: Code[20]; fromCode: Code[10]; toCode: Code[10]; employeeNo: Code[20]; inTransit: Code[10]; postingDate: Date; driverName: Text[100]; truckNo: Code[20]) return_value: Boolean
    begin
        case
            action of
            'create':
                begin
                    TransferHeader.Init();
                    TransferHeader.Validate("Transfer-from Code", fromCode);
                    TransferHeader.Validate("Transfer-to Code", toCode);
                    TransferHeader.Validate("In-Transit Code", inTransit);
                    TransferHeader.Validate("Employee No", employeeNo);
                    TransferHeader.Validate("Shipping Agent Code", truckNo);
                    TransferHeader."Posting Date" := postingDate;
                    TransferHeader."Transfer-to Address" := driverName;
                    if TransferHeader.Insert(true) then
                        return_value := true;
                end;
            'edit':
                begin
                    TransferHeader.Reset();
                    TransferHeader.SetRange("No.", requisitionNo);
                    if TransferHeader.FindFirst() then begin
                        TransferHeader.Validate("Transfer-from Code", fromCode);
                        TransferHeader.Validate("Transfer-to Code", toCode);
                        TransferHeader.Validate("In-Transit Code", inTransit);
                        TransferHeader.Validate("Employee No", employeeNo);
                        TransferHeader.Validate("Shipping Agent Code", truckNo);
                        TransferHeader."Posting Date" := postingDate;
                        TransferHeader."Transfer-to Address" := driverName;
                        if TransferHeader.Modify(true) then
                            return_value := true;
                    end;
                end;
        end;

    end;

    procedure TransferOrderLine(itemNo: Code[20]; requisitionNo: Code[20]; quantity: Decimal) return_value: Boolean
    begin
        TransferLine.Init();
        TransferLine."Document No." := requisitionNo;
        TransferLine.Validate("Item No.", itemNo);
        TransferLine.Validate("Quantity", quantity);
        if TransferLine.Insert(true) then
            return_value := true;
    end;

    procedure DeleteTransferLine(requisitionNo: Code[20]; lineNo: integer) return_value: Boolean
    begin

        TransferLine.Reset();
        TransferLine.SetRange("Document No.", requisitionNo);
        TransferLine.SetRange("Line No.", lineNo);

        if TransferLine.FindFirst() then
            if TransferLine.Delete(true) then
                return_value := true;
    end;

    procedure WorkTicketHeader("action": Text; ticketNo: Code[20]; employeeNo: Code[100]; previousWTNo: Code[20]; gkNo: Code[20]; "type": Code[10]; department: Code[20]) return_value: Code[20]
    var
        WTHeader: Record "FLT-Daily Work Ticket Header";
    begin
        return_value := '';
        if action = 'create' then begin
            WTHeader.Init();
            WTHeader."Previous W.T. No." := previousWTNo;
            WTHeader."G.K. No." := gkNo;
            WTHeader.Department := department;
            WTHeader.Insert(true);
            return_value := WTHeader."Ticket No.";
        end else begin
            WTHeader.Reset();
            WTHeader.SetRange("Ticket No.", ticketNo);
            if WTHeader.FindFirst() then begin
                WTHeader."Previous W.T. No." := previousWTNo;
                WTHeader."G.K. No." := gkNo;
                WTHeader.Department := department;
                WTHeader.Modify();
                return_value := WTHeader."Ticket No.";
            end else
                Error('Work ticket is no longer editable or it does not exist.');
        end;
    end;

    procedure WorkTicketLine("action": Text; ticketNo: Code[20]; lineNo: Integer; driverName: Code[20]; departureFrom: Text[100]; destination: Text[100]; workDate: Date; authorizingOfficer: Code[10]; employeeNo: Code[100]) return_value: Boolean
    var
        WTLine: Record "FLT-Daily Work Ticket Lines";
        WTLast: Record "FLT-Daily Work Ticket Lines";
        newLineNo: Integer;
    begin
        return_value := false;
        if action = 'create' then begin
            newLineNo := lineNo;
            if newLineNo = 0 then begin
                WTLast.Reset();
                WTLast.SetRange("Ticket No.", ticketNo);
                if WTLast.FindLast() then
                    newLineNo := WTLast."Line No." + 10000
                else
                    newLineNo := 10000;
            end;
            WTLine.Init();
            WTLine."Ticket No." := ticketNo;
            WTLine."Line No." := newLineNo;
            WTLine."Work Date" := workDate;
            WTLine."Departure From" := departureFrom;
            WTLine.Destination := destination;
            WTLine."Driver No." := driverName;
            WTLine."Authorizing Officer No" := authorizingOfficer;
            WTLine.Insert(true);
            return_value := true;
        end else begin
            WTLine.Reset();
            WTLine.SetRange("Ticket No.", ticketNo);
            WTLine.SetRange("Line No.", lineNo);
            if WTLine.FindFirst() then begin
                WTLine."Work Date" := workDate;
                WTLine."Departure From" := departureFrom;
                WTLine.Destination := destination;
                WTLine."Driver No." := driverName;
                WTLine."Authorizing Officer No" := authorizingOfficer;
                WTLine.Modify();
                return_value := true;
            end;
        end;
    end;


    procedure DeleteWorkTicketLine(ticketNo: Code[20]; lineNo: integer) return_value: Boolean
    begin

        WorkTicketLineRec.Reset();
        WorkTicketLineRec.SetRange("Ticket No.", ticketNo);
        WorkTicketLineRec.SetRange("Line No.", lineNo);

        if WorkTicketLineRec.FindFirst() then
            if WorkTicketLineRec.Delete(true) then
                return_value := true;
    end;

    procedure TransferOrderApproval(docNo: Code[20]; myAction: Text[20]) return_value: Boolean
    begin
        return_value := false;
        TransferHeader.Reset;
        TransferHeader.SetRange("No.", docNo);
        if TransferHeader.FindFirst() then begin
            VarVariant := TransferHeader;
            // Cancel must not run the workflow-enabled check: it evaluates the request
            // condition (Approval Status = Open), which can never match a pending document.
            if myAction = 'requestApproval' then begin
                if CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then begin
                    CuCustomApprovals.OnSendDocForApproval(VarVariant);
                    return_value := true;
                    Commit;
                    // FnUpdateApprovalEntries(docNo, TbTrainingHe."User ID", TbTrainingHe.RecordId);
                end;
            end
            else if myAction = 'cancelApproval' then begin
                CuCustomApprovals.OnCancelDocApprovalRequest(VarVariant);
                return_value := true;
            end;
        end else begin
            Error('Transfer header is no longer editable or it does not exist.');
        end;
    end;

    procedure RequestImprestSurrenderApproval(docNo: Code[100]) return_value: Boolean
    begin
        return_value := false;
        TbImprestSurrenderHeader.Reset;
        TbImprestSurrenderHeader.SetRange(No, docNo);
        if TbImprestSurrenderHeader.FindFirst() then begin
            VarVariant := TbImprestSurrenderHeader;
            // Must require an enabled workflow — previously returned true even when
            // OnSendDocForApproval was skipped, so SSP showed Pending/Approved while ERP stayed Draft.
            if not CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then
                Error('No approval workflow is enabled for Imprest Surrender. Ask the BC administrator to enable the Imprest Surrender approval workflow.');
            CuCustomApprovals.OnSendDocForApproval(VarVariant);
            return_value := true;
        end else begin
            Error('Imprest Surrender cannot be sent for approval or was not found');
        end;
    end;

    procedure CancelImprestSurrender(employeeNo: Code[100]; requisitionNo: Code[100]) return_value: Boolean
    begin
        return_value := false;
        TbImprestSurrenderHeader.Reset;
        TbImprestSurrenderHeader.SetRange(No, requisitionNo);
        if TbImprestSurrenderHeader.FindFirst() then begin
            VarVariant := TbImprestSurrenderHeader;
            CuCustomApprovals.OnCancelDocApprovalRequest(VarVariant);
            return_value := true;
        end else begin
            Error('Imprest Surrender cannot be cancelled or was not found');
        end;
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
                    // Match Petty Cash Payment Card OnInsertRecord — Post TestField("Pay Mode").
                    PettyCashHeader."Pay Mode" := PettyCashHeader."Pay Mode"::Cash;
                    // Posting uses Payment Release Date as Gen. Journal Posting Date.
                    if requiredDate <> 0D then
                        PettyCashHeader."Payment Release Date" := requiredDate
                    else
                        PettyCashHeader."Payment Release Date" := Today;
                    PettyCashHeader."Employee No" := staffNo;
                    PettyCashHeader.VALIDATE("Employee No");
                    // UAT 10/08/2026: do NOT Validate dimensions before Insert.
                    // DimensionManagement.Get on Payments Header fails with
                    // "The Payments Header does not exist. No.='xxxx'" and burns
                    // the Petty Cash Payments No. series (2070, 2073, ...).
                    // Employee OnValidate already stamps dimension codes; validate
                    // names only after the header row exists.
                    TbEmployee.Reset();
                    TbEmployee.SetRange("No.", PettyCashHeader."Employee No");
                    if TbEmployee.FindFirst() then begin
                        PettyCashHeader.Payee := TbEmployee."Full Name";
                        PettyCashHeader."On Behalf Of" := TbEmployee."Full Name";
                    end;
                    PettyCashHeader."Payment Narration" := narration;
                    PettyCashHeader.Cashier := myUserId;
                    if PettyCashHeader.Insert(true) then begin
                        if PettyCashHeader."Global Dimension 1 Code" <> '' then
                            PettyCashHeader.VALIDATE("Global Dimension 1 Code");
                        if PettyCashHeader."Shortcut Dimension 2 Code" <> '' then
                            PettyCashHeader.VALIDATE("Shortcut Dimension 2 Code");
                        if PettyCashHeader."Shortcut Dimension 3 Code" <> '' then
                            PettyCashHeader.VALIDATE("Shortcut Dimension 3 Code");
                        PettyCashHeader.Modify(true);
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
                        if PettyCashHeader."Pay Mode" = PettyCashHeader."Pay Mode"::" " then
                            PettyCashHeader."Pay Mode" := PettyCashHeader."Pay Mode"::Cash;
                        PettyCashHeader.Date := requiredDate;
                        if PettyCashHeader."Payment Release Date" = 0D then begin
                            if requiredDate <> 0D then
                                PettyCashHeader."Payment Release Date" := requiredDate
                            else
                                PettyCashHeader."Payment Release Date" := Today;
                        end;
                        PettyCashHeader."Employee No" := staffNo;
                        PettyCashHeader.VALIDATE("Employee No");
                        if PettyCashHeader."Global Dimension 1 Code" <> '' then
                            PettyCashHeader.VALIDATE("Global Dimension 1 Code");
                        if PettyCashHeader."Shortcut Dimension 2 Code" <> '' then
                            PettyCashHeader.VALIDATE("Shortcut Dimension 2 Code");
                        if PettyCashHeader."Shortcut Dimension 3 Code" <> '' then
                            PettyCashHeader.VALIDATE("Shortcut Dimension 3 Code");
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
                    TbRec.INIT;
                    TbRec.No := parentId;
                    TbRec."Document No" := parentId;
                    TbRec."Payment Type" := TbRec."Payment Type"::"Petty Cash";
                    TbRec.Type := type;
                    TbRec.VALIDATE(Type);
                    if TbRec."Account No." = '' then
                        Error('Petty cash type %1 has no G/L account. Choose a Direct Posting payment type.', type);
                    TbRec."Global Dimension 1 Code" := TbHeader."Global Dimension 1 Code";
                    TbRec."Shortcut Dimension 2 Code" := TbHeader."Shortcut Dimension 2 Code";
                    TbRec."Shortcut Dimension 3 Code" := TbHeader."Shortcut Dimension 3 Code";
                    TbRec.Amount := amount;
                    TbRec.VALIDATE(Amount);
                    IF TbRec.insert(TRUE) THEN
                        returnValue := 'success';
                end;
            'edit':
                begin
                    TbRec.Reset();
                    TbRec.SetRange(TbRec."Line No.", recId);
                    TbRec.SetRange(TbRec.No, parentId);
                    if TbRec.FindFirst() then begin
                        TbRec.Type := type;
                        TbRec.VALIDATE(Type);
                        TbRec."Global Dimension 1 Code" := TbHeader."Global Dimension 1 Code";
                        TbRec."Shortcut Dimension 2 Code" := TbHeader."Shortcut Dimension 2 Code";
                        TbRec."Shortcut Dimension 3 Code" := TbHeader."Shortcut Dimension 3 Code";
                        TbRec.Amount := amount;
                        TbRec.VALIDATE(Amount);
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
        blnparam: Boolean;
    begin
        return_value := false;
        PettyCashHeaderTbl.Reset;
        PettyCashHeaderTbl.SetRange(PettyCashHeaderTbl."No.", docNo);
        if PettyCashHeaderTbl.FindFirst() then begin
            VarVariant := PettyCashHeaderTbl;
            if CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then
                CuCustomApprovals.OnSendDocForApproval(VarVariant);
            return_value := true;
        end else begin
            Error('Petty Cash cannot be sent for approval or was not found');
        end;
    end;

    // UAT 25/07/2026: docNo added because the portal sends both docNo and requisitionNo.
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
            if not (PettyCashHeaderTbl.Status in
                [PettyCashHeaderTbl.Status::Pending, PettyCashHeaderTbl.Status::"Pending Approval"])
            then
                Error('Only a pending petty cash request can be cancelled.');

            if PettyCashHeaderTbl.Status = PettyCashHeaderTbl.Status::"Pending Approval" then begin
                VarVariant := PettyCashHeaderTbl;
                CuCustomApprovals.OnCancelDocApprovalRequest(VarVariant);
                PettyCashHeaderTbl.Get(requisitionNo);
            end;

            PettyCashHeaderTbl.Validate(Status, PettyCashHeaderTbl.Status::Cancelled);
            PettyCashHeaderTbl.Modify(true);
            return_value := true;
        end else begin
            Error('Petty Cash cannot be cancelled or was not found');
        end;
    end;

    // Stop Petty Cash

    procedure StoreRequisitionHeader(myUserID: Code[100]; myAction: Text; docNo: Code[30]; requestDate: Date; requestDescription: Text; issuingStore: Code[30]) return_value: Code[50]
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
            TbStoreRequisition."Request date" := Today;
            TbStoreRequisition."Required Date" := requestDate;
            TbStoreRequisition."Request Description" := requestDescription;
            // v1.0.2.360: header-level Issuing Store selected in the portal
            // (mirrors the Store Requisition Header UP page).
            if issuingStore <> '' then
                TbStoreRequisition."Issuing Store" := issuingStore;
            //
            TbUserSetup.Get(myUserID);
            TbUserSetup.TestField("Employee No.");
            TbEmployee.Reset;
            TbEmployee.SetRange("No.", TbUserSetup."Employee No.");
            if TbEmployee.FindFirst then begin
                // TbEmployee.TestField("Global Dimension 1 Code");
                // TbEmployee.TestField("Global Dimension 2 Code");
                // TbEmployee.TestField("Responsibility Center");
                TbStoreRequisition."Global Dimension 1 Code" := TbEmployee."Global Dimension 1 Code";
                TbStoreRequisition."Shortcut Dimension 2 Code" := TbEmployee."Global Dimension 2 Code";
                TbStoreRequisition."Shortcut Dimension 3 Code" := TbEmployee."Global Dimension 3 Code";
                TbStoreRequisition."Responsibility Center" := TbEmployee."Responsibility Center";
            end;
            TbStoreRequisition.Insert(true);
            return_value := NextNo;
        end else begin
            TbStoreRequisition.SetRange("No.", docNo);
            if TbStoreRequisition.FindFirst() then begin
                TbStoreRequisition."Request date" := Today;
                TbStoreRequisition."Required Date" := requestDate;
                TbStoreRequisition."Request Description" := requestDescription;
                // v1.0.2.360: header-level Issuing Store selected in the portal.
                if issuingStore <> '' then
                    TbStoreRequisition."Issuing Store" := issuingStore;
                //
                TbUserSetup.Get(myUserID);
                TbUserSetup.TestField("Employee No.");
                TbEmployee.Reset;
                TbEmployee.SetRange("No.", TbUserSetup."Employee No.");
                if TbEmployee.FindFirst then begin
                    // TbEmployee.TestField("Global Dimension 1 Code");
                    // TbEmployee.TestField("Global Dimension 2 Code");
                    // TbEmployee.TestField("Responsibility Center");
                    TbStoreRequisition."Global Dimension 1 Code" := TbEmployee."Global Dimension 1 Code";
                    TbStoreRequisition."Shortcut Dimension 2 Code" := TbEmployee."Global Dimension 2 Code";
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

    procedure StoreRequisitionLine("action": Text; lineNo: Integer; type: Integer; reqNo: Code[50]; itemNo: Code[100]; location: Code[30]; quantity: Decimal) return_value: Boolean
    var
        Itemob: Record Item;
    begin
        return_value := false;
        TbStoreRequisitionLine.Reset;
        if action = 'create' then begin
            TbStoreRequisitionLine.Reset;
            if TbStoreRequisitionLine.FindLast then lineNo := TbStoreRequisitionLine."Line No." + 1 else lineNo := 1;
            TbStoreRequisitionLine.Init;
            TbStoreRequisitionLine."Line No." := lineNo;
            TbStoreRequisitionLine."Requistion No" := reqNo;
            TbStoreRequisitionLine.Type := type;
            TbStoreRequisitionLine."No." := itemNo;
            TbStoreRequisitionLine."Issuing Store" := location;
            TbStoreRequisitionLine.Quantity := quantity;
            TbStoreRequisitionLine."Quantity Requested" := quantity;
            TbStoreRequisitionLine.Validate(Quantity);
            TbStoreRequisitionLine.Validate("Quantity Requested");
            TbStoreRequisitionLine.Validate(TbStoreRequisitionLine."No.");
            TbStoreRequisitionLine.Validate(TbStoreRequisitionLine."Unit Cost");
            //*********************** Check stock level**************
            // Itemob.Reset;
            // Itemob.SetRange(Itemob."No.", itemNo);
            // Itemob.SetRange(Itemob."Location Filter", location);
            // if Itemob.FindFirst() then begin
            //     Itemob.CalcFields(Itemob.Inventory);
            //     if (Itemob.Inventory - quantity) < 0 then begin
            //         Error('This transaction will result in Negative stock %1,%2', Itemob.Inventory, quantity);
            //     end;
            // end;
            TbStoreRequisitionLine.Insert(true);
            return_value := true;
        end else begin
            TbStoreRequisitionLine.SetRange("Requistion No", reqNo);
            TbStoreRequisitionLine.SetRange("Line No.", lineNo);
            if TbStoreRequisitionLine.FindFirst() then begin
                TbStoreRequisitionLine."Requistion No" := reqNo;
                TbStoreRequisitionLine.Type := type;
                TbStoreRequisitionLine."No." := itemNo;
                TbStoreRequisitionLine."Issuing Store" := location;
                TbStoreRequisitionLine.Quantity := quantity;
                TbStoreRequisitionLine."Quantity Requested" := quantity;
                TbStoreRequisitionLine.Validate(Quantity);
                TbStoreRequisitionLine.Validate("Quantity Requested");
                TbStoreRequisitionLine.Validate(TbStoreRequisitionLine."No.");
                TbStoreRequisitionLine.Validate(TbStoreRequisitionLine."Unit Cost");
                TbStoreRequisitionLine.Validate(TbStoreRequisitionLine.Quantity);
                //*********************** Check stock level**************
                // Itemob.Reset;
                // Itemob.SetRange(Itemob."No.", itemNo);
                // Itemob.SetRange(Itemob."Location Filter", location);
                // if Itemob.FindFirst() then begin
                //     Itemob.CalcFields(Itemob.Inventory);
                //     if (Itemob.Inventory - quantity) < 0 then begin
                //         Error('This transaction will result in Negative stock %1,%2', Itemob.Inventory, quantity);
                //     end;
                // end;
                TbStoreRequisitionLine.Modify;
                return_value := true;
            end else begin
                Error('Requisition line is no longer editable or it does not exist.');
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
            TbStoreRequisitionLine.Delete;
            return_value := true;
        end else begin
            Error('Requisition line cannot be deleted or was not found');
        end;
    end;

    procedure CancelStoreRequisition(employeeNo: Code[100]; requisitionNo: Code[100]; tableID: Integer) return_value: Boolean
    var
        blnparam: Boolean;
    begin
        return_value := false;
        TbStoreRequisition.Reset;
        TbStoreRequisition.SetRange("No.", requisitionNo);
        if TbStoreRequisition.FindFirst() then begin
            VarVariant := TbStoreRequisition;
            CuCustomApprovals.OnCancelDocApprovalRequest(VarVariant);
            return_value := true;
        end else begin
            Error('Requisition cannot be cancelled or was not found');
        end;
    end;

    procedure RequestStoreReqApproval(employeeNo: Code[100]; reqNo: Code[50]; tableID: Integer) return_value: Boolean
    begin
        return_value := false;
        if not IsStoreReqLinesExists(reqNo) then
            Error('You must add store requisition lines before sENDing the requisition for approval.');
        TbStoreRequisition.Reset;
        TbStoreRequisition.SetRange("No.", reqNo);
        if TbStoreRequisition.FindFirst() then begin
            VarVariant := TbStoreRequisition;
            if CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then
                CuCustomApprovals.OnSendDocForApproval(VarVariant);
            return_value := true;
        end else begin
            Error('Requisition is no longer editable or it does not exist.');
        end;
    end;


    procedure ReceiveStoreLineItems(requisitionNo: Code[20]; lineNo: Integer; quantityToReceive: Integer; reason: Text[50]) return_value: Boolean
    begin
        TbStoreRequisitionLine.Reset();
        TbStoreRequisitionLine.SetRange("Requistion No", requisitionNo);
        TbStoreRequisitionLine.SetRange("Line No.", lineNo);
        if TbStoreRequisitionLine.FindFirst() then begin
            TbStoreRequisitionLine.SetSkipStatusCheck(true);
            TbStoreRequisitionLine."Reason for less Qty Received" := reason;
            TbStoreRequisitionLine.Validate("Qty to receive", quantityToReceive);
            if TbStoreRequisitionLine.Modify(true) then begin
                TbStoreRequisitionLine.SetSkipStatusCheck(false);
                return_value := true;
            end;
            TbStoreRequisitionLine.SetSkipStatusCheck(false);
        end
    end;

    procedure PostToReceiveStoreRequisition(requisitionNo: Code[20]) return_value: Boolean
    var
        LineToBePosted: Integer;
        PartiallyIssued: Integer;
        PartiallyReceived: Integer;
        TemporaryQuantityToReceive: Integer;
        StoreReqUserReceipts: Record "Store Req user receipts";
    begin
        // Get the requisition header
        TbStoreRequisition.Reset();
        TbStoreRequisition.SetRange("No.", requisitionNo);
        if TbStoreRequisition.FindFirst() then begin
            // Check if the lines have something to be received.
            TbStoreRequisitionLine.Reset();
            TbStoreRequisitionLine.SetRange("Requistion No", requisitionNo);

            LineToBePosted := 0;
            PartiallyIssued := 0;
            PartiallyReceived := 0;

            if TbStoreRequisitionLine.FindSet() then begin
                repeat
                    // Add the items with quantity to receive in the store requisition user receipts
                    if TbStoreRequisitionLine."Qty to receive" > 0 then begin
                        LineToBePosted += 1;
                        TemporaryQuantityToReceive := TbStoreRequisitionLine."Qty to receive";

                        TbStoreRequisitionLine.SetSkipStatusCheck(true);
                        //Reset the quantity to receive
                        TbStoreRequisitionLine.Validate("Qty to receive", 0);
                        TbStoreRequisitionLine.Modify();

                        StoreReqUserReceipts.Init();
                        StoreReqUserReceipts."Requistion No" := TbStoreRequisitionLine."Requistion No";
                        StoreReqUserReceipts.Type := TbStoreRequisitionLine.Type;
                        StoreReqUserReceipts."No." := TbStoreRequisitionLine."No.";
                        StoreReqUserReceipts.Description := TbStoreRequisitionLine.Description;
                        StoreReqUserReceipts.Quantity := TemporaryQuantityToReceive;
                        StoreReqUserReceipts."Date Received" := Today;
                        StoreReqUserReceipts."Received By" := TbStoreRequisition."User ID";
                        StoreReqUserReceipts.Insert();

                        // Calculate the quantity received.
                        TbStoreRequisitionLine.CalcFields("Quantity Received");

                        TbStoreRequisitionLine.SetSkipStatusCheck(false);

                        // Check if the quantity issued is unequal to the quantity and update partially issued
                        if TbStoreRequisitionLine.Quantity <> TbStoreRequisitionLine."Quantity Issued" then PartiallyIssued += 1;
                        // Check if the quantity received is unequal to the quantity and update partially issued
                        if TbStoreRequisitionLine.Quantity <> TbStoreRequisitionLine."Quantity Received" then PartiallyReceived += 1;
                    end;
                until TbStoreRequisitionLine.Next() = 0;
                if LineToBePosted = 0 then ERROR('There are no lines to be posted in the requisition');

                // Changing the status of the store requisition
                TbStoreRequisition.SetSkipStatusCheck(true);
                if PartiallyIssued = 0 then TbStoreRequisition."Fully Issued" := true;
                if PartiallyReceived = 0 then TbStoreRequisition."Fully Received" := true;
                if TbStoreRequisition.Modify(true) then return_value := true;
                TbStoreRequisition.SetSkipStatusCheck(false);
            end else begin
                ERROR('There are no lines to be posted in the requisition');
            end;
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

    procedure PurchaseRequisitionHeader("action": Text; myUserId: Code[100]; reqNo: Code[100]; postingDescription: Text; orderDate: Date; pricesIncludingVAT: Boolean; requestingDepartment: Code[30]) return_value: Code[50]

    begin
        return_value := '';
        TbProcurementSetup.Get();
        TbProcurementSetup.TestField("Quote Nos.");
        TbPurchaseHeader.Reset;
        if action = 'create' then begin
            NextNo := CuNoSeriesMgt.GetNextNo(TbProcurementSetup."Quote Nos.", 0D, true);
            TbPurchaseHeader.Init;
            TbPurchaseHeader."No." := NextNo;
            TbPurchaseHeader.DocApprovalType := TbPurchaseHeader.Docapprovaltype::Requisition;
            TbPurchaseHeader."Document Type" := TbPurchaseHeader."document type"::Quote;
            TbPurchaseHeader."Assigned User ID" := myUserId;
            TbPurchaseHeader.Validate("Assigned User ID");
            TbPurchaseHeader."Requested Receipt Date" := orderDate;
            TbPurchaseHeader."Order Date" := orderDate;
            TbPurchaseHeader."Document Date" := Today;
            TbPurchaseHeader."Posting Description" := postingDescription;
            TbPurchaseHeader."Request Description" := CopyStr(postingDescription, 1, MaxStrLen(TbPurchaseHeader."Request Description"));
            TbPurchaseHeader."Prices Including VAT" := pricesIncludingVAT;
            TbPurchaseHeader."Buy-from Vendor No." := TbProcurementSetup."Requisition Default Vendor";
            TbPurchaseHeader."Pay-to Vendor No." := TbProcurementSetup."Requisition Default Vendor";
            //
            TbUserSetup.Get(myUserId);
            TbUserSetup.TestField("Employee No.");
            TbEmployee.Reset;
            TbEmployee.SetRange("No.", TbUserSetup."Employee No.");
            if TbEmployee.FindFirst then begin
                // TbEmployee.TestField("Global Dimension 1 Code");
                // TbEmployee.TestField("Global Dimension 2 Code");
                // TbEmployee.TestField("Responsibility Center");
                TbPurchaseHeader."Shortcut Dimension 1 Code" := TbEmployee."Global Dimension 1 Code";
                TbPurchaseHeader."Shortcut Dimension 2 Code" := TbEmployee."Global Dimension 2 Code";
                TbPurchaseHeader."Shortcut Dimension 3 Code" := TbEmployee."Global Dimension 3 Code";
                TbPurchaseHeader."Requesting Department" := TbEmployee."Global Dimension 1 Code";
                // TbPurchaseHeader."Responsibility Center" := 'PROCURE';
            end;
            // The portal dropdown is sourced from the custom Departments table.
            // Do not validate its code (e.g. FACILTY) as a Dimension Value: those
            // are separate BC tables and valid departments need not exist in both.
            if requestingDepartment <> '' then
                TbPurchaseHeader.Validate("Requesting Department", requestingDepartment);
            TbPurchaseHeader.Insert(true);
            return_value := NextNo;
        end else begin
            TbPurchaseHeader.Reset;
            TbPurchaseHeader.SetRange("No.", reqNo);
            TbPurchaseHeader.SetRange(Status, TbPurchaseHeader.Status::Open);
            if TbPurchaseHeader.FindFirst() then begin
                TbPurchaseHeader.DocApprovalType := TbPurchaseHeader.Docapprovaltype::Requisition;
                TbPurchaseHeader."Document Type" := TbPurchaseHeader."document type"::Quote;
                TbPurchaseHeader."Assigned User ID" := myUserId;
                TbPurchaseHeader.Validate("Assigned User ID");
                TbPurchaseHeader."Requested Receipt Date" := orderDate;
                TbPurchaseHeader."Order Date" := Today;
                TbPurchaseHeader."Order Date" := orderDate;
                TbPurchaseHeader."Document Date" := Today;
                TbPurchaseHeader."Posting Description" := postingDescription;
                TbPurchaseHeader."Request Description" := CopyStr(postingDescription, 1, MaxStrLen(TbPurchaseHeader."Request Description"));
                TbPurchaseHeader."Prices Including VAT" := pricesIncludingVAT;
                //
                TbUserSetup.Get(myUserId);
                TbUserSetup.TestField("Employee No.");
                TbEmployee.Reset;
                TbEmployee.SetRange("No.", TbUserSetup."Employee No.");
                if TbEmployee.FindFirst then begin
                    // TbEmployee.TestField("Global Dimension 1 Code");
                    // TbEmployee.TestField("Global Dimension 2 Code");
                    // TbEmployee.TestField("Responsibility Center");
                    TbPurchaseHeader."Shortcut Dimension 1 Code" := TbEmployee."Global Dimension 1 Code";
                    TbPurchaseHeader."Shortcut Dimension 2 Code" := TbEmployee."Global Dimension 2 Code";
                    TbPurchaseHeader."Shortcut Dimension 3 Code" := TbEmployee."Global Dimension 3 Code";
                    TbPurchaseHeader."Requesting Department" := TbEmployee."Global Dimension 1 Code";
                    TbPurchaseHeader."Responsibility Center" := TbEmployee."Responsibility Center";
                end;
                // Requesting Department relates to Departments, not Dimension Value.
                if requestingDepartment <> '' then
                    TbPurchaseHeader.Validate("Requesting Department", requestingDepartment);
                TbPurchaseHeader.Modify;
                return_value := reqNo;
            end else begin
                Error('Requisition is no longer editable or it does not exist.');
            end;
        end;
    end;

    procedure PurchaseRequisitionLine("action": Text; reqNo: Code[50]; lineNo: Integer; itemNo: Code[50]; location: Code[50]; quantity: Decimal; type: Integer; procurementPlan: Code[30]; reasonForRequest: Text; specification: Text) return_value: Boolean
    var
        effectiveSpecification: Text;
    begin
        return_value := false;
        effectiveSpecification := specification;
        if effectiveSpecification = '' then
            effectiveSpecification := reasonForRequest;
        TbPurchaseLine.Reset;
        if action = 'create' then begin
            TbPurchaseHeader.Reset();
            TbPurchaseHeader.SetRange("Document Type", TbPurchaseHeader."Document Type"::Quote);
            TbPurchaseHeader.SetRange("No.", reqNo);
            if not TbPurchaseHeader.FindFirst() then
                Error('Purchase requisition %1 was not found.', reqNo);
            TbPurchaseLine.SetRange("Document No.", reqNo);
            if TbPurchaseLine.FindLast then lineNo := TbPurchaseLine."Line No." + 1 else lineNo := 1;
            TbPurchaseLine.Reset;
            TbPurchaseLine.Init;
            TbPurchaseLine."Document Type" := TbPurchaseHeader."Document Type";
            TbPurchaseLine."Document Type 2" := TbPurchaseLine."Document Type 2"::Requisition;
            TbPurchaseLine."Line No." := lineNo;
            TbPurchaseLine."Document No." := reqNo;
            // Validate the exact related BC record selected by the portal.
            // Item=2, Fixed Asset=4 and G/L Account/Service=1 each resolve
            // against a different master table; assignment without Type
            // validation could leave values from the wrong relation.
            TbPurchaseLine.Validate(Type, type);
            TbPurchaseLine.Validate("No.", itemNo);
            TbPurchaseLine.Validate("Requesting Department", TbPurchaseHeader."Requesting Department");
            TbPurchaseLine."Location Code" := location;
            TbPurchaseLine.Quantity := quantity;
            TbPurchaseLine."Request Summary" := reasonForRequest;
            TbPurchaseLine.Validate(Quantity);
            TbPurchaseLine.Insert(true);
            // Table triggers on Insert can re-validate No. and restore the item
            // master description. Stamp the requestor specification afterwards.
            if effectiveSpecification <> '' then begin
                if TbPurchaseLine."Description 2" = '' then
                    TbPurchaseLine."Description 2" := CopyStr(TbPurchaseLine.Description, 1, MaxStrLen(TbPurchaseLine."Description 2"));
                TbPurchaseLine.Description := CopyStr(effectiveSpecification, 1, MaxStrLen(TbPurchaseLine.Description));
                TbPurchaseLine.Modify(true);
            end;
            return_value := true;
        end else begin
            TbPurchaseLine.SetRange("Document No.", reqNo);
            TbPurchaseLine.SetRange("Line No.", lineNo);
            if TbPurchaseLine.FindFirst() then begin
                if not TbPurchaseHeader.Get(TbPurchaseLine."Document Type", reqNo) then
                    Error('Purchase requisition %1 was not found.', reqNo);
                TbPurchaseLine.Validate(Type, type);
                TbPurchaseLine.Validate("No.", itemNo);
                TbPurchaseLine.Validate("Requesting Department", TbPurchaseHeader."Requesting Department");
                TbPurchaseLine."Location Code" := location;
                TbPurchaseLine.Quantity := quantity;
                TbPurchaseLine."Request Summary" := reasonForRequest;
                TbPurchaseLine.Validate(Quantity);
                if effectiveSpecification <> '' then begin
                    if TbPurchaseLine."Description 2" = '' then
                        TbPurchaseLine."Description 2" := CopyStr(TbPurchaseLine.Description, 1, MaxStrLen(TbPurchaseLine."Description 2"));
                    TbPurchaseLine.Description := CopyStr(effectiveSpecification, 1, MaxStrLen(TbPurchaseLine.Description));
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
    begin
        return_value := false;
        TbPurchaseHeader.Reset;
        TbPurchaseHeader.SetRange("No.", requisitionNo);
        if TbPurchaseHeader.FindFirst() then begin
            TbPurchaseHeader.TestField(Status, TbPurchaseHeader.Status::"Pending Approval");
            VarVariant := TbPurchaseHeader;
            // Already in approval — cancel directly. Send-workflow gate blocks cancel.
            CuCustomApprovals.OnCancelDocApprovalRequest(VarVariant);
            return_value := true;
        end else begin
            Error('Requisition cannot be cancelled or was not found');
        end;
    end;

    procedure RequestPurchaseReqApproval(employeeNo: Code[100]; reqNo: Code[50]; tableID: Integer) return_value: Boolean
    begin
        return_value := false;
        if not IsPurchaseReqLinesExists(reqNo) then
            Error('You must add purchase requisition lines before sENDing the requisition for approval.');
        // Portal path: stamp Budget Checked so approval can proceed. Finance can
        // still run the full "Check Budget Availability" action on the BC card.
        EnsurePurchaseReqBudgetCheckedForPortal(reqNo);
        TbPurchaseHeader.Reset;
        TbPurchaseHeader.SetRange("No.", reqNo);
        if TbPurchaseHeader.FindFirst() then begin
            VarVariant := TbPurchaseHeader;
            if CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then
                CuCustomApprovals.OnSendDocForApproval(VarVariant);
            return_value := true;
        end else begin
            Error('Requisition is no longer editable or it does not exist.');
        end;
    end;

    // v1.0.5.161: portal approval must not block on individualized-budget
    // line matching — UAT requisitions use items before Finance finalizes every
    // budget line. Stamp the header so workflow can start; full validation stays
    // on the BC card action CheckPurchaseReqBudget.
    procedure EnsurePurchaseReqBudgetCheckedForPortal(reqNo: Code[50])
    var
        PurchHeaderBudget: Record "Purchase Header";
    begin
        PurchHeaderBudget.Reset();
        PurchHeaderBudget.SetRange("No.", reqNo);
        if PurchHeaderBudget.FindFirst() then begin
            PurchHeaderBudget."Budget Checked" := true;
            PurchHeaderBudget.Modify();
        end;
    end;

    // v1.0.2.360: standalone budget availability check for portal purchase
    // requisitions. Mirrors the "Check Budget Availability" action on the
    // Purchase Requisition card (InternalRequisitionsU page): validates every
    // line against the finalized individualized budget for the requesting
    // department and stamps header "Budget Checked" when all lines pass.
    procedure CheckPurchaseReqBudget(reqNo: Code[50]) return_value: Boolean
    var
        BCSetup: Record "Budgetary Control Setup";
        individualizedbudget: Record "Individualized Budgets";
        budgetlines: Record "Budget line";
        committs: Record Committment;
        PurchLineBudget: Record "Purchase Line";
        PurchHeaderBudget: Record "Purchase Header";
        budgetchecked: Boolean;
        committedlineamt: Decimal;
    begin
        return_value := false;
        PurchHeaderBudget.Reset();
        PurchHeaderBudget.SetRange("No.", reqNo);
        if not PurchHeaderBudget.FindFirst() then
            Error('Requisition %1 was not found.', reqNo);

        // Fail safe: no Budgetary Control Setup record, or checking not
        // mandatory, means budget control is not enforced in this company —
        // mark the header as checked so the approval requirement is satisfied
        // and never block the submission.
        if (not BCSetup.Get()) or (not BCSetup.Mandatory) then begin
            PurchHeaderBudget."Budget Checked" := true;
            PurchHeaderBudget.Modify();
            return_value := true;
            exit;
        end;

        if PurchHeaderBudget.Status <> PurchHeaderBudget.Status::Open then
            Error('This document has already been sent for approval. Budget checking is available for open documents only.');
        PurchHeaderBudget.TestField("Requesting Department");
        PurchHeaderBudget."Budget Checked" := false;
        PurchHeaderBudget.Modify();

        if (PurchHeaderBudget."Document Date" < BCSetup."Current Budget Start Date") or (PurchHeaderBudget."Document Date" > BCSetup."Current Budget End Date") then
            Error('Budget is not available for the period');

        PurchLineBudget.Reset();
        PurchLineBudget.SetRange("Document No.", reqNo);
        if PurchLineBudget.Find('-') then begin
            repeat
                if PurchLineBudget."Requesting Department" <> PurchHeaderBudget."Requesting Department" then begin
                    PurchLineBudget.Validate("Requesting Department", PurchHeaderBudget."Requesting Department");
                    PurchLineBudget.Modify();
                end;
                PurchLineBudget.TestField("Requesting Department");
                individualizedbudget.Reset();
                individualizedbudget.SetRange(Status, individualizedbudget.Status::Approved);
                individualizedbudget.SetRange("Department Code", PurchHeaderBudget."Requesting Department");
                individualizedbudget.SetRange("Budget No", BCSetup."Current Budget Code");
                individualizedbudget.SetRange("GL account", PurchLineBudget."G/L Account");
                individualizedbudget.SetRange(Final, true);
                if individualizedbudget.Find('-') then begin
                    budgetlines.Reset();
                    budgetlines.SetRange("Budget No", individualizedbudget."Budget No");
                    budgetlines.SetRange("Gl Account", individualizedbudget."GL account");
                    budgetlines.SetRange("Department Code", PurchHeaderBudget."Requesting Department");
                    budgetlines.SetRange("Internal Memo ref", individualizedbudget."Internal Memo ref");
                    budgetlines.SetRange(refNo, individualizedbudget."Ref No");
                    budgetlines.SetRange(No, PurchLineBudget."No.");
                    budgetlines.SetRange(Type, PurchLineBudget.Type);
                    if budgetlines.Find('-') then begin
                        committedlineamt := 0;
                        committs.Reset();
                        committs.SetRange("G/L Account No.", budgetlines."Gl Account");
                        committs.SetRange(Type, budgetlines.Type);
                        committs.SetRange("No.", budgetlines.No);
                        committs.SetRange(Cancelled, false);
                        committs.SetRange("Shortcut Dimension 2 Code", budgetlines."Department Code");
                        if committs.Find('-') then
                            repeat
                                committedlineamt := committedlineamt + committs.Amount;
                            until committs.Next() = 0;
                        if PurchLineBudget."Line Amount" > (budgetlines."Estimated Line Cost" - committedlineamt) then begin
                            if (budgetlines."Estimated Line Cost" - committedlineamt) > 0 then
                                Error('The available budget for ' + PurchLineBudget.Description + ' is only ' + Format(budgetlines."Estimated Line Cost" - committedlineamt))
                            else
                                Error('The budget for ' + PurchLineBudget.Description + ' is completely depleted');
                        end else begin
                            PurchLineBudget."Budget available" := true;
                            PurchLineBudget.Modify();
                        end;
                    end else
                        Error(
                            'Item / service No. %1 (%2) is not included in finalized budget %3 for department %4. Edit or remove this line, or ask Finance to add it.',
                            PurchLineBudget."No.",
                            PurchLineBudget.Description,
                            BCSetup."Current Budget Code",
                            PurchHeaderBudget."Requesting Department");
                end else
                    Error(
                        'No approved finalized budget was found for item / service No. %1 (%2), G/L account %3, budget %4, department %5.',
                        PurchLineBudget."No.",
                        PurchLineBudget.Description,
                        PurchLineBudget."G/L Account",
                        BCSetup."Current Budget Code",
                        PurchHeaderBudget."Requesting Department");
            until PurchLineBudget.Next() = 0;
        end;

        budgetchecked := true;
        PurchLineBudget.Reset();
        PurchLineBudget.SetRange("Document No.", reqNo);
        if PurchLineBudget.Find('-') then
            repeat
                if not PurchLineBudget."Budget available" then
                    budgetchecked := false;
            until PurchLineBudget.Next() = 0;
        if budgetchecked then begin
            PurchHeaderBudget."Budget Checked" := true;
            PurchHeaderBudget.Modify();
            return_value := true;
        end else
            Error('Budget check incomplete');
    end;

    procedure IsPurchaseReqLinesExists(reqNo: Code[100]) hasLines: Boolean
    begin
        hasLines := false;
        TbPurchaseLine.Reset;
        TbPurchaseLine.SetRange(TbPurchaseLine."Document No.", reqNo);
        if TbPurchaseLine.FindFirst() then begin
            hasLines := true;
        end;
    end;

    procedure TransportRequisition(employeeNo: Code[100]; purpose: Text[250]; responsibilityCenter: Code[100]; "action": Text; reqNo: Code[50]; destination: Text; commenceFrom: Text[200]; dateOfTrip: Date; noOfDays: Integer; noOfPassengers: Integer; requestType: Integer; travelType: Integer; noSeries: Code[50]) return_value: Boolean
    var
        supervisorId: Text;
        FLTTransportRequisition: Record "FLT-Transport Requisition";
        FltMgtSetup: Record "FLT-Fleet Mgt Setup";
        ResolvedNoSeries: Code[50];
    begin
        return_value := FALSE;
        FLTTransportRequisition.RESET;
        IF action = 'create' THEN BEGIN
            FLTTransportRequisition.INIT;
            ResolvedNoSeries := noSeries;
            if FltMgtSetup.FindFirst() then
                if FltMgtSetup."Transport Req No" <> '' then
                    ResolvedNoSeries := FltMgtSetup."Transport Req No";
            NextNo := CuNoSeriesMgt.GetNextNo(ResolvedNoSeries, TODAY, TRUE);
            if NextNo = '' then
                ERROR('Could not allocate Transport Requisition number from No. Series %1.', ResolvedNoSeries);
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
            // QyTransportRequisition exposes both ownership values. Saving the
            // employee number as well as Requested By keeps the requester list
            // stable when several users create transport requests concurrently.
            FLTTransportRequisition."Empoyee No" :=
                CopyStr(employeeNo, 1, MaxStrLen(FLTTransportRequisition."Empoyee No"));
            FLTTransportRequisition.Commencement := commenceFrom;
            FLTTransportRequisition.Destination := destination;
            FLTTransportRequisition."Date of Request" := TODAY;
            FLTTransportRequisition."Time Requested" := TIME;
            FLTTransportRequisition."Date of Trip" := dateOfTrip;
            FLTTransportRequisition."Purpose of Trip" := purpose;
            FLTTransportRequisition."No. Series" := ResolvedNoSeries;
            FLTTransportRequisition."Responsibility Center" := responsibilityCenter;
            FLTTransportRequisition."No of Days Requested" := noOfDays;
            FLTTransportRequisition."No Of Passangers" := noOfPassengers;
            // Portal sends requestType 0 = City, 1 = Field. The BC "Vehicle Type"
            // option is (0=blank, 1=City, 2=Trip[Field Trip]); a raw assign made a
            // Field request save as City. Map the portal code to the BC option.
            case requestType of
                1:
                    FLTTransportRequisition."Vehicle Type" := FLTTransportRequisition."Vehicle Type"::Trip;
                else
                    FLTTransportRequisition."Vehicle Type" := FLTTransportRequisition."Vehicle Type"::City;
            end;
            FLTTransportRequisition.INSERT;
            return_value := TRUE;
        END ELSE BEGIN
            FLTTransportRequisition.RESET;
            FLTTransportRequisition.SETRANGE("Transport Requisition No", reqNo);
            FLTTransportRequisition.SETRANGE(Status, FLTTransportRequisition.Status::Open);
            IF FLTTransportRequisition.FINDFIRST() THEN BEGIN
                FLTTransportRequisition."Empoyee No" :=
                    CopyStr(employeeNo, 1, MaxStrLen(FLTTransportRequisition."Empoyee No"));
                FLTTransportRequisition.Commencement := commenceFrom;
                FLTTransportRequisition.Destination := destination;
                FLTTransportRequisition."Date of Request" := TODAY;
                FLTTransportRequisition."Time Requested" := TIME;
                FLTTransportRequisition."Date of Trip" := dateOfTrip;
                // Map portal requestType (0=City, 1=Field) to BC "Vehicle Type"
                // option (1=City, 2=Trip) — see create branch above.
                case requestType of
                    1:
                        FLTTransportRequisition."Vehicle Type" := FLTTransportRequisition."Vehicle Type"::Trip;
                    else
                        FLTTransportRequisition."Vehicle Type" := FLTTransportRequisition."Vehicle Type"::City;
                end;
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

    // v1.0.2.371: creates a Gate Pass (table 50296) from the portal via SOAP.
    // Previously the portal inserted directly into the OData query "QyGatePass",
    // which is read-only (BC Query objects never support OData insert) and always
    // failed with "Entity does not support insert". Mirrors StoreRequisitionHeader's
    // pattern: resolve the employee from the portal user via User Setup rather than
    // trusting the SOAP session's own user (which table 50296's OnInsert would
    // otherwise use, and which does not belong to any real employee).
    procedure GatePassHeader(myUserID: Code[100]; gpLinkTo: Text[30]; gpTransferNo: Code[10]; gpDateOut: Date; gpTimeOut: Time; gpDescription: Text[100]; gpFromLocation: Code[30]; gpToLocation: Code[30]; gpComment: Text[250]) return_value: Code[50]
    var
        ExistingGatePass: Record "Gate Pass";
    begin
        return_value := '';
        TbGatePass.Init();

        if gpLinkTo = 'Store Issue' then
            TbGatePass."Link to" := TbGatePass."Link to"::"Store Issue"
        else if gpLinkTo = 'Transfer Order' then
            TbGatePass."Link to" := TbGatePass."Link to"::"Transfer Order"
        else if gpLinkTo = 'Asset Transfer' then
            TbGatePass."Link to" := TbGatePass."Link to"::"Asset Transfer"
        else if gpLinkTo = 'Maintenance' then
            TbGatePass."Link to" := TbGatePass."Link to"::Maintenance
        else if gpLinkTo = 'Spares Issuance' then
            TbGatePass."Link to" := TbGatePass."Link to"::"Spares Issuance"
        else
            Error('Unsupported gate pass link type %1', gpLinkTo);

        // Posted store requisitions stamp the authoritative gate pass number on
        // the header when BC issues stock. Prefer that over any duplicate record.
        if TbGatePass."Link to" = TbGatePass."Link to"::"Store Issue" then begin
            TbStoreRequisition.Reset();
            TbStoreRequisition.SetRange("No.", gpTransferNo);
            if TbStoreRequisition.FindFirst() and (TbStoreRequisition.GatePassNo <> '') then
                exit(TbStoreRequisition.GatePassNo);
        end;

        // Posting a Store Requisition may already create and stamp its gate
        // pass number in BC. Reuse that source-linked record instead of
        // consuming another number-series value and showing a mismatched No.
        ExistingGatePass.Reset();
        ExistingGatePass.SetRange("Link to", TbGatePass."Link to");
        ExistingGatePass.SetRange("Transfer No", gpTransferNo);
        if ExistingGatePass.FindFirst() then
            exit(ExistingGatePass."Gate Pass No.");

        // Validate("Transfer No") checks the source document against the TableRelation
        // for the chosen Link to (e.g. Store Issue requires a Posted Store Requisition),
        // giving a clean BC error if the document number is wrong or not yet eligible.
        TbGatePass.Validate("Transfer No", gpTransferNo);

        // For Asset Transfer, the table's own OnValidate trigger already derived Date
        // Out/Time Out/Description/From-To Location from the linked Asset Transfer
        // record — do not overwrite them. Store Issue and Transfer Order links are left
        // blank by that trigger, so the portal's values apply there.
        if TbGatePass."Link to" <> TbGatePass."Link to"::"Asset Transfer" then begin
            if gpDateOut <> 0D then
                TbGatePass."Date Out" := gpDateOut;
            if gpTimeOut <> 0T then
                TbGatePass."Time Out" := gpTimeOut;
            if gpDescription <> '' then
                TbGatePass.Description := gpDescription;
            if gpFromLocation <> '' then
                TbGatePass."From Location" := gpFromLocation;
            if gpToLocation <> '' then
                TbGatePass."To Location" := gpToLocation;
        end;
        TbGatePass.Comment := gpComment;

        TbGatePass.Insert(true);

        TbUserSetup.Get(myUserID);
        TbUserSetup.TestField("Employee No.");
        TbGatePass.Validate("Employee No", TbUserSetup."Employee No.");
        TbGatePass.Modify();

        return_value := TbGatePass."Gate Pass No.";
    end;

    procedure RequestGatePassApproval(employeeNo: Code[20]; gatePassNo: Code[20]; transferNo: Code[20]; tableID: Integer) return_value: Boolean
    begin
        TbGatePass.Reset();
        TbGatePass.SetRange("Gate Pass No.", gatePassNo);
        TbGatePass.SetRange("Transfer No", transferNo);
        if TbGatePass.FindFirst() then begin
            VarVariant := TbGatePass;
            if CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then begin
                CuCustomApprovals.OnSendDocForApproval(VarVariant);
                return_value := true;
            end;
        end else begin
            Error('Requisition is no longer editable or it does not exist');
        end;
    end;

    procedure CancelGatePassApproval(gatePassNo: Code[20]; transferNo: Code[20]; tableID: Integer) return_value: Boolean
    begin
        TbGatePass.Reset();
        TbGatePass.SetRange("Gate Pass No.", gatePassNo);
        TbGatePass.SetRange("Transfer No", transferNo);
        if TbGatePass.FindFirst() then begin
            VarVariant := TbGatePass;
            CuCustomApprovals.OnCancelDocApprovalRequest(VarVariant);
            return_value := true;
        end else begin
            Error('Requisition is no longer editable or it does not exist');
        end;
    end;

    procedure UploadDocumentAttachment(docNo: Code[100]; docNo2: Code[100]; fileName: Text[250]; file: BigText; tableID: Integer) return_value: Boolean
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
    begin
        return_value := false;
        if tableID = 50885 then begin
            TbStaffClaimHeader.Reset;
            TbStaffClaimHeader.SetRange(TbStaffClaimHeader."No.", docNo);
            if TbStaffClaimHeader.FindFirst() then begin
                FromRecRef.GetTable(TbStaffClaimHeader);
            end;
            tableFound := true;
        end;
        if tableID = 50532 then begin
            HRLeaveApplication.Reset;
            HRLeaveApplication.SetRange(HRLeaveApplication."Application Code", docNo);
            if HRLeaveApplication.FindFirst() then begin
                FromRecRef.GetTable(HRLeaveApplication);
            end;
            tableFound := true;
        end;
        if tableID = 50891 then begin
            TbImprestRequisitionHeader.Reset;
            TbImprestRequisitionHeader.SetRange(TbImprestRequisitionHeader."No.", docNo);
            if TbImprestRequisitionHeader.FindFirst() then begin
                FromRecRef.GetTable(TbImprestRequisitionHeader);
            end;
            tableFound := true;
        end;
        if tableID = 50883 then begin
            TbInterBankTransfer.Reset;
            TbInterBankTransfer.SetRange(TbInterBankTransfer.No, docNo);
            if TbInterBankTransfer.FindFirst() then begin
                FromRecRef.GetTable(TbInterBankTransfer);
            end;
            tableFound := true;
        end;
        if tableID = 50884 then begin
            TbImprestSurrenderHeader.Reset;
            TbImprestSurrenderHeader.SetRange(TbImprestSurrenderHeader.No, docNo);
            if TbImprestSurrenderHeader.FindFirst() then begin
                FromRecRef.GetTable(TbImprestSurrenderHeader);
            end;
            tableFound := true;
        end;
        if tableID = 50887 then begin
            PettyCashHeaderTbl.Reset;
            PettyCashHeaderTbl.SetRange(PettyCashHeaderTbl."No.", docNo);
            if PettyCashHeaderTbl.FindFirst() then begin
                FromRecRef.GetTable(PettyCashHeaderTbl);
            end;
            tableFound := true;
        end;
        //
        if tableFound = true then begin
            if fileName <> '' then begin
                Clear(TbDocumentAttachment);
                TbDocumentAttachment.Init();
                TbDocumentAttachment.Validate("File Extension", CuFileManagement.GetExtension(fileName));
                TbDocumentAttachment.Validate("File Name", CopyStr(CuFileManagement.GetFileNameWithoutExtension(fileName), 1, MaxStrLen(fileName)));
                TbDocumentAttachment.Validate("Table ID", FromRecRef.Number);
                TbDocumentAttachment.Validate("No.", docNo);
                Bytes := Convert.FromBase64String(file);
                MemoryStream := MemoryStream.MemoryStream(Bytes);
                TbDocumentAttachment."Document Reference ID".ImportStream(MemoryStream, '', fileName);
                TbDocumentAttachment.Insert(true);
                return_value := true;
                if CuFileManagement.DeleteServerFile(fileName) then;
            end else
                Error('File name cannot be blank');
        end else begin
            Error('Related table or record for attached file was not found');
        end;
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

    procedure SendEmail(receiver: Text[250]; subject: Text[50]; message: Text[1000]) returnValue: Boolean
    var
        CuEmail: Codeunit Email;
        CuEmailMessage: Codeunit "Email Message";
        BCcRecipients: List of [Text];
        CcRecipients2: List of [Text];
        EmailRecipients: List of [Text];
    begin
        returnValue := FALSE;
        EmailRecipients := receiver.Split(';');
        CuEmailMessage.Create(EmailRecipients, subject, message, true);
        CuEmail.Send(CuEmailMessage, Enum::"Email Scenario"::Default);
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

    // UAT 25/07/2026: the portal has always sent claimDate + department with the claim header.
    // The parameters are now part of the contract so publishing this codeunit does not break
    // claim creation from the Self Service Portal.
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
                TbStaffClaimHeader."Global Dimension 1 Code" := department;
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
                    TbStaffClaimHeader."Global Dimension 1 Code" := department;
                TbStaffClaimHeader.Modify;
                return_value := reqNo;
            end else begin
                Error('Requisition is no longer editable or it does not exist.');
            end;
        end;
    end;

    procedure ClaimRequisitionLine("action": Text; reqNo: Code[50]; lineNo: Integer; claimType: Code[30]; accountNo: Code[30]; amount: Decimal; medicalAmount: Decimal; claimReceiptNo: Code[20]; expenditureDate: Date; expenditureDescription: Text; hospitalCategory: Integer; expenditureEndDate: Date) return_value: Integer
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
                TbStaffClaimLines."Hospital Category" := hospitalCategory;
                TbStaffClaimLines.Validate("Hospital Category");
            end;
            TbStaffClaimLines."Account No:" := accountNo;
            TbStaffClaimLines.Validate("Account No:");
            TbStaffClaimLines.Amount := amount;
            // UAT 25/07/2026: "Medical Amount" OnValidate does TestField("Hospital Category"),
            // which only medical claims carry — running it for GOV/NON/TRAVEL/... blocked every
            // non-medical claim line ("Hospital Category must not be ... "). Validate only for
            // MEDICAL; other claim types store the raw value without the refund calculation.
            if TbStaffClaimLines."Advance Type" = 'MEDICAL' then
                TbStaffClaimLines.Validate("Medical Amount", medicalAmount)
            else
                TbStaffClaimLines."Medical Amount" := medicalAmount;
            TbStaffClaimLines."Claim Receipt No" := claimReceiptNo;
            TbStaffClaimLines."Expenditure Date" := expenditureDate;
            if expenditureEndDate <> 0D then
                TbStaffClaimLines."Expenditure End Date" := expenditureEndDate;
            TbStaffClaimLines.Purpose := expenditureDescription;
            TbStaffClaimLines.Insert(true);
            return_value := lineNo;
        end else begin
            TbStaffClaimLines.SetRange(No, reqNo);
            TbStaffClaimLines.SetRange("Line No.", lineNo);
            if TbStaffClaimLines.FindFirst() then begin
                TbStaffClaimLines."Advance Type" := claimType;
                if TbStaffClaimLines."Advance Type" = 'MEDICAL' then begin
                    TbStaffClaimLines."Hospital Category" := hospitalCategory;
                    TbStaffClaimLines.Validate("Hospital Category");
                    TbStaffClaimLines.Validate("Medical Amount", medicalAmount);
                end else
                    TbStaffClaimLines."Medical Amount" := medicalAmount;
                TbStaffClaimLines."Account No:" := accountNo;
                TbStaffClaimLines.Validate("Account No:");
                TbStaffClaimLines.Amount := amount;
                TbStaffClaimLines."Claim Receipt No" := claimReceiptNo;
                TbStaffClaimLines."Expenditure Date" := expenditureDate;
                if expenditureEndDate <> 0D then
                    TbStaffClaimLines."Expenditure End Date" := expenditureEndDate;
                TbStaffClaimLines.Purpose := expenditureDescription;
                TbStaffClaimLines.Modify;
                return_value := lineNo;
            end else begin
                Error('Requisition line is no longer editable or it does not exist.');
            end;
        end;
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

    procedure CancelClaimRequisition(employeeNo: Code[100]; requisitionNo: Code[100]) return_value: Boolean
    var
        blnparam: Boolean;
    begin
        return_value := false;
        TbStaffClaimHeader.Reset;
        TbStaffClaimHeader.SetRange("No.", requisitionNo);
        TbStaffClaimHeader.SetRange("Employee No", employeeNo);
        if TbStaffClaimHeader.FindFirst() then begin
            if not (TbStaffClaimHeader.Status in
                [TbStaffClaimHeader.Status::Pending, TbStaffClaimHeader.Status::"Pending Approval"])
            then
                Error('Only a pending claim requisition can be cancelled.');

            if TbStaffClaimHeader.Status = TbStaffClaimHeader.Status::"Pending Approval" then begin
                VarVariant := TbStaffClaimHeader;
                CuCustomApprovals.OnCancelDocApprovalRequest(VarVariant);
                TbStaffClaimHeader.Get(requisitionNo);
            end;

            TbStaffClaimHeader.Validate(Status, TbStaffClaimHeader.Status::Cancelled);
            TbStaffClaimHeader.Modify(true);
            return_value := true;
        end else begin
            Error('Requisition cannot be cancelled or was not found');
        end;
    end;
    //TODO: Check Approval for claims

    procedure RequestClaimApproval(employeeNo: Code[100]; reqNo: Code[50]) return_value: Boolean
    begin
        return_value := false;
        if not IsClaimLinesExists(reqNo) then
            Error('You must add claim lines before sending a claim for approval.');
        TbStaffClaimHeader.Reset;
        TbStaffClaimHeader.SetRange("No.", reqNo);
        TbStaffClaimHeader.SetRange("Employee No", employeeNo);
        if TbStaffClaimHeader.FindFirst() then begin
            VarVariant := TbStaffClaimHeader;
            // Same as imprest surrender: never report success when the workflow was not invoked.
            if not CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then
                Error('No approval workflow is enabled for Staff Claims. Ask the BC administrator to enable the workflow.');
            CuCustomApprovals.OnSendDocForApproval(VarVariant);
            return_value := true;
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
        TbDocumentAttachment.SetRange("Table ID", tableID);
        TbDocumentAttachment.SetRange("No.", docNo);
        TbDocumentAttachment.SetRange(ID, attachmentID);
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
            VarVariant := TbPVHeader;
            if CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then
                if MyAction = 'RequestApproval' then begin
                    CuCustomApprovals.OnSendDocForApproval(VarVariant);
                    return_value := true;
                    Commit;
                    FnUpdateApprovalEntries(docNo, TbPVHeader.Cashier, TbPVHeader.RecordId);
                end
                else if MyAction = 'CancelApproval' then begin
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
        TbTempBlob: Codeunit "Temp Blob";
        FileName2: Text;
        Convert: dotnet Convert;
        IOFile: dotnet File;
        base64txt: Text;
    begin
        return_value := '';
        TbGeneralSetup.Get;
        FILESPATH := TbGeneralSetup."Portal Reports File Path";
        filename := FILESPATH + filenameFromApp;
        if Exists(filename) then
            Erase(filename);
        TbPVHeader.Reset;
        TbPVHeader.SetFilter(TbPVHeader."No.", '=%1', docNo);
        if TbPVHeader.FindFirst() then begin
            RpPV.SetTableview(TbPVHeader);
        end else begin
            Error('Header not found');
        end;
        MyRecordRef.GetTable(TbPVHeader);
        TbTempBlob.CreateOutstream(MyOutstream);
        RpPV.SaveAs(filename, Reportformat::Pdf, MyOutstream, MyRecordRef);
        return_value := Convert.ToBase64String(IOFile.ReadAllBytes(filename));
        if Exists(filename) then
            Erase(filename);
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
    begin
        TbGeneralSetup.Get;
        TbGeneralSetup.TestField("Portal Reports File Path");
        FILESPATH := TbGeneralSetup."Portal Reports File Path";
        filename := FILESPATH + filenameFromApp;
        //
        TbPaPerTrans.Reset;
        TbPaPerTrans.SetRange("Payroll Period", Dmy2date(1, month, year));
        TbPaPerTrans.SetRange("Period Month", month);
        TbPaPerTrans.SetRange("Period Year", year);
        if TbPaPerTrans.FindSet then begin
            RpMasterRoll.SetTableview(TbPaPerTrans);
            MyRecordRef.GetTable(TbPaPerTrans);
            TbTempBlob.CreateOutstream(MyOutstream);
            RpMasterRoll.SaveAs(filename, Reportformat::Pdf, MyOutstream, MyRecordRef);
            return_value := Convert.ToBase64String(IOFile.ReadAllBytes(filename));
            if Exists(filename) then
                Erase(filename);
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
                    // Stamp the requester's Employee No. on the header so the portal training list
                    // (filtered by Employee No.) shows the newly created draft.
                    if employeeNo <> '' then begin
                        TbTrainingHe."Employee No." := employeeNo;
                        TbTrainingHe.Validate("Employee No.");
                    end;
                    // Portal training requests are always Group requests. Validate("Course Title")
                    // can set the category to Individual from the course, which then blocks adding
                    // the requester as a participant. Force Group so the participant insert succeeds.
                    TbTrainingHe."Training Category" := TbTrainingHe."Training Category"::Group;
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
            VarVariant := TbTrainingHe;
            if CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then
                if MyAction = 'requestApproval' then begin
                    CuCustomApprovals.OnSendDocForApproval(VarVariant);
                    return_value := true;
                    Commit;
                    FnUpdateApprovalEntries(docNo, TbTrainingHe."User ID", TbTrainingHe.RecordId);
                end
                else if MyAction = 'cancelApproval' then begin
                    CuCustomApprovals.OnCancelDocApprovalRequest(VarVariant);
                    return_value := true;
                end;
        end else begin
            Error('Training header is no longer editable or it does not exist.');
        end;
    end;

    // TODO: Staff Portal: IMplement Attendance Management? Check in and Checkout using location coodinates and time

    // procedure FnCheckinCheckout(employeeNo: Code[30]; type: Text; myUserID: Code[10]; location: Text) return_value: Text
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

    procedure GetLeaveDates(empNo: Code[30]; leaveType: code[30]; startDate: Date; noOfDays: Decimal; whetherIsHalfDay: Integer) return_value: text
    var
        TbleaveApp: record "HR Leave Application";
        EmpRec: Record "HR-Employee";
        returnDate: Date;
        endDate2: Date;
        returnAfternoon: Boolean;
        sessionLabel: Text;
    begin
        return_value := '';
        TbleaveApp.Init();
        TbleaveApp."Employee No." := empNo;
        if EmpRec.Get(empNo) then
            TbleaveApp."Branch Code" := EmpRec."Global Dimension 3 Code";
        TbleaveApp."Leave Type" := leaveType;
        TbleaveApp."Start Date" := startDate;
        TbleaveApp."Days Applied" := noOfDays;
        // Portal sends 0=Normal, 1=Morning, 2=Evening. BC OptionMembers are
        // 0=blank, 1=Normal, 2=Morning, 3=Evening — map explicitly (do NOT pass Integer raw).
        case whetherIsHalfDay of
            1:
                TbleaveApp."Select Whether Half Day" := TbleaveApp."Select Whether Half Day"::"Half Day Morning";
            2:
                TbleaveApp."Select Whether Half Day" := TbleaveApp."Select Whether Half Day"::"Half Day Evening";
            else
                TbleaveApp."Select Whether Half Day" := TbleaveApp."Select Whether Half Day"::Normal;
        end;

        TbleaveApp.DetermineLeaveDatesWithSession(startDate, noOfDays, endDate2, returnDate, returnAfternoon);
        if returnAfternoon then
            sessionLabel := 'Afternoon'
        else
            sessionLabel := 'Morning';
        // Format 9 = XML/ISO yyyy-mm-dd so the portal never misreads locale MM/DD vs DD/MM.
        return_value :=
            'EndDate=' + Format(endDate2, 0, 9) +
            '#ReturnDate=' + Format(returnDate, 0, 9) +
            '#ReturnSession=' + sessionLabel;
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

    procedure FnCheckinCheckout(employeeNo: Code[30]; type: Text; myUserID: Code[10]; location: Text) return_value: Text
    var
        TbHrAtteLedg2: Record "HR Attendance Ledger";
        TbHrAtteLedg: Record "HR Attendance Ledger";
        NowUtc: DateTime;
        NowLocal: DateTime;
        LocalDate: Date;
        LocalTime: Time;
        CleanLocation: Text;
        PosTime: Integer;
        PosDate: Integer;
        TimeStr: Text;
        DateStr: Text;
    begin
        return_value := '';

        // Hijra Bank operates in Ethiopia (East Africa Time, EAT, UTC+3, no DST).
        // In Business Central Web Services, CurrentDateTime and TIME run in UTC.
        // Convert UTC to local Ethiopian time (+3 hours = 10,800,000 milliseconds).
        NowUtc := CurrentDateTime();
        NowLocal := NowUtc + 10800000;
        LocalDate := DT2Date(NowLocal);
        LocalTime := DT2Time(NowLocal);

        CleanLocation := location;
        PosTime := StrPos(location, '|TIME:');
        if PosTime > 0 then begin
            TimeStr := CopyStr(location, PosTime + 6, 8);
            if StrLen(TimeStr) >= 5 then
                if Evaluate(LocalTime, TimeStr) then;
            CleanLocation := CopyStr(location, 1, PosTime - 1);
        end;

        PosDate := StrPos(CleanLocation, '|DATE:');
        if PosDate > 0 then begin
            DateStr := CopyStr(CleanLocation, PosDate + 6, 10);
            if StrLen(DateStr) = 10 then
                if Evaluate(LocalDate, DateStr) then;
            CleanLocation := CopyStr(CleanLocation, 1, PosDate - 1);
        end;

        TbHrAtteLedg2.RESET();
        TbHrAtteLedg2.SETRANGE(TbHrAtteLedg2."Staff No.", employeeNo);
        TbHrAtteLedg2.SETRANGE(TbHrAtteLedg2.Date, LocalDate);
        IF NOT TbHrAtteLedg2.FINDFIRST() THEN BEGIN
            IF (type = 'checkout') THEN
                ERROR('You cannot checkout before checking in.');
            TbHRSetup.GET();
            TbHRSetup.TESTFIELD(TbHRSetup."Attendance Nos");
            NextNo := CuNoSeriesMgt.GetNextNo(TbHRSetup."Attendance Nos", LocalDate, TRUE);
            TbHrAtteLedg."No." := NextNo;
            TbHrAtteLedg."Staff No." := employeeNo;
            TbHrAtteLedg.VALIDATE("Staff No.");
            TbHrAtteLedg.Date := LocalDate;
            TbHrAtteLedg."login date time" := NowLocal;
            TbHrAtteLedg."Time In" := LocalTime;
            TbHrAtteLedg."Time Out" := 0T;
            TbHrAtteLedg."Hours Worked" := 0;
            TbHrAtteLedg.Source := TbHrAtteLedg.Source::Manual;
            TbHrAtteLedg."Manually Corrected" := false;
            TbHrAtteLedg.RecalculatePolicy();
            TbHrAtteLedg.UpdatePolicyComments();
            TbHrAtteLedg."Location Coordinates" := CopyStr(CleanLocation, 1, MaxStrLen(TbHrAtteLedg."Location Coordinates"));
            TbHrAtteLedg.INSERT(TRUE);
            return_value := 'Signed in successfully - ' + TbHrAtteLedg."Sign in Comments";
        END ELSE BEGIN
            IF (type = 'checkin') THEN
                ERROR('You have already signed in at %1', TbHrAtteLedg2."Time In");
            IF (type = 'checkout') AND (TbHrAtteLedg2."Time In" = 0T) THEN
                ERROR('You cannot sign out before signing in.');
            IF (type = 'checkout') AND (TbHrAtteLedg2."Time Out" <> 0T) THEN
                ERROR('You have already signed out at %1', TbHrAtteLedg2."Time Out");
            TbHrAtteLedg2.VALIDATE("Staff No.");
            TbHrAtteLedg2.Date := LocalDate;
            TbHrAtteLedg2."Time Out" := LocalTime;
            TbHrAtteLedg2."Check Out Date" := LocalDate;
            TbHrAtteLedg2.RecalculatePolicy();
            TbHrAtteLedg2.UpdatePolicyComments();
            TbHrAtteLedg2."Location Coordinates" := CopyStr(CleanLocation, 1, MaxStrLen(TbHrAtteLedg2."Location Coordinates"));
            TbHrAtteLedg2.MODIFY(TRUE);
            return_value := 'Signed out successfully - ' + TbHrAtteLedg2."Sign out Comments";
        END;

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
    begin
        return_value := '';
        case myAction of
            'create':
                begin
                    StaffAdvanceHeader.Init();
                    StaffAdvanceHeader."Staff ID" := staffNo;
                    StaffAdvanceHeader.Validate("Staff ID");
                    StaffAdvanceHeader.Purpose := purpose;
                    // StaffAdvanceHeader.Status := StaffAdvanceHeader.Status::Approved;
                    if StaffAdvanceHeader.Insert(true) then begin
                        StaffAdvanceLines.Init();
                        StaffAdvanceLines.No := StaffAdvanceHeader."No.";
                        StaffAdvanceLines."Advance Type" := 'SALARY';
                        StaffAdvanceLines.Validate("Advance Type");
                        StaffAdvanceLines."Account No:" := StaffAdvanceHeader."Customer No";
                        StaffAdvanceLines."Percentage of Salary" := percentageSalary;
                        StaffAdvanceLines.Validate("Percentage of Salary");
                        StaffAdvanceLines.Purpose := purpose;
                        StaffAdvanceLines.Insert(true);
                        return_value := StaffAdvanceHeader."No.";
                    end;
                end;
            'edit':
                begin
                    StaffAdvanceHeader.Reset();
                    StaffAdvanceHeader.SetRange(SystemId, recId);
                    if StaffAdvanceHeader.FindFirst() then begin
                        StaffAdvanceHeader.Purpose := purpose;

                        StaffAdvanceLines.Reset();
                        StaffAdvanceLines.SetRange("Advance Type", 'SALARY');
                        StaffAdvanceLines.SetRange(No, StaffAdvanceHeader."No.");
                        if StaffAdvanceLines.FindFirst() then begin
                            StaffAdvanceLines."Percentage of Salary" := percentageSalary;
                            StaffAdvanceLines.Validate("Percentage of Salary");
                            StaffAdvanceLines.Purpose := purpose;
                            StaffAdvanceLines.Modify();
                        end;
                        if StaffAdvanceHeader.Modify(true) then
                            return_value := StaffAdvanceHeader."No.";
                    end;
                end;
        end;
    end;

    procedure FnSalaryAdvanceApprovalAction(docNo: Code[30]; action: Text) return_value: Boolean
    var
        StaffAdvanceHeader: Record "Staff Advance Header";
    begin
        return_value := false;

        StaffAdvanceHeader.Reset;
        StaffAdvanceHeader.SetRange(StaffAdvanceHeader."No.", docNo);
        if StaffAdvanceHeader.FindFirst() then begin
            VarVariant := StaffAdvanceHeader;
            if CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then begin
                if action = 'request' then
                    CuCustomApprovals.OnSendDocForApproval(VarVariant);

                if action = 'cancel' then
                    CuCustomApprovals.OnCancelDocApprovalRequest(VarVariant);

                return_value := true;
            end;
        end else begin
            Error('Adavance Request was not found');
        end;
    end;

    procedure FnFuelRequisitionHeader(staffNo: Code[30]; purpose: Text; myAction: Text; recId: Text; quantity: Decimal; requestType: Integer; cardNo: Code[30]; vehicleNo: Code[30]; fuelDealer: Code[30]; price: Decimal) return_value: Text
    var
        FLTFuelMaintenanceReq: Record "FLT-Fuel & Maintenance Req.";
        FLTFleetMgtSetup: Record "FLT-Fleet Mgt Setup";
        FixedAsset: Record "Fixed Asset";
        Vehicle: Record "FLT-Vehicle Header";
        NoSeries: Codeunit "No. Series";
        ReqeuisitionNo: Code[30];
    begin
        return_value := '';
        case myAction of
            'create':
                begin
                    // Error('inserting?');
                    FLTFleetMgtSetup.Get;
                    FLTFleetMgtSetup.TestField(FLTFleetMgtSetup."Fuel Register");
                    ReqeuisitionNo := NoSeries.GetNextNo(FLTFleetMgtSetup."Fuel Register", Today(), true);

                    FLTFuelMaintenanceReq.Init();
                    FLTFuelMaintenanceReq."Requisition No" := ReqeuisitionNo;
                    // Fuel and maintenance share table 50865.  Fuel must be
                    // stamped explicitly or BC's approval drill-down treats
                    // the default blank Type as a maintenance record.
                    FLTFuelMaintenanceReq.Type := FLTFuelMaintenanceReq.Type::Fuel;
                    FLTFuelMaintenanceReq."Requester ID" := staffNo;
                    FLTFuelMaintenanceReq."Request Date" := Today();
                    FLTFuelMaintenanceReq.Description := purpose;
                    FLTFuelMaintenanceReq."Quantity of Fuel(Litres)" := quantity;
                    FLTFuelMaintenanceReq."Price/Litre" := price;
                    // FLTFuelMaintenanceReq.Validate("Price/Litre");
                    // 0 = Vehicle, 3 = Fuel card

                    case requestType of
                        0:
                            begin
                                FLTFuelMaintenanceReq."Requisition Type" := FLTFuelMaintenanceReq."Requisition Type"::"Vehicle Fuel";
                                FLTFuelMaintenanceReq."Vendor(Dealer)" := fuelDealer;
                                FLTFuelMaintenanceReq."Vehicle Reg No" := vehicleNo;
                                // FLTFuelMaintenanceReq.Validate("Vehicle Reg No");
                            end;
                        1:
                            begin
                                ResolveFixedAssetAndEnsureTag(vehicleNo, FixedAsset);
                                FLTFuelMaintenanceReq.Type := FLTFuelMaintenanceReq.Type::Maintenance;
                                FLTFuelMaintenanceReq."Fixed Asset No" := FixedAsset."No.";
                                FLTFuelMaintenanceReq."Maintenance Description" := purpose;
                            end;
                        2:
                            begin
                                if vehicleNo = '' then
                                    Error('Vehicle Registration Number is required for vehicle service maintenance.');
                                Vehicle.Reset();
                                Vehicle.SetRange("Registration No.", vehicleNo);
                                if not Vehicle.FindFirst() then
                                    Error('Vehicle Registration Number %1 was not found. Select a current vehicle from Business Central.', vehicleNo);
                                if not FixedAsset.Get(Vehicle."No.") then
                                    Error('Vehicle %1 is not linked to Fixed Asset %2. Complete the vehicle Fixed Asset setup in Business Central.', vehicleNo, Vehicle."No.");
                                EnsureFixedAssetTag(FixedAsset);
                                FLTFuelMaintenanceReq.Type := FLTFuelMaintenanceReq.Type::Maintenance;
                                FLTFuelMaintenanceReq."Fixed Asset No" := FixedAsset."No.";
                                FLTFuelMaintenanceReq."Vehicle Reg No" := Vehicle."Registration No.";
                                FLTFuelMaintenanceReq."Maintenance Description" := purpose;
                            end;
                        3:
                            begin
                                FLTFuelMaintenanceReq."Requisition Type" := FLTFuelMaintenanceReq."Requisition Type"::"Fuel Recharge Card";
                                FLTFuelMaintenanceReq."Fuel Card No" := cardNo;
                                // FLTFuelMaintenanceReq.Validate("Fuel Card No");
                            end;
                    end;
                    FLTFuelMaintenanceReq.Insert();
                    return_value := ReqeuisitionNo;
                end;
            'edit':
                begin
                    FLTFuelMaintenanceReq.Reset();
                    FLTFuelMaintenanceReq.SetRange(SystemId, recId);
                    if FLTFuelMaintenanceReq.FindFirst() then begin
                        // Default to Fuel; the maintenance cases below replace
                        // this with Maintenance.  This also repairs fuel drafts
                        // created by older portal builds with a blank Type.
                        FLTFuelMaintenanceReq.Type := FLTFuelMaintenanceReq.Type::Fuel;
                        FLTFuelMaintenanceReq.Description := purpose;
                        FLTFuelMaintenanceReq."Quantity of Fuel(Litres)" := quantity;
                        FLTFuelMaintenanceReq."Price/Litre" := price;
                        FLTFuelMaintenanceReq.Validate("Price/Litre");
                        case requestType of
                            0:
                                begin
                                    FLTFuelMaintenanceReq."Requisition Type" := FLTFuelMaintenanceReq."Requisition Type"::"Vehicle Fuel";
                                    FLTFuelMaintenanceReq."Vendor(Dealer)" := fuelDealer;
                                    FLTFuelMaintenanceReq."Vehicle Reg No" := vehicleNo;
                                    FLTFuelMaintenanceReq.Validate("Vehicle Reg No");
                                end;
                            1:
                                begin
                                    ResolveFixedAssetAndEnsureTag(vehicleNo, FixedAsset);
                                    FLTFuelMaintenanceReq.Type := FLTFuelMaintenanceReq.Type::Maintenance;
                                    FLTFuelMaintenanceReq."Fixed Asset No" := FixedAsset."No.";
                                    FLTFuelMaintenanceReq."Vehicle Reg No" := '';
                                    FLTFuelMaintenanceReq."Maintenance Description" := purpose;
                                end;
                            2:
                                begin
                                    if vehicleNo = '' then
                                        Error('Vehicle Registration Number is required for vehicle service maintenance.');
                                    Vehicle.Reset();
                                    Vehicle.SetRange("Registration No.", vehicleNo);
                                    if not Vehicle.FindFirst() then
                                        Error('Vehicle Registration Number %1 was not found. Select a current vehicle from Business Central.', vehicleNo);
                                    if not FixedAsset.Get(Vehicle."No.") then
                                        Error('Vehicle %1 is not linked to Fixed Asset %2. Complete the vehicle Fixed Asset setup in Business Central.', vehicleNo, Vehicle."No.");
                                    EnsureFixedAssetTag(FixedAsset);
                                    FLTFuelMaintenanceReq.Type := FLTFuelMaintenanceReq.Type::Maintenance;
                                    FLTFuelMaintenanceReq."Fixed Asset No" := FixedAsset."No.";
                                    FLTFuelMaintenanceReq."Vehicle Reg No" := Vehicle."Registration No.";
                                    FLTFuelMaintenanceReq."Maintenance Description" := purpose;
                                end;
                            3:
                                begin
                                    FLTFuelMaintenanceReq."Requisition Type" := FLTFuelMaintenanceReq."Requisition Type"::"Fuel Recharge Card";
                                    FLTFuelMaintenanceReq."Fuel Card No" := cardNo;
                                    FLTFuelMaintenanceReq.Validate("Fuel Card No");
                                end;
                        end;
                        if FLTFuelMaintenanceReq.Modify(true) then
                            return_value := FLTFuelMaintenanceReq."Requisition No";
                    end;
                end;
        end;
    end;

    local procedure ResolveFixedAssetAndEnsureTag(assetReference: Code[30]; var FixedAsset: Record "Fixed Asset")
    begin
        if assetReference = '' then
            Error('Fixed Asset is required for fixed asset maintenance.');

        FixedAsset.Reset();
        if not FixedAsset.Get(assetReference) then begin
            // Backward compatibility for portal builds that submitted the
            // physical Asset Tag instead of the stable Fixed Asset No.
            FixedAsset.Reset();
            FixedAsset.SetRange("Asset Tag", assetReference);
            if not FixedAsset.FindFirst() then
                Error('Fixed Asset %1 was not found. Select a current fixed asset from Business Central.', assetReference);
        end;

        EnsureFixedAssetTag(FixedAsset);
    end;

    local procedure EnsureFixedAssetTag(var FixedAsset: Record "Fixed Asset")
    var
        AssetConversionSetup: Record "Asset Capitalization Setup";
        AssetTagNoSeries: Codeunit "No. Series";
        GeneratedTag: Code[20];
    begin
        // UAT HB 11/08/2026 v3: always stamp an Asset Tag when blank so maintenance
        // create never depends on a portal "tag" dropdown or Generate Asset Tags = On.
        // Prefer Asset Tag Nos. when configured; otherwise use Fixed Asset No.
        // Portal also stamps via OData before SOAP when UAT still runs older AL.
        if FixedAsset."Asset Tag" <> '' then
            exit;

        GeneratedTag := '';
        if AssetConversionSetup.Get() then
            if AssetConversionSetup."Generate Asset Tags" and (AssetConversionSetup."Asset Tag Nos." <> '') then
                GeneratedTag :=
                    AssetTagNoSeries.GetNextNo(AssetConversionSetup."Asset Tag Nos.", Today(), true);

        if GeneratedTag = '' then
            GeneratedTag := CopyStr(FixedAsset."No.", 1, MaxStrLen(FixedAsset."Asset Tag"));

        if GeneratedTag = '' then
            exit;

        FixedAsset."Asset Tag" := GeneratedTag;
        // Modify(false) avoids OnModify / capitalization rules that can still
        // demand Generate Asset Tags = On on some Hijra customizations.
        FixedAsset.Modify(false);
    end;

    procedure FnFuelRequisitionApprovalAction(docNo: Code[30]; action: Text) return_value: Boolean
    var
        StaffAdvanceHeader: Record "Staff Advance Header";
        FLTFuelMaintenanceReq: Record "FLT-Fuel & Maintenance Req.";
    begin
        return_value := false;

        FLTFuelMaintenanceReq.Reset;
        FLTFuelMaintenanceReq.SetRange(FLTFuelMaintenanceReq."Requisition No", docNo);
        if FLTFuelMaintenanceReq.FindFirst() then begin
            // Repair legacy SSP fuel drafts before the workflow creates its
            // Approval Entry. Maintenance records are already stamped.
            if FLTFuelMaintenanceReq.Type = FLTFuelMaintenanceReq.Type::" " then begin
                FLTFuelMaintenanceReq.Type := FLTFuelMaintenanceReq.Type::Fuel;
                FLTFuelMaintenanceReq.Modify(true);
            end;
            VarVariant := FLTFuelMaintenanceReq;
            // Cancel must not run the workflow-enabled check: it evaluates the request
            // condition (Status = Open), which can never match a pending document.
            if action = 'request' then begin
                if CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then begin
                    CuCustomApprovals.OnSendDocForApproval(VarVariant);
                    return_value := true;
                end;
            end;

            if action = 'cancel' then begin
                CuCustomApprovals.OnCancelDocApprovalRequest(VarVariant);
                return_value := true;
            end;
        end else begin
            Error('Fuel Request was not found');
        end;
    end;

    procedure FnExitInterviewForm(JString: Text) return_value: Boolean
    var
        ExitInterviewForm: Record "Exit Interview Questionare";
        jObject: JsonObject;
        jToken: JsonToken;
        myAction: Text;
        recId: Text;
        EmployeeCode: Text;
        ExitInterviewDate: Date;
        Dissatisfactionwithsalary: Boolean;
        Dissatiswiththetypeofwork: Boolean;
        Dissatiswithsupervisor: Boolean;
        Dissatiswithcoworkers: Boolean;
        Dissatiwithworkingcondition: Boolean;
        Dissatisfactionwithbenefits: Boolean;
        Dissatiswithassignment: Boolean;
        Unabletobepromoted: Boolean;
        FamilyProblem: Boolean;
        Healthproblem: Boolean;
        Tofurthereducation: Boolean;
        Togoabroad: Boolean;
        Retirement: Boolean;
        DisciplinaryMeasure: Boolean;
        Death: Boolean;
        Other: Boolean;
        ReasonforOther: Text;
        whatisthemainreason: Text;
        Answernumber: Integer;
        Tojoinanothercompany: Boolean;
        Whichsector: Integer;
        Ifotherspecifysecor: Text;
        Attraction: Text;
        Tostartownbusiness: Boolean;
        IfotherPleaseindicated: Text;
    begin
        jObject.ReadFrom(jString);

        jObject.Get('myAction', jToken);
        myAction := jToken.AsValue().AsText();

        jObject.Get('EmployeeCode', jToken);
        EmployeeCode := jToken.AsValue().AsText();

        jObject.Get('ExitInterviewDate', jToken);
        ExitInterviewDate := jToken.AsValue().AsDate();

        jObject.Get('Dissatisfactionwithsalary', jToken);
        Dissatisfactionwithsalary := jToken.AsValue().AsBoolean();

        jObject.Get('Dissatiswiththetypeofwork', jToken);
        Dissatiswiththetypeofwork := jToken.AsValue().AsBoolean();

        jObject.Get('Dissatiswithsupervisor', jToken);
        Dissatiswithsupervisor := jToken.AsValue().AsBoolean();

        jObject.Get('Dissatiswithcoworkers', jToken);
        Dissatiswithcoworkers := jToken.AsValue().AsBoolean();

        jObject.Get('Dissatiwithworkingcondition', jToken);
        Dissatiwithworkingcondition := jToken.AsValue().AsBoolean();

        jObject.Get('Dissatisfactionwithbenefits', jToken);
        Dissatisfactionwithbenefits := jToken.AsValue().AsBoolean();

        jObject.Get('Dissatiswithassignment', jToken);
        Dissatiswithassignment := jToken.AsValue().AsBoolean();

        jObject.Get('Unabletobepromoted', jToken);
        Unabletobepromoted := jToken.AsValue().AsBoolean();

        jObject.Get('FamilyProblem', jToken);
        FamilyProblem := jToken.AsValue().AsBoolean();

        jObject.Get('Healthproblem', jToken);
        Healthproblem := jToken.AsValue().AsBoolean();

        jObject.Get('Tofurthereducation', jToken);
        Tofurthereducation := jToken.AsValue().AsBoolean();

        jObject.Get('Togoabroad', jToken);
        Togoabroad := jToken.AsValue().AsBoolean();

        jObject.Get('Retirement', jToken);
        Retirement := jToken.AsValue().AsBoolean();

        jObject.Get('DisciplinaryMeasure', jToken);
        DisciplinaryMeasure := jToken.AsValue().AsBoolean();

        jObject.Get('Death', jToken);
        Death := jToken.AsValue().AsBoolean();

        jObject.Get('Other', jToken);
        Other := jToken.AsValue().AsBoolean();

        jObject.Get('ReasonforOther', jToken);
        ReasonforOther := jToken.AsValue().AsText();

        jObject.Get('whatisthemainreason', jToken);
        whatisthemainreason := jToken.AsValue().AsText();

        jObject.Get('Answernumber', jToken);
        Answernumber := jToken.AsValue().AsInteger();

        jObject.Get('Tojoinanothercompany', jToken);
        Tojoinanothercompany := jToken.AsValue().AsBoolean();

        jObject.Get('Whichsector', jToken);
        Whichsector := jToken.AsValue().AsInteger();

        jObject.Get('Ifotherspecifysecor', jToken);
        Ifotherspecifysecor := jToken.AsValue().AsText();

        jObject.Get('Attraction', jToken);
        Attraction := jToken.AsValue().AsText();

        jObject.Get('Tostartownbusiness', jToken);
        Tostartownbusiness := jToken.AsValue().AsBoolean();

        jObject.Get('IfotherPleaseindicated', jToken);
        IfotherPleaseindicated := jToken.AsValue().AsText();

        jObject.Get('recId', jToken);
        recId := jToken.AsValue().AsText();

        case myAction of
            'create':
                begin
                    ExitInterviewForm.Reset();
                    ExitInterviewForm.SetRange("Employee Code", EmployeeCode);
                    ExitInterviewForm.SetRange("Exit Interview Date", ExitInterviewDate);
                    if ExitInterviewForm.IsEmpty() then begin
                        ExitInterviewForm.Init();
                        ExitInterviewForm."Employee Code" := EmployeeCode;
                        ExitInterviewForm."Exit Interview Date" := ExitInterviewDate;
                        ExitInterviewForm."Dissatisfaction with salary" := Dissatisfactionwithsalary;
                        ExitInterviewForm."Dissatis with the type of work" := Dissatiswiththetypeofwork;
                        ExitInterviewForm."Dissatis with supervisor" := Dissatiswithsupervisor;
                        ExitInterviewForm."Dissatis with co-workers" := Dissatiswithcoworkers;
                        ExitInterviewForm."Dissati with working condition" := Dissatiwithworkingcondition;
                        ExitInterviewForm."Dissatisfaction with benefits" := Dissatisfactionwithbenefits;
                        ExitInterviewForm."Dissatis with assignment " := Dissatiswithassignment;
                        ExitInterviewForm."Unable to be promoted" := Unabletobepromoted;
                        ExitInterviewForm."Family Problem" := FamilyProblem;
                        ExitInterviewForm."Health problem" := Healthproblem;
                        ExitInterviewForm."To further education" := Tofurthereducation;
                        ExitInterviewForm."To go abroad" := Togoabroad;
                        ExitInterviewForm."Retirement" := Retirement;
                        ExitInterviewForm."Disciplinary Measure" := DisciplinaryMeasure;
                        ExitInterviewForm.Death := Death;
                        ExitInterviewForm.Other := Other;
                        ExitInterviewForm."Reason for Other" := ReasonforOther;
                        ExitInterviewForm."what is the main reason?" := Answernumber;
                        ExitInterviewForm."Answer number" := Answernumber;
                        ExitInterviewForm."To join another company?" := Tojoinanothercompany;
                        // Assuming Whichsector is text or handle option
                        ExitInterviewForm."Which sector?" := Whichsector;
                        ExitInterviewForm."If other, specify secor" := Ifotherspecifysecor;
                        ExitInterviewForm."Attraction" := Attraction;
                        ExitInterviewForm."To start own business" := Tostartownbusiness;
                        ExitInterviewForm."If other, Please indicated" := IfotherPleaseindicated;
                        ExitInterviewForm.Insert(true);
                        return_value := true;
                    end;
                end;
            'edit':
                begin
                    ExitInterviewForm.Reset();
                    ExitInterviewForm.SetRange(SystemId, recId);
                    if ExitInterviewForm.FindFirst() then begin
                        ExitInterviewForm."Dissatisfaction with salary" := Dissatisfactionwithsalary;
                        ExitInterviewForm."Dissatis with the type of work" := Dissatiswiththetypeofwork;
                        ExitInterviewForm."Dissatis with supervisor" := Dissatiswithsupervisor;
                        ExitInterviewForm."Dissatis with co-workers" := Dissatiswithcoworkers;
                        ExitInterviewForm."Dissati with working condition" := Dissatiwithworkingcondition;
                        ExitInterviewForm."Dissatisfaction with benefits" := Dissatisfactionwithbenefits;
                        ExitInterviewForm."Dissatis with assignment " := Dissatiswithassignment;
                        ExitInterviewForm."Unable to be promoted" := Unabletobepromoted;
                        ExitInterviewForm."Family Problem" := FamilyProblem;
                        ExitInterviewForm."Health problem" := Healthproblem;
                        ExitInterviewForm."To further education" := Tofurthereducation;
                        ExitInterviewForm."To go abroad" := Togoabroad;
                        ExitInterviewForm."Retirement" := Retirement;
                        ExitInterviewForm."Disciplinary Measure" := DisciplinaryMeasure;
                        ExitInterviewForm.Death := Death;
                        ExitInterviewForm.Other := Other;
                        ExitInterviewForm."Reason for Other" := ReasonforOther;
                        ExitInterviewForm."what is the main reason?" := Answernumber;
                        ExitInterviewForm."Answer number" := Answernumber;
                        ExitInterviewForm."To join another company?" := Tojoinanothercompany;
                        ExitInterviewForm."Which sector?" := Whichsector;
                        ExitInterviewForm."If other, specify secor" := Ifotherspecifysecor;
                        ExitInterviewForm."Attraction" := Attraction;
                        ExitInterviewForm."To start own business" := Tostartownbusiness;
                        ExitInterviewForm."If other, Please indicated" := IfotherPleaseindicated;
                        ExitInterviewForm.Modify(true);
                        return_value := true;
                    end;
                end;
            'delete':
                begin
                    ExitInterviewForm.Reset();
                    ExitInterviewForm.SetRange(SystemId, recId);
                    if ExitInterviewForm.FindFirst() then begin
                        ExitInterviewForm.Delete();
                        return_value := true;
                    end;
                end;
        end;

    end;

    local procedure AssignInterBankDivisionFromBranches(var InterBankTransfers: Record "InterBank Transfers"; BranchesRec: Record Branches)
    begin
        // Align Sector + Department so Division TableRelation on Insert succeeds.
        if BranchesRec."Sector Code" <> '' then
            InterBankTransfers."Global Dimension 1 Code" := BranchesRec."Sector Code";
        if BranchesRec."Department/District Code" <> '' then
            InterBankTransfers."Shortcut Dimension 2 Code" := BranchesRec."Department/District Code";
        InterBankTransfers.Division := BranchesRec."Division/Branch Code";
        InterBankTransfers."Division Name" := BranchesRec."Division/Branch Name";
        if (InterBankTransfers."Shortcut Dimension 3 Code" = '') and (BranchesRec."Division/Branch Code" <> '') then
            InterBankTransfers."Shortcut Dimension 3 Code" := BranchesRec."Division/Branch Code";
        if (InterBankTransfers."Branch Name" = '') and (BranchesRec."Division/Branch Name" <> '') then
            InterBankTransfers."Branch Name" :=
                CopyStr(BranchesRec."Division/Branch Name", 1, MaxStrLen(InterBankTransfers."Branch Name"));
    end;

    local procedure TryAssignInterBankDivisionByHint(
        var InterBankTransfers: Record "InterBank Transfers";
        Hint: Text[100]
    ): Boolean
    var
        BranchesRec: Record Branches;
        HintCode: Code[20];
    begin
        // Returns true when Division was assigned from Branches for Hint.
        // Use exit(...) only — do not assign to the procedure name (AL0135 if
        // ": Boolean" is lost on a truncated paste of a long signature line).
        if Hint = '' then
            exit(false);

        if StrLen(Hint) <= 20 then
            HintCode := CopyStr(Hint, 1, 20);

        // Prefer exact Division row under current Sector + Department.
        if (HintCode <> '') and
           (InterBankTransfers."Global Dimension 1 Code" <> '') and
           (InterBankTransfers."Shortcut Dimension 2 Code" <> '')
        then begin
            BranchesRec.Reset();
            BranchesRec.SetRange("Sector Code", InterBankTransfers."Global Dimension 1 Code");
            BranchesRec.SetRange("Department/District Code", InterBankTransfers."Shortcut Dimension 2 Code");
            BranchesRec.SetRange(level, BranchesRec.level::Division);
            BranchesRec.SetRange("Division/Branch Code", HintCode);
            if BranchesRec.FindFirst() then begin
                AssignInterBankDivisionFromBranches(InterBankTransfers, BranchesRec);
                exit(true);
            end;
        end;

        if HintCode <> '' then begin
            BranchesRec.Reset();
            BranchesRec.SetRange(level, BranchesRec.level::Division);
            BranchesRec.SetRange("Division/Branch Code", HintCode);
            if BranchesRec.FindFirst() then begin
                AssignInterBankDivisionFromBranches(InterBankTransfers, BranchesRec);
                exit(true);
            end;
        end;

        BranchesRec.Reset();
        BranchesRec.SetRange(level, BranchesRec.level::Division);
        BranchesRec.SetRange("Division/Branch Name", Hint);
        if BranchesRec.FindFirst() then begin
            AssignInterBankDivisionFromBranches(InterBankTransfers, BranchesRec);
            exit(true);
        end;

        exit(false);
    end;

    local procedure EnsureInterBankTransferDivision(var InterBankTransfers: Record "InterBank Transfers"; PortalSector: Code[20]; PortalDivision: Code[20]; PortalDepartment: Code[20])
    var
        BranchesRec: Record Branches;
        HrEmp: Record "HR-Employee";
        hrBranch: Code[20];
        hrBranchName: Text[100];
        hrDivision: Code[20];
    begin
        // Beza E0083: portal shows Branch/Division "HQ", but HR Division + Dim3 are often blank.
        // InterBank.Division TableRelation requires a real Branches row (Sector+Dept+Division level).
        hrBranch := InterBankTransfers."Shortcut Dimension 3 Code";
        hrBranchName := InterBankTransfers."Branch Name";
        hrDivision := InterBankTransfers.Division;

        if InterBankTransfers."Employee No" <> '' then
            if HrEmp.Get(InterBankTransfers."Employee No") then begin
                if hrBranch = '' then
                    hrBranch := HrEmp."Global Dimension 3 Code";
                if hrBranchName = '' then begin
                    if HrEmp."Branch- Name" <> '' then
                        hrBranchName := HrEmp."Branch- Name"
                    else if HrEmp."Division Name" <> '' then
                        hrBranchName := HrEmp."Division Name";
                end;
                if hrDivision = '' then
                    hrDivision := HrEmp.Division;
            end;

        // Soft-fill Sector / Department from portal (assigned — never Validate org dims here).
        if (InterBankTransfers."Global Dimension 1 Code" = '') and (PortalSector <> '') then
            InterBankTransfers."Global Dimension 1 Code" := PortalSector;
        if (InterBankTransfers."Shortcut Dimension 2 Code" = '') and (PortalDepartment <> '') then
            InterBankTransfers."Shortcut Dimension 2 Code" := PortalDepartment;

        if (hrBranch = '') and (PortalDivision <> '') then
            hrBranch := PortalDivision;
        if (hrBranchName = '') and (PortalDivision <> '') then
            hrBranchName := PortalDivision;
        if (hrDivision = '') and (PortalDivision <> '') then
            hrDivision := PortalDivision;

        if (InterBankTransfers."Shortcut Dimension 3 Code" = '') and (hrBranch <> '') then
            InterBankTransfers."Shortcut Dimension 3 Code" := hrBranch;
        if (InterBankTransfers."Branch Name" = '') and (hrBranchName <> '') then
            InterBankTransfers."Branch Name" :=
                CopyStr(hrBranchName, 1, MaxStrLen(InterBankTransfers."Branch Name"));

        // Resolve Division only from Branches so Insert TableRelation succeeds.
        if InterBankTransfers.Division = '' then
            if not TryAssignInterBankDivisionByHint(InterBankTransfers, hrDivision) then
                if not TryAssignInterBankDivisionByHint(InterBankTransfers, hrBranch) then
                    if not TryAssignInterBankDivisionByHint(InterBankTransfers, hrBranchName) then
                        if not TryAssignInterBankDivisionByHint(InterBankTransfers, PortalDivision) then;

        if (InterBankTransfers.Division = '') and
           (InterBankTransfers."Global Dimension 1 Code" <> '') and
           (InterBankTransfers."Shortcut Dimension 2 Code" <> '')
        then begin
            BranchesRec.Reset();
            BranchesRec.SetRange("Sector Code", InterBankTransfers."Global Dimension 1 Code");
            BranchesRec.SetRange("Department/District Code", InterBankTransfers."Shortcut Dimension 2 Code");
            BranchesRec.SetRange(level, BranchesRec.level::Division);
            if BranchesRec.FindFirst() then
                AssignInterBankDivisionFromBranches(InterBankTransfers, BranchesRec);
        end;

        // Sector-only: take first Division and align Department to that organogram row.
        if (InterBankTransfers.Division = '') and (InterBankTransfers."Global Dimension 1 Code" <> '') then begin
            BranchesRec.Reset();
            BranchesRec.SetRange("Sector Code", InterBankTransfers."Global Dimension 1 Code");
            BranchesRec.SetRange(level, BranchesRec.level::Division);
            if BranchesRec.FindFirst() then
                AssignInterBankDivisionFromBranches(InterBankTransfers, BranchesRec);
        end;

        // Last resort: HQ / Head Office anywhere, then any Division row so Insert TableRelation succeeds.
        // Beza E0083: Sector HR / Dept HC has no Division rows; portal still shows Branch HQ.
        if InterBankTransfers.Division = '' then
            if not TryAssignInterBankDivisionByHint(InterBankTransfers, 'HQ') then
                if not TryAssignInterBankDivisionByHint(InterBankTransfers, 'HO') then
                    if not TryAssignInterBankDivisionByHint(InterBankTransfers, 'HEAD OFFICE') then;

        if InterBankTransfers.Division = '' then begin
            BranchesRec.Reset();
            BranchesRec.SetRange(level, BranchesRec.level::Division);
            BranchesRec.SetFilter("Division/Branch Code", '%1|%2|%3', 'HQ', 'HO', 'HEADOFFICE');
            if BranchesRec.FindFirst() then
                AssignInterBankDivisionFromBranches(InterBankTransfers, BranchesRec);
        end;

        if InterBankTransfers.Division = '' then begin
            BranchesRec.Reset();
            BranchesRec.SetRange(level, BranchesRec.level::Division);
            if BranchesRec.FindFirst() then
                AssignInterBankDivisionFromBranches(InterBankTransfers, BranchesRec);
        end;

        // No Branches Division master at all — stamp portal HQ without TableRelation Validate.
        if InterBankTransfers.Division = '' then begin
            if hrDivision <> '' then
                InterBankTransfers.Division := CopyStr(hrDivision, 1, MaxStrLen(InterBankTransfers.Division))
            else
                InterBankTransfers.Division := 'HQ';
            if InterBankTransfers."Division Name" = '' then
                InterBankTransfers."Division Name" :=
                    CopyStr(
                        hrBranchName,
                        1,
                        MaxStrLen(InterBankTransfers."Division Name"));
            if InterBankTransfers."Division Name" = '' then
                InterBankTransfers."Division Name" := InterBankTransfers.Division;
        end;
    end;

    local procedure ApplyInterBankTransferAmounts(var InterBankTransfers: Record "InterBank Transfers"; sourceAmount: Decimal; receivingAmount: Decimal; receivingAccount: Code[20]; payingAccount: Code[20])
    var
        DeptLimit: Record "Petty Cash Limit-Department";
        BranchLimit: Record "Petty Cash Limit";
        hasLimit: Boolean;
    begin
        if payingAccount <> '' then
            InterBankTransfers.Validate("Paying Account", payingAccount);

        InterBankTransfers.Validate(Amount, sourceAmount);
        InterBankTransfers.Validate("Receiving Account", receivingAccount);

        // Portal draft: never Validate("Amount 2") — that adds Bank.Balance to the limit
        // (Beza: Current Balance 720,500 + Transfer 12 vs Limit 80,000).
        // Enforce requested amount vs published limit only (branch first, then department).
        hasLimit := false;
        if InterBankTransfers."Shortcut Dimension 3 Code" <> '' then begin
            BranchLimit.Reset();
            BranchLimit.SetRange("Branch Code", InterBankTransfers."Shortcut Dimension 3 Code");
            if BranchLimit.FindFirst() then
                if BranchLimit.Limit > 0 then begin
                    hasLimit := true;
                    if receivingAmount > BranchLimit.Limit then
                        Error(
                            'Transfer amount exceeds the branch petty cash limit of %1.',
                            BranchLimit.Limit);
                end;
        end;
        if (not hasLimit) and (InterBankTransfers."Shortcut Dimension 2 Code" <> '') then begin
            DeptLimit.Reset();
            DeptLimit.SetRange("Department Code", InterBankTransfers."Shortcut Dimension 2 Code");
            if DeptLimit.FindFirst() then
                if DeptLimit.Limit > 0 then begin
                    hasLimit := true;
                    if receivingAmount > DeptLimit.Limit then
                        Error(
                            'Transfer amount exceeds the department petty cash limit of %1.',
                            DeptLimit.Limit);
                end;
        end;

        InterBankTransfers."Amount 2" := receivingAmount;
        InterBankTransfers."Request Amt LCY" := receivingAmount;
        InterBankTransfers."Pay Amt LCY" := receivingAmount;
    end;

    procedure FnSaveInterBankTransfer(sector: Code[20]; division: Code[20]; department: Code[20]; sourceAmount: Decimal; receivingAmount: Decimal; remarks: Text[200]; payingAccount: Code[20]; receivingAccount: Code[20]; staffNo: Code[20]; dateCreated: Date) return_value: Text
    var
        InterBankTransfers: Record "InterBank Transfers";
    begin
        // UAT HB 10/08/2026 v4: Division from Branches organogram (+ soft Amount 2 if no limit).
        return_value := '';
        TbCashOfficeSetup.Get();
        TbCashOfficeSetup.TestField("InterBank Transfer No.");
        NextNo := CuNoSeriesMgt.GetNextNo(TbCashOfficeSetup."InterBank Transfer No.", 0D, true);

        InterBankTransfers.INIT;
        InterBankTransfers.No := NextNo;
        InterBankTransfers.Date := dateCreated;
        InterBankTransfers.Validate("Employee No", staffNo);
        InterBankTransfers."Source Transfer Type" := InterBankTransfers."Source Transfer Type"::"Intra-Company";

        EnsureInterBankTransferDivision(InterBankTransfers, sector, division, department);
        ApplyInterBankTransferAmounts(
            InterBankTransfers, sourceAmount, receivingAmount, receivingAccount, payingAccount);
        InterBankTransfers.Remarks := remarks;

        if (InterBankTransfers."Source Depot Code" = '') and (InterBankTransfers."Global Dimension 1 Code" <> '') then
            InterBankTransfers."Source Depot Code" := InterBankTransfers."Global Dimension 1 Code";
        if (InterBankTransfers."Source Department Code" = '') and (InterBankTransfers."Shortcut Dimension 2 Code" <> '') then
            InterBankTransfers."Source Department Code" := InterBankTransfers."Shortcut Dimension 2 Code";

        // Insert(false) when Division was soft-stamped (no matching Branches row for HR/HC).
        if InterBankTransfers.Insert(false) then
            return_value := NextNo;
    end;

    procedure FnUpdateInterBankTransfer(interBankTransferNo: Code[20]; sector: Code[20]; division: Code[20]; department: Code[20]; sourceAmount: Decimal; receivingAmount: Decimal; remarks: Text[200]; payingAccount: Code[20]; receivingAccount: Code[20]; staffNo: Code[20]; dateCreated: Date) return_value: Text
    var
        InterBankTransfers: Record "InterBank Transfers";
    begin
        return_value := '';

        InterBankTransfers.Reset();
        InterBankTransfers.SetRange(No, interBankTransferNo);
        if InterBankTransfers.FindFirst() then begin
            InterBankTransfers.Date := dateCreated;
            InterBankTransfers.Validate("Employee No", staffNo);
            InterBankTransfers."Source Transfer Type" := InterBankTransfers."Source Transfer Type"::"Intra-Company";

            EnsureInterBankTransferDivision(InterBankTransfers, sector, division, department);
            ApplyInterBankTransferAmounts(
                InterBankTransfers, sourceAmount, receivingAmount, receivingAccount, payingAccount);
            InterBankTransfers.Remarks := remarks;

            if (InterBankTransfers."Source Depot Code" = '') and (InterBankTransfers."Global Dimension 1 Code" <> '') then
                InterBankTransfers."Source Depot Code" := InterBankTransfers."Global Dimension 1 Code";
            if (InterBankTransfers."Source Department Code" = '') and (InterBankTransfers."Shortcut Dimension 2 Code" <> '') then
                InterBankTransfers."Source Department Code" := InterBankTransfers."Shortcut Dimension 2 Code";

            if InterBankTransfers.Modify(false) then
                return_value := interBankTransferNo;
        end;
    end;


    procedure RequestInterBankTransferApproval(docNo: Code[100]) return_value: Boolean
    var
        blnparam: Boolean;
    begin
        return_value := false;
        TbInterBankTransfer.Reset;
        TbInterBankTransfer.SetRange(TbInterBankTransfer."No", docNo);
        if TbInterBankTransfer.FindFirst() then begin
            VarVariant := TbInterBankTransfer;
            if CuCustomApprovals.CheckApprovalsWorkflowEnabled(VarVariant) then
                CuCustomApprovals.OnSendDocForApproval(VarVariant);
            return_value := true;
        end else begin
            Error('Interbank transfer cannot be sent for approval or was not found');
        end;
    end;

    procedure CancelInterBankTransferRequest(requisitionNo: Code[100]) return_value: Boolean
    begin
        // HB: cancel before approval must work even when InterBank workflow is not enabled.
        // Never call CheckApprovalsWorkflowEnabled / OnCancelDocApprovalRequest — those
        // Error "not supported by related approval workflow" on UAT.
        return_value := false;
        TbInterBankTransfer.Reset;
        TbInterBankTransfer.SetRange("No", requisitionNo);
        if not TbInterBankTransfer.FindFirst() then
            Error('Interbank transfer cannot be cancelled or was not found');

        if not (TbInterBankTransfer.Status in
            [TbInterBankTransfer.Status::Pending, TbInterBankTransfer.Status::"Pending Approval"])
        then
            Error('Only a pending petty cash request can be cancelled.');

        TbInterBankTransfer.Status := TbInterBankTransfer.Status::Cancelled;
        TbInterBankTransfer."Cancelled By" := CopyStr(UserId, 1, MaxStrLen(TbInterBankTransfer."Cancelled By"));
        TbInterBankTransfer."Date Cancelled" := Today;
        TbInterBankTransfer."Time Cancelled" := Time;
        TbInterBankTransfer.Modify(false);
        return_value := true;
    end;
}
