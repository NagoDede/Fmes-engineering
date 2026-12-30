'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { SE, root, richAnalysis } = require('./load-model');

async function main() {
  const analysis = richAnalysis();
  const examples = path.join(root, 'examples');
  fs.mkdirSync(examples, { recursive: true });
  fs.writeFileSync(path.join(examples, 'Demonstration_Analysis.json'), SE.storage.DatabaseMigration.serialize(SE.state.database));
  const data = await SE.storage.ExcelExport.exportArrayBuffer(analysis);
  fs.writeFileSync(path.join(examples, 'Demonstration_Analysis.xlsx'), Buffer.from(data));
  console.log(`Generated demonstration data: ${analysis.id}, ${analysis.failureModes.length} failure modes, ${analysis.fmes.length} FMES records.`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
