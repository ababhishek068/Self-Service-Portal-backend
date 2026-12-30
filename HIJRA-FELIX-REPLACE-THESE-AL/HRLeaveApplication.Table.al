Table 50532 "HR Leave Application"
{
    DrillDownPageID = "HR Leave Applications List";
    LookupPageID = "HR Leave Applications List";

    fields
    {
        field(1; "Application Code"; Code[50])
        {
        }
        field(3; "Leave Type"; Code[30])
        {
            //TableRelation = "HR Leave Types".Code;
            TableRelation = "Leave Types".Code;


            trigger OnValidate()
            var
                leavtype: Record "Leave Types";
            begin
                if ("User ID" <> '') or ("Employee No." <> '') then begin
                    HREmp.Reset;
                    if "Employee No." <> '' then begin
                        if not HREmp.Get("Employee No.") then
                            Error('Employee No. %1 was not found.', "Employee No.");
                    end else begin
                        HREmp.SetRange("User ID", UserId);
                        if not HREmp.FindFirst() then
                            exit;
                        if HREmp.Count > 1 then
                            Error('User ID [ %1 ] is linked to [ %2 ] Staff Nos.', UserId, HREmp.Count);
                    end;
                    if HREmp.Status = HREmp.Status::InActive then Error('Inactive employee cannot apply');
                    HREmp.TestField("Responsibility Center");
                    HREmp.TestField(Gender);
                    Gender := HREmp.Gender;
                    if "Leave Type" <> '' then begin
                        HRLeaveTypes.Reset();
                        HRLeaveTypes.SetRange(HRLeaveTypes.Code, "Leave Type");
                        if HRLeaveTypes.FindFirst() then begin
                            if HRLeaveTypes.Gender <> HREmp.Gender then begin
                                if HRLeaveTypes.Gender <> HRLeaveTypes.Gender::Both then begin
                                    Error('The leave can only be applied by' + Format(HRLeaveTypes.Gender));
                                end;
                            end;
                        end;
                    end;
                end;

                "maternity?" := false;
                Mourning := false;
                Annual := false;
                unlimited := false;
                "No of Limited days" := 0;
                leavtype.Reset();
                leavtype.SetRange(leavtype.Code, "Leave Type");
                if leavtype.FindFirst() then begin
                    rec."leave Name":=leavtype.Description;
                    if leavtype."Maternity?" = true then begin
                        "maternity?" := true;
                    end;
                    if leavtype."Unlimited Days" = true then begin
                        rec.unlimited := true;
                        leavtype.TestField("Maximum Application Days");
                        //Message(Format(leavtype."Maximum Application Days"));
                        rec."No of Limited days" := leavtype."Maximum Application Days";
                        //rec.Modify();
                    end;
                    if leavtype."Mourning leave?" = true then begin
                        Mourning := true;
                        //modify;
                    end else if leavtype.Annual = true then begin
                        Annual := true;
                    end
                end;


                //Validate("Days Applied");
            end;
        }
        field(4; "Days Applied"; Decimal)
        {
            DecimalPlaces = 0 : 1;
            MinValue = 0.5;

            trigger OnValidate()
            var
                mourningleave: record "Mourning Leave Setup";
                CardAnnualBalance: Decimal;
            begin
                TestField("Leave Type");
                if rec."Select Whether Half Day" <> rec."Select Whether Half Day"::Normal then begin
                    Error('Days applied can only be used for Normal leaves');

                end;
                //Initialize
                //CLEAR("Days Applied");
                // Clear("Reimbursed Days");
                // Clear("Allocated Days");
                // Clear("Current Leave Balance");
                // Clear("Current Total Leave Taken");
                if Annual = false then begin
                    if "Days Applied" < 1 then begin
                        "Days Applied" := round("Days Applied", 1, '<');
                    end
                end;
                if Mourning = true then begin
                    //TestField("Family Member");
                    // if "Family Member"="Family Member"::" " then
                    // Error('Kindly select correct family member');
                    //if "Family Member"<> "Family Member"::" " then
                    mourningleave.Reset();
                    mourningleave.SetRange(mourningleave."Family Member", rec."Family Member");
                    if mourningleave.FindFirst() then begin
                        mourningleave.TestField("No of Days");
                        if "Days Applied" > mourningleave."No of Days" then
                            Error('Mourning leave days must not be greater than ' + Format(mourningleave."No of Days"));
                    end;
                end;
                yearend := 365;
                Clear("Reimbursed Days");
                Clear("Allocated Days");
                Clear("Carry Forward");
                Clear("Carry Forward Balance");
                Clear("Current Leave Balance");
                Clear("Current Total Leave Taken");
                //Check Calendar
                HRLeaveCal.Reset;
                HRLeaveCal.SetRange(Current, true);
                if HRLeaveCal.FindFirst() then begin
                    HRLeaveCal.TestField("Start Date");
                    //More than once calendar exists
                    if HRLeaveCal.Count > 1 then Error(ERR_ACTIVE_LEAVE_CALENDAR, HRLeaveCal.Count);

                    //Total Leave Taken
                    HRLeaveAlloc.Reset();
                   HRLeaveAlloc.SetRange("No.", "Employee No.");
                   HRLeaveAlloc.SetRange("Leave Type", "Leave Type");
                   HRLeaveAlloc.SetRange("Entry Type", HRLeaveAlloc."Entry Type"::"Negative Adjustment");
                   //HRLeaveAlloc.SetFilter("Posting Type",'%1|%2', HRLeaveAlloc."Posting Type"::Normal, HRLeaveAlloc."Posting Type"::"Carry Forward");
                  if HRLeaveAlloc.FindSet() then begin
                   HRLeaveAlloc.CalcSums("No. Of days");
                   "Current Total Leave Taken" := -HRLeaveAlloc."No. Of days";
                   Modify();
                  end;

                    //Reimburesed Days
                    HRLeaveAlloc.Reset;
                    HRLeaveAlloc.SetRange("No.", "Employee No.");
                    HRLeaveAlloc.SetRange("Leave Type", "Leave Type");
                    HRLeaveAlloc.SetRange("Entry Type", HRLeaveAlloc."entry type"::"Positive Adjustment");
                    HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."posting type"::Reimbursement);
                    if HRLeaveAlloc.FindSet then begin
                        HRLeaveAlloc.CalcSums("No. Of days");
                        "Reimbursed Days" := HRLeaveAlloc."No. Of days";
                        Modify;
                    end;
                    //carry forward
                    HRLeaveAlloc.Reset;
                    HRLeaveAlloc.SetRange("No.", "Employee No.");
                    HRLeaveAlloc.SetRange("Leave Type", "Leave Type");
                    HRLeaveAlloc.SetRange("Entry Type", HRLeaveAlloc."entry type"::"Positive Adjustment");
                    HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."posting type"::"Carry Forward");
                    if HRLeaveAlloc.FindSet then begin
                        HRLeaveAlloc.CalcSums("No. Of days");
                        "Carry Forward" := HRLeaveAlloc."No. Of days";
                        Modify;
                    end;
                    //carry forward balance
                    HRLeaveAlloc.Reset;
                    HRLeaveAlloc.SetRange("No.", "Employee No.");
                    HRLeaveAlloc.SetRange("Leave Type", "Leave Type");                    
                    HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."posting type"::"Carry Forward");
                    if HRLeaveAlloc.FindSet then begin
                        HRLeaveAlloc.CalcSums("No. Of days");
                        "Carry Forward Balance" := HRLeaveAlloc."No. Of days";
                        Modify;
                    end;

                    //Allocated Days
                    HRLeaveAlloc.Reset;
                    HRLeaveAlloc.SetRange("No.", "Employee No.");
                    HRLeaveAlloc.SetRange("Entry Type", HRLeaveAlloc."entry type"::"Positive Adjustment");
                    HRLeaveAlloc.SetRange("Leave Type", "Leave Type");
                    HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."posting type"::Normal);
                    if HRLeaveAlloc.FindSet then begin
                        HRLeaveAlloc.CalcSums("No. Of days");
                        "Allocated Days" := HRLeaveAlloc."No. Of days";
                        "Current Leave Balance" := ("Allocated Days" + "Reimbursed Days") - ("Current Total Leave Taken")+"Carry Forward Balance";
                        Modify;
                    end;

                    // Annual leave: calculate live employee-card net balance from FlowFields
                    // (same formula as Employee Card & PortalEmployeeDataMgt), because
                    // "Annual Leave balance" on HR-Employee is a static Decimal that can be 0/stale.
                    if Annual then begin
                        TestField("Employee No.");
                        HREmp.Reset();
                        HREmp.SetRange(HREmp."No.", rec."Employee No.");
                        if HREmp.FindFirst() then begin
                            HREmp.SetRange("Period Year Filter", Date2DMY(Today, 3));
                            HREmp.SetFilter("Date Filter", '..%1', Today);
                            HREmp.CalcFields("Leave Allocation", "Carry forward", "Total Leave Taken");
                            CardAnnualBalance :=
                                HREmp."Leave Allocation" + HREmp."Carry forward" + HREmp."Total Leave Taken";
                            if (CardAnnualBalance = 0) and (HREmp."Annual Leave balance" > 0) then
                                CardAnnualBalance := HREmp."Annual Leave balance";
                            if CardAnnualBalance > 0 then
                                "Current Leave Balance" := CardAnnualBalance;
                            Modify;
                        end;
                    end;

                    if unlimited = false then begin

                        if "Current Leave Balance" < "Days Applied" then begin
                            Error('Your current leave balance is less than days applied');
                        end;
                    end else if rec.unlimited = true then begin
                        if "Days Applied" > rec."No of Limited days" then
                            Error('You cannot apply more than ' + Format(rec."No of Limited days") + ' days.');

                    end;
                    "Application Date" := today;

                    if Annual = true then begin
                        TestField("Employee No.");
                        HREmp.Reset();
                        HREmp.SetRange(HREmp."No.", rec."Employee No.");
                        if HREmp.FindFirst() then begin
                            HREmp.TestField("Date Of Joining the Company");
                            if HREmp.Status = HREmp.Status::Active then begin
                                if HREmp."Date Of Joining the Company" > HRLeaveCal."Start Date" then begin
                                    noofdaysworked := "Application Date" - HREmp."Date Of Joining the Company";
                                end else
                                    if HREmp."Date Of Joining the Company" < HRLeaveCal."Start Date" then
                                        noofdaysworked := ("Application Date" - HRLeaveCal."Start Date");
                            end else
                                if HREmp.Status = HREmp.Status::InActive then
                                    noofdaysworked := HREmp."Date Of Leaving the Company" - HRLeaveCal."End Date";
                        end;

                        noofdaysworked := noofdaysworked + 1;

                        if noofdaysworked > 366 then
                            Error('The HR calendar has more than 365 days');

                        if CardAnnualBalance = 0 then begin
                            HREmp.SetRange("Period Year Filter", Date2DMY(Today, 3));
                            HREmp.SetFilter("Date Filter", '..%1', Today);
                            HREmp.CalcFields("Leave Allocation", "Carry forward", "Total Leave Taken");
                            CardAnnualBalance :=
                                HREmp."Leave Allocation" + HREmp."Carry forward" + HREmp."Total Leave Taken";
                            if (CardAnnualBalance = 0) and (HREmp."Annual Leave balance" > 0) then
                                CardAnnualBalance := HREmp."Annual Leave balance";
                            if CardAnnualBalance > 0 then
                                "Current Leave Balance" := CardAnnualBalance;
                        end;

                        if ("Allocated Days" + "Reimbursed Days") > 0 then begin
                            if noofdaysworked <> 0 then
                                "Earned Leave Days" :=(noofdaysworked  * ("Allocated Days"+"Reimbursed Days")/yearend) +
                                    "Carry Forward Balance";
                            // if "Earned Leave Days" < 0 then
                            //     "Earned Leave Days" := CardAnnualBalance;
                            // if "Earned Leave Days" > CardAnnualBalance then
                            //     "Earned Leave Days" := CardAnnualBalance;
                        end;

                        Modify;

                        if noofdaysworked<>0 then
                         "Earned Leave Days" := ((noofdaysworked * ("Allocated Days"+"Reimbursed Days")/yearend)+"Carry forward Balance");
                         rec.modify();

                        if "Days Applied" > "Earned Leave Days" then
                            Error('You must not apply more days than earned days ' + Format("Earned Leave Days"));

                    end;
                end else begin
                    Error('No Leave Calendar Exists');
                end;

                if "Days Applied" <> 0 then begin
                    if rec."Start Date" <> 0D then
                        rec.Validate("Start Date");
                end;




            end;

        }
        field(5; "Start Date"; Date)
        {

            trigger OnValidate()
            begin
                // "Return Date" := 0D;
                // "End Date" := 0D;
                TestField("Leave Type");
                if "maternity?" = true then begin
                    TestField("Delivery Date");
                end;
                //Message('Adding leave return date');


                if "Start Date" <> 0D then begin
                    if DetermineIfIsNonWorking(rec."Start Date") = true then begin
                        Error('The Start date must be a working day');
                    end;
                    //Validate("Days Applied");

                    //Message('Adding leave return date 1');
                    //Calculate Return and End Dates
                    if (rec."Days Applied" <> 0) and (rec."Start Date" <> 0D) then begin
                        DetermineLeaveDatesWithSession(rec."Start Date", rec."Days Applied", rec."End Date", rec."Return Date", LastReturnAfternoon);
                        if Rec."Application Code" <> '' then
                            ValidateOverlappingLeave(
                                Rec."Employee No.",
                                Rec."Application Code",
                                Rec."Start Date",
                                Rec."End Date");
                        Modify;
                    end;


                    ;
                end;
                HRCalendar.Reset();
                HRCalendar.SetRange(Current, true);
                if HRCalendar.FindFirst() then
                    HRCalendar.TestField("Start Date");

                "Application Date" := Today;
                ///  "User ID" := UserId;

                NoofMonthsWorked := ABS(DATE2DMY("Application Date", 2) - DATE2DMY(HRCalendar."Start Date", 2));

                IF DATE2DMY("Application Date", 3) = DATE2DMY(HRCalendar."Start Date", 3) THEN BEGIN
                    NoofMonthsWorked := DATE2DMY("Application Date", 2) - DATE2DMY(HRCalendar."Start Date", 2);
                END;

                IF DATE2DMY("Application Date", 3) <> DATE2DMY(HRCalendar."Start Date", 3) THEN BEGIN
                    NoofMonthsWorked := (DATE2DMY("Application Date", 2) + 12) - DATE2DMY(HRCalendar."Start Date", 2);
                END;
                noofdaysworked := ("Application Date" - HRCalendar."Start Date") + 1;

                //TestField("Start Date");
                //Message(Format(noofdaysworked));
                //TestField("Allocated Days");
                // "Days Applied"

                //TestField("Current Leave Balance");

                //Error('Worked for %1 months', NoofMonthsWorked);

                //Validate("Days Applied");
            end;
        }
        field(6; "Return Date"; Date)
        {
            Caption = 'Return Date';
            Editable = true;
        }
        field(7; "Application Date"; Date) { }
        field(8; Status; Option)
        {
             Editable = false;
            OptionMembers = Open,"Pending Approval",Approved,Rejected,Canceled,Posted;
            trigger OnValidate()
            var
                 CurrCalender: Record "HR Leave Calendar.";
    HRWebportal: Codeunit HRWebportal;
    msg: Text;

    CarryForwardBalance: Decimal;
    RemainingDays: Decimal;
    DaysToConsume: Decimal;
            begin
                if Status = Status::Approved then begin
                    // Portal send runs as the BC service account, and this trigger
                    // was posting the leave before the direct approver had acted.
                    if PortalLeaveSendInProgress() then begin
                        Status := Status::"Pending Approval";
                        exit;
                    end;
                    //Allow if emails configured

                    // if HREmp.Get("Employee No.") then begin
                    //     msg := 'Dear Sir/Madam,<br /><br />';
                    //     msg := msg + 'Your leave application has been approved.<br /><br />';
                    //     msg := msg + 'Details:<br /><br />';
                    //     msg := msg + 'Type of Leave: ' + "Leave Type" + '<br /><br />';
                    //     msg := msg + 'Start Date: ' + Format("Start Date") + '<br /><br />';
                    //     msg := msg + 'End Date: ' + Format("End Date") + '<br /><br />';
                    //     msg := msg + 'Return Date: ' + Format("Return Date") + '<br /><br />';
                    //     msg := msg + 'No of Days: ' + Format("Days Applied") + '<br /><br />';
                    //     HRWebportal.SendEmail(HREmp."Company E-Mail", 'Approved Leave: ' + "Application Code" + ' (Leave Number)', msg);
                    // end;

                    HREmp.Reset;
                    HREmp.Get("Employee No.");

                    //Post Leave
                    //Post Leave
CurrCalender.Reset();
CurrCalender.SetRange(Current, true);

if not CurrCalender.FindFirst() then
    Error('No active leave calendar exists.');

CarryForwardBalance := GetCarryForwardBalance("Employee No.", "Leave Type");

RemainingDays := "Days Applied";

//Consume Carry Forward first
if CarryForwardBalance > 0 then begin
    DaysToConsume := RemainingDays;

    if DaysToConsume > CarryForwardBalance then
        DaysToConsume := CarryForwardBalance;

    CreateLeaveAllocationEntry(
        CurrCalender,
        HREmp,
        HRLeaveAlloc."Posting Type"::"Carry Forward",
        DaysToConsume);

    RemainingDays := RemainingDays - DaysToConsume;
end;

//Consume Current Allocation
if RemainingDays > 0 then
    CreateLeaveAllocationEntry(
        CurrCalender,
        HREmp,
        HRLeaveAlloc."Posting Type"::Normal,
        RemainingDays);

//Mark Application as Posted
Status := Status::Posted;
Posted := true;
"Posted By" := UserId;
"Date Posted" := Today;
"Time Posted" := Time;
Modify();

// Keep Employee Card leave balance fields immediately synchronized after posting.
if HREmp."Current HR Calender" <> CurrCalender.Code then
    HREmp."Current HR Calender" := CurrCalender.Code;
HREmp.CalcFields("Leave Allocation", "Carry forward", "Total Leave Taken");
HREmp."Annual Leave balance" :=
    HREmp."Leave Allocation" + HREmp."Carry forward" + HREmp."Total Leave Taken";
HREmp.Modify(false);
                    
                end;
                //fn_PostLeaveApplication("Application Code");
            end;
        }
        field(9; "No Series"; Code[30]) { }
        field(10; Posted; Boolean) { }
        field(11; "Posted By"; Text[250]) { }
        field(12; "Date Posted"; Date) { }
        field(13; "Time Posted"; Time) { }
        field(14; "Request Leave Allowance"; Boolean) { }
        field(15; "User ID"; Code[50]) { }
        field(16; "Employee No."; Code[50])
        {
            TableRelation = "HR-Employee"."No.";
        }
        field(17; "Supervisor ID"; Code[50])
        {
            TableRelation = "User Setup"."User ID";
        }
        field(18; "Responsibility Center"; Code[50])
        {
            TableRelation = "Responsibility Center BR".Code;
        }
        field(19; Gender; Option)
        {
            OptionMembers = " ",Male,Female;
        }
        field(20; "Allocated Days"; Decimal)
        {
            Editable = false;
        }
        field(21; "Reimbursed Days"; Decimal)
        {
            Editable = false;
            caption = 'Balance Carried Forward';
        }

        field(22; "Current Total Leave Taken"; Decimal)
        {
            Editable = false;
        }
        field(23; "Current Leave Balance"; Decimal)
        {
            Editable = false;
        }
        field(24; "End Date"; Date)
        {
            Editable = false;
        }
        field(25; Supervisor; Code[10]) { }
        field(26; "Supervisor E-Mail"; Text[100]) { }
        field(27; "Empoyee Name"; Text[100])
        {
            Editable = false;
        }

        field(28; "Earned Leave Days"; Decimal)
        {
            DataClassification = ToBeClassified;
        }

        field(29; "HR User ID"; code[20])
        {
            TableRelation = "User Setup"."User ID";
        }

        field(30; "Approver ID"; Code[20])
        {
            TableRelation = "User Setup"."User ID";
        }

        field(31; "Reason for leave"; Text[50])
        {
            DataClassification = ToBeClassified;
        }
        field(32; Reliever; Text[20])
        {
            DataClassification = ToBeClassified;
            TableRelation = "HR-Employee"."No." where(Status = filter(Active));
            trigger OnValidate()
            begin
                if HREmp.get(Reliever) then
                    "Reliever Name" := HREmp."Full Name";
            end;
        }
        field(33; "Reliever Name"; Text[100])
        {
            DataClassification = ToBeClassified;
        }
        field(34; Reversed; Boolean) { }
        field(35; "Reversed By"; code[20]) { }
        field(36; "Reversed Date"; date) { }
        field(37; Department; Code[50])
        {
            TableRelation = "Dimension value".Code where("Global Dimension No." = filter(2));
            trigger OnValidate()
            var
                DimRec: Record "Dimension Value";
            begin
                dimrec.reset;
                dimrec.setrange(Code, Department);
                if Dimrec.find('-') then
                    "Department Name" := DimRec.Name;

            end;
        }
        field(38; "Department Name"; Text[100]) { }
        field(39; "Ignore Resp. Center"; Boolean) { }
        field(40; "Is HOD"; Boolean) { }
        field(41; "Global Dimension 1 Code"; Code[30])
        {
            CaptionClass = '1,1,1';
            Caption = 'Global Dimension 1 Code';
            Description = 'Stores the reference to the first global dimension in the database';
            NotBlank = false;
            TableRelation = "Dimension Value".Code where("Global Dimension No." = const(1));

            trigger OnValidate()
            begin
                DimVal.Reset;
                DimVal.SetRange(DimVal."Global Dimension No.", 1);
                DimVal.SetRange(DimVal.Code, "Global Dimension 1 Code");
                if DimVal.Find('-') then
                    Dim1 := DimVal.Name;
            end;
        }

        field(42; "Shortcut Dimension 2 Code"; Code[30])
        {
            CaptionClass = '1,2,2';
            Caption = 'Shortcut Dimension 2 Code';
            Description = 'Stores the reference of the second global dimension in the database';
            NotBlank = false;
            TableRelation = "Dimension Value".Code where("Global Dimension No." = const(2),
                                                          Blocked = const(false));

            trigger OnValidate()
            begin
                DimVal.Reset;
                DimVal.SetRange(DimVal."Global Dimension No.", 2);
                DimVal.SetRange(DimVal.Code, "Shortcut Dimension 2 Code");
                if DimVal.Find('-') then
                    Dim2 := DimVal.Name;
            end;
        }

        field(43; "Shortcut Dimension 3 Code"; Code[30])
        {
            CaptionClass = '1,2,3';
            Caption = 'Shortcut Dimension 3 Code';
            Description = 'Stores the reference of the Third global dimension in the database';
            TableRelation = "Dimension Value".Code where("Global Dimension No." = const(3));

            trigger OnValidate()
            begin
                DimVal.Reset;
                DimVal.SetRange(DimVal."Global Dimension No.", 3);
                DimVal.SetRange(DimVal.Code, "Shortcut Dimension 3 Code");
                if DimVal.Find('-') then
                    Dim3 := DimVal.Name;
            end;
        }
        field(44; "Shortcut Dimension 4 Code"; Code[30])
        {
            CaptionClass = '1,2,4';
            Caption = 'Shortcut Dimension 4 Code';
            Description = 'Stores the reference of the Third global dimension in the database';
            TableRelation = "Dimension Value".Code where("Global Dimension No." = const(4));

            trigger OnValidate()
            begin
                DimVal.Reset;
                DimVal.SetRange(DimVal.Code, "Shortcut Dimension 4 Code");
                DimVal.SetRange(DimVal."Global Dimension No.", 4);
                if DimVal.Find('-') then
                    Dim4 := DimVal.Name;
            end;
        }
        field(45; Dim1; Text[50]) { }
        field(46; Dim2; Text[50]) { }
        field(47; Dim3; Text[50]) { }
        field(48; Dim4; Text[50]) { }
        field(49; "Approval Status"; Option)
        {
            OptionCaption = 'Open,Appoved';
            OptionMembers = Open,Approved,Posted;
            trigger OnValidate()
            var
                AppEntry: Record "Approval Entry";
            begin
                AppEntry.Reset();
                AppEntry.SetRange(AppEntry."Record ID to Approve", RecordId);
                AppEntry.SetRange(AppEntry."Document No.", '');
                if AppEntry.Find('-') then begin
                    repeat
                        AppEntry."Document No." := "Application Code";
                        AppEntry.Modify();
                    until AppEntry.Next = 0;
                end;
                CalcFields("Final Approver Status");
                CalcFields("Open Approver Count");
                if PortalLeaveSendInProgress() then
                    exit;
                if ("Final Approver Status" = "Final Approver Status"::Approved) and ("Open Approver Count" = 0) then begin
                    Status := Status::Approved;
                    "Approval Status" := "Approval Status"::Approved;
                end;

                if ("Final Approver Status" = "Final Approver Status"::Created) and ("Open Approver Count" = 0) then begin
                    AppEntry.Reset();
                    AppEntry.SetRange(AppEntry."Record ID to Approve", RecordId);
                    // AppEntry.SetRange(AppEntry."Document No.", "Application Code");
                    AppEntry.SetRange(AppEntry.Status, AppEntry.Status::Created);
                    if AppEntry.FindFirst() then begin
                        AppEntry.Status := AppEntry.Status::Open;
                        AppEntry.Modify();
                    end;

                end;

            end;
        }
        field(50; "Final Approver Status"; Enum "Approval Status")
        {
            FieldClass = FlowField;
            CalcFormula = max("Approval Entry".Status where("Document No." = field("Application Code")));

        }
        field(51; "Open Approver Count"; Integer)
        {
            FieldClass = FlowField;
            CalcFormula = count("Approval Entry" where("Document No." = field("Application Code"), Status = filter(Open)));
        }
        field(52; "Delivery Date"; Date)
        {

            trigger OnValidate()
            var
                leavetype: record "Leave Types";
                daystoadd: Text[20];
            begin
                TestField("Leave Type");
                //TestField(Gender,Gender::Female);
                leavetype.Reset();
                leavetype.SetRange(leavetype.Code, rec."Leave Type");
                leavetype.SetRange(leavetype."Maternity?", true);
                if leavetype.FindFirst() then begin
                    leavetype.TestField("Days before Delivery");
                    // CALCDATE('<+1M>', TODAY);
                    daystoadd := format(leavetype."Days before Delivery");
                    rec."Start Date" := CalcDate('<' + '-' + daystoadd + 'D' + '>', "Delivery Date");
                    // Stamp Days Applied from leave type (e.g. 90) so portal/BC show duration.
                    if leavetype.Days > 0 then
                        rec."Days Applied" := leavetype.Days;
                    //Validate("Start Date");
                    //message(daystoadd + ' ' + Format(rec."Start Date") + '-' + Format("Start Date"));
                    // Validate("Start Date");
                    rec."Return Date" := DetermineLeaveReturnDate(rec."Start Date", leavetype.Days);
                    rec."End Date" := DeterminethisLeaveEndDate(rec."Return Date");
                end;


            end;
        }
        field(53; "maternity?"; Boolean) { }
        field(54; Mourning; Boolean) { }
        field(55; "Mourning Date"; Date) { }
        field(56; "Family Member"; Option)
        {

            OptionMembers = " ",Aunt,Brother,Child,Father,"Father-in-law","Grand-Parents",Mother,"Mother-in-Law",Sister,"Step-Dad","Step-Mom",Inlaw,Uncle;
            trigger OnValidate()
            var
                mourningleave: Record "Mourning Leave Setup";
            begin
                if "Family Member" <> "Family Member"::" " then
                    mourningleave.Reset();
                mourningleave.SetRange(mourningleave."Family Member", rec."Family Member");
                if mourningleave.FindFirst() then begin
                    mourningleave.TestField("No of Days");
                end;

            end;
        }
        field(57; "History"; Integer)
        {
            CalcFormula = count("HR Leave Application" where("Leave Type" = field("Leave Type"), "Employee No." = field("Employee No."), Posted = filter(true)));
            Editable = false;
            FieldClass = FlowField;
        }
        field(58; "Annual"; Boolean) { }
        field(59; "Select Whether Half Day"; Option)
        {
            OptionMembers = ,"Normal","Half Day Morning","Half Day Evening";
            DataClassification = ToBeClassified;
            trigger OnValidate()
            var
                applieddayshalfday: Decimal;
                dayofweek: Integer;
            begin
                applieddayshalfday := 1;


                if "Select Whether Half Day" = "Select Whether Half Day"::"Half Day Morning" then begin
                    TestField(Annual, true);
                    if rec."Start Date" = 0D then
                        Error('Please select start date');
                    dayofweek := Date2DWY("Start Date", 1);
                    if dayofweek < 6 then begin
                        yearend := 365;
                Clear("Reimbursed Days");
                Clear("Allocated Days");
                Clear("Current Leave Balance");
                Clear("Current Total Leave Taken");
                //Check Calendar
                HRLeaveCal.Reset;
                HRLeaveCal.SetRange(Current, true);
                if HRLeaveCal.FindFirst() then begin
                    HRLeaveCal.TestField("Start Date");
                    //More than once calendar exists
                    if HRLeaveCal.Count > 1 then Error(ERR_ACTIVE_LEAVE_CALENDAR, HRLeaveCal.Count);

                    //Total Leave Taken
                    HRLeaveAlloc.Reset;
                    HRLeaveAlloc.SetRange("No.", "Employee No.");
                    HRLeaveAlloc.SetRange("Calendar Code", HRLeaveCal.Code);
                    HRLeaveAlloc.SetRange("Entry Type", HRLeaveAlloc."entry type"::"Negative Adjustment");
                    HRLeaveAlloc.SetRange("Leave Type", "Leave Type");
                    HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."posting type"::Normal);
                    if HRLeaveAlloc.FindSet then begin
                        HRLeaveAlloc.CalcSums("No. Of days");
                        "Current Total Leave Taken" := (HRLeaveAlloc."No. Of days") * -1;
                        Modify;
                    end;

                    //Reimburesed Days
                    HRLeaveAlloc.Reset;
                    HRLeaveAlloc.SetRange("No.", "Employee No.");
                    HRLeaveAlloc.SetRange("Calendar Code", HRLeaveCal.Code);
                    HRLeaveAlloc.SetRange("Leave Type", "Leave Type");
                    HRLeaveAlloc.SetRange("Entry Type", HRLeaveAlloc."entry type"::"Positive Adjustment");
                    HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."posting type"::Reimbursement);
                    if HRLeaveAlloc.FindSet then begin
                        HRLeaveAlloc.CalcSums("No. Of days");
                        "Reimbursed Days" := HRLeaveAlloc."No. Of days";
                        Modify;
                    end;

                    //Allocated Days
                    HRLeaveAlloc.Reset;
                    HRLeaveAlloc.SetRange("No.", "Employee No.");
                    HRLeaveAlloc.SetRange("Calendar Code", HRLeaveCal.Code);
                    HRLeaveAlloc.SetRange("Entry Type", HRLeaveAlloc."entry type"::"Positive Adjustment");
                    HRLeaveAlloc.SetRange("Leave Type", "Leave Type");
                    HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."posting type"::Normal);
                    if HRLeaveAlloc.FindSet then begin
                        HRLeaveAlloc.CalcSums("No. Of days");
                        "Allocated Days" := HRLeaveAlloc."No. Of days";
                        "Current Leave Balance" := ("Allocated Days" + "Reimbursed Days") - "Current Total Leave Taken";
                        Modify;
                    end;
                    end;
                      if "Current Leave Balance"<0.5 then Error('Your leave balance is below 0.5 days');
                        "End Date" := "Start Date";
                        "Return Date" := "Start Date";
                        
                    end else begin
                        yearend := 365;
                Clear("Reimbursed Days");
                Clear("Allocated Days");
                Clear("Current Leave Balance");
                Clear("Current Total Leave Taken");
                //Check Calendar
                HRLeaveCal.Reset;
                HRLeaveCal.SetRange(Current, true);
                if HRLeaveCal.FindFirst() then begin
                    HRLeaveCal.TestField("Start Date");
                    //More than once calendar exists
                    if HRLeaveCal.Count > 1 then Error(ERR_ACTIVE_LEAVE_CALENDAR, HRLeaveCal.Count);

                    //Total Leave Taken
                    HRLeaveAlloc.Reset;
                    HRLeaveAlloc.SetRange("No.", "Employee No.");
                    HRLeaveAlloc.SetRange("Calendar Code", HRLeaveCal.Code);
                    HRLeaveAlloc.SetRange("Entry Type", HRLeaveAlloc."entry type"::"Negative Adjustment");
                    HRLeaveAlloc.SetRange("Leave Type", "Leave Type");
                    HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."posting type"::Normal);
                    if HRLeaveAlloc.FindSet then begin
                        HRLeaveAlloc.CalcSums("No. Of days");
                        "Current Total Leave Taken" := (HRLeaveAlloc."No. Of days") * -1;
                        Modify;
                    end;

                    //Reimburesed Days
                    HRLeaveAlloc.Reset;
                    HRLeaveAlloc.SetRange("No.", "Employee No.");
                    HRLeaveAlloc.SetRange("Calendar Code", HRLeaveCal.Code);
                    HRLeaveAlloc.SetRange("Leave Type", "Leave Type");
                    HRLeaveAlloc.SetRange("Entry Type", HRLeaveAlloc."entry type"::"Positive Adjustment");
                    HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."posting type"::Reimbursement);
                    if HRLeaveAlloc.FindSet then begin
                        HRLeaveAlloc.CalcSums("No. Of days");
                        "Reimbursed Days" := HRLeaveAlloc."No. Of days";
                        Modify;
                    end;

                    //Allocated Days
                    HRLeaveAlloc.Reset;
                    HRLeaveAlloc.SetRange("No.", "Employee No.");
                    HRLeaveAlloc.SetRange("Calendar Code", HRLeaveCal.Code);
                    HRLeaveAlloc.SetRange("Entry Type", HRLeaveAlloc."entry type"::"Positive Adjustment");
                    HRLeaveAlloc.SetRange("Leave Type", "Leave Type");
                    HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."posting type"::Normal);
                    if HRLeaveAlloc.FindSet then begin
                        HRLeaveAlloc.CalcSums("No. Of days");
                        "Allocated Days" := HRLeaveAlloc."No. Of days";
                        "Current Leave Balance" := ("Allocated Days" + "Reimbursed Days") - "Current Total Leave Taken";
                        Modify;
                    end;
                    end;
                      if "Current Leave Balance"<0.5 then Error('Your leave balance is below 0.5 days');
                        "End Date" := "Start Date";
                        "Return Date" := DetermineLeaveReturnDate(rec."Start Date", applieddayshalfday);
                    end;
                end else if "Select Whether Half Day" = "Select Whether Half Day"::"Half Day Evening" then begin
                    TestField(Annual, true);
                    dayofweek := Date2DWY("Start Date", 1);
                    if dayofweek < 6 then begin
                        yearend := 365;
                Clear("Reimbursed Days");
                Clear("Allocated Days");
                Clear("Current Leave Balance");
                Clear("Current Total Leave Taken");
                //Check Calendar
                HRLeaveCal.Reset;
                HRLeaveCal.SetRange(Current, true);
                if HRLeaveCal.FindFirst() then begin
                    HRLeaveCal.TestField("Start Date");
                    //More than once calendar exists
                    if HRLeaveCal.Count > 1 then Error(ERR_ACTIVE_LEAVE_CALENDAR, HRLeaveCal.Count);

                    //Total Leave Taken
                    HRLeaveAlloc.Reset;
                    HRLeaveAlloc.SetRange("No.", "Employee No.");
                    HRLeaveAlloc.SetRange("Calendar Code", HRLeaveCal.Code);
                    HRLeaveAlloc.SetRange("Entry Type", HRLeaveAlloc."entry type"::"Negative Adjustment");
                    HRLeaveAlloc.SetRange("Leave Type", "Leave Type");
                    HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."posting type"::Normal);
                    if HRLeaveAlloc.FindSet then begin
                        HRLeaveAlloc.CalcSums("No. Of days");
                        "Current Total Leave Taken" := (HRLeaveAlloc."No. Of days") * -1;
                        Modify;
                    end;

                    //Reimburesed Days
                    HRLeaveAlloc.Reset;
                    HRLeaveAlloc.SetRange("No.", "Employee No.");
                    HRLeaveAlloc.SetRange("Calendar Code", HRLeaveCal.Code);
                    HRLeaveAlloc.SetRange("Leave Type", "Leave Type");
                    HRLeaveAlloc.SetRange("Entry Type", HRLeaveAlloc."entry type"::"Positive Adjustment");
                    HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."posting type"::Reimbursement);
                    if HRLeaveAlloc.FindSet then begin
                        HRLeaveAlloc.CalcSums("No. Of days");
                        "Reimbursed Days" := HRLeaveAlloc."No. Of days";
                        Modify;
                    end;
                    //Allocated Days
                    HRLeaveAlloc.Reset;
                    HRLeaveAlloc.SetRange("No.", "Employee No.");
                    HRLeaveAlloc.SetRange("Calendar Code", HRLeaveCal.Code);
                    HRLeaveAlloc.SetRange("Entry Type", HRLeaveAlloc."entry type"::"Positive Adjustment");
                    HRLeaveAlloc.SetRange("Leave Type", "Leave Type");
                    HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."posting type"::Normal);
                    if HRLeaveAlloc.FindSet then begin
                        HRLeaveAlloc.CalcSums("No. Of days");
                        "Allocated Days" := HRLeaveAlloc."No. Of days";
                        "Current Leave Balance" := ("Allocated Days" + "Reimbursed Days") - "Current Total Leave Taken";
                        Modify;
                    end;
                    end;
                      if "Current Leave Balance"<0.5 then Error('Your leave balance is below 0.5 days');
                        "End Date" := "Start Date";
                        //"Return Date" := CalcDate('1D', "Start Date");
                        "Return Date" := DetermineLeaveReturnDate(rec."Start Date", applieddayshalfday);
                    end else begin
                        if rec."Branch Code" = '' then begin
                            Error('You cannot apply half day leave on this day');
                        end else if rec."Branch Code" <> '' then begin
                            yearend := 365;
                Clear("Reimbursed Days");
                Clear("Allocated Days");
                Clear("Current Leave Balance");
                Clear("Current Total Leave Taken");
                //Check Calendar
                HRLeaveCal.Reset;
                HRLeaveCal.SetRange(Current, true);
                if HRLeaveCal.FindFirst() then begin
                    HRLeaveCal.TestField("Start Date");
                    //More than once calendar exists
                    if HRLeaveCal.Count > 1 then Error(ERR_ACTIVE_LEAVE_CALENDAR, HRLeaveCal.Count);
                    //Total Leave Taken
                    HRLeaveAlloc.Reset;
                    HRLeaveAlloc.SetRange("No.", "Employee No.");
                    HRLeaveAlloc.SetRange("Calendar Code", HRLeaveCal.Code);
                    HRLeaveAlloc.SetRange("Entry Type", HRLeaveAlloc."entry type"::"Negative Adjustment");
                    HRLeaveAlloc.SetRange("Leave Type", "Leave Type");
                    HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."posting type"::Normal);
                    if HRLeaveAlloc.FindSet then begin
                        HRLeaveAlloc.CalcSums("No. Of days");
                        "Current Total Leave Taken" := (HRLeaveAlloc."No. Of days") * -1;
                        Modify;
                    end;
                    //Reimburesed Days
                    HRLeaveAlloc.Reset;
                    HRLeaveAlloc.SetRange("No.", "Employee No.");
                    HRLeaveAlloc.SetRange("Calendar Code", HRLeaveCal.Code);
                    HRLeaveAlloc.SetRange("Leave Type", "Leave Type");
                    HRLeaveAlloc.SetRange("Entry Type", HRLeaveAlloc."entry type"::"Positive Adjustment");
                    HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."posting type"::Reimbursement);
                    if HRLeaveAlloc.FindSet then begin
                        HRLeaveAlloc.CalcSums("No. Of days");
                        "Reimbursed Days" := HRLeaveAlloc."No. Of days";
                        Modify;
                    end;
                    //Allocated Days
                    HRLeaveAlloc.Reset;
                    HRLeaveAlloc.SetRange("No.", "Employee No.");
                    HRLeaveAlloc.SetRange("Calendar Code", HRLeaveCal.Code);
                    HRLeaveAlloc.SetRange("Entry Type", HRLeaveAlloc."entry type"::"Positive Adjustment");
                    HRLeaveAlloc.SetRange("Leave Type", "Leave Type");
                    HRLeaveAlloc.SetRange("Posting Type", HRLeaveAlloc."posting type"::Normal);
                    if HRLeaveAlloc.FindSet then begin
                        HRLeaveAlloc.CalcSums("No. Of days");
                        "Allocated Days" := HRLeaveAlloc."No. Of days";
                        "Current Leave Balance" := ("Allocated Days" + "Reimbursed Days") - "Current Total Leave Taken";
                        Modify;
                    end;
                    end;
                      if "Current Leave Balance"<0.5 then Error('Your leave balance is below 0.5 days');
                            "End Date" := "Start Date";
                            //"Return Date" := CalcDate('1D', "Start Date");
                            "Return Date" := DetermineLeaveReturnDate(rec."Start Date", applieddayshalfday);
                        end;

                    end;
                end;
            end;
        }
        field(60; unlimited; Boolean)
        {
        }
        field(61; "No of Limited days"; Integer) { }
        field(62; "Branch Code"; Code[20]) { }

        field(64;"leave Name";Text[150]){
            Editable=false;
        }
        field(65; "Carry Forward"; Decimal)
        {
            Editable = false;
            caption = 'Carry Forward';
        }
        field(66;"Carry Forward Balance";Decimal){
            Caption='Carry Forward Balance';
        }

    }

    keys
    {
        key(Key1; "Application Code")
        {
            Clustered = true;
        }
    }

    fieldgroups { }

    trigger OnDelete()
    begin
        //ERROR('Please edit document instead of deleting');
    end;

    trigger OnInsert()
    var
        TheTable: Record "HR Leave Application";
        NoofMonthsWorked: Decimal;
        noofdaysworked: Integer;
        HRCalendar: Record "HR Leave Calendar.";
    begin

        if "Application Code" = '' then begin
            IF "Application Code" = '' THEN BEGIN
                TheTable.RESET;
                IF TheTable.FINDLAST THEN BEGIN
                    //Message(TheTable."Application Code");
                    "Application Code" := INCSTR(TheTable."Application Code")
                END ELSE BEGIN
                    "Application Code" := 'LV00001';
                END;
            END;
            HRCalendar.Reset();
            HRCalendar.SetRange(Current, true);
            if HRCalendar.FindFirst() then
                HRCalendar.TestField("Start Date");
            "Application Date" := Today;

            NoofMonthsWorked := ABS(DATE2DMY("Application Date", 2) - DATE2DMY(HRCalendar."Start Date", 2));

            IF DATE2DMY("Application Date", 3) = DATE2DMY(HRCalendar."Start Date", 3) THEN BEGIN
                NoofMonthsWorked := DATE2DMY("Application Date", 2) - DATE2DMY(HRCalendar."Start Date", 2);
            END;

            IF DATE2DMY("Application Date", 3) <> DATE2DMY(HRCalendar."Start Date", 3) THEN BEGIN
                NoofMonthsWorked := (DATE2DMY("Application Date", 2) + 12) - DATE2DMY(HRCalendar."Start Date", 2);
            END;
        end;
        // Staff Details — portal passes Employee No.; prefer it over SOAP session UserId
        // so gender is validated against the correct employee card, not the service account.
        HREmp.Reset;
        if "Employee No." <> '' then begin
            if not HREmp.Get("Employee No.") then
                Error('Employee No. %1 was not found.', "Employee No.");
        end else begin
            HREmp.SetRange("User ID", UserId);
            if not HREmp.FindFirst() then
                Error('User ID [ %1 ] has not been mapped to any "No."', UserId);
            if HREmp.Count > 1 then
                Error('User ID [ %1 ] is linked to [ %2 ] Staff Nos.', UserId, HREmp.Count);
            "Employee No." := HREmp."No.";
        end;
        if HREmp.Status = HREmp.Status::InActive then Error('Inactive employee cannot apply');
        HREmp.TestField("Responsibility Center");
        HREmp.TestField(Gender);
        Gender := HREmp.Gender;
        if "Leave Type" <> '' then begin
            HRLeaveTypes.Reset();
            HRLeaveTypes.SetRange(HRLeaveTypes.Code, "Leave Type");
            if HRLeaveTypes.FindFirst() then begin
                if HRLeaveTypes.Gender <> HREmp.Gender then begin
                    if HRLeaveTypes.Gender <> HRLeaveTypes.Gender::Both then begin
                        Error('The leave can only be applied by' + Format(HRLeaveTypes.Gender));
                    end;
                end;
            end;
        end;
        "Empoyee Name" := HREmp."Full Name";
        "Branch Code" := HREmp."Global Dimension 3 Code";
        "Supervisor ID" := HREmp."Supervisor User ID";
        "Responsibility Center" := HREmp."Responsibility Center";
    end;

    var
        HREmp: Record "HR-Employee";
        HRLeaveTypes: Record "Leave Types";
        HRLeaveAlloc: Record "HR Leave Allocation";
        noofdaysworked: Integer;
        limiteddays: Integer;
        yearend: Integer;
        NoofMonthsWorked: Integer;
        maternityeditable: Boolean;
        HRLeaveCal: Record "HR Leave Calendar.";
        HRCalendar: Record "HR Leave Calendar.";
        nooflimiteddays: Integer;
        DimVal: Record "Dimension Value";
        ERR_ACTIVE_LEAVE_CALENDAR: label 'There are currently [ %1 ] Active Leave Calendars. Please ensure one calendar is Active';
        LastComputedEndDate: Date;
        LastComputedReturnDate: Date;
        LastReturnAfternoon: Boolean;

    local procedure IsHeadOfficeEmployee(): Boolean
    var
        EmpRec: Record "HR-Employee";
    begin
        if Rec."Branch Code" <> '' then
            exit(false);
        if Rec."Employee No." <> '' then begin
            EmpRec.SetLoadFields("No.", "Global Dimension 3 Code", "Branch Entry No.", "Branch- Name");
            if EmpRec.Get(Rec."Employee No.") then
                if (EmpRec."Global Dimension 3 Code" <> '') or (EmpRec."Branch Entry No." <> 0) or (EmpRec."Branch- Name" <> '') then
                    exit(false);
        end;
        exit(true);
    end;

    local procedure NextWorkingLeaveDate(FromDate: Date; AnchorDate: Date): Date
    var
        Candidate: Date;
        MaxDate: Date;
    begin
        Candidate := FromDate;
        MaxDate := CalcDate('<+60D>', AnchorDate);
        while DetermineIfIsNonWorking(Candidate) do begin
            Candidate := CalcDate('<+1D>', Candidate);
            if Candidate > MaxDate then
                break;
        end;
        exit(Candidate);
    end;

    procedure DetermineLeaveDatesWithSession(var fBeginDate: Date; var fDays: Decimal; var fEndDate: Date; var fReturnDate: Date; var ReturnAfternoon: Boolean)
    var
        LeaveRemaining: Decimal;
        CursorDate: Date;
        DayOfWeek: Integer;
        DayCapacity: Decimal;
        IsHO: Boolean;
        Guard: Integer;
        SpanDays: Integer;
    begin
        fEndDate := 0D;
        fReturnDate := 0D;
        ReturnAfternoon := false;
        LastComputedEndDate := 0D;
        LastComputedReturnDate := 0D;
        LastReturnAfternoon := false;

        if (fBeginDate = 0D) or (fDays <= 0) then
            exit;

        if "Select Whether Half Day" = "Select Whether Half Day"::"Half Day Morning" then begin
            fEndDate := fBeginDate;
            if (Date2DWY(fBeginDate, 1) = 6) and IsHeadOfficeEmployee() then begin
                // Head Office works Saturday morning only (0.5 day, no Saturday afternoon shift).
                // Half Day Morning on Saturday uses the whole shift, so return is the next working day.
                fReturnDate := NextWorkingLeaveDate(CalcDate('<+1D>', fBeginDate), fBeginDate);
                ReturnAfternoon := false;
            end else begin
                fReturnDate := fBeginDate;
                ReturnAfternoon := true;
            end;
            LastComputedEndDate := fEndDate;
            LastComputedReturnDate := fReturnDate;
            LastReturnAfternoon := ReturnAfternoon;
            exit;
        end;

        if "Select Whether Half Day" = "Select Whether Half Day"::"Half Day Evening" then begin
            fEndDate := fBeginDate;
            fReturnDate := NextWorkingLeaveDate(CalcDate('<+1D>', fBeginDate), fBeginDate);
            ReturnAfternoon := false;
            LastComputedEndDate := fEndDate;
            LastComputedReturnDate := fReturnDate;
            LastReturnAfternoon := ReturnAfternoon;
            exit;
        end;

        if DetermineIfIncludesNonWorking("Leave Type") then begin
            SpanDays := Round(fDays, 1, '>');
            if SpanDays < 1 then
                SpanDays := 1;
            fEndDate := fBeginDate + (SpanDays - 1);
            fReturnDate := NextWorkingLeaveDate(CalcDate('<+1D>', fEndDate), fEndDate);
            ReturnAfternoon := false;
            LastComputedEndDate := fEndDate;
            LastComputedReturnDate := fReturnDate;
            LastReturnAfternoon := ReturnAfternoon;
            exit;
        end;

        IsHO := IsHeadOfficeEmployee();
        LeaveRemaining := fDays;
        CursorDate := fBeginDate;
        fEndDate := fBeginDate;
        Guard := 0;

        while (LeaveRemaining > 0) and (Guard < 400) do begin
            Guard += 1;
            if not DetermineIfIsNonWorking(CursorDate) then begin
                DayOfWeek := Date2DWY(CursorDate, 1);
                if (DayOfWeek = 6) and IsHO then
                    DayCapacity := 0.5
                else
                    DayCapacity := 1;

                fEndDate := CursorDate;
                if LeaveRemaining > DayCapacity then begin
                    LeaveRemaining := LeaveRemaining - DayCapacity;
                    CursorDate := CalcDate('<+1D>', CursorDate);
                end else begin
                    // When remaining leave is less than a full working day (e.g. 0.5 day
                    // after a Head Office half-day Saturday), the employee only takes
                    // the morning and returns to office that same afternoon.
                    if (LeaveRemaining < DayCapacity) and (DayCapacity >= 1) then begin
                        fReturnDate := CursorDate;
                        ReturnAfternoon := true;
                    end else begin
                        fReturnDate := NextWorkingLeaveDate(CalcDate('<+1D>', CursorDate), fBeginDate);
                        ReturnAfternoon := false;
                    end;
                    LeaveRemaining := 0;
                end;
            end else
                CursorDate := CalcDate('<+1D>', CursorDate);
        end;

        LastComputedEndDate := fEndDate;
        LastComputedReturnDate := fReturnDate;
        LastReturnAfternoon := ReturnAfternoon;
    end;

    procedure DetermineLeaveReturnDate(var fBeginDate: Date; var fDays: Decimal) fReturnDate: Date
    var
        ComputedEndDate: Date;
        ComputedReturnAfternoon: Boolean;
    begin
        DetermineLeaveDatesWithSession(fBeginDate, fDays, ComputedEndDate, fReturnDate, ComputedReturnAfternoon);
        exit(fReturnDate);
    end;

    local procedure fn_GetCurrCalendar(): Code[20]
    var
        hrLeaveCalendar: Record "HR Leave Calendar.";
    begin
        hrLeaveCalendar.Reset();
        //hrLeaveCalendar.SetRange("Global Dimension 1 Code", "Global Dimension 1 Code");
        hrLeaveCalendar.SetRange(Current, true);
        if hrLeaveCalendar.FindFirst() then
            exit(hrLeaveCalendar.Code)
        else
            Error('There is no Current Active Calender');
    end;

    procedure DetermineIfIncludesNonWorking(var fLeaveCode: Code[30]): Boolean
    begin
        if HRLeaveTypes.Get(fLeaveCode) then begin
            if HRLeaveTypes."Inclusive of Non Working Days" = true then begin
                exit(true)
            end else begin
                exit(false);
            end;
        end;
    end;

    local procedure ValidateOverlappingLeave(
    EmployeeNo: Code[20];
    ApplicationCode: Code[20];
    StartDate: Date;
    EndDate: Date)
