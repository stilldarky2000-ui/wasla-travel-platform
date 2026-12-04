import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, copyFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { createHash } from 'node:crypto';

export const PROJECT = 'wasla-staging';
export const DOMAIN = 'staging.waslatravel.com';
export const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
export const DEFAULT_REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const HERE = join(DEFAULT_REPO, 'work/staging-recovery/seed-fix');

export function encode(value) {
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (value === null) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number' && Number.isFinite(value)) return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encode) } };
  if (typeof value === 'object') return { mapValue: { fields: Object.fromEntries(Object.entries(value).filter(([,v]) => v !== undefined).map(([k,v]) => [k,encode(v)])) } };
  throw new Error('Unsupported Firestore value');
}
export function decode(value) {
  if ('timestampValue' in value) return new Date(value.timestampValue);
  if ('stringValue' in value) return value.stringValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('nullValue' in value) return null;
  if ('arrayValue' in value) return (value.arrayValue.values ?? []).map(decode);
  if ('mapValue' in value) return Object.fromEntries(Object.entries(value.mapValue.fields ?? {}).map(([k,v]) => [k,decode(v)]));
  throw new Error('Unsupported Firestore response value');
}
export const fieldsFor = (data) => Object.fromEntries(Object.entries(data).map(([k,v]) => [k,encode(v)]));
export const dataFor = (document) => Object.fromEntries(Object.entries(document.fields).map(([k,v]) => [k,decode(v)]));
export const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const save = (name, data) => { mkdirSync(HERE, { recursive: true }); writeFileSync(join(HERE, name), JSON.stringify(data, null, 2) + '\n'); };

// Reuse the repository's catalog and production sanitizer. Static import URLs
// are resolved to the existing built asset; this script never rebuilds assets.
export function loadSource(repo = DEFAULT_REPO) {
  const require = createRequire(join(repo, 'package.json'));
  const { transformSync } = require('esbuild');
  const modules = new Map();
  function load(filename) {
    if (!extname(filename)) filename += '.ts';
    if (modules.has(filename)) return modules.get(filename).exports;
    if (/\.(?:jpe?g|png|webp|svg)$/.test(filename)) {
      const sourceName = basename(filename, extname(filename));
      const files = readdirSync(join(repo, 'dist/assets')).filter(n => n.startsWith(sourceName + '-') && extname(n) === extname(filename));
      return { __esModule: true, default: files.length === 1 ? '/assets/' + files[0] : '/src/assets/images/' + basename(filename) };
    }
    const module = { exports: {} }; modules.set(filename, module);
    const code = transformSync(readFileSync(filename, 'utf8'), { loader: 'ts', format: 'cjs' }).code;
    new Function('require','module','exports',code)(id => id.startsWith('.') ? load(resolve(dirname(filename),id)) : require(id),module,module.exports);
    return module.exports;
  }
  const catalog = load(join(repo,'src/data/marketplaceData.ts'));
  const { APPROVED_CATALOG_TRIP_IDS } = load(join(repo,'src/lib/catalogReconciliation.ts'));
  const hook = readFileSync(join(repo,'src/hooks/useWaslaFirebase.ts'),'utf8');
  const start = hook.indexOf('function stripUndefined');
  const end = hook.indexOf('function normalizeRemoteTripImages');
  assert(start >= 0 && end > start, 'Production sanitizer not found');
  const code = transformSync(hook.slice(start,end), {loader:'ts',format:'cjs'}).code;
  const sanitizeTrip = new Function('catalog',`const {CATEGORY_FALLBACK_IMAGE,SITE_CONFIG,resolveBundledMediaUrl}=catalog;\n${code}\nreturn sanitizeTripForFirestore;`)(catalog);
  return { repo, catalog, approvedIds: [...APPROVED_CATALOG_TRIP_IDS], sanitizeTrip };
}

