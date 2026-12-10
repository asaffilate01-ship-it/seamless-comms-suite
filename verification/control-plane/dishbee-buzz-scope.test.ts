import {test,expect} from "bun:test";
import {authoriseServiceScope,authoriseUnbrandedServiceScope,credentialExpiryRefused,hashServiceSecret,verifyServiceSecret,type ServiceCredentialRecord} from "../../src/modules/platform/service-identity";

const tenant="tenant-a", product="dishbee", location="location-a";
const request={tenantId:tenant,productKey:product,capability:"intelligence.read"};
const base={tenantId:tenant,productKey:product,capabilities:["intelligence.read","intelligence.run.start","intelligence.run.read","intelligence.action.review"]};
const key=(scopes:ServiceCredentialRecord["scopes"]):ServiceCredentialRecord=>({id:"a",keyId:"key",secretHash:"hash",status:"active",scopes});

test("tenant-wide analytics and agents require unbranded and unrestricted location scopes",()=>{
  expect(()=>authoriseUnbrandedServiceScope(key([{...base,locationIds:[location]}]),request)).toThrow("Service scope refused");
  expect(()=>authoriseUnbrandedServiceScope(key([{...base,brandIds:["brand-a"]}]),request)).toThrow("Service scope refused");
  for(const capability of ["intelligence.run.start","intelligence.run.read","intelligence.action.review"]){
    expect(()=>authoriseUnbrandedServiceScope(key([{...base,locationIds:[location]}]),{...request,capability})).toThrow();
    expect(()=>authoriseUnbrandedServiceScope(key([{...base,brandIds:["brand-a"]}]),{...request,capability})).toThrow();
    expect(authoriseUnbrandedServiceScope(key([base]),{...request,capability})).toEqual(base);
  }
});
test("location report requires exact location and no brand restriction",()=>{
  const restricted={...base,locationIds:[location]};
  expect(authoriseUnbrandedServiceScope(key([restricted]),{...request,locationId:location})).toEqual(restricted);
  expect(()=>authoriseUnbrandedServiceScope(key([restricted]),{...request,locationId:"other"})).toThrow();
  expect(()=>authoriseUnbrandedServiceScope(key([{...restricted,brandIds:["brand-a"]}]),{...request,locationId:location})).toThrow();
});
test("a separate valid scope is allowed, but capabilities cannot be combined across scopes",()=>{
  expect(authoriseUnbrandedServiceScope(key([{...base,locationIds:[location]},base]),request)).toEqual(base);
  expect(()=>authoriseUnbrandedServiceScope(key([{...base,locationIds:[location]},{...base,capabilities:["events.write"]}]),request)).toThrow();
  expect(()=>authoriseUnbrandedServiceScope(key([base]),{...request,tenantId:"other"})).toThrow();
  expect(()=>authoriseUnbrandedServiceScope(key([base]),{...request,productKey:"other"})).toThrow();
  expect(()=>authoriseUnbrandedServiceScope({...key([base]),status:"disabled"},request)).toThrow();
  expect(()=>authoriseUnbrandedServiceScope({...key([base]),expiresAt:"2020-01-01T00:00:00Z"},request)).toThrow();
});


test("all service credential scopes reject malformed, elapsed and boundary expiry values",()=>{
  const now=new Date("2026-12-10T12:00:00Z");
  for(const expiresAt of ["","invalid","2026-12-10T11:59:59Z","2026-12-10T12:00:00Z"]){
    const record={...key([base]),expiresAt};
    expect(()=>authoriseServiceScope(record,request,now)).toThrow("Service credential expired");
    expect(()=>authoriseUnbrandedServiceScope(record,request,now)).toThrow("Service credential expired");
  }
  for(const expiresAt of [null,undefined,"2026-12-10T12:00:01Z"]){
    expect(authoriseServiceScope({...key([base]),expiresAt},request,now)).toEqual(base);
    expect(authoriseUnbrandedServiceScope({...key([base]),expiresAt},request,now)).toEqual(base);
  }
  expect(credentialExpiryRefused(null,new Date("invalid"))).toBe(true);
});
test("service secret verification rejects truncated, appended and malformed hexadecimal digests",()=>{
  const secret="synthetic-fixture-secret-not-a-live-credential";
  const hash=hashServiceSecret(secret);
  expect(verifyServiceSecret(secret,hash)).toBe(true);
  expect(verifyServiceSecret(secret,hash.toUpperCase())).toBe(true);
  expect(verifyServiceSecret("different",hash)).toBe(false);
  for(const malformed of [hash.slice(0,-1),hash+"g",hash+"00",hash.slice(0,-1)+"g",hash+"\u0020",hash+"\n"]){
    expect(verifyServiceSecret(secret,malformed)).toBe(false);
  }
});