var
    LeaveApplication: Record "HR Leave Application";
    LeaveAllocation: Record "HR Leave Allocation";
begin
    //=========================================
    // Check Open / Pending Leave Applications
    //=========================================
    LeaveApplication.Reset();
    LeaveApplication.SetRange("Employee No.", EmployeeNo);
    LeaveApplication.SetFilter("Application Code", '<>%1', ApplicationCode);

    LeaveApplication.SetFilter(
        Status,
        '%1|%2',
        LeaveApplication.Status::Open,
        LeaveApplication.Status::"Pending Approval");

    LeaveApplication.SetFilter("Start Date", '<=%1', EndDate);
    LeaveApplication.SetFilter("End Date", '>=%1', StartDate);

    if LeaveApplication.FindFirst() then
        Error(
            'Leave overlaps with pending application %1 (%2 to %3).',
            LeaveApplication."Application Code",
            LeaveApplication."Start Date",
            LeaveApplication."End Date");

    //=========================================
    // Check Posted Leave
    //=========================================
    LeaveAllocation.Reset();
    LeaveAllocation.SetRange("No.", EmployeeNo);
    LeaveAllocation.SetRange(Posted, true);
    LeaveAllocation.SetRange("Entry Type", LeaveAllocation."Entry Type"::"Negative Adjustment");
    LeaveAllocation.SetRange("Posting Type", LeaveAllocation."Posting Type"::Normal);

    // Ignore the same application if it already exists
    LeaveAllocation.SetFilter("Document No.", '<>%1', ApplicationCode);

    LeaveAllocation.SetFilter("Application Start Date", '<=%1', EndDate);
    LeaveAllocation.SetFilter("Application End Date", '>=%1', StartDate);

    if LeaveAllocation.FindFirst() then
        Error(
            'Leave overlaps with posted leave %1 (%2 to %3).',
            LeaveAllocation."Document No.",
            LeaveAllocation."Application Start Date",
            LeaveAllocation."Application End Date");
