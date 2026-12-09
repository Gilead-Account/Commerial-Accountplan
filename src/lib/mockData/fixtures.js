// Canned VOD responses used when running outside Veeva.
//
// Each record is shaped exactly like the real Veeva response would be:
// every field is `{ value: <thing> }`. This is what `unwrap()` in query.js
// expects.
//
// The PLAN_ID is the Id used as the "current object" — any other table
// is filtered to records pointing at it.

export const PLAN_ID = 'a0X8C00000Mock1AAB';
export const PENDING_APPROVAL_PLAN_ID = 'a0X8C00000Mock2AAC';
const ACCOUNT_ID = '0018C00000MAccount';

const wrap = (obj) => {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    out[k] = { value: v };
  }
  return out;
};

// Local preview examples only; CRM owns the production catalog and due dates.
const previewChecklist = [
  ['Send national broadcast invitation to P1 / P2 (Gold / Silver)', 'CTAM', '2027-01-19'],
  ['Send “Ready to Go” Email following Site Authorization', 'Community Clinics: MAx RAD; Hospital: MAx KAD', '2027-01-15'],
  ['Confirm Exception Availability (add exception process in MM profile section)', 'Community Clinics: MAx RAD; Hospital: MAx KAD', '2027-02-15'],
  ['Deliver Value Proposition (Verbal Presentation)', 'Community Clinics: MAx RAD; Hospital: MAx KAD', '2027-02-03'],
  ['Validate Formulary Inclusion', 'Community Clinics: MAx RAD; Hospital: MAx KAD', '2027-05-04'],
  ['Validate Confirmed EMR Order Set Inclusion', 'MAx KAD/RAD', '2027-05-04'],
  ['Identify 1st Patient', 'CTAM', '2027-02-03'],
  ['Post Launch 1st POD call', 'CTAM', '2027-01-11'],
  ['Account Awareness of Kite Konnect Offerings', 'Case Manager', '2027-02-03'],
  ['Determine expected timeframe for first Anito-cel administration in the first 30, 60, 90 days after approval', 'MSL', '2027-01-08'],
  ['Assess site confidence in clinical and AE management after activation', 'MSL', '2027-01-12'],
  ['Additional education provided post-activation', 'MSL', '2027-01-15'],
  ['Confirm site review of PI and address additional questions', 'MSL', '2027-01-19'],
  ['Offer First Patient Experience', 'MSL', null],
].map(([description, accountable, dueDate], index) => wrap({
  Id: `aPL00000000${String(index + 1).padStart(4, '0')}`,
  KPH_Account__c: ACCOUNT_ID,
  KPH_Checklist_Function__c: index < 9 ? 'Commercial/Market Access' : 'Medical',
  KPH_Checklist_Item__c: description,
  KPH_Accountable__c: accountable,
  KPH_Due_Date__c: dueDate,
  KPH_Status__c: index === 0 || index === 3 ? 'Completed' : 'Not Started',
  KPH_Comments__c: index === 0 ? 'Invitation shared with the account team.' : '',
}));