export function prepare(repo = DEFAULT_REPO) {
  mkdirSync(HERE, { recursive: true });
  for (const name of ['firestore.rules', 'firestore.indexes.json']) copyFileSync(join(repo, name), join(HERE, name));
  const source = loadSource(repo);
  assert.equal(new Set(source.approvedIds).size, source.approvedIds.length);
  const at = new Date();
  const trips = source.approvedIds.map(id => {
    const raw = source.catalog.TRIPS.filter(t => t.id === id);
    assert.equal(raw.length,1,`Canonical trip must exist once: ${id}`);
    const trip = raw[0];
    const data = source.sanitizeTrip({...trip,approvalStatus:'Approved'});
    // The browser sanitizer historically truncates galleries to 20. Preserve
    // every current canonical image/caption, using the narrow 30-item Rules cap.
    data.images = [...trip.images];
    if (trip.galleryCaptions) data.galleryCaptions = structuredClone(trip.galleryCaptions);
    assert(data.images.length > 0 && data.images.length <= 30, `Gallery cap: ${id}`);
    assert(!data.galleryCaptions || data.galleryCaptions.length <= 30, `Caption cap: ${id}`);
    for (const image of data.images) {
      assert(typeof image === 'string' && image.startsWith('/assets/') && !image.includes('..'),`Public image required: ${id}`);
      assert(existsSync(join(repo,'public',image)) || existsSync(join(repo,'dist',image)),`Image file missing: ${image}`);
    }
    assert(!data.supplierUid, `Linked supplier identity requires separate review: ${id}`);
    return {path:`trips/${id}`,data:{...data,createdAt:at,updatedAt:at}};
  });
  const suppliers = [...new Set(trips.map(t => t.data.supplierName))].sort().map(name => {
    const related = trips.filter(t => t.data.supplierName === name);
    const id = 'staging-catalog-' + name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
    // Staging directory entries only. Contacts remain blank; no Auth account,
    // linkedUid, staff permission, supplier dispatch, or payment data is created.
    return {path:`suppliers/${id}`,data:{id,name,city:related[0].data.destination,specialty:'Staging catalog supplier',languages:['en'],status:'Active',contactPhone:'',email:'',payoutSettledEur:0,createdAt:at,updatedAt:at}};
  });
  const {whatsappNumber,whatsappDisplay,email} = source.catalog.SITE_CONFIG;
  const storefront = {path:'public_settings/storefront',data:{whatsappNumber,whatsappDisplay,email,domain:DOMAIN,airTicketsEnabled:false,metaPixelId:'',ga4Id:'',updatedAt:at}};
  const documents = [...trips,...suppliers,storefront].map(({path,data}) => ({name:`projects/${PROJECT}/databases/(default)/documents/${path}`,fields:fieldsFor(data)}));
  const payload = {project:PROJECT,database:'(default)',sourceRepo:repo,approvedIds:source.approvedIds,documents};
  save('prepared-data.json',payload);
  save('prepared-summary.json',{project:PROJECT,database:'(default)',approvedTrips:trips.length,photos:trips.reduce((n,t)=>n+t.data.images.length,0),trips:trips.map(t=>({id:t.data.id,images:t.data.images.length,captions:t.data.galleryCaptions?.length??0,supplierName:t.data.supplierName})),suppliers:suppliers.map(s=>({id:s.data.id,name:s.data.name,city:s.data.city,status:s.data.status})),storefrontFields:Object.keys(storefront.data),createOnly:true});
  return payload;
}

