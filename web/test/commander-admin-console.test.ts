import test from "node:test";
import assert from "node:assert/strict";
import {readCatalog,readAssignments,readSavedPlan,readSavedAssignment,readHistory,readAccountPlan,emptyDraft,draftOf,planDocument,assignmentDocument,parsePrice,formatLimit,formatPrice} from "../src/components/commander-admin-console-model.ts";
const a="11111111-1111-4111-8111-111111111111",b="22222222-2222-4222-8222-222222222222", actor="33333333-3333-4333-8333-333333333333";
const now="2027-01-01T05:00:00Z";
const tools=[{tool_name:"list_processes",effect:"read",guard:"read",schema_digest:"a".repeat(64)}];
const document={slug:"reference-plan",name:"Plano de referência",description:"",active:true,currency:"BRL" as const,price_minor:null,renewal:"none" as const,monthly_limit_mode:"unlimited" as const,monthly_call_limit:null,tool_names:["list_processes"]};
const plan={...document,plan_id:a,revision:1,changed_at:now};
const assignment={user_id:b,revision:1,plan_id:a,plan_revision:1,changed_at:now};
test("catalog only renders valid real fields, no hardcoded prices or implied tool access",()=>{
  const result=readCatalog({plans:[{...plan,private:"secret"}],tools});assert.equal(result.plans[0].price_minor,null);
  assert.equal(formatPrice(result.plans[0]),"Preço não definido");assert.equal(formatLimit(result.plans[0]),"Sem limite mensal");
  assert.equal("private" in result.plans[0],false);
  assert.throws(()=>readCatalog({plans:[{...plan,monthly_limit_mode:"limited"}],tools}),/INVALID_RESPONSE/);
  assert.throws(()=>readCatalog({plans:[{...plan,tool_names:["unknown_tool"]}],tools}),/INVALID_RESPONSE/);
  assert.throws(()=>readCatalog({plans:[plan],tools:[...tools,...tools]}),/INVALID_RESPONSE/);
});
test("empty catalog is confirmed empty; malformed cannot become zero",()=>{
  assert.deepEqual(readCatalog({plans:[],tools:[]}),{plans:[],tools:[]});
  assert.throws(()=>readCatalog({plans:null,tools:[]}),/INVALID_RESPONSE/);
});
test("draft no price/currency defaults and exact decimal parsing",()=>{
  const empty=emptyDraft();assert.equal(empty.price,"");assert.equal(empty.currency,"");assert.equal(empty.active,false);
  assert.equal(parsePrice(""),null);assert.equal(parsePrice("0"),0);assert.equal(parsePrice("1,25"),125);assert.equal(parsePrice("0.01"),1);
  assert.equal(parsePrice("21474836,47"),2147483647);assert.throws(()=>parsePrice("21474836,48"));
  for(const invalid of ["1,000","1.000,00","1e2","-2","1,2.0","NaN"])assert.throws(()=>parsePrice(invalid));
});
test("document request restricts mode, slug, lengths and tool identifiers",()=>{
  const draft=draftOf(plan);assert.deepEqual(planDocument(draft,tools),document);
  assert.throws(()=>planDocument({...draft,slug:"Invalid Slug"},tools));
  assert.throws(()=>planDocument({...draft,name:"a".repeat(121)},tools));
  assert.throws(()=>planDocument({...draft,description:"a".repeat(2001)},tools));
  assert.throws(()=>planDocument({...draft,monthly_limit_mode:"limited",monthly_call_limit:"0"},tools));
  assert.equal(planDocument({...draft,monthly_limit_mode:"limited",monthly_call_limit:"5"},tools).monthly_call_limit,5);
  assert.equal(planDocument({...draft,monthly_limit_mode:"unknown",monthly_call_limit:"5"},tools).monthly_call_limit,null);
  assert.throws(()=>planDocument({...draft,tool_names:["list_processes","list_processes"]},tools));
  assert.throws(()=>planDocument({...draft,tool_names:["other"]},tools));
});
test("plan save response validates CAS id/revision/document, not optimistic",()=>{
  const req={plan_id:a,expected_revision:1,document};assert.equal(readSavedPlan({plan:{...plan,revision:2}},req).revision,2);
  assert.throws(()=>readSavedPlan({plan},req));
  assert.throws(()=>readSavedPlan({plan:{...plan,plan_id:b,revision:2}},req));
  assert.throws(()=>readSavedPlan({plan:{...plan,price_minor:5,revision:2}},req));
  assert.equal(readSavedPlan({plan}, {plan_id:null,expected_revision:0,document}).plan_id,a);
});
test("assignment exact CAS only, new typed ID revision 0, no fake unassign",()=>{
  assert.deepEqual(assignmentDocument(b,null,plan),{target_user_id:b,expected_revision:0,plan_id:a,plan_revision:1});
  assert.deepEqual(assignmentDocument(b,assignment,null),{target_user_id:b,expected_revision:1,plan_id:null,plan_revision:null});
  assert.throws(()=>assignmentDocument(b,null,null));assert.throws(()=>assignmentDocument(a,assignment,plan));
  assert.throws(()=>assignmentDocument(b,null,{...plan,active:false}));
  const req=assignmentDocument(b,assignment,null);
  assert.equal(readSavedAssignment({assignment:{...assignment,revision:2,plan_id:null,plan_revision:null}},req).revision,2);
  assert.throws(()=>readSavedAssignment({assignment:{...assignment,revision:2}},req));
});
test("assignments pagination requires real rows and valid pair, duplicate rejected",()=>{
  assert.deepEqual(readAssignments({assignments:[assignment],has_more:false}),{assignments:[assignment],has_more:false});
  assert.throws(()=>readAssignments({assignments:[],has_more:true}));
  assert.throws(()=>readAssignments({assignments:[assignment,assignment],has_more:false}));
  assert.throws(()=>readAssignments({assignments:[{...assignment,plan_revision:null}],has_more:false}));
});
test("audit history only exact selected target descending, no raw extra fields",()=>{
  const target={plan_id:a,target_user_id:null} as const;
  const rows=[{...plan,revision:2,changed_by:actor,raw:"secret"},{...plan}];
  const out=readHistory({history:rows},target);
  assert.equal(out.length,2);assert.equal("raw" in out[0],false);assert.equal("changed_by" in out[0],false);
  assert.throws(()=>readHistory({history:rows.reverse()},target));
  assert.throws(()=>readHistory({history:[{...plan,plan_id:b,changed_by:actor}]},target));
  assert.deepEqual(readHistory({history:[{...plan,changed_by:"someone"}]},target),[plan]);
  assert.equal(readHistory({history:[{...assignment,changed_by:actor}]},{plan_id:null,target_user_id:b}).length,1);
  assert.throws(()=>readHistory({history:[{...assignment,changed_by:actor}]},{plan_id:null,target_user_id:a}));
});
test("owner account plan recognizes admin unlimited without invented commercial assignment",()=>{
  const empty={ok:true,assignment:null,plan:null,role:"admin",limit_mode:"unlimited"};
  assert.deepEqual(readAccountPlan(empty,b),{assignment:null,plan:null,role:"admin",limit_mode:"unlimited"});
  assert.throws(()=>readAccountPlan({...empty,limit_mode:"limited"},b));
  const customer={ok:true,assignment,plan,role:"user",limit_mode:"unlimited"};
  assert.deepEqual(readAccountPlan(customer,b),{assignment,plan,role:"user",limit_mode:"unlimited"});
  assert.throws(()=>readAccountPlan(customer,a));
  assert.throws(()=>readAccountPlan({...customer,plan:{...plan,revision:2}},b));
  assert.throws(()=>readAccountPlan({...customer,plan:null},b));
  assert.throws(()=>readAccountPlan({...customer,ok:false},b));
  assert.equal(readAccountPlan({ok:true,assignment:null,plan:null,role:"user",limit_mode:"unknown"},b).plan,null);
});