end;

    procedure DetermineIfIsNonWorking(var bcDate: Date) Isnonworking: Boolean
    var
        HRLeave_Calendar: Record "HR Leave Calendar Lines";
        HRLeaveCal: Record "HR Leave Calendar.";
        CalendarCode: Code[20];
        DayOfWeek: Integer;
    begin
        DayOfWeek := Date2DWY(bcDate, 1);
        // Hijra Bank: Saturday is a working day for leave applications.
        if DayOfWeek = 6 then
            exit(false);

        // Prefer the active leave calendar so lines from other calendars cannot
        // mark a normal weekday as non-working and derail return-date calc.
        CalendarCode := '';
        HRLeaveCal.Reset();
        HRLeaveCal.SetRange(Current, true);
        if HRLeaveCal.FindFirst() then
            CalendarCode := HRLeaveCal.Code;

        HRLeave_Calendar.Reset;
        if CalendarCode <> '' then
            HRLeave_Calendar.SetRange(Code, CalendarCode);
        HRLeave_Calendar.SetRange(HRLeave_Calendar.Date, bcDate);
        if HRLeave_Calendar.FindFirst() then begin
            if HRLeave_Calendar."Non Working" = true then
                exit(true)
            else
                exit(false);
        end;

        // No calendar line: only Sunday is non-working by default.
        if DayOfWeek = 7 then
            exit(true);
        exit(false);
    end;


    procedure DeterminethisLeaveEndDate(var fDate: Date) fEndDate: Date
    var
        ReturnDateLoop: Boolean;
    begin
        if (LastComputedEndDate <> 0D) and (fDate = LastComputedReturnDate) then
            fEndDate := LastComputedEndDate
        else begin
            ReturnDateLoop := true;
            fEndDate := fDate;
            if fEndDate <> 0D then begin
                if "Select Whether Half Day" <> "Select Whether Half Day"::"Half Day Morning" then
                    fEndDate := CalcDate('-1D', fEndDate);
                while (ReturnDateLoop) do begin
                    if DetermineIfIsNonWorking(fEndDate) then
                        fEndDate := CalcDate('-1D', fEndDate)
                    else
                        ReturnDateLoop := false;
                end
            end;
        end;
        if (Rec."Application Code" <> '') and
           (fDate <> 0D) and
           (fEndDate <> 0D) then
            ValidateOverlappingLeave(
                Rec."Employee No.",
                Rec."Application Code",
                Rec."Start Date",
                fEndDate);

        exit(fEndDate);
    end;

    local procedure CreateLeaveAllocationEntry(
    CurrCalendar: Record "HR Leave Calendar.";
    Employee: Record "HR-Employee";
    PostingType: Option Normal,Reimbursement,"Carry Forward";
    Days: Decimal)