export async function firebaseBearer(repo = DEFAULT_REPO) {
  const require = createRequire(join(repo,'package.json'));
  const api = require('./node_modules/firebase-tools/lib/api.js');
  const state = JSON.parse(readFileSync(join(homedir(),'.config/configstore/firebase-tools.json'),'utf8'));
  assert(state.tokens?.refresh_token,'Existing Firebase login required');
  const response = await fetch('https://www.googleapis.com/oauth2/v3/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:api.clientId(),client_secret:api.clientSecret(),refresh_token:state.tokens.refresh_token,grant_type:'refresh_token'}),signal:AbortSignal.timeout(20000)});
  const data = await response.json();
  assert(response.ok && data.access_token,`Firebase login refresh failed: HTTP ${response.status}`);
  return data.access_token;
}

export function makeRequest(bearer) {
  return async (suffix,{body,anonymous=false,missing=false}={}) => {
    assert(suffix === ':runQuery' || suffix === ':commit' || /^\/(?:trips|suppliers|public_settings)\/[a-zA-Z0-9_-]+$/.test(suffix),'Staging API path denied');
    const response = await fetch(BASE+suffix,{method:body?'POST':'GET',headers:{...(!anonymous?{authorization:`Bearer ${bearer}`}:{ }),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(30000)});
    if (missing && response.status===404) return null;
    const data = await response.json();
    assert(response.ok,`Staging API ${suffix} failed HTTP ${response.status} ${data.error?.status??''}`);
    return data;
  };
}
const query = async(request,collection,field,value) => (await request(':runQuery',{body:{structuredQuery:{from:[{collectionId:collection}],where:{fieldFilter:{field:{fieldPath:field},op:'EQUAL',value:encode(value)}},limit:100}}})).flatMap(r=>r.document?[r.document]:[]);
export function validatePayload(payload,source=loadSource(payload.sourceRepo)) {
  assert.equal(payload.project,PROJECT); assert.equal(payload.database,'(default)');
  assert.deepEqual(payload.approvedIds,source.approvedIds);
  const allowed = new Set([...source.approvedIds.map(id=>`trips/${id}`),'public_settings/storefront',...new Set(source.catalog.TRIPS.filter(t=>source.approvedIds.includes(t.id)).map(t=>'suppliers/staging-catalog-'+t.supplierName.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')))]);
  assert.equal(payload.documents.length,allowed.size);
  for (const doc of payload.documents) assert(allowed.delete(doc.name.replace(`projects/${PROJECT}/databases/(default)/documents/`,'')),'Unexpected or duplicate seed path');
  assert.equal(allowed.size,0);
}

export async function plan(payload,request) {
  validatePayload(payload);
  const writes=[]; const kept=[];
  for (const document of payload.documents) {
    const path=document.name.split('/documents/')[1];
    if(path.startsWith('suppliers/')) {
      const wanted=dataFor(document);
      const sameName=await query(request,'suppliers','name',wanted.name);
      assert(sameName.length<=1,`Ambiguous supplier: ${wanted.name}`);
      if(sameName.length) {
        const actual=dataFor(sameName[0]);
        assert(actual.name===wanted.name && actual.status==='Active' && !actual.linkedUid,`Conflicting supplier: ${wanted.name}`);
        kept.push(sameName[0]);continue;
      }
    }
    const existing=await request('/'+path,{missing:true});
    if(existing) {
      const actual=dataFor(existing),wanted=dataFor(document);
      delete actual.createdAt;delete actual.updatedAt;delete wanted.createdAt;delete wanted.updatedAt;
      assert(isDeepStrictEqual(actual,wanted),`Existing document differs; left untouched: ${path}`);
      kept.push(existing);
    } else writes.push({update:document,currentDocument:{exists:false}});
  }
  return {writes,kept};
}

export async function verify(payload,request) {
  const trips=await query((s,o)=>request(s,{...o,anonymous:true}),'trips','approvalStatus','Approved');
  const storefront=await request('/public_settings/storefront',{anonymous:true});
  const missing=payload.approvedIds.filter(id=>!trips.some(t=>t.name.endsWith('/'+id)));
  const wrongImages=payload.documents.filter(d=>d.name.includes('/trips/')).filter(d=>!isDeepStrictEqual(d.fields.images,trips.find(t=>t.name===d.name)?.fields.images)).map(d=>d.name.split('/').at(-1));
  for(const doc of payload.documents.filter(d=>d.name.includes('/suppliers/'))) {
    const name=doc.fields.name.stringValue;
    const found=await query(request,'suppliers','name',name);
    assert(found.length===1 && found[0].fields.status?.stringValue==='Active',`Supplier unavailable: ${name}`);
  }
  assert.equal(storefront.fields.domain?.stringValue,DOMAIN);
  const result={project:PROJECT,database:'(default)',approvedTrips:trips.length,canonicalTrips:payload.approvedIds.length,missing,wrongImages,publicStorefront:true,suppliersAvailable:true,verified:missing.length===0&&wrongImages.length===0};
  save('verification.json',result);assert(result.verified,'Staging seed verification failed');return result;
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const action=process.argv[2];
  const repo=process.argv[3] || DEFAULT_REPO;
  try {
    if(action==='prepare') { const data=prepare(repo);console.log(JSON.stringify({prepared:data.documents.length,project:PROJECT,approvedTrips:data.approvedIds.length})); }
    else {
      assert(['plan','apply','verify'].includes(action),'Use prepare, plan, apply, or verify [repo]');
      const payload=JSON.parse(readFileSync(join(HERE,'prepared-data.json'),'utf8'));
      const request=makeRequest(await firebaseBearer(repo));
      if(action==='verify') console.log(JSON.stringify(await verify(payload,request)));
      else {
        if(action==='apply') {
          const validation=JSON.parse(readFileSync(join(HERE,'schema-validation.json'),'utf8'));
          assert.equal(validation.payloadSha256,sha256(readFileSync(join(HERE,'prepared-data.json'))),'Prepared data changed after schema validation');
          assert.equal(validation.rulesSha256,sha256(readFileSync(join(HERE,'firestore.rules'))),'Rules changed after schema validation');
        }
        const result=await plan(payload,request);
        save(`before-${Date.now()}.json`,{project:PROJECT,documents:result.kept});
        console.log(JSON.stringify({project:PROJECT,createPaths:result.writes.map(w=>w.update.name.split('/documents/')[1]),unchanged:result.kept.length}));
        if(action==='apply') {
          if(result.writes.length) await request(':commit',{body:{writes:result.writes}});
          console.log(JSON.stringify({written:result.writes.length,...await verify(payload,request)}));
        }
      }
    }
  } catch(error) { console.error(JSON.stringify({action,error:error.message}));process.exitCode=1; }
}
