// Runs every 5 minutes (see tgcloud.jsonc) and posts the jobs whose time has come.
// With { dryRun: true } it only reports: nothing is sent and nothing is written.
import { dryRun, runDue } from '../lib/jobs.js';

export default async function (input) {
  const result = input?.dryRun ? await dryRun() : await runDue();
  console.log(JSON.stringify(result, null, 2));
  return result;
}
