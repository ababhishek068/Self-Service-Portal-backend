Codeunit 50025 "Approval Management Ext"
{

    trigger OnRun()
    begin
    end;

    [EventSubscriber(ObjectType::Codeunit, Codeunit::"Approvals Mgmt.", 'OnPopulateApprovalEntryArgument', '', true, true)]

    local procedure PopulateApprovalEntryArgument(RecRef: RecordRef; WorkflowStepInstance: Record "Workflow Step Instance"; VAR ApprovalEntryArgument: Record "Approval Entry")
    var
        Customer: Record Customer;
        TransportReq: Record "FLT-Transport Requisition";
        GenJournalBatch: Record "Gen. Journal Batch";
        GenJournalLine: Record "Gen. Journal Line";
        AppCard: Record "HR Appraisal Card1";
        HRJobs: Record "HR Jobs";
        HRLeaveRequisition: Record "HR Leave Application";
        HRTraining: Record "HR Training Applications";
        ImprestReq: Record "Imprest Header";
        ImpSur: Record "Imprest Surrender Header";
        glbudgets: Record "G/L Budget Name";
        insuranceagreement: Record "Insurance Agreement";
        leaseagreement: Record "Lease Agreement";
        IncomingDocument: Record "Incoming Document";
        InterBank: Record "InterBank Transfers";
        PaymentHeader: Record "Payments Header";
        PayrollP: Record "PR Payroll Periods";
        PurchaseHeader: Record "Purchase Header";
        SalesHeader: Record "Sales Header";
        StaffAdvance: Record "Staff Advance Header";
        spareshandover: Record "Inventory Spares Handover";
        bolo: Record "Bolo Inspection";
        inspection: Record "Inspection Header";
        vehicletransfer: Record "Vehicle Transfer";
        generator: Record "Generator Maintenance";
        transport: Record "FLT-Transport Requisition";
        fuel: Record "FLT-Fuel & Maintenance Req.";
        accident: Record "Vehicle Accident ";
        stocktake: Record "Stock Take Header";
        rfq: Record "Purchase Quote Header";
        consodisposal: Record "Cons.Disposal Plan";
        gatepass: Record "Gate Pass";
        assetransfer: Record "Asset Transfer";
        tire: Record "Tire Issuance Header";
        glaccount: Record "G/L Account";
        paymentmemo:Record "Payment Memo";
        clamimsheader: Record "Medical Claims Header";
        individualbudget: Record "Individualized Budgets";
        consolidatedbudget: Record "Consolidated Budget Header";
        minutes:Record "Procurement Minutes Header";
        committee:Record "Tender Committee Lists";
        //stocktake: Record "Stock Take Header";
        contract: Record Contract;
        contractextension: Record "Contract Renewals";
        transportext:Record "FLT-Trip Extension";
        tenderextension: Record "Tender Extension";
        tendercancellation: Record "Tender Cancellation";
        disposaldepart: Record "Disposal Plan Table Header";
        internalmemo: Record "Internal Memo";
        telephone: Record "Telephone Upload Header";
        sparereturn: Record "Spare Part Returns";
       // individualbudget: Record "Individualized Budgets";
        grandsummarybudget: Record "Grand Summary Budget";
        StaffClaim: Record "Staff Claims Header";
        StoreReq: Record "Store Requistion Header";
        ApprovalAmount: Decimal;
        ApprovalAmountLCY: Decimal;
    begin
        ApprovalEntryArgument.INIT();
        ApprovalEntryArgument."Table ID" := RecRef.NUMBER;
        ApprovalEntryArgument."Record ID to Approve" := RecRef.RECORDID;
        ApprovalEntryArgument."Document Type" := ApprovalEntryArgument."Document Type"::" ";
        ApprovalEntryArgument."Approval Code" := WorkflowStepInstance."Workflow Code";
        ApprovalEntryArgument."Workflow Step Instance ID" := WorkflowStepInstance.ID;

        CASE RecRef.NUMBER OF
            DATABASE::"Purchase Header":
                begin
                    RecRef.SETTABLE(PurchaseHeader);
                    // CalcPurchaseDocAmount(PurchaseHeader,ApprovalAmount,ApprovalAmountLCY);
                    ApprovalEntryArgument."Document Type" := PurchaseHeader."Document Type";
                    ApprovalEntryArgument."Document No." := PurchaseHeader."No.";
                    ApprovalEntryArgument."Salespers./Purch. Code" := PurchaseHeader."Purchaser Code";
                    ApprovalEntryArgument.Amount := ApprovalAmount;
                    ApprovalEntryArgument."Amount (LCY)" := ApprovalAmountLCY;
                    ApprovalEntryArgument."Currency Code" := PurchaseHeader."Currency Code";
                end;
            DATABASE::"Sales Header":
                begin
                    RecRef.SETTABLE(SalesHeader);
                    // CalcSalesDocAmount(SalesHeader,ApprovalAmount,ApprovalAmountLCY);
                    ApprovalEntryArgument."Document Type" := SalesHeader."Document Type";
                    ApprovalEntryArgument."Document No." := SalesHeader."No.";
                    ApprovalEntryArgument."Salespers./Purch. Code" := SalesHeader."Salesperson Code";
                    ApprovalEntryArgument.Amount := ApprovalAmount;
                    ApprovalEntryArgument."Amount (LCY)" := ApprovalAmountLCY;
                    ApprovalEntryArgument."Currency Code" := SalesHeader."Currency Code";
                    //  ApprovalEntryArgument."Available Credit Limit (LCY)" := GetAvailableCreditLimit(SalesHeader);
                end;
            DATABASE::Customer:
                begin
                    RecRef.SETTABLE(Customer);
                    ApprovalEntryArgument."Salespers./Purch. Code" := Customer."Salesperson Code";
                    ApprovalEntryArgument."Currency Code" := Customer."Currency Code";
                    ApprovalEntryArgument."Available Credit Limit (LCY)" := Customer.CalcAvailableCredit();
                end;
            DATABASE::"Gen. Journal Batch":
                begin
                    RecRef.SETTABLE(GenJournalBatch);
                    PayrollP.Reset();
                    PayrollP.SetRange(Closed, false);
                    if PayrollP.FindFirst() then
                        ApprovalEntryArgument."Document No." := PayrollP."Period Name";
                end;
            DATABASE::"Gen. Journal Line":
                begin
                    RecRef.SETTABLE(GenJournalLine);
                    ApprovalEntryArgument."Document Type" := GenJournalLine."Document Type";
                    ApprovalEntryArgument."Document No." := GenJournalLine."Document No.";
                    ApprovalEntryArgument."Salespers./Purch. Code" := GenJournalLine."Salespers./Purch. Code";
                    ApprovalEntryArgument.Amount := GenJournalLine.Amount;
                    ApprovalEntryArgument."Amount (LCY)" := GenJournalLine."Amount (LCY)";
                    ApprovalEntryArgument."Currency Code" := GenJournalLine."Currency Code";
                end;
            DATABASE::"Incoming Document":
                begin
                    RecRef.SETTABLE(IncomingDocument);
                    ApprovalEntryArgument."Document No." := FORMAT(IncomingDocument."Entry No.");
                end;
            //HR leave Requisition
            DATABASE::"HR Leave Application":
                begin
                    RecRef.SETTABLE(HRLeaveRequisition);
                    ApprovalEntryArgument."Document No." := HRLeaveRequisition."Application Code";
                    if HRLeaveRequisition."User ID" <> '' then
                        ApprovalEntryArgument."Sender ID" := HRLeaveRequisition."User ID";
                    if HRLeaveRequisition."Responsibility Center" <> '' then
                        ApprovalEntryArgument."Salespers./Purch. Code" := CopyStr(HRLeaveRequisition."Responsibility Center", 1, MaxStrLen(ApprovalEntryArgument."Salespers./Purch. Code"));
                end;

            //Payment Voucher
            DATABASE::"Tender Extension":
                begin
                    RecRef.SETTABLE(tenderextension);
                    ApprovalEntryArgument."Document No." := tenderextension."Req No";
                    //ApprovalEntryArgument."Document Type" := PaymentHeader."Document Type";
                end;
            DATABASE::"Procurement Minutes Header":
                begin
                    RecRef.SETTABLE(minutes);
                    ApprovalEntryArgument."Document No." := minutes."No.";
                    //ApprovalEntryArgument."Document Type" := PaymentHeader."Document Type";
                end;
            DATABASE::"Tender Committee Lists":
                begin
                    RecRef.SETTABLE(committee);
                    ApprovalEntryArgument."Document No." := committee."Committee No";
                    //ApprovalEntryArgument."Document Type" := PaymentHeader."Document Type";
                end;
            DATABASE::"G/L Budget Name":
                begin
                    RecRef.SETTABLE(glbudgets);
                    ApprovalEntryArgument."Document No." := glbudgets.Name;
                    //ApprovalEntryArgument."Document Type" := PaymentHeader."Document Type";
                end;
            DATABASE::"Insurance Agreement":
                begin
                    RecRef.SETTABLE(insuranceagreement);
                    ApprovalEntryArgument."Document No." := insuranceagreement."No.";
                    //ApprovalEntryArgument."Document Type" := PaymentHeader."Document Type";
                end;
            DATABASE::"Lease Agreement":
                begin
                    RecRef.SETTABLE(leaseagreement);
                    ApprovalEntryArgument."Document No." := leaseagreement."No.";
                    //ApprovalEntryArgument."Document Type" := PaymentHeader."Document Type";
                end;

            DATABASE::"Tender Cancellation":
                begin
                    RecRef.SETTABLE(tendercancellation);
                    ApprovalEntryArgument."Document No." := tendercancellation."Req No";
                    //ApprovalEntryArgument."Document Type" := PaymentHeader."Document Type";
                end;
            
            DATABASE::"Payments Header":
                begin
                    RecRef.SETTABLE(PaymentHeader);
                    ApprovalEntryArgument."Document No." := PaymentHeader."No.";
                    ApprovalEntryArgument."Document Type" := PaymentHeader."Document Type";
                end;

            //HR Jobs
            DATABASE::"HR Jobs":
                begin
                    RecRef.SETTABLE(HRJobs);
                    ApprovalEntryArgument."Document No." := HRJobs."Job ID";
                    ApprovalEntryArgument.Description := 'HR Job Applications'
                end;
            //Interbank Transfers
            DATABASE::"InterBank Transfers":
                begin
                    RecRef.SETTABLE(InterBank);
                    ApprovalEntryArgument."Document No." := InterBank.No;
                end;
            //Staff Advance Header
            DATABASE::"Staff Advance Header":
                begin
                    RecRef.SETTABLE(StaffAdvance);
                    ApprovalEntryArgument."Document No." := StaffAdvance."No.";
                end;
            DATABASE::"Purchase Quote Header":
                begin
                    RecRef.SETTABLE(rfq);
                    ApprovalEntryArgument."Document No." := rfq."No.";
                end;

            DATABASE::"Inspection Header":
                begin
                    RecRef.SETTABLE(inspection);
                    ApprovalEntryArgument."Document No." := inspection.No;
                end;

            DATABASE::"Bolo Inspection":
                begin
                    RecRef.SETTABLE(bolo);
                    ApprovalEntryArgument."Document No." := bolo."Bolo Request No";
                end;
            DATABASE::"Inventory Spares Handover":
                begin
                    RecRef.SETTABLE(spareshandover);
                    ApprovalEntryArgument."Document No." := spareshandover."Issue No";
                end;
            DATABASE::"Spare Part Returns":
                begin
                    RecRef.SETTABLE(sparereturn);
                    ApprovalEntryArgument."Document No." := sparereturn."Return No";
                end;

            DATABASE::"Telephone Upload Header":
                begin
                    RecRef.SETTABLE(telephone);
                    ApprovalEntryArgument."Document No." := telephone."Invoice No";
                end;
            DATABASE::"Gate Pass":
                begin
                    RecRef.SETTABLE(gatepass);
                    ApprovalEntryArgument."Document No." := gatepass."Gate Pass No.";
                end;

            DATABASE::"Internal Memo":
                begin
                    RecRef.SETTABLE(internalmemo);
                    ApprovalEntryArgument."Document No." := internalmemo."Memo Ref No";
                end;

            DATABASE::Contract:
                begin
                    RecRef.SETTABLE(contract);
                    ApprovalEntryArgument."Document No." := contract."Contract Reference No";
                end;

            DATABASE::"Contract Renewals":
                begin
                    RecRef.SETTABLE(contractextension);
                    ApprovalEntryArgument."Document No." := contractextension."Amendment No";
                end;

            DATABASE::"Disposal Plan Table Header":
                begin
                    RecRef.SETTABLE(disposaldepart);
                    ApprovalEntryArgument."Document No." := disposaldepart."No.";
                end;

           Database::"Cons.Disposal Plan":
           begin
            RecRef.SetTable(consodisposal);
            ApprovalEntryArgument."Document No.":=consodisposal."Document No.";
           end;
            DATABASE::"Stock Take Header":
                begin
                    RecRef.SETTABLE(stocktake);
                    ApprovalEntryArgument."Document No." := stocktake."StockTake Code";
                end;
            DATABASE::"Tire Issuance Header":
                begin
                    RecRef.SETTABLE(tire);
                    ApprovalEntryArgument."Document No." := tire."Request No";
                end;

            DATABASE::"G/L Account":
                begin
                    RecRef.SETTABLE(glaccount);
                    ApprovalEntryArgument."Document No." := glaccount."No.";
                end;
            DATABASE::"Payment Memo":
                begin
                    RecRef.SETTABLE(paymentmemo);
                    ApprovalEntryArgument."Document No." := paymentmemo."Requisition No";
                end;
            DATABASE::"Medical Claims Header":
                begin
                    RecRef.SETTABLE(clamimsheader);
                    ApprovalEntryArgument."Document No." := clamimsheader."Claim No";
                end;

            DATABASE::"Asset Transfer":
                begin
                    RecRef.SETTABLE(assetransfer);
                    ApprovalEntryArgument."Document No." := assetransfer."No.";
                end;

            DATABASE::"Vehicle Accident ":
                begin
                    RecRef.SETTABLE(accident);
                    ApprovalEntryArgument."Document No." := accident."Accident Code";
                end;

            DATABASE::"Vehicle Transfer":
                begin
                    RecRef.SETTABLE(vehicletransfer);
                    ApprovalEntryArgument."Document No." := vehicletransfer."Transfer No";
                end;
            DATABASE::"Generator Maintenance":
                begin
                    RecRef.SETTABLE(generator);
                    ApprovalEntryArgument."Document No." := generator."Maintenance Request No";
                end;
            DATABASE::"FLT-Fuel & Maintenance Req.":
                begin
                    RecRef.SETTABLE(fuel);
                    ApprovalEntryArgument."Document No." := fuel."Requisition No";
                end;
            //  DATABASE::"FLT-Transport Requisition":
            //     begin
            //         RecRef.SETTABLE(transport);
            //         ApprovalEntryArgument."Document No." := transport."Transport Requisition No";
            //     end;
            DATABASE::"Consolidated Budget Header":
                begin
                    RecRef.SETTABLE(consolidatedbudget);
                    ApprovalEntryArgument."Document No." := consolidatedbudget."Consolidated Budget Ref";
                    //ApprovalEntryArgument."Table ID":=DATABASE::"Consolidated Budget Header";
                end;
            Database::"Stock Take Header":
            begin
                RecRef.SetTable(stocktake);
                ApprovalEntryArgument."Document No.":=stocktake."StockTake Code";
            end;

            DATABASE::"Individualized Budgets":
                begin
                    RecRef.SETTABLE(individualbudget);
                    ApprovalEntryArgument."Document No." := individualbudget."Ref No";
                end;

            DATABASE::"Grand Summary Budget":
                begin
                    RecRef.SETTABLE(grandsummarybudget);
                    ApprovalEntryArgument."Document No." := grandsummarybudget."Grant Budget Ref";
                end;






            // HR Training App Header
            DATABASE::"HR Training Applications":
                begin
                    RecRef.SETTABLE(HRTraining);
                    ApprovalEntryArgument."Document No." := HRTraining."Application No";
                end;

            // Store Requisition
            DATABASE::"Store Requistion Header":
                begin
                    RecRef.SETTABLE(StoreReq);
                    ApprovalEntryArgument."Document No." := StoreReq."No.";
                end;

            // Imprest Requisition
            DATABASE::"Imprest Header":
                begin
                    RecRef.SETTABLE(ImprestReq);
                    ApprovalEntryArgument."Document No." := ImprestReq."No.";
                    ApprovalEntryArgument.Description := 'Imprest Requisition';
                end;

            // Transport Requisition
            DATABASE::"FLT-Transport Requisition":
                begin
                    RecRef.SETTABLE(TransportReq);
                    ApprovalEntryArgument."Document No." := TransportReq."Transport Requisition No";
                end;
            DATABASE::"FLT-Trip Extension":
                begin
                    RecRef.SETTABLE(transportext);
                    ApprovalEntryArgument."Document No." := transportext."Extension No.";
                end;

            // Staff Claim 
            DATABASE::"Staff Claims Header":
                begin
                    RecRef.SETTABLE(StaffClaim);
                    ApprovalEntryArgument."Document No." := StaffClaim."No.";
                end;

            // Imprest Surrender Header
            DATABASE::"Imprest Surrender Header":
                begin
                    RecRef.SETTABLE(ImpSur);
                    ApprovalEntryArgument."Document No." := ImpSur.No;
                end;

            // Appraisal Header
            DATABASE::"HR Appraisal Card1":
                begin
                    RecRef.SETTABLE(AppCard);
                    ApprovalEntryArgument."Document No." := AppCard."Appraisal Code";
                end;
        end;
    end;
}