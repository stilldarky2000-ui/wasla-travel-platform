import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {HERE,DEFAULT_REPO,prepare,plan,dataFor,sha256} from './seed-staging.mjs';

const origin='http://127.0.0.1:8097';
const project='demo-wasla-staging-seed';
const require=createRequire(join(DEFAULT_REPO,'package.json'));
const {initializeApp,deleteApp}=require('firebase/app');
const {getFirestore,connectFirestoreEmulator,setDoc,doc,terminate,setLogLevel}=require('firebase/firestore');
const payload=prepare();
const names=payload.documents.map(d=>d.name.split('/documents/')[1]);
assert.equal(payload.approvedIds.length,21);
assert(payload.approvedIds.includes('dolphin-house-snorkeling'));
const apps=[];const databases=[];
setLogLevel('silent');
function client(name,owner=false){
  const app=initializeApp({projectId:project,apiKey:'emulator'},name);apps.push(app);
  const db=getFirestore(app);databases.push(db);
  connectFirestoreEmulator(db,'127.0.0.1',8097,owner?{mockUserToken:{sub:'seed-owner',email:'stilldarky2000@gmail.com',email_verified:true}}:undefined);
  return db;
}
const owner=client('seed-owner',true),visitor=client('seed-visitor');
async function rules(content){
  const response=await fetch(`${origin}/emulator/v1/projects/${project}:securityRules`,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({rules:{files:[{name:'firestore.rules',content}]}})});
  assert.equal(response.status,200,await response.text());
}
const denied=p=>assert.rejects(p,e=>e.code==='permission-denied');
try{
  // Show the exact catalog failure under the previous 20-photo limit.
  const currentRules=readFileSync(join(DEFAULT_REPO,'firestore.rules'),'utf8');
  const baselineRules=currentRules.replace('data.images.size() <= 30','data.images.size() <= 20').replace('data.galleryCaptions.size() <= 30','data.galleryCaptions.size() <= 20');
  assert.notEqual(baselineRules,currentRules,'Gallery-limit baseline must differ');
  await rules(baselineRules);
  const wide=payload.documents.filter(d=>(d.fields.images?.arrayValue.values.length??0)>20);
  assert.equal(wide.length,2);
  for(const d of wide) await denied(setDoc(doc(owner,d.name.split('/documents/')[1]),dataFor(d)));
  await rules(readFileSync(join(HERE,'firestore.rules'),'utf8'));
  for(const d of payload.documents) await setDoc(doc(owner,d.name.split('/documents/')[1]),dataFor(d));
  const storefront=payload.documents.find(d=>d.name.endsWith('/public_settings/storefront'));
  await denied(setDoc(doc(owner,'public_settings/storefront'),{...dataFor(storefront),tiktokPixelId:''}));
  const trip=dataFor(wide[0]);
  await denied(setDoc(doc(owner,'trips/'+trip.id),{...trip,images:Array(31).fill(trip.images[0])}));
  await denied(setDoc(doc(owner,'trips/'+trip.id),{...trip,galleryCaptions:Array(31).fill(trip.galleryCaptions[0])}));
  await denied(setDoc(doc(visitor,'trips/'+trip.id),trip));
  await denied(setDoc(doc(visitor,'public_settings/storefront'),dataFor(storefront)));
  const res=await fetch(`${origin}/v1/projects/${project}/databases/(default)/documents:runQuery`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({structuredQuery:{from:[{collectionId:'trips'}],where:{fieldFilter:{field:{fieldPath:'approvalStatus'},op:'EQUAL',value:{stringValue:'Approved'}}}}})});
  assert.equal(res.status,200);const trips=(await res.json()).flatMap(r=>r.document?[r.document]:[]);assert.equal(trips.length,21);
  for(const d of payload.documents.filter(d=>d.name.includes('/trips/'))) assert.deepEqual(trips.find(t=>t.name.endsWith('/'+d.fields.id.stringValue)).fields.images,d.fields.images);
  const records=new Map();
  async function fakeRequest(suffix,options={}){
    if(suffix===':runQuery')return[...records.values()].filter(d=>d.name.includes('/suppliers/')&&d.fields.name.stringValue===options.body.structuredQuery.where.fieldFilter.value.stringValue).map(document=>({document}));
    assert(!options.body,'Plan must never write');return records.get(suffix.slice(1))??null;
  }
  const first=await plan(payload,fakeRequest);assert.equal(first.writes.length,33);
  for(const d of payload.documents)records.set(d.name.split('/documents/')[1],d);
  const second=await plan(payload,fakeRequest);assert.equal(second.writes.length,0);assert.equal(second.kept.length,33);
  const supplier=payload.documents.find(d=>d.name.includes('/suppliers/'));
  records.set('suppliers/conflict',{...supplier,name:`projects/wasla-staging/databases/(default)/documents/suppliers/conflict`});
  await assert.rejects(plan(payload,fakeRequest),/Ambiguous supplier/);
  const result={validatedDocuments:33,approvedTrips:21,derivedStagingSuppliers:11,baselineRejectedWideGalleries:2,allCanonicalPhotoPathsPreserved:true,unknownStorefrontFieldDenied:true,galleriesOver30Denied:true,anonymousWritesDenied:true,idempotentCreateOnlyPlan:true,duplicateSupplierAborts:true,payloadSha256:sha256(readFileSync(join(HERE,'prepared-data.json'))),rulesSha256:sha256(readFileSync(join(HERE,'firestore.rules')))};
  writeFileSync(join(HERE,'schema-validation.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}finally{
  await Promise.all(databases.map(terminate));await Promise.all(apps.map(deleteApp));
}
