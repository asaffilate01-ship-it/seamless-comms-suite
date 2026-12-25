import {institutions} from "../education/connector.mjs";
import {writeFileSync} from "node:fs";
import {pathToFileURL} from "node:url";

export function blueprint(org){
 if(!institutions.includes(org))throw Error("Unknown institution");
 return `# Private delivery only. One paid service per explicitly selected destination.
services:
  - type: web
    name: oq-delivery-${org}
    runtime: node
    region: frankfurt
    plan: 0.5c-512mb
    branch: main
    rootDir: services/content-creator-lab
    autoDeployTrigger: 'off'
    buildCommand: npm install --omit=dev
    startCommand: npm run start:delivery
    healthCheckPath: /health
    disk:
      name: ${org}-records
      mountPath: /var/data
      sizeGB: 1
    envVars:
      - key: NODE_VERSION
        value: '24.24.0'
      - key: EDU_ORG
        value: ${org}
      - key: EDU_DATA_DIR
        value: /var/data
      - key: EDU_DB
        value: /var/data/${org}.sqlite
${["EDU_TENANT","EDU_STUDIO_TENANT","EDU_PORTAL_ORIGIN","EDU_RUNS","EDU_INITIALISE","SUPABASE_URL","SUPABASE_PUBLISHABLE_KEY"].map(key=>"      - key: "+key+"\n        sync: false").join("\n")}
`;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
 for(const org of institutions)writeFileSync(new URL("./blueprints/"+org+".yaml",import.meta.url),blueprint(org));