export const fixtures = {
  KPH_Post_Launch_Checklist_Item__c: previewChecklist,
  Call2_vod__c: [],
  Account_Plan_vod__c: [
    wrap({
      Id: PLAN_ID,
      Name: 'FY26 - Mock Cancer Center Plan',
      OwnerId: '0058C00000MockUser2',
      'Owner.Name': 'Priya Kumar',
      'Owner.FirstName': 'Priya',
      'Owner.LastName': 'Kumar',
      CreatedDate: '2025-09-01T00:00:00Z',
      LastModifiedById: '0058C00000MockUser3',
      'LastModifiedBy.Name': 'James Chen',
      LastModifiedDate: '2026-04-22T12:34:56Z',
      LastActivityDate: '2026-05-10',
      Account_vod__c: ACCOUNT_ID,
      'Account_vod__r.Name': 'Mock Cancer Center',
      'Account_vod__r.Hospital_Type__c': 'Authorized Treatment Center',
      'Account_vod__r.Customer_Master_Status_vod__c': 'Valid_vod',
      KPH_ATC_EID__c: '998877',
      Description_vod__c: '',
      KPH_ATC_Strategic_Opportunities__c:
        'Lift DLBCL share in OP setting, deepen referral coverage in northern catchment, secure FY26 P&T re-review for both indications.',
      KPH_Last_POD_Meeting__c: '2026-05-08',
      KPH_Dry_Run_Date__c: '2026-11-16',
      KPH_Last_MPD_Review_Date__c: '2026-04-15',
      KPH_Last_Refresh_Date__c:'2026-07-10',
      KPH_Territory_Description__c: 'US - North Region 4',
      KPH_Territory__c: 'NR4',
      KPH_Plan_status__c: 'Moved Forward',
      KPH_Approval_Status__c: 'Draft',
      KPH_Approval_Step__c: null,
      KPH_Comments__c: 'Plan updates are still in progress.',
      KPH_Manager_s_Email__c: 'manager@kitepharma.com',
      KPH_Is_Submitted__c: false,
      KPH_Submitted_Dates__c: null,
      KPH_Approval_Due_Date__c: null,
      KPH_Last_Account_Insight_Update__c: '2026-04-18',
      KPH_Last_Critical_Acitivity_Update__c: '2026-04-20',
      KPH_LAST_BARRIER_TACTICAL_ACTION_UPDATE__c: '2026-04-21',
      KPH_Last_Internal_POD_Meeting_Update__c: '2026-04-22',
      KPH_ATC_Certified_Date__c: '2022-06-24',
      KPH_Improved_cycle_time_performance__c: -30,
      KPH_Customer_Engagement_DLBCL_POA__c:
        'Quarterly OP infusion capacity reviews with lymphoma lead + KAD. Pull-through Yescarta data at three regional dinners.',
      KPH_Medical_Affairs_DLBCL_POA__c:
        'MSL to socialize Phase 3 follow-up with bispecific lead; align on sequencing language for upcoming tumor board.',
      KPH_Market_Access_DLBCL_POA__c:
        'P&T re-review packet for DLBCL set for Q3; align payer mix story with finance.',
    }),
    wrap({
      Id: PENDING_APPROVAL_PLAN_ID,
      Name: 'ACT Plan 009',
      OwnerId: '0058C00000MockUser2',
      'Owner.Name': 'Priya Kumar',
      'Owner.FirstName': 'Priya',
      'Owner.LastName': 'Kumar',
      CreatedDate: '2026-01-15T00:00:00Z',
      LastModifiedById: '0058C00000MockUser4',
      'LastModifiedBy.Name': 'Maria Lopez',
      LastModifiedDate: '2026-05-04T16:20:00Z',
      Account_vod__c: ACCOUNT_ID,
      'Account_vod__r.Hospital_Type__c': 'Authorized Treatment Center',
      'Account_vod__r.Customer_Master_Status_vod__c': 'Valid_vod',
      KPH_ATC_EID__c: '998877',
      KPH_Territory_Description__c: 'US - North Region 4',
      KPH_Territory__c: 'NR4',
      KPH_ATC_Certified_Date__c: '2018-02-20',
      KPH_Last_MPD_Review_Date__c: '2026-05-12',
      KPH_Last_Refresh_Date__c:'2026-05-06',
      KPH_Submitted_Dates__c: '2026-08-04',
      KPH_Plan_status__c: 'Potential ATC',
      KPH_Improved_cycle_time_performance__c: null,
      KPH_Approval_Status__c: 'Submitted for Approval',
      KPH_Approval_Step__c: null,
      KPH_Comments__c: 'Ready for MPD review following the latest account updates.',
      KPH_Approval_Due_Date__c: '2026-08-12',
      KPH_Last_Account_Insight_Update__c: '2026-07-29',
      KPH_Last_Critical_Acitivity_Update__c: '2026-07-30',
      KPH_LAST_BARRIER_TACTICAL_ACTION_UPDATE__c: '2026-07-31',
      KPH_Last_Internal_POD_Meeting_Update__c: '2026-08-01',
      KPH_Manager_s_Email__c: 'manager@kitepharma.com.invalid',
      KPH_Is_Submitted__c: true,
    }),
    wrap({
      Id: 'a0X8C00000Mock3AAD',
      Name: 'FOX CHASE TEMPLE UNIVERSITY HOSPITAL BONE MARROW TRANSPLANT PROGRAM',
      OwnerId: '0058C00000MockUser2',
      'Owner.Name': 'Priya Kumar',
      'Owner.FirstName': 'Priya',
      'Owner.LastName': 'Kumar',
      CreatedDate: '2026-02-10T00:00:00Z',
      LastModifiedById: '0058C00000MockUser3',
      'LastModifiedBy.Name': 'James Chen',
      LastModifiedDate: '2026-05-18T10:15:00Z',
      Account_vod__c: ACCOUNT_ID,
      'Account_vod__r.Hospital_Type__c': 'Authorized Treatment Center',
      'Account_vod__r.Customer_Master_Status_vod__c': 'Valid_vod',
      KPH_ATC_EID__c: '998877',
      KPH_Territory_Description__c: 'US - North Region 4',
      KPH_Territory__c: 'NR4',
      KPH_ATC_Certified_Date__c: '2018-06-13',
      KPH_Last_MPD_Review_Date__c: '2026-06-24',
      KPH_Last_Refresh_Date__c:'2026-04-26',
      KPH_Submitted_Dates__c: null,
      KPH_Plan_status__c: null,
      KPH_Improved_cycle_time_performance__c: null,
      KPH_Approval_Status__c: 'Submitted for Approval',
      KPH_Approval_Step__c: null,
      KPH_Comments__c: 'Awaiting another manager review.',
      KPH_Approval_Due_Date__c: '2026-08-14',
      KPH_Last_Account_Insight_Update__c: '2026-08-01',
      KPH_Last_Critical_Acitivity_Update__c: '2026-08-02',
      KPH_LAST_BARRIER_TACTICAL_ACTION_UPDATE__c: '2026-08-02',
      KPH_Last_Internal_POD_Meeting_Update__c: '2026-08-03',
      KPH_Manager_s_Email__c: 'another.manager@kitepharma.com',
      KPH_Is_Submitted__c: true,
    }),
    
wrap({
  Id: 'a0X8C00000PotATC001',
  Name: 'CENTER FOR CELL AND GENE THERAPY AP',
  OwnerId: '0058C00000MockUser2',
  'Account_vod__r.KPH_Potential_ATC__c': true,
  'Account_vod__r.Customer_Master_Status_vod__c': 'Valid_vod',
  KPH_ATC_EID__c: '40267120',
  KPH_Plan_status__c: 'Active',
  KPH_Account_Phase__c: 'Onboarding',
  KPH_Role__c:'KAD',
  KPH_Territory_Description__c: 'US - North Region 4',
  KPH_CTAM_Territory_Description__c: 'US - South Region 4',
  KPH_Dry_Run_Date__c: '2026-11-16',
  KPH_Comments__c: null,
  KPH_Last_Account_Insight_Update__c: '2026-04-20',
  KPH_Last_Critical_Acitivity_Update__c: '2026-04-20',
  KPH_LAST_BARRIER_TACTICAL_ACTION_UPDATE__c: '2026-04-21',
  KPH_Last_Refresh_Date__c:'2026-04-21',
}),
wrap({
  Id: 'a0X8C00000PotATC002',
  Name: 'IRONWOOD CANCER AND RESEARCH CENTER PHOENIX AP',
  OwnerId: '0058C00000MockUser2',
  'Account_vod__r.KPH_Potential_ATC__c': true,
  'Account_vod__r.Customer_Master_Status_vod__c': 'Valid_vod',
  KPH_ATC_EID__c: '40267121',
  KPH_Plan_status__c: 'Inactive',
  KPH_Account_Phase__c: 'Target / Interest',
   KPH_Role__c:'RAD',
  KPH_Territory_Description__c: 'US - North Region 4',
  KPH_CTAM_Territory_Description__c: 'US - South Region 4',
  KPH_Dry_Run_Date__c: '2026-12-01',
  KPH_Comments__c: null,
  KPH_Last_Account_Insight_Update__c: '2026-04-26',
  KPH_Last_Critical_Acitivity_Update__c: '2026-04-26',
  KPH_LAST_BARRIER_TACTICAL_ACTION_UPDATE__c: '2026-04-26',
  KPH_Last_Refresh_Date__c:'2026-04-26',
}),

wrap({
  Id: 'a0X8C00000PotATC003',
  Name: 'NEWLAND MEDICAL ASSOCIATES PC AP',
  OwnerId: '0058C00000MockUser2',
  'Account_vod__r.KPH_Potential_ATC__c': true,
  'Account_vod__r.Customer_Master_Status_vod__c': 'Valid_vod',
  KPH_ATC_EID__c: '40246898',
  KPH_Plan_status__c: 'Active',
  KPH_Account_Phase__c: 'Evaluating',
  KPH_Territory_Description__c: 'US - North Region 4',
  KPH_CTAM_Territory_Description__c: 'US - South Region 4',
  KPH_Role__c:'KAD',
  KPH_Dry_Run_Date__c: '2026-11-16',
  KPH_Comments__c: null,
  KPH_Last_Account_Insight_Update__c: '2026-05-12',
  KPH_Last_Critical_Acitivity_Update__c: '2026-05-12',
  KPH_LAST_BARRIER_TACTICAL_ACTION_UPDATE__c: '2026-05-12',
  KPH_Last_Refresh_Date__c:'2026-05-12',
}),

  ],

  ProcessInstance: [
    wrap({
      Id: '04g8C00000MockPi1',
      TargetObjectId: PLAN_ID,
      Status: 'Pending',
      CreatedDate: '2026-05-30T18:22:00Z',
    }),
  ],

  ProcessInstanceStep: [],

  KPH_Account_Plan_Approval_History__c: [
    wrap({
      Id: 'a6H8C00000MockAh1',
      Name: 'Morgan Lee',
      KPH_Account_Plan__c: PENDING_APPROVAL_PLAN_ID,
      KPH_Comments__c: 'Initial submission is ready for manager review.',
      CreatedDate: '2026-07-14T13:40:00Z',
      KPH_Assigned_To__c: '0058C00000MockMgr1',
      'KPH_Assigned_To__r.Name': 'Morgan Lee',
      KPH_Actual_Approver__c: '0058C00000MockMgr1',
      'KPH_Actual_Approver__r.Name': 'Morgan Lee',
      KPH_Status__c: 'Started',
    }),
    wrap({
      Id: 'a6H8C00000MockAh2',
      Name: 'Morgan Lee',
      KPH_Account_Plan__c: PENDING_APPROVAL_PLAN_ID,
      KPH_Comments__c: 'Please add the latest barrier mitigation detail before resubmitting.',
      CreatedDate: '2026-07-16T09:05:00Z',
      KPH_Assigned_To__c: '0058C00000MockUser2',
      'KPH_Assigned_To__r.Name': 'Priya Kumar',
      KPH_Actual_Approver__c: '0058C00000MockMgr1',
      'KPH_Actual_Approver__r.Name': 'Morgan Lee',
      KPH_Status__c: 'Rejected',
    }),
    wrap({
      Id: 'a6H8C00000MockAh3',
      Name: 'Jordan Patel',
      KPH_Account_Plan__c: PENDING_APPROVAL_PLAN_ID,
      KPH_Comments__c: 'Reassigned for regional manager coverage.',
      CreatedDate: '2026-07-18T15:10:00Z',
      KPH_Assigned_To__c: '0058C00000MockMgr2',
      'KPH_Assigned_To__r.Name': 'Jordan Patel',
      KPH_Actual_Approver__c: '0058C00000MockMgr1',
      'KPH_Actual_Approver__r.Name': 'Morgan Lee',
      KPH_Status__c: 'Reassign',
    }),
    wrap({
      Id: 'a6H8C00000MockAh4',
      Name: 'Morgan Lee',
      KPH_Account_Plan__c: PENDING_APPROVAL_PLAN_ID,
      KPH_Comments__c: 'Account plan is ready for MPD review.',
      CreatedDate: '2026-08-04T10:30:00Z',
      KPH_Assigned_To__c: '0058C00000MockMgr1',
      'KPH_Assigned_To__r.Name': 'Morgan Lee',
      KPH_Actual_Approver__c: '0058C00000MockMgr1',
      'KPH_Actual_Approver__r.Name': 'Morgan Lee',
      KPH_Status__c: 'Pending',
    }),
  ],

  RecordType: [
    wrap({
      Id: '012000000000001AAA',
      Name: 'Reassigned',
    }),
  ],

  KPH_Strategy__c: [
    wrap({
      Id: 'a2S8C00000MockSt1',
      Name: 'STR-0001',
      KPH_Account_Plan__c: PLAN_ID,
      KPH_Strategy__c: 'Grow Class | Shift Patients Earlier to CAR-T',
      KPH_Strategy_Rank__c: '1',
    }),
    wrap({
      Id: 'a2S8C00000MockSt2',
      Name: 'STR-0002',
      KPH_Account_Plan__c: PLAN_ID,
      KPH_Strategy__c: 'Grow Class | Expand Referral Networks',
      KPH_Strategy_Rank__c: '2',
    }),
    wrap({
      Id: 'a2S8C00000MockSt3',
      Name: 'STR-0003',
      KPH_Account_Plan__c: PLAN_ID,
      KPH_Strategy__c: 'Grow Class | Improve Patient Identification',
      KPH_Strategy_Rank__c: '3',
    }),
    wrap({
      Id: 'a2S8C00000MockSt4',
      Name: 'STR-0004',
      KPH_Account_Plan__c: PLAN_ID,
      KPH_Strategy__c: 'Win Brand | Establish YESCARTA as Preferred Choice',
      KPH_Strategy_Rank__c: '4',
    }),
    wrap({
      Id: 'a2S8C00000MockSt5',
      Name: 'STR-0005',
      KPH_Account_Plan__c: PLAN_ID,
      KPH_Strategy__c: 'Win Brand | Build Confidence in Safety/ AE',
      KPH_Strategy_Rank__c: '5',
    }),
    wrap({
      Id: 'a2S8C00000MockSt6',
      Name: 'STR-0006',
      KPH_Account_Plan__c: PLAN_ID,
      KPH_Strategy__c: 'Win Brand | Scale Outpatient Treatment Adoption',
      KPH_Strategy_Rank__c: '6',
    }),
  ],

  Account: [
    wrap({
      Id: ACCOUNT_ID,
      Name: 'Mock Cancer Center',
      // EID values in CRM are stored as plain identifiers — the "EID"
      // label is added by the UI, not the data.
      EID_GILD__c: '998877',
      Kite_ATC_Cohort__c: 'Cohort 4',
      Kite_ATC_Segment__c: 'Inpatient and Outpatient',
      Kite_KLT_Sprint_Account__c: true,
      Kite_KAD_Target_List__c: true,
      Kite_Referral_Strategy_Target__c: false,
      KPH_MM_ATC_Priority__c: 'Gold',
      Territory_vod__c: 'US - North Region 4',
      RecordTypeId: '01241000000cF0GAAU',
      IsPersonAccount: false,
      Account_Identifier_vod__c: '998877',
      Account_Type__c: 'Hospital',
      MM_Certification_Date__c: '2027-01-04', // Local preview only; production reads the Account field.
      KPH_1st_MM_APH_Date__c: '2027-02-10', // Manually maintained on Account in CRM.
      KPH_Account_KPI__c: 20, // Local preview only; production reads the Account field.
      KPH_Interaction_KPI__c: 12,
      KPH_Trifecta_Call_KPI__c: 7,
      KPH_Trifecta_HCP_KPI__c: 20,
    }),
    wrap({
      Id: '0018C00000MSite1AA',
      Name: 'Northern Oncology Associates',
      EID_GILD__c: 'NOA-001',
      Territory_vod__c: 'US - North Region 4',
      RecordTypeId: '01241000000cF0GAAU',
      IsPersonAccount: false,
      Account_Identifier_vod__c: 'NOA-001',
      Account_Type__c: 'HCO',
    }),
    wrap({
      Id: '0018C00000MSite2AA',
      Name: 'Riverside Hematology Clinic',
      EID_GILD__c: 'RHC-002',
      Territory_vod__c: 'US - North Region 4',
      RecordTypeId: '01241000000cF0GAAU',
      IsPersonAccount: false,
      Account_Identifier_vod__c: 'RHC-002',
      Account_Type__c: 'HCO',
    }),
    wrap({
      Id: '0018C00000MSite3AA',
      Name: 'Lakeside Cancer Partners',
      EID_GILD__c: 'LCP-003',
      Territory_vod__c: 'US - North Region 4',
      RecordTypeId: '01241000000cF0GAAU',
      IsPersonAccount: false,
      Account_Identifier_vod__c: 'LCP-003',
      Account_Type__c: 'Academic Affiliate',
    }),
    wrap({
      Id: '0018C00000MockNet2',
      Name: 'Northern Regional Network',
      EID_GILD__c: 'NRN-004',
      Territory_vod__c: 'US - North Region 4',
      RecordTypeId: '01241000000cF0GAAU',
      IsPersonAccount: false,
      Account_Identifier_vod__c: 'NRN-004',
      Account_Type__c: 'Healthcare Network',
    }),
    wrap({
      Id: '0038C00000MockHcp1',
      Name: 'Elena Martin',
      EID_GILD__c: '118822',
      Territory_vod__c: 'US - North Region 4',
      RecordTypeId: '01241000000PersonA',
      IsPersonAccount: true,
      Account_Identifier_vod__c: '118822',
      Account_Type__c: 'HCP',
    }),
    wrap({
      Id: '0038C00000MockHcp2',
      Name: 'Marcus Lin',
      EID_GILD__c: '118899',
      Territory_vod__c: 'US - North Region 4',
      RecordTypeId: '01241000000PersonA',
      IsPersonAccount: true,
      Account_Identifier_vod__c: '118899',
      Account_Type__c: 'HCP',
    }),
    wrap({
      Id: '0038C00000MockHcp3',
      Name: 'Sofia Patel',
      EID_GILD__c: '118901',
      Territory_vod__c: 'US - North Region 4',
      RecordTypeId: '01241000000PersonA',
      IsPersonAccount: true,
      Account_Identifier_vod__c: '118901',
      Account_Type__c: 'HCP',
    }),
  ],

  User: [
    wrap({
      Id: '0058C00000MockUser1',
      Name: 'Harshil Gupta',
    }),
    wrap({
      Id: '0058C00000MockUser2',
      Name: 'Priya Kumar',
    }),
    wrap({
      Id: '0058C00000MockUser3',
      Name: 'James Chen',
    }),
    wrap({
      Id: '0058C00000MockUser4',
      Name: 'Maria Lopez',
    }),
    wrap({
      Id: '0058C00000MockUser5',
      Name: 'Noah Williams',
    }),
    wrap({
      Id: '0058C00000MockUser6',
      Name: 'Ava Johnson',
    }),
    wrap({
      Id: '0058C00000MockUser7',
      Name: 'Ethan Brown',
    }),
    wrap({
      Id: '0058C00000MockMgr1',
      Name: 'Morgan Lee',
    }),
    wrap({
      Id: '0058C00000MockMgr2',
      Name: 'Jordan Patel',
    }),
  ],

  KPH_Ecosystem_Plan__c: [
    wrap({
      Id: 'a1A8C00000MockProf1',
      KPH_Account_Plan__c: PLAN_ID,
      KPH_ATC_Cohort__c: 'Cohort 4',
      KPH_ATC_Share_of_Business_R6M_1Q_Lag__c: 'Inpatient and Outpatient',
      KPH_Volume_Trend__c: 'Trending Up',
      KPH_MM_Q_vs_Q_CART_Volume_Trend__c: 'Stable',
      KPH_KLT_Sprint_Account__c: true,
      KPH_KAD_Target_List__c: true,
      KPH_aALL_Target__c: false,
      KPH_Payer_Mix__c: '50% Commercial / 40% Medicare / 10% Medicaid',
      KPH_Payer_Type__c: 'Mixed',
      KPH_Top_3_Payers_Name__c: 'Aetna / UHC / BCBS',
      KPH_FACT_Accredited__c: 'Y',
      KPH_340B_Account__c: 'Y',
      KPH_Anito_Cel_Trial_Site__c: 'iMM-1 & iMM-3',
      KPH_Projected_Anito_cel_Demand__c: 28,
      KPH_2L_Patient_Estimate__c: 68,
      KPH_Current_CAR_T_Utilization_Volume__c: 18,
      KPH_Current_Bispecific_Utilization__c: 32,
      KPH_4L_Patient_Estimate__c: 42,
      KPH_Bispecific_Use__c: 'Tec steady, Elrex emerging, Talvey selective',
      KPH_Commercial_vs_Trial_CAR_T_Mix__c: 'Primarily Commercial',
      KPH_2L_Treatment_Preference__c: 'Clinical trial review, then CAR-T pathway',
      KPH_4L_Treatment_Preference__c: 'CAR-T preferred for fit patients',
      KPH_Perception_of_Anito_cel__c: 'Positive scientific interest; wants outpatient details',
      KPH_CAR_T_Program_Structure__c: 'Dedicated',
      KPH_Outpatient_CAR_T_Capability__c: 'In Progress',
      KPH_Receptivity_to_Anito_cel_OP__c: 'Open after SOP walkthrough',
      KPH_Operational_Capacity_Assessment__c: 'Moderate',
      KPH_Pre_Formulary_Exception_Pathway__c: 'Document medical-necessity exception criteria while formulary review is pending',
      KPH_P_T_Committee__c: 'Pharmacy director, oncology medical director, finance lead',
      KPH_P_T_Lead__c: 'Dr. Morgan Patel, Medical Director',
      KPH_P_T_Timing_Next_Review__c: 'Quarterly / September',
      KPH_P_T_Status__c: 'Pending',
      KPH_Formulary_Status__c: 'Not Submitted',
      KPH_Access_Barriers__c: 'Awaiting coding and outpatient billing playbook',
      KPH_Catchment_Area_sites_miles__c: '14 / 95',
      KPH_Top_Referring_Sites__c: 'North Valley Cancer Center; Lakeside Hematology; Metro Oncology Group',
      KPH_Internal_External_Mix__c: '62% internal / 38% external',
      KPH_CAR_T_Treaters_at_ATC__c: 9,
      KPH_MM_Anito_cel_Clinical_Champion__c: 'Dr. Avery Chen, cellular therapy lead',
      KPH_Admin_Champion_Role__c: 'Jordan Lee, Director of Oncology Operations',
      KPH_MM_Opinion_Leaders__c: 'Two regional MM voices with trial influence',
      KPH_Customer_Engagement_DLBCL_POA__c:
        'Quarterly OP infusion capacity reviews with lymphoma lead + KAD. Pull-through Yescarta data at three regional dinners.',
      KPH_Customer_Engagement_MM_POA__c:
        'Bispecific competitive update brief with MM clinicians ahead of P&T re-review.',
      KPH_Medical_Affairs_MM_POA__c:
        'Real-world evidence refresh for MM bispecifics packet; coordinate with HEOR on outcomes data.',
      KPH_Market_Access_DLBCL_POA__c:
        'P&T re-review packet for DLBCL set for Q3; align payer mix story with finance.',
      KPH_Market_Access_MM_POA__c:
        'Confirm pharmacy benefit positioning for MM bispecifics; identify gap in inpatient buy-and-bill flow.',
      KPH_Is_capacity_having_an_impact_on_CART__c: 'Yes',
      KPH_What_of_CART_business_is_done_OP__c: '~60%',
      KPH_Financial_and_or_reimbursement__c: 'Yes',
      KPH_Does_ATC_prefer_CART_administration__c: 'Outpatient',
      KPH_If_Yes_to_above_reasons__c: 'Improved patient experience, payer pull-through.',
      KPH_Bispecifics_for_DLBCL_being_used__c: 'Yes',
      KPH_Bispecific_use_in_DLBCL_impact_CART__c: 'Some impact in 3L sequencing.',
      KPH_If_ATC_is_using_OP_do_they__c: 'Use Z1C6 management protocol; selective on fitness/tumor bulk.',
      KPH_Is_there_direct_competition_from__c: 'Yes',
      KPH_If_yes_in_what_indication__c: 'DLBCL',
      KPH_Region_Dynamics_to_be_Aware_of_DLBCL__c:
        'OP infusion capacity tightening across the catchment; competing CAR-T sites are recruiting heavily into the region.',
      KPH_Region_Dynamics_to_be_Aware_of_MM__c:
        'Bispecific access widening but inpatient buy-and-bill flow remains a constraint at three of the four anchor accounts.',
    }),
  ],

  KPH_Ecosystem_Map_Dynamics__c: [
    wrap({
      Id: 'a5kMockRef1',
      Name: 'ED-MOCK-001',
      LastModifiedDate: '2026-05-18T15:00:00Z',
      Account_Plan_vod__c: PLAN_ID,
      KPH_Account_Profile__c: 'a1A8C00000MockProf1',
      KPH_HCO_Classification__c: 'Community Oncology',
      Name_of_Site__c: 'Northern Oncology Associates',
      KPH_of_HCP_Targets_within_a_Site__c: 6,
      KPH_Referral_Count__c: 12,
      KPH_Referral_Priority__c: true,
      KPH_Site_EID__c: 'NOA-001',
      KPH_Type__c: 'Referral',
      KPH_X2L_DLBCL_Treated_Patients__c: 4,
      Indication__c: 'DLBCL',
      KPH_Comments__c: 'Anchor referral relationship.',
    }),
    wrap({
      Id: 'a5kMockRef2',
      Name: 'ED-MOCK-002',
      LastModifiedDate: '2026-05-15T15:00:00Z',
      Account_Plan_vod__c: PLAN_ID,
      KPH_Account_Profile__c: 'a1A8C00000MockProf1',
      KPH_HCO_Classification__c: 'Community Oncology',
      Name_of_Site__c: 'Riverside Hematology Clinic',
      KPH_of_HCP_Targets_within_a_Site__c: 4,
      KPH_Referral_Count__c: 6,
      KPH_Referral_Priority__c: false,
      KPH_Type__c: 'Referral',
      Indication__c: 'MM',
      KPH_Comments__c: null,
    }),
    wrap({
      Id: 'a5kMockRef3',
      Name: 'ED-MOCK-003',
      LastModifiedDate: '2026-05-10T15:00:00Z',
      Account_Plan_vod__c: PLAN_ID,
      KPH_Account_Profile__c: 'a1A8C00000MockProf1',
      KPH_HCO_Classification__c: 'Academic Affiliate',
      Name_of_Site__c: 'Lakeside Cancer Partners',
      KPH_of_HCP_Targets_within_a_Site__c: 3,
      KPH_Referral_Count__c: 2,
      KPH_Referral_Priority__c: false,
      KPH_Type__c: 'Satellite',
      Indication__c: 'Portfolio',
      KPH_Comments__c: 'Newly engaged this quarter.',
    }),
  ],

  KPH_Other_Healthcare_Networks__c: [
    wrap({
      Id: 'a5nMockNet1',
      Name: 'HN-MOCK-001',
      LastModifiedDate: '2026-05-18T15:00:00Z',
      KPH_Account_Name__c: ACCOUNT_ID,
      KPH_Account_Profile__c: 'a1A8C00000MockProf1',
      'KPH_Account_Name__r.Name': 'Mock Cancer Center',
      KPH_Kite_Accountable__c: 'Priya Kumar',
    }),
    wrap({
      Id: 'a5nMockNet2',
      Name: 'HN-MOCK-002',
      LastModifiedDate: '2026-05-15T15:00:00Z',
      KPH_Account_Name__c: ACCOUNT_ID,
      KPH_Account_Profile__c: 'a1A8C00000MockProf1',
      'KPH_Account_Name__r.Name': 'Northern Regional Network',
      KPH_Kite_Accountable__c: 'James Chen',
    }),
    wrap({
      Id: 'a5nMockNet3',
      Name: 'HN-MOCK-003',
      LastModifiedDate: '2026-05-10T15:00:00Z',
      KPH_Account_Name__c: ACCOUNT_ID,
      KPH_Account_Profile__c: 'a1A8C00000MockProf1',
      'KPH_Account_Name__r.Name': 'Lakeside Cancer Partners',
      KPH_Kite_Accountable__c: null,
    }),
  ],

  KPH_Monthly_Executive_Summary__c: [
    wrap({
      Id: 'a5sMockIns1',
      Name: 'AI-MOCK-001',
      CreatedDate: '2026-05-18T15:00:00Z',
      CreatedById: '0058C00000MockUser2',
      LastModifiedDate: '2026-05-18T15:00:00Z',
      KPH_Account_Plan__c: PLAN_ID,
      KPH_Account_Profile__c: 'a1A8C00000MockProf1',
      Indication__c: 'DLBCL',
      KPH_Best_Practices_Key_Learnings_Insight__c:
        'Lymphoma division voiced strong interest in expanding outpatient CAR-T eligibility criteria.',
      KPH_Created_Date__c: '2026-05-18',
    }),
    wrap({
      Id: 'a5sMockIns2',
      Name: 'AI-MOCK-002',
      CreatedDate: '2026-05-10T15:00:00Z',
      CreatedById: '0058C00000MockUser3',
      LastModifiedDate: '2026-05-10T15:00:00Z',
      KPH_Account_Plan__c: PLAN_ID,
      KPH_Account_Profile__c: 'a1A8C00000MockProf1',
      Indication__c: 'MM',
      KPH_Best_Practices_Key_Learnings_Insight__c:
        'Pharmacy lead flagged a gap in REMS workflow for the bispecific class — needs follow-up.',
      KPH_Created_Date__c: '2026-05-10',
    }),
    wrap({
      Id: 'a5sMockIns3',
      Name: 'AI-MOCK-003',
      CreatedDate: '2026-04-28T15:00:00Z',
      CreatedById: '0058C00000MockUser4',
      LastModifiedDate: '2026-04-28T15:00:00Z',
      KPH_Account_Plan__c: PLAN_ID,
      KPH_Account_Profile__c: 'a1A8C00000MockProf1',
      Indication__c: 'DLBCL',
      KPH_Best_Practices_Key_Learnings_Insight__c:
        'MSL noted growing interest in Yescarta sequencing data from the tumor board chair.',
      KPH_Created_Date__c: '2026-04-28',
    }),
  ],

  KPH_Barriers_and_Tactical_Actions__c: [
    wrap({
      Id: 'a2B8C00000MockBD1',
      Name: 'BD-0001',
      KPH_Account_Plan__c: PLAN_ID,
      KPH_Barrier_Title__c: 'OP infusion capacity capped at 12 chairs',
      KPH_Driver_Title__c: null,
      KPH_Indication__c: 'DLBCL',
      KPH_Status__c: 'Identified - Not Started',
      KPH_Barrier_Type__c: 'Capacity',
      KPH_Driver_Type__c: null,
      KPH_Rank_1__c: 'High',
      KPH_Strategy__c: 'Grow Class | Shift Patients Earlier to CAR-T',
      KPH_Plan_Strategy__c: 'a2S8C00000MockSt1',
    }),
    wrap({
      Id: 'a2B8C00000MockBD2',
      Name: 'BD-0002',
      KPH_Account_Plan__c: PLAN_ID,
      KPH_Barrier_Title__c: 'P&T re-review delaying MM access',
      KPH_Driver_Title__c: null,
      KPH_Indication__c: 'MM',
      KPH_Status__c: 'Identified - Not Started',
      KPH_Barrier_Type__c: 'Operational',
      KPH_Driver_Type__c: null,
      KPH_Rank_1__c: 'Medium',
    }),
    wrap({
      Id: 'a2B8C00000MockBD3',
      Name: 'BD-0003',
      KPH_Account_Plan__c: PLAN_ID,
      KPH_Barrier_Title__c: null,
      KPH_Driver_Title__c: 'Lymphoma CAR-T champion',
      KPH_Indication__c: 'DLBCL',
      KPH_Status__c: 'In Progress',
      KPH_Barrier_Type__c: null,
      KPH_Driver_Type__c: 'Clinical',
      KPH_Rank_1__c: 'High',
      KPH_Strategy__c: 'Grow Class | Improve Patient Identification',
      KPH_Plan_Strategy__c: 'a2S8C00000MockSt3',
    }),
    wrap({
      Id: 'a2B8C00000MockBD4',
      Name: 'BD-0004',
      KPH_Account_Plan__c: PLAN_ID,
      KPH_Barrier_Title__c: null,
      KPH_Driver_Title__c: 'Pharmacy lead championing CAR-T',
      KPH_Indication__c: 'MM',
      KPH_Status__c: 'In Progress',
      KPH_Barrier_Type__c: null,
      KPH_Driver_Type__c: 'Operational',
      KPH_Rank_1__c: 'Medium',
    }),
    wrap({
      Id: 'a2B8C00000MockBD5',
      Name: 'BD-0005',
      KPH_Account_Plan__c: PLAN_ID,
      KPH_Barrier_Title__c: 'Limited bispecific eligibility data for DLBCL',
      KPH_Driver_Title__c: null,
      KPH_Indication__c: 'DLBCL',
      KPH_Status__c: 'Near Outcome',
      KPH_Barrier_Type__c: 'Clinical',
      KPH_Driver_Type__c: null,
      KPH_Rank_1__c: 'Medium',
      KPH_Strategy__c: 'Win Brand | Build Confidence in Safety/ AE',
      KPH_Plan_Strategy__c: 'a2S8C00000MockSt5',
    }),
    wrap({
      Id: 'a2B8C00000MockBD6',
      Name: 'BD-0006',
      KPH_Account_Plan__c: PLAN_ID,
      KPH_Barrier_Title__c: null,
      KPH_Driver_Title__c: 'DLBCL tumor board chair receptive to sequencing data',
      KPH_Indication__c: 'DLBCL',
      KPH_Status__c: 'Closed',
      KPH_Barrier_Type__c: null,
      KPH_Driver_Type__c: 'Clinical',
      KPH_Rank_1__c: 'High',
      KPH_Strategy__c: 'Win Brand | Scale Outpatient Treatment Adoption',
      KPH_Plan_Strategy__c: 'a2S8C00000MockSt6',
    }),
    wrap({
      Id: 'a2B8C00000MockBD7',
      Name: 'BD-0007',
      KPH_Account_Plan__c: PLAN_ID,
      KPH_Barrier_Title__c: 'Referral leakage to non-Kite ATCs in northern catchment',
      KPH_Driver_Title__c: null,
      KPH_Indication__c: 'DLBCL',
      KPH_Status__c: 'In Progress',
      KPH_Barrier_Type__c: 'Access',
      KPH_Driver_Type__c: null,
      KPH_Rank_1__c: 'High',
      KPH_Strategy__c: 'Grow Class | Expand Referral Networks',
      KPH_Plan_Strategy__c: 'a2S8C00000MockSt2',
    }),
    wrap({
      Id: 'a2B8C00000MockBD8',
      Name: 'BD-0008',
      KPH_Account_Plan__c: PLAN_ID,
      KPH_Barrier_Title__c: null,
      KPH_Driver_Title__c: 'Strong KAD relationship with lymphoma lead',
      KPH_Indication__c: 'DLBCL',
      KPH_Status__c: 'Near Outcome',
      KPH_Barrier_Type__c: null,
      KPH_Driver_Type__c: 'Operational',
      KPH_Rank_1__c: 'Medium',
      KPH_Strategy__c: 'Win Brand | Establish YESCARTA as Preferred Choice',
      KPH_Plan_Strategy__c: 'a2S8C00000MockSt4',
    }),
  ],

  KPH_Additional_Critical_Activities__c: [
    wrap({
      Id: 'a3C8C00000MockAct1',
      Name: 'CA-0001',
      CreatedById: '0058C00000MockUser2',
      KPH_Account_Plans__c: PLAN_ID,
      LastModifiedDate: '2026-05-18T15:00:00Z',
      Barrier_and_Tactical_Action__c: 'a2B8C00000MockBD1',
      KPH_Activity_Name__c: 'OP capacity workshop with infusion lead',
      KPH_Detail__c: 'Walk through chair utilization, identify levers.',
      KPH_Status__c: 'In Progress',
      KPH_To_Be_Completed_By__c: '2026-05-20',
      KPH_Completion_Date__c: null,
      KPH_Accountable_POD_Members__c: 'Priya Kumar',
      KPH_Indication__c: 'DLBCL',
      KPH_Comments__c: '',
      KPH_Inactive__c: false,
    }),
    wrap({
      Id: 'a3C8C00000MockAct2',
      Name: 'CA-0002',
      CreatedById: '0058C00000MockUser3',
      KPH_Account_Plans__c: PLAN_ID,
      LastModifiedDate: '2026-05-18T15:00:00Z',
      Barrier_and_Tactical_Action__c: 'a2B8C00000MockBD2',
      KPH_Activity_Name__c: 'Draft MM P&T resubmission packet',
      KPH_Detail__c: 'Refresh real-world evidence section, align with MSL.',
      KPH_Status__c: 'Planned',
      KPH_To_Be_Completed_By__c: '2026-05-30',
      KPH_Completion_Date__c: null,
      KPH_Accountable_POD_Members__c: 'James Chen',
      KPH_Indication__c: 'MM',
      KPH_Comments__c: '',
      KPH_Inactive__c: false,
    }),
    wrap({
      Id: 'a3C8C00000MockAct3',
      Name: 'CA-0003',
      CreatedById: '0058C00000MockUser2',
      KPH_Account_Plans__c: PLAN_ID,
      LastModifiedDate: '2026-05-18T15:00:00Z',
      Barrier_and_Tactical_Action__c: 'a2B8C00000MockBD1',
      KPH_Activity_Name__c: 'Confirm northern referral cadence',
      KPH_Detail__c: 'Re-establish quarterly sync with 4 referring accounts.',
      KPH_Status__c: 'In Progress',
      KPH_To_Be_Completed_By__c: '2026-05-15',
      KPH_Completion_Date__c: null,
      KPH_Accountable_POD_Members__c: 'Priya Kumar',
      KPH_Indication__c: 'DLBCL',
      KPH_Comments__c: '',
      KPH_Inactive__c: false,
    }),
    wrap({
      Id: 'a3C8C00000MockAct4',
      Name: 'CA-0004',
      CreatedById: '0058C00000MockUser4',
      KPH_Account_Plans__c: PLAN_ID,
      LastModifiedDate: '2026-05-18T15:00:00Z',
      Barrier_and_Tactical_Action__c: 'a2B8C00000MockBD3',
      KPH_Activity_Name__c: 'Brief MSL on bispecific timing',
      KPH_Detail__c: 'Brief 1:1 with MSL ahead of regional team meeting.',
      KPH_Status__c: 'Complete',
      KPH_To_Be_Completed_By__c: '2026-04-28',
      KPH_Completion_Date__c: '2026-04-26',
      KPH_Accountable_POD_Members__c: 'Maria Lopez',
      KPH_Indication__c: 'DLBCL',
      KPH_Comments__c: 'Completed MSL update.',
      KPH_Inactive__c: false,
    }),
  ],

  Account_Team_Member_vod__c: [
    wrap({
      Id: 'a4D8C00000MockTM1',
      Name: 'TM-0001',
      Team_Member_vod__c: '0058C00000MockUser2',
      Team_Member_Name_vod__c: 'Priya Kumar',
      KPH_Ecosystem_Plan__c: 'a1A8C00000MockProf1',
      Account_Plan_vod__c: PLAN_ID,
      Account_Team_Member_Active__c: true,
      KPH_Role__c: 'Sr Cell Therapy Account Manager',
      Role_vod__c: 'Sr Cell Therapy Account Manager',
      KPH_Participation__c: 'Core',
    }),
    wrap({
      Id: 'a4D8C00000MockTM2',
      Name: 'TM-0002',
      Team_Member_vod__c: '0058C00000MockUser3',
      Team_Member_Name_vod__c: 'James Chen',
      KPH_Ecosystem_Plan__c: 'a1A8C00000MockProf1',
      Account_Plan_vod__c: PLAN_ID,
      Account_Team_Member_Active__c: true,
      KPH_Role__c: 'Key Account Director',
      Role_vod__c: 'Key Account Director',
      KPH_Participation__c: 'Core',
    }),
    wrap({
      Id: 'a4D8C00000MockTM3',
      Name: 'TM-0003',
      Team_Member_vod__c: '0058C00000MockUser4',
      Team_Member_Name_vod__c: 'Maria Lopez',
      KPH_Ecosystem_Plan__c: 'a1A8C00000MockProf1',
      Account_Plan_vod__c: PLAN_ID,
      Account_Team_Member_Active__c: true,
      KPH_Role__c: 'Medical Science Liaison',
      Role_vod__c: 'Medical Science Liaison',
      KPH_Participation__c: 'Core',
    }),
    wrap({
      Id: 'a4D8C00000MockTM4',
      Name: 'TM-0004',
      Team_Member_vod__c: '0058C00000MockUser5',
      Team_Member_Name_vod__c: 'Dan Reyes',
      KPH_Ecosystem_Plan__c: 'a1A8C00000MockProf1',
      Account_Plan_vod__c: PLAN_ID,
      Account_Team_Member_Active__c: false,
      KPH_Role__c: 'Thought Leader Liaison',
      Role_vod__c: 'Thought Leader Liaison',
      KPH_Participation__c: 'Extended',
    }),
    wrap({
      Id: 'a4D8C00000MockTM5',
      Name: 'TM-0005',
      Team_Member_vod__c: '0058C00000MockUser6',
      Team_Member_Name_vod__c: 'Alex Hart',
      KPH_Ecosystem_Plan__c: 'a1A8C00000MockProf1',
      Account_Plan_vod__c: PLAN_ID,
      Account_Team_Member_Active__c: true,
      KPH_Role__c: 'Principal Medical Scientist',
      Role_vod__c: 'Principal Medical Scientist',
      KPH_Participation__c: 'Lead',
    }),
    wrap({
      Id: 'a4D8C00000MockTM6',
      Name: 'TM-0006',
      Team_Member_vod__c: '0058C00000MockUser7',
      Team_Member_Name_vod__c: 'Sara Iyer',
      KPH_Ecosystem_Plan__c: 'a1A8C00000MockProf1',
      Account_Plan_vod__c: PLAN_ID,
      Account_Team_Member_Active__c: false,
      KPH_Role__c: null,
      Role_vod__c: null,
      KPH_Participation__c: 'Extended',
    }),
  ],

  KPH_Stakeholder_Map__c: [
    wrap({
      Id: 'a5E8C00000MockStk1',
      Name: 'STK-0001',
      KPH_Account_Plan__c: PLAN_ID,
      KPH_Account__c: '0038C00000MockHcp1',
      KPH_First_Name__c: 'Anita',
      KPH_Last_Name__c: 'Rao',
      KPH_Title__c: 'Lymphoma Lead',
      KPH_Other_Title__c: null,
      Stakeholder_Account_Class__c: 'Physician',
      KPH_Name_Of_Site2__c: 'Mock Cancer Center - Main Campus',
      Stakeholder_EID__c: '118822',
      Stakeholder_NPI__c: '1003456789',
      KPH_Priority__c: 'P1',
      MM_Priority__c: 'P2',
      KPH_Current_Target__c: 'Yes',
      KPH_HCP_Classification__c: 'Decision Maker',
      KPH_MM_Target__c: 'Yes',
      KPH_MM_HCP_Classification__c: 'Influencer',
      KPH_DLBCL_Clinical_Influence__c: 'High',
      KPH_DLBCL_Financial_Influence__c: 'Medium',
      KPH_DLBCL_Operational_Influence__c: 'High',
      KPH_MM_Clinical_Influence__c: 'Medium',
      KPH_MM_Financial_Influence__c: 'Low',
      KPH_MM_Operational_Influence__c: 'Medium',
      KPH_DLBCL_Barriers__c: 'Concerned about chair availability for OP infusion in Q3.',
      KPH_DLBCL_Drivers__c: 'Champions Yescarta in DLBCL community across the region.',
      KPH_MM_Barriers__c: 'Wants more MM real-world data ahead of next P&T cycle.',
      KPH_MM_Drivers__c: null,
      KPH_Key_Stakeholder__c: true,
    }),
    wrap({
      Id: 'a5E8C00000MockStk2',
      Name: 'STK-0002',
      KPH_Account_Plan__c: PLAN_ID,
      KPH_Account__c: '0038C00000MockHcp2',
      KPH_First_Name__c: 'Marcus',
      KPH_Last_Name__c: 'Lin',
      KPH_Title__c: 'Pharmacy Director',
      KPH_Other_Title__c: null,
      Stakeholder_Account_Class__c: 'Pharmacist',
      KPH_Name_Of_Site2__c: 'Mock Cancer Center - Pharmacy',
      Stakeholder_EID__c: '118899',
      Stakeholder_NPI__c: null,
      KPH_Priority__c: 'P2',
      MM_Priority__c: 'P1',
      KPH_Current_Target__c: 'No',
      KPH_HCP_Classification__c: 'Operational',
      KPH_MM_Target__c: 'Yes',
      KPH_MM_HCP_Classification__c: 'Decision Maker',
      KPH_DLBCL_Clinical_Influence__c: 'Low',
      KPH_DLBCL_Financial_Influence__c: 'High',
      KPH_DLBCL_Operational_Influence__c: 'High',
      KPH_MM_Clinical_Influence__c: 'Medium',
      KPH_MM_Financial_Influence__c: 'High',
      KPH_MM_Operational_Influence__c: 'High',
      KPH_DLBCL_Barriers__c: 'P&T cycle adds 2 months to MM adoption.',
      KPH_DLBCL_Drivers__c: null,
      KPH_MM_Barriers__c: null,
      KPH_MM_Drivers__c: 'Actively advocating for MM bispecific addition to formulary.',
      KPH_Key_Stakeholder__c: true,
    }),
    wrap({
      Id: 'a5E8C00000MockStk3',
      Name: 'STK-0003',
      KPH_Account_Plan__c: PLAN_ID,
      KPH_Account__c: '0038C00000MockHcp3',
      KPH_First_Name__c: 'Sofia',
      KPH_Last_Name__c: 'Patel',
      KPH_Title__c: 'Bispecifics Lead',
      KPH_Other_Title__c: null,
      Stakeholder_Account_Class__c: 'Physician',
      KPH_Name_Of_Site2__c: 'Mock Cancer Center - Outpatient',
      Stakeholder_EID__c: '118901',
      Stakeholder_NPI__c: '1006677889',
      KPH_Priority__c: 'P3',
      MM_Priority__c: 'P2',
      KPH_Current_Target__c: 'No',
      KPH_HCP_Classification__c: 'Influencer',
      KPH_MM_Target__c: 'Yes',
      KPH_MM_HCP_Classification__c: 'Influencer',
      KPH_DLBCL_Clinical_Influence__c: 'Medium',
      KPH_DLBCL_Financial_Influence__c: 'Low',
      KPH_DLBCL_Operational_Influence__c: 'Low',
      KPH_MM_Clinical_Influence__c: 'Medium',
      KPH_MM_Financial_Influence__c: 'Medium',
      KPH_MM_Operational_Influence__c: 'Low',
      KPH_DLBCL_Barriers__c: null,
      KPH_DLBCL_Drivers__c: 'Open to OP bispecifics in DLBCL pending data.',
      KPH_MM_Barriers__c: 'Cautious about sequencing CAR-T vs bispecific in MM.',
      KPH_MM_Drivers__c: null,
      KPH_Key_Stakeholder__c: false,
    }),
  ],
};