begin
    if LeaveAllocationExistsForDocument("Application Code", Employee."No.", "Leave Type", CurrCalendar.Code, PostingType) then
        exit;

    HRLeaveAlloc.Init();
    HRLeaveAlloc."Entry No." := NextFreeLeaveAllocationEntryNo(Employee."No.", "Leave Type", CurrCalendar.Code);

    HRLeaveAlloc."Calendar Code" := CurrCalendar.Code;
    HRLeaveAlloc."No." := Employee."No.";
    HRLeaveAlloc."Staff Name" := Employee."Full Name";

    HRLeaveAlloc."Posting Date" := Today;

    HRLeaveAlloc."Entry Type" :=
        HRLeaveAlloc."Entry Type"::"Negative Adjustment";

    HRLeaveAlloc."Posting Type" := PostingType;

    HRLeaveAlloc."No. Of days" := -Days;

    HRLeaveAlloc."Leave Type" := "Leave Type";

    HRLeaveAlloc."Posting Description" :=
        Format(HRLeaveAlloc."Entry Type") + ' Allocation - ' + Format(Today);

    HRLeaveAlloc."Posted By" := UserId;
    HRLeaveAlloc.Posted := true;

    HRLeaveAlloc."Calendar Start Date" := CurrCalendar."Start Date";
    HRLeaveAlloc."Calendar End Date" := CurrCalendar."End Date";

    HRLeaveAlloc."Document No." := "Application Code";
    HRLeaveAlloc."Posting Source" :=
        HRLeaveAlloc."Posting Source"::Document;

    HRLeaveAlloc."Application Start Date" := "Start Date";
    HRLeaveAlloc."Application End Date" := "End Date";
    HRLeaveAlloc."Application Return Date" := "Return Date";

    HRLeaveAlloc.Insert();
