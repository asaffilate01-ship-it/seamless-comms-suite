import {test,expect} from "bun:test";
import {authoriseUnbrandedServiceScope,type ServiceCredentialRecord} from "../../src/modules/platform/service-identity";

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