const PROFILE_MOCK_PLAN_IDS=[PENDING_APPROVAL_PLAN_ID, 'a0X8C00000Mock3AAD'];
const cloneFixtureRow = (row, overrides={})=>{
  const copy ={};
  for (const [key, cell] of Object.entries(row)) copy[key]={...cell};
  for (const [key, value] of Object.entries(overrides)) copy[key]={value};
  return copy;
}

PROFILE_MOCK_PLAN_IDS.forEach((planId, i)=>{
  const profileId = `a1A8C00000MockProf${i+2}`;
  const tag = `p${i+2}`;
  fixtures.KPH_Ecosystem_Plan__c.push(
    ...fixtures.KPH_Ecosystem_Plan__c
    .filter((r)=> r.KPH_Account_Plan__c?.value===PLAN_ID)
    .map((r)=>cloneFixtureRow(r,{Id:profileId, KPH_Account_Plan__c:planId}))
  );
  fixtures.KPH_Ecosystem_Map_Dynamics__c.push(
    ...fixtures.KPH_Ecosystem_Map_Dynamics__c
    .filter((r)=> r.KPH_Account_Plan__c?.value===PLAN_ID)
    .map((r)=>cloneFixtureRow(r,{Id:`${r.Id.value}-${tag}`,Account_Plan_vod__c:planId, KPH_Account_Profile__c:profileId}))
  );
  fixtures.KPH_Other_Healthcare_Networks__c.push(
    ...fixtures.KPH_Other_Healthcare_Networks__c
    .filter((r)=> r.KPH_Account_Profile__c?.value==='a1A8C00000MockProf1')
    .map((r)=>cloneFixtureRow(r,{Id:`${r.Id.value}-${tag}`, KPH_Account_Profile__c:profileId}))
  );
   fixtures.KPH_Monthly_Executive_Summary__c.push(
    ...fixtures.KPH_Monthly_Executive_Summary__c
    .filter((r)=> r.KPH_Account_Plan__c?.value===PLAN_ID)
    .map((r)=>cloneFixtureRow(r,{Id:`${r.Id.value}-${tag}`, KPH_Account_Plan__c:planId, KPH_Account_Profile__c:profileId}))
  );

})
/**
 * Returns the rows whose where-clause field matches a value. Supports the
 * simple `Field = 'value'` form, OR'd variant matches, and `Field IN (...)`
 * / `Field IN {...}` lists used by the Account Plan launcher.
 */