end;
local procedure GetCarryForwardBalance(EmployeeNo: Code[50]; LeaveType: Code[50]): Decimal
var
    LeaveAlloc: Record "HR Leave Allocation";
begin
    LeaveAlloc.Reset();
    LeaveAlloc.SetRange("No.", EmployeeNo);
    LeaveAlloc.SetRange("Leave Type", LeaveType);
    LeaveAlloc.SetRange("Posting Type", LeaveAlloc."Posting Type"::"Carry Forward");

    if LeaveAlloc.FindSet() then begin
        LeaveAlloc.CalcSums("No. Of days");
        exit(LeaveAlloc."No. Of days");
    end;

    exit(0);
end;

    procedure fn_PostLeaveApplication(LeaveDocNo: Code[50])
    var
        HRLeaveAppToPost: Record "HR Leave Application";
        CurrCalender: Record "HR Leave Calendar.";
    begin

        //Get Leave Details
        HRLeaveAppToPost.Reset;
        HRLeaveAppToPost.SetRange("Application Code", LeaveDocNo);
        if HRLeaveAppToPost.FindSet(true, false) then begin

            if HRLeaveAppToPost.Status = HRLeaveAppToPost.Status::Posted then Error('Document no [ %1 ] has already been posted');
            //Staff Details
            HREmp.Reset;
            HREmp.Get(HRLeaveAppToPost."Employee No.");

            //Post Leave
            HRLeaveAlloc.Reset;
            HRLeaveAlloc."Entry No." := fn_LastLineNo;

            CurrCalender.Reset;
            CurrCalender.SetRange(Current, true);
            if CurrCalender.FindFirst() then begin
                if CurrCalender.Count > 1 then Error('No active calendar exists', CurrCalender.Count);
                HRLeaveAlloc."Calendar Code" := CurrCalender.Code;
            end;
            HRLeaveAlloc."No." := HREmp."No.";
            HRLeaveAlloc."Staff Name" := HREmp."Full Name";

            HRLeaveAlloc."Posting Date" := Today;

            HRLeaveAlloc."Entry Type" := HRLeaveAlloc."entry type"::"Negative Adjustment";
            HRLeaveAlloc."Posting Type" := HRLeaveAlloc."posting type"::Normal;

            if rec."Select Whether Half Day" = rec."Select Whether Half Day"::Normal then begin
                            HRLeaveAlloc."No. Of days" := ("Days Applied") * -1;
                        end else begin
                            HRLeaveAlloc."No. Of days" := 0.5 * -1;

                        end;
            HRLeaveAlloc."Leave Type" := HRLeaveAppToPost."Leave Type";

            HRLeaveAlloc."Posting Description" := Format(HRLeaveAlloc."Entry Type") + ' Allocation - ' + Format(Today);
            HRLeaveAlloc."Posted By" := UserId;

            HRLeaveAlloc.Posted := true;

            HRLeaveAlloc."Calendar Start Date" := 20200101D;
            HRLeaveAlloc."Calendar End Date" := 20200101D;
            HRLeaveAlloc."Document No." := HRLeaveAppToPost."Application Code";
            HRLeaveAlloc."Posting Source" := HRLeaveAlloc."posting source"::Document;

            //Application Date
            HRLeaveAlloc."Application Start Date" := HRLeaveAppToPost."Start Date";
            HRLeaveAlloc."Application End Date" := HRLeaveAppToPost."End Date";
            HRLeaveAlloc."Application Return Date" := HRLeaveAppToPost."Return Date";

            HRLeaveAlloc.Insert;
            //Now change status of document to posted
            HRLeaveAppToPost.Status := HRLeaveAppToPost.Status::Posted;
            HRLeaveAppToPost.Posted := true;
            HRLeaveAppToPost."Posted By" := userid;
            HRLeaveAppToPost."Date Posted" := today;
            HRLeaveAppToPost."Time Posted" := time;
            HRLeaveAppToPost.Modify;
        end;
    end;


    procedure fn_Reverse_PostedLeaveApplication(LeaveDocNo: Code[50])
    var
        HRLeaveAppToPost: Record "HR Leave Application";
    begin

        //Get Leave Details
        HRLeaveAppToPost.Reset;
        if HRLeaveAppToPost.Get(LeaveDocNo) then begin

            if HRLeaveAppToPost.Status = HRLeaveAppToPost.Status::Posted then Error('Document no [ %1 ] has already been posted');
            //Staff Details
            HREmp.Reset;
            HREmp.Get(HRLeaveAppToPost."Employee No.");

            //Post Leave
            HRLeaveAlloc.Reset;
            HRLeaveAlloc."Entry No." := fn_LastLineNo;
            HRLeaveAlloc."Calendar Code" := 'CAL-00001';

            HRLeaveAlloc."No." := HREmp."No.";
            HRLeaveAlloc."Staff Name" := HREmp."Full Name";

            HRLeaveAlloc."Posting Date" := Today;

            HRLeaveAlloc."Entry Type" := HRLeaveAlloc."entry type"::"Positive Adjustment";
            HRLeaveAlloc."Posting Type" := HRLeaveAlloc."posting type"::Normal;

            HRLeaveAlloc."No. Of days" := (HRLeaveAppToPost."Days Applied");
            HRLeaveAlloc."Leave Type" := HRLeaveAppToPost."Leave Type";

            HRLeaveAlloc."Posting Description" := Format(HRLeaveAlloc."Entry Type") + ' Reversal - ' + Format(Today);
            HRLeaveAlloc."Posted By" := UserId;

            HRLeaveAlloc.Posted := true;

            HRLeaveAlloc."Calendar Start Date" := 20200101D;
            HRLeaveAlloc."Calendar End Date" := 20200101D;
            HRLeaveAlloc."Document No." := HRLeaveAppToPost."Application Code";
            HRLeaveAlloc."Posting Source" := HRLeaveAlloc."posting source"::Document;

            //Application Date
            HRLeaveAlloc."Application Start Date" := HRLeaveAppToPost."Start Date";
            HRLeaveAlloc."Application End Date" := HRLeaveAppToPost."End Date";
            HRLeaveAlloc."Application Return Date" := HRLeaveAppToPost."Return Date";

            HRLeaveAlloc.Insert;
            //Now change status of document to posted
            HRLeaveAppToPost.Reversed := true;
            HRLeaveAppToPost."Reversed By" := userid;
            HRLeaveAppToPost."Reversed Date" := today;
            HRLeaveAppToPost.Modify;
        end;
    end;

    local procedure PortalLeaveSendInProgress(): Boolean
    var
        Token: Text;
    begin
        if not IsolatedStorage.Get('HIJRA-SSP-LEAVE-SEND', DataScope::Module, Token) then
            exit(false);
        exit(Token = "Application Code");
    end;

    local procedure LeaveAllocationExistsForDocument(ApplicationCode: Code[20]; EmployeeNo: Code[20]; LeaveType: Code[30]; CalendarCode: Code[20]; PostingType: Option Normal,Reimbursement,"Carry Forward"): Boolean
    var
        Existing: Record "HR Leave Allocation";
    begin
        Existing.Reset();
        Existing.SetRange("Document No.", ApplicationCode);
        Existing.SetRange("No.", EmployeeNo);
        Existing.SetRange("Leave Type", LeaveType);
        Existing.SetRange("Calendar Code", CalendarCode);
        Existing.SetRange("Posting Type", PostingType);
        exit(not Existing.IsEmpty());
    end;

    local procedure NextFreeLeaveAllocationEntryNo(EmployeeNo: Code[20]; LeaveType: Code[30]; CalendarCode: Code[20]): Integer
    var
        Alloc: Record "HR Leave Allocation";
        Candidate: Integer;
        Guard: Integer;
    begin
        // One index read for the next number, then a few key lookups.
        // Do not scan or lock the whole allocation table.
        Alloc.Reset();
        if Alloc.FindLast() then
            Candidate := Alloc."Entry No." + 1
        else
            Candidate := 1;
        if Candidate < 1 then
            Candidate := 1;

        for Guard := 1 to 20 do begin
            Alloc.Reset();
            Alloc.SetRange("Entry No.", Candidate);
            Alloc.SetRange("No.", EmployeeNo);
            Alloc.SetRange("Leave Type", LeaveType);
            Alloc.SetRange("Calendar Code", CalendarCode);
            if Alloc.IsEmpty() then
                exit(Candidate);
            Candidate += 1;
        end;
        exit(Candidate);
    end;

    local procedure fn_LastLineNo(): Integer
    var
        Alloc: Record "HR Leave Allocation";
    begin
        Alloc.Reset();
        if Alloc.FindLast() then
            exit(Alloc."Entry No." + 1);
        exit(1);
    end;
}