const stripOuterParens = (value) => {
  let out = String(value || '').trim();
  while (out.startsWith('(') && out.endsWith(')')) {
    out = out.slice(1, -1).trim();
  }
  return out;
};

export const filterByWhere = (rows, where) => {
  if (!where) return rows;
  const groups = String(where)
    .trim()
    .split(/\s+AND\s+/i)
    .map(stripOuterParens)
    .filter(Boolean);
  if (!groups.length) return rows;

  const parseExpectedValue = (raw) => {
    if (/^true$/i.test(raw)) return true;
    if (/^false$/i.test(raw)) return false;
    if (/^null$/i.test(raw)) return null;
    return raw;
  };

  const parseInValues = (raw) =>
    String(raw || '')
      .split(',')
      .map((value) => value.trim().replace(/^'|'$/g, ''))
      .filter(Boolean);

  const groupMatchers = groups.map((group) =>
    group
      .split(/\s+OR\s+/i)
      .map((clause) => {
        const normalized = stripOuterParens(clause);
        const equalityMatch = /^([\w.]+)\s*=\s*(?:'([^']*)'|(true|false|null))$/i.exec(normalized);
        if (equalityMatch) {
          const [, field, textValue, literalValue] = equalityMatch;
          const expected = parseExpectedValue(textValue ?? literalValue);
          return (row) => {
            const rowValue = row[field] && 'value' in row[field] ? row[field].value : null;
            return rowValue === expected;
          };
        }
        const inMatch = /^([\w.]+)\s+IN\s*(?:\(([^)]*)\)|\{([^}]*)\})$/i.exec(normalized);
        if (inMatch) {
          const [, field, onlineValues, offlineValues] = inMatch;
          const expectedValues = new Set(parseInValues(onlineValues ?? offlineValues));
          return (row) => {
            const rowValue = row[field] && 'value' in row[field] ? row[field].value : null;
            return expectedValues.has(String(rowValue || ''));
          };
        }
        return null;
      })
      .filter(Boolean)
  );
  if (groupMatchers.some((matchers) => !matchers.length)) return rows;

  return rows.filter((row) =>
    groupMatchers.every((matchers) => matchers.some((matches) => matches(row)))
  );
};
